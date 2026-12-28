// The search: what it's looking for or what of it the last match has, how it's going, the button, and how to go about it.

import { useEffect, useMemo, useState } from 'react';
import { ChevronDownIcon, InfinityIcon, MapPinIcon, PauseIcon, PlayIcon } from 'lucide-react';
import { Choice } from '@/components/Choice';
import { Digits } from '@/components/Digits';
import { PickIcon } from '@/components/PickIcon';
import { Panel } from '@/components/Row';
import { Button } from '@/components/ui/button';
import { checksum } from '@/lib/create2';
import type { Engine } from '@/lib/engine';
import { formatChance, formatCount, formatSpeed, formatTime } from '@/lib/format';
import { type Chance, chanceOf, describe, expected, matched, oddsOf, short, sketch, type Want } from '@/lib/patterns';
import { MAX_LIMIT, type Search } from '@/lib/search';
import { type Found, type Settings, stopOf, TIMES } from '@/lib/useSaved';
import { cn } from '@/lib/utils';

function Stat({ label, value, bad }: { label: string; value: string; bad?: boolean }) {
	return (
		<div className="grid min-w-0 gap-0.5">
			<dt className="text-xs text-muted-foreground">{label}</dt>
			<dd className={cn('font-medium tabular-nums', bad && 'text-red-700 dark:text-red-400')}>{value}</dd>
		</div>
	);
}

/** in seconds: what takes longer is probably not worth starting */
const WEEK = 7 * 86400;

/** the one button that matters */
const BIG = 'order-1 h-12 w-full gap-2.5 rounded-xl text-lg font-semibold transition-colors md:order-2 md:w-44 [&_svg]:size-5.5!';

/** a field that's part of a box, without lines in it: it looks like text until it's pointed at */
const PART = 'my-0.5 rounded-md bg-transparent font-medium transition-colors outline-none hover:bg-muted focus:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50';

/** the most minutes, hours or days */
const MAX_TIME = 999;

/** 9 zeros, 95% */
const likely = ({ want, chance }: Chance) => `${short(want)}, ${formatChance(chance)}`;

/** what's looked for, 40 characters: of several, one after another */
function useSketch(want: Want) {
	const sketches = want.kind === 'any' ? want.wants.map((x) => sketch({ ...x, hook: want.hook })) : [sketch(want)];
	const [turn, setTurn] = useState(0);
	const several = sketches.length > 1;
	useEffect(() => {
		if (!several || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const id = setInterval(() => setTurn((x) => x + 1), 2000);
		return () => clearInterval(id);
	}, [several]);
	return sketches[turn % sketches.length];
}

export function Dig({
	settings: s,
	set,
	engine,
	want,
	search,
	best,
	running,
	speed,
	lastSpeed,
	blocked,
	error,
	onStart,
	onPause,
}: {
	settings: Settings;
	set: (patch: Partial<Settings>) => void;
	engine?: Engine;
	/** what's asked for */
	want: Want;
	/** going on, or paused */
	search?: Search;
	/** the last one it found */
	best?: Found;
	running: boolean;
	speed?: number;
	/** the last time */
	lastSpeed?: number;
	/** something that's entered is wrong, which its field says */
	blocked: boolean;
	error?: string;
	onStart: () => void;
	onPause: () => void;
}) {
	const now = search && !search.done ? search.want : want;
	const paused = search && !search.done && !running && search.tries > 0;
	const odds = useMemo(() => oddsOf(now), [now]);
	const rate = speed ?? lastSpeed;
	/** (0 if there's no such address) */
	const seconds = rate && odds ? 1 / odds / rate : 0;
	const longer = 'n' in want;
	// ---- with a time: what to expect until then
	const { seconds: time } = stopOf(s);
	/** it's on its way, so the rest of its time counts */
	const begun = !!search && !search.done && search.tries > 0;
	const left = time && Math.max(0, time - (begun ? search.ms / 1000 : 0));
	const salts = left && rate && odds ? left * rate : 0;
	const chance = salts ? chanceOf(now, salts) : 1;
	const [good, lucky] = salts && 'n' in now ? expected(now, salts) : [];
	const timed = s.by !== 'salts';
	const amount = timed ? s.time : s.limit;
	/** (as wide as the longer one, so that nothing moves) */
	const until = (
		<span className="grid text-center">
			{['Stop after', 'Run for'].map((text, i) => (
				<span key={text} className={cn('col-start-1 row-start-1', timed !== (i === 1) && 'invisible')}>
					{text}
				</span>
			))}
		</span>
	);
	const looks = useSketch(want);
	// (of what's found only the digits that match: all of it is with the salts)
	const has = best && matched(best.want, best.address);
	const shown = best && has ? [...checksum(best.address)].map((c, i) => (has.has(i) ? c : '·')).join('') : looks;
	return (
		<Panel title="Address" icon={<MapPinIcon />} tone={best ? 'norm' : 'request'}>
			<div className="grid gap-4 border-inherit px-3 pb-4 sm:px-5">
				<div className="@container grid gap-1.5 text-center">
					{/* the digits show it, but can't be read out */}
					<p className="sr-only" aria-live="polite">
						{best ? `Found ${describe(best.want)}${search && !search.done ? `, ${running ? 'looking for' : 'next is'} ${describe(now)}` : ''}` : `${running ? 'Looking for ' : ''}${describe(now)}`}
					</p>
					<Digits text={shown} strong={new Set([...shown].flatMap((c, i) => (c === '·' ? [] : [i])))} className="hero-digits" />
				</div>

				<dl className="mx-auto grid w-full max-w-4xl grid-cols-2 gap-x-6 gap-y-3 text-center sm:grid-cols-4">
					{time ? <Stat label="Chance by then" value={good ? likely(good) : salts ? formatChance(chance) : '–'} bad={chance < 0.05 && !search?.found} /> : <Stat label="Chance per salt" value={odds >= 1 ? 'every one' : !odds ? 'none' : `1 in ${formatCount(1 / odds)}`} />}
					{time && longer ? <Stat label="With luck" value={lucky ? likely(lucky) : '–'} /> : <Stat label="Takes, on average" value={seconds ? formatTime(seconds) : '–'} bad={seconds > WEEK} />}
					<Stat label="Speed" value={speed ? formatSpeed(speed) : lastSpeed ? `${formatSpeed(lastSpeed)} last time` : '–'} />
					{begun && left !== undefined ? <Stat label="Time left" value={formatTime(left)} /> : <Stat label="Salts tried" value={search?.tries ? formatCount(search.tries) : running ? 'Starting…' : '–'} />}
				</dl>

				{/* (in the color of the box's border) */}
				<hr className="-mx-3 border-inherit sm:-mx-5" />

				{/* the button in the right corner and the rest in the left one, so that neither moves when the other changes; where that's too narrow, the button is on top and as wide as it gets, with the rest in the middle */}
				<div className="grid items-center gap-x-4 gap-y-3 md:grid-cols-[1fr_auto]">
					<div className="order-2 flex min-h-10 flex-wrap items-center justify-center gap-2 text-sm md:order-1 md:justify-start">
						{/* one box for all of it, as high whichever it is */}
						<div className="inline-flex h-10 items-stretch rounded-lg border border-input bg-background whitespace-nowrap">
							{longer ? (
								<Choice
									look="field"
									label="At a match"
									value={s.after}
									options={[
										['longer', <InfinityIcon key="icon" aria-label="Look for longer" />, 'Look for longer: every match raises the bar, until you pause'],
										['stop', until, timed ? 'Dig for this long: every match raises the bar until the time is up' : 'Stop after this many matches, each of at least this length'],
									]}
									onChange={(after) => set({ after })}
									disabled={running}
								/>
							) : (
								<span className={cn('self-center px-3 font-medium', running && 'opacity-50')} title={timed ? 'Dig until the first match, for this long at most' : undefined}>
									{until}
								</span>
							)}
							{(!longer || s.after === 'stop') && (
								<>
									<input
										type="number"
										min={1}
										max={timed ? MAX_TIME : MAX_LIMIT}
										className={cn(PART, 'w-12 text-center text-lg tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none')}
										aria-label={timed ? 'Run for how long' : 'Stop after how many'}
										value={amount || ''}
										disabled={running}
										onChange={(e) => {
											const n = Math.max(0, Math.floor(Number(e.target.value)) || 0);
											set(timed ? { time: Math.min(MAX_TIME, n) } : { limit: Math.min(MAX_LIMIT, n) });
										}}
										onBlur={() => !amount && set(timed ? { time: 1 } : { limit: 1 })}
									/>
									{/* (as wide for 1 minute as for 10 minutes. The browser's own arrow is too close to the edge) */}
									<span className="relative mr-0.5 flex">
										<select className={cn(PART, 'peer min-w-24 appearance-none pr-7.5 pl-2')} aria-label="Salts, or a unit of time" value={s.by} disabled={running} onChange={(e) => set({ by: e.target.value as Settings['by'] })}>
											{(['salts', ...Object.keys(TIMES)] as Settings['by'][]).map((by) => (
												<option key={by} value={by} className="bg-background">
													{(by === 'salts' ? s.limit : s.time) === 1 ? by.slice(0, -1) : by}
												</option>
											))}
										</select>
										<ChevronDownIcon aria-hidden className="pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2 text-muted-foreground peer-disabled:opacity-50" />
									</span>
								</>
							)}
						</div>
					</div>
					{running ? (
						<Button size="lg" className={cn(BIG, 'bg-red-600 text-white hover:bg-red-500 dark:bg-red-600 dark:hover:bg-red-500')} onClick={onPause}>
							<PauseIcon /> Pause
						</Button>
					) : (
						<Button size="lg" className={cn(BIG, 'bg-amber-400 text-black hover:bg-amber-300 dark:bg-amber-400 dark:hover:bg-amber-300')} disabled={blocked || !engine} onClick={onStart}>
							{paused ? <PlayIcon /> : <PickIcon />} {paused ? 'Resume' : 'Dig'}
						</Button>
					)}
				</div>
				{search?.timeUp && !search.found && !running && <p className="text-center text-sm">Time’s up, and nothing matched. Try a shorter pattern, or more time.</p>}
				{error && <p className="text-center text-sm text-red-700 dark:text-red-400">{error}</p>}
				{engine?.why && (
					<p className="text-center text-sm text-amber-800 dark:text-amber-300">
						{engine.why} Digging with {engine.name} instead, which is much slower.
					</p>
				)}
			</div>
		</Panel>
	);
}
