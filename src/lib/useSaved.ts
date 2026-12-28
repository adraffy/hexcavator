// What's remembered between visits: the settings, and the salts that were found.

import { useCallback, useEffect, useState } from 'react';
import { EXAMPLE, FACTORIES } from './contract';
import type { Target } from './create2';
import { readLink } from './link';
import { suggested, type Want } from './patterns';
import type { Hit } from './search';

/** a salt, and what it's for */
export type Found = Hit & {
	/** 40 digits */
	deployer: string;
	/** the init code's hash, 64 digits (only for CREATE2) */
	hash: string;
	/** it's for CREATE3; `sender`: the only one who can use it, 40 digits */
	create3?: { sender?: string };
	time: number;
};

/** the sorts of pattern to choose from. Several at once are the last one: what's typed */
export type Kind = Exclude<Want['kind'], 'any'>;
export const rowOf = (w: Want): Kind => (w.kind === 'any' ? 'exact' : w.kind);

/** what a search can be given time in, in seconds */
export const TIMES = { minutes: 60, hours: 3600, days: 86400 };

export type Settings = {
	call: Target['call'];
	/** for CREATE3: only `sender` can use the salts, else anyone */
	locked: boolean;
	sender: string;
	/** for CREATE2 */
	deployer: string;
	/** which of the two is used */
	given: 'code' | 'hash';
	code: string;
	args: string;
	hash: string;
	/** what the salt starts with */
	prefix: string;
	kind: Kind;
	wants: { [K in Exclude<Kind, 'exact'>]: Extract<Want, { kind: K }> } & { exact: Extract<Want, { kind: 'exact' | 'any' }> };
	/** whether it's also a Uniswap v4 hook, and its flags (see hooks.ts) */
	hook: boolean;
	flags: number;
	/** at a match: look for a longer one, or stop after `limit` salts, or `time` minutes, hours or days (and look for longer ones until then) */
	after: 'longer' | 'stop';
	by: 'salts' | keyof typeof TIMES;
	limit: number;
	time: number;
	gentle: boolean;
	/** whether to use the CPU, if that was picked (see onCpu) */
	cpu?: boolean;
	/** salts per second, the last time (see speedKey) */
	speeds: Record<string, number>;
};

/** what's searched for */
export const wantOf = (s: Settings): Want => (s.hook ? { ...s.wants[s.kind], hook: s.flags } : s.wants[s.kind]);

/** `?cpu` in the address is the CPU too, until something else is picked */
const cpuInLink = () => new URLSearchParams(location.search).has('cpu');
export const onCpu = (s: Settings) => s.cpu ?? cpuInLink();
export const pickCpu = (cpu: boolean): Partial<Settings> => ({ cpu: cpu === cpuInLink() ? undefined : cpu });

/** what the speed depends on, besides the computer */
export const speedKey = (s: Settings) => `${s.call}${s.gentle ? ' gentle' : ''}${onCpu(s) ? ' cpu' : ''}`;

/** when a search stops: after some salts, or some seconds, or neither. Without a length there's nothing longer to look for: then it's the first match, or the time */
export function stopOf(s: Settings): { limit?: number; seconds?: number } {
	const longer = 'n' in s.wants[s.kind];
	if (longer && s.after === 'longer') return {};
	if (s.by === 'salts') return { limit: s.limit || 1 };
	return { limit: longer ? undefined : 1, seconds: (s.time || 1) * TIMES[s.by] };
}

/** with the length to start with */
const sized = <T extends Want & { n: number }>(w: T): T => ({ ...w, n: suggested(w) });

const DEFAULTS: Settings = {
	call: 'create2',
	locked: true,
	sender: '',
	deployer: FACTORIES[0].address,
	given: 'code',
	code: EXAMPLE,
	args: '',
	hash: '',
	prefix: '',
	kind: 'zeros',
	wants: {
		zeros: sized({ kind: 'zeros', n: 0 }),
		run: sized({ kind: 'run', at: 'start', n: 0 }),
		ends: sized({ kind: 'ends', mirror: false, n: 0 }),
		exact: { kind: 'exact', start: 'dead', end: 'beef', matchCase: false },
		bytes: sized({ kind: 'bytes', n: 0 }),
	},
	hook: false,
	// (before and after a swap)
	flags: 0xc0,
	after: 'longer',
	by: 'salts',
	limit: 1,
	time: 10,
	gentle: false,
	speeds: {},
};

function load(key: string): unknown {
	try {
		return JSON.parse(localStorage.getItem(key) ?? 'null');
	} catch {
		return null;
	}
}

function store(key: string, value: unknown) {
	try {
		localStorage.setItem(key, JSON.stringify(value));
	} catch {}
}

const SETTINGS = 'hexcavator.settings';

export function useSettings(): [Settings, (patch: Partial<Settings>) => void] {
	const [settings, setSettings] = useState<Settings>(() => {
		const s = (load(SETTINGS) ?? {}) as Partial<Settings>;
		const saved: Settings = { ...DEFAULTS, ...s, call: s.call === 'create3' ? 'create3' : 'create2', wants: { ...DEFAULTS.wants, ...s.wants } };
		return { ...saved, ...readLink(location.hash, saved).patch };
	});
	const patch = useCallback(
		(patch: Partial<Settings>) =>
			setSettings((s) => {
				const next = { ...s, ...patch };
				store(SETTINGS, next);
				return next;
			}),
		[],
	);
	return [settings, patch];
}

const FOUND = 'hexcavator.found';
/** how many salts are kept */
const KEEP = 200;

const loadFound = () => {
	const x = load(FOUND);
	return Array.isArray(x) ? (x as Found[]) : [];
};

/** the salts that were found, newest first; the same in every tab, so that one can't write over what another found */
export function useFound() {
	const [found, setFound] = useState(loadFound);
	useEffect(() => {
		const onStorage = (e: StorageEvent) => e.key === FOUND && setFound(loadFound());
		window.addEventListener('storage', onStorage);
		return () => window.removeEventListener('storage', onStorage);
	}, []);
	const update = useCallback((f: (all: Found[]) => Found[]) => {
		const next = f(loadFound());
		store(FOUND, next);
		setFound(next);
	}, []);
	return {
		found,
		add: useCallback((x: Found) => update((all) => [x, ...all.filter((y) => y.address !== x.address)].slice(0, KEEP)), [update]),
		/** without one: all */
		remove: useCallback((x?: Found) => update((all) => (x ? all.filter((y) => y.address !== x.address) : [])), [update]),
	};
}
