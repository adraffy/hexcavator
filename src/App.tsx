import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CpuIcon, ZapIcon } from 'lucide-react';
import { Contract } from '@/components/Contract';
import { Dig } from '@/components/Dig';
import { EthereumIcon } from '@/components/EthereumIcon';
import { GentleToggle } from '@/components/GentleToggle';
import { GitHubIcon } from '@/components/GitHubIcon';
import { Miner } from '@/components/Miner';
import { Pattern } from '@/components/Pattern';
import { Salts } from '@/components/Salts';
import { ThemeToggle } from '@/components/ThemeToggle';
import { factoryAt, initCodeHash, readAddress, readDeployer, readHex, readInitCode, requiredPrefix } from '@/lib/contract';
import { CREATEX, toBytes } from '@/lib/create2';
import { linkOf, readLink } from '@/lib/link';
import { clashOf, parsePattern } from '@/lib/patterns';
import { MAX_PREFIX } from '@/lib/search';
import { type Found, speedKey, stopOf, useFound, useSettings, wantOf } from '@/lib/useSaved';
import { titleOf } from '@/lib/title';
import { useAwake } from '@/lib/useAwake';
import { useSearch } from '@/lib/useSearch';
import { cn } from '@/lib/utils';

const LINK = 'underline-offset-4 hover:underline dark:text-white';

export function App() {
	const [settings, set] = useSettings();
	// (some can change while a search is running)
	const latest = useRef(settings);
	useEffect(() => {
		latest.current = settings;
	}, [settings]);
	const { found, add, remove } = useFound();
	const [open, setOpen] = useState<Found>();
	const { engine, current, running, speed, error, start, pause } = useSearch(speedKey(settings), useCallback((speed) => set({ speeds: { ...latest.current.speeds, [speedKey(latest.current)]: speed } }), [set]));

	// ---- what's deployed, and by which contract
	const create3 = settings.call === 'create3';
	const sender = useMemo(() => (settings.locked ? readAddress(settings.sender, 'The deployer') : { hex: '' }), [settings.locked, settings.sender]);
	const deployer = useMemo(() => readDeployer(settings.deployer), [settings.deployer]);
	const code = useMemo(() => readInitCode(settings.code, settings.args), [settings.code, settings.args]);
	const codeHash = useMemo(() => initCodeHash(settings.code, settings.args), [settings.code, settings.args]);
	const contract = useMemo(() => (settings.given === 'hash' ? readHex(settings.hash, 'The hash', 32) : codeHash ? { hex: codeHash } : code), [settings.given, settings.hash, code, codeHash]);
	const factory = factoryAt(settings.deployer);
	const prefix = useMemo(() => {
		const read = readHex(settings.prefix, 'The start of the salt');
		if (read.hex.length > 2 * MAX_PREFIX) return { hex: '', error: `The start of the salt can be ${MAX_PREFIX} bytes: this is ${read.hex.length / 2}` };
		if (read.hex && factory?.call === 'safeCreate2' && read.hex.length < 40) return { hex: '', error: 'This factory needs a whole address here (20 bytes)' };
		return read;
	}, [settings.prefix, factory]);
	const want = useMemo(() => wantOf(settings), [settings]);
	const [typed, setTyped] = useState(() => readLink(location.hash, settings).typed);
	const wrong = create3 ? sender.error : (deployer.error ?? contract.error ?? prefix.error);
	const blocked = !!wrong || !!clashOf(want) || (typed !== undefined && 'error' in parsePattern(typed));

	// ---- the search
	const { limit, seconds } = stopOf(settings);
	const key = JSON.stringify([create3 ? sender.hex : [deployer.hex, contract.hex, prefix.hex], want, limit, seconds]);
	const search = current?.key === key ? current.search : undefined;
	/** the last one of this search */
	const [best, setBest] = useState<{ key: string; x: Found }>();
	const shown = best?.key === key ? best.x : undefined;
	const dig = () => {
		if (!search || search.done) setBest(undefined);
		void start(key, () => ({
			target: create3 ? { call: 'create3', sender: sender.hex ? toBytes(sender.hex) : undefined } : { call: 'create2', deployer: toBytes(deployer.hex), hash: toBytes(contract.hex) },
			prefix: toBytes(requiredPrefix(factory, prefix.hex)),
			want,
			limit,
			time: seconds && seconds * 1000,
			gentle: () => latest.current.gentle,
			onHit: (hit) => {
				const by = create3 ? { deployer: CREATEX, hash: '', create3: { sender: sender.hex || undefined } } : { deployer: deployer.hex, hash: contract.hex };
				const x = { ...hit, ...by, time: Date.now() };
				add(x);
				setBest({ key, x });
			},
		}));
	};

	useAwake(running);
	const title = titleOf(search && { running, done: search.done, error: !!error, found: search.found, best: shown?.want, limit, left: seconds && Math.max(0, seconds - search.ms / 1000) });
	useEffect(() => {
		document.title = title;
	}, [title]);

	// ---- the address bar has it all, and follows it (not at every step of a slider: browsers limit how often)
	useEffect(() => {
		const id = setTimeout(() => {
			const link = linkOf(settings, codeHash);
			if (location.hash !== link) history.replaceState(null, '', link);
		}, 200);
		return () => clearTimeout(id);
	}, [settings, codeHash]);
	// another link, in the same tab
	useEffect(() => {
		const onHash = () => {
			const { patch, typed } = readLink(location.hash, latest.current);
			pause();
			set(patch);
			setTyped(typed);
		};
		window.addEventListener('hashchange', onHash);
		return () => window.removeEventListener('hashchange', onHash);
	}, [pause, set]);

	return (
		<div className="mx-auto flex min-h-svh w-full max-w-6xl flex-col gap-4 p-4 pb-2 sm:p-8 sm:pb-3">
			<header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
				<div className="flex items-center gap-5">
					<h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
						<a href="https://github.com/adraffy/hexcavator" target="_blank" rel="noreferrer" title="Hexcavator on GitHub" className="-m-1.5 -mr-3 flex items-center gap-2.5 rounded-lg p-1.5 pr-3 outline-none select-none hover:bg-muted/70 focus-visible:ring-3 focus-visible:ring-ring/50">
							<img src="./favicon.svg" alt="" className="size-9 sm:size-10" /> Hexcavator
						</a>
					</h1>
					<Miner digging={running} found={shown?.time} />
				</div>
				<div className="ml-auto flex items-center gap-2 text-sm text-muted-foreground">
					{engine && (
						<span className="flex items-center gap-1" title={engine.why ?? 'Digging on the GPU, with WebGPU'}>
							{engine.kind === 'gpu' ? <ZapIcon className="size-4 text-amber-500" /> : <CpuIcon className="size-4" />} {engine.kind === 'gpu' ? 'GPU' : engine.name}
						</span>
					)}
					{/* (closer together than the rest: each is a round button) */}
					<div className="flex items-center gap-1">
						{engine && <GentleToggle kind={engine.kind} on={settings.gentle} onChange={(gentle) => set({ gentle })} />}
						<ThemeToggle />
					</div>
				</div>
			</header>

			<Dig settings={settings} set={set} engine={engine} want={want} search={search} best={shown} running={running} speed={speed} lastSpeed={settings.speeds[speedKey(settings)]} blocked={blocked} error={error} onStart={dig} onPause={pause} />

			<div className="grid items-start gap-4 md:grid-cols-2">
				<Pattern settings={settings} set={set} typed={typed} onType={setTyped} disabled={running} />
				<Contract settings={settings} set={set} disabled={running} codeSize={code.hex.length / 2} hash={contract.hex} errors={{ deployer: deployer.error, contract: contract.error, inArgs: settings.given === 'code' && code.inArgs, prefix: prefix.error, sender: sender.error }} />
			</div>

			<Salts found={found} open={open} hash={codeHash ?? contract.hex} onOpen={setOpen} onRemove={remove} />

			<footer className="mt-auto flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
				<span>
					Created by{' '}
					<a href="https://x.com/adraffy" className={LINK}>
						raffy.eth
					</a>
				</span>
				<a href="https://eips.ethereum.org/EIPS/eip-1014" target="_blank" rel="noreferrer" className={cn('flex items-center gap-1', LINK)}>
					<EthereumIcon /> EIP-1014
				</a>
				<a href="https://github.com/adraffy/keccak256" target="_blank" rel="noreferrer" className={cn('flex items-center gap-1.5', LINK)}>
					<GitHubIcon /> adraffy/keccak256
				</a>
			</footer>
		</div>
	);
}
