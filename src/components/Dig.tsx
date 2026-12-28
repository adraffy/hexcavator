// The search: what it's looking for or what of it the last match has, how it's going, the button, and how to go about it.

import { useEffect, useMemo, useState } from 'react';
import { InfinityIcon, MapPinIcon, PauseIcon, PlayIcon } from 'lucide-react';
import { Choice } from '@/components/Choice';
import { Digits } from '@/components/Digits';
import { PickIcon } from '@/components/PickIcon';
import { Panel } from '@/components/Row';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { checksum } from '@/lib/create2';
import type { Engine } from '@/lib/engine';
import { formatCount, formatSpeed, formatTime } from '@/lib/format';
import { describe, matched, oddsOf, sketch, type Want } from '@/lib/patterns';
import { MAX_LIMIT, type Search } from '@/lib/search';
import type { Found, Settings } from '@/lib/useSaved';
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
const BIG = 'order-1 h-12 w-full md:w-44 gap-2.5 rounded-xl text-lg font-semibold md:order-2 [&_svg]:size-5.5!';

/** what's looked for, 40 characters: of several, one after another */
function useSketch(want: Want) {
	const sketches = want.kind === 'any' ? want.wants.map(sketch) : [sketch(want)];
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
	const seconds = rate ? 1 / odds / rate : 0;
	const longer = 'n' in want;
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

				<dl className="mx-auto grid w-full max-w-3xl grid-cols-2 gap-x-6 gap-y-3 text-center sm:grid-cols-4">
					<Stat label="Chance per salt" value={odds >= 1 ? 'every one' : `1 in ${formatCount(1 / odds)}`} />
					<Stat label="Takes, on average" value={seconds ? formatTime(seconds) : '–'} bad={seconds > WEEK} />
					<Stat label="Speed" value={speed ? formatSpeed(speed) : lastSpeed ? `${formatSpeed(lastSpeed)} last time` : '–'} />
					<Stat label="Salts tried" value={search?.tries ? formatCount(search.tries) : running ? 'Starting…' : '–'} />
				</dl>

				{/* (in the color of the box's border) */}
				<hr className="-mx-3 border-inherit sm:-mx-5" />

				{/* the button in the middle and the rest at the left edge (of the stats), so that neither moves when the other changes; where that's too narrow, the button is on top, as wide as it gets */}
				<div className="mx-auto grid w-full max-w-3xl items-center gap-x-4 gap-y-3 md:grid-cols-[1fr_auto_1fr]">
					<div className="order-2 flex min-h-10 flex-wrap items-center gap-2 text-sm md:order-1">
						{longer && (
							<Choice
								label="At a match"
								value={s.after}
								options={[
									['longer', <InfinityIcon key="icon" className="size-5!" aria-label="Look for longer" />, 'Look for longer: every match raises the bar, until you pause'],
									['stop', 'Stop after', 'Stop after this many matches, each of at least this length'],
								]}
								onChange={(after) => set({ after })}
								disabled={running}
							/>
						)}
						{(!longer || s.after === 'stop') && (
							<label className="flex items-center gap-2 whitespace-nowrap">
								{!longer && 'Stop after'}
								<Input
									type="number"
									min={1}
									max={MAX_LIMIT}
									className="h-10 w-24 bg-background px-3 text-center text-lg font-medium tabular-nums md:text-lg"
									aria-label="Stop after how many"
									value={s.limit || ''}
									disabled={running}
									onChange={(e) => set({ limit: Math.min(MAX_LIMIT, Math.max(0, Math.floor(Number(e.target.value)) || 0)) })}
									onBlur={() => !s.limit && set({ limit: 1 })}
								/>
							</label>
						)}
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
				{error && <p className="text-center text-sm text-red-700 dark:text-red-400">{error}</p>}
				{engine?.kind === 'cpu' && (
					<p className="text-center text-sm text-amber-800 dark:text-amber-300">
						{engine.why} Digging with {engine.name} instead, which is much slower.
					</p>
				)}
			</div>
		</Panel>
	);
}
