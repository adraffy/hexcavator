// What's remembered between visits: the settings, and the salts that were found.

import { useCallback, useEffect, useState } from 'react';
import { EXAMPLE, FACTORIES } from './contract';
import type { Target } from './create2';
import { readLink } from './link';
import type { Kind, Want } from './patterns';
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
	wants: { [K in Kind]: Extract<Want, { kind: K }> };
	/** at a match: look for a longer one, or stop after `limit` */
	after: 'longer' | 'stop';
	limit: number;
	gentle: boolean;
	/** salts per second, the last time (see speedKey) */
	speeds: Record<string, number>;
};

/** what the speed depends on, besides the computer */
export const speedKey = (s: Settings) => `${s.call}${s.gentle ? ' gentle' : ''}`;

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
		zeros: { kind: 'zeros', n: 6 },
		run: { kind: 'run', at: 'start', n: 8 },
		ends: { kind: 'ends', mirror: false, n: 4 },
		exact: { kind: 'exact', start: 'dead', end: 'beef', matchCase: false },
		bytes: { kind: 'bytes', n: 5 },
	},
	after: 'longer',
	limit: 1,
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
