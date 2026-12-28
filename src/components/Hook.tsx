// Whether the address is also a Uniswap v4 hook's, and what that hook does.

import { InfoIcon } from 'lucide-react';
import { Problem } from '@/components/Field';
import { ACTIONS, type Flag, flagsText, has, toggle } from '@/lib/hooks';
import { clashOf, patternText, type Want } from '@/lib/patterns';
import { type Settings, wantOf } from '@/lib/useSaved';
import { cn } from '@/lib/utils';

const clash = (w: Want) => `${patternText(w)} can’t be a hook with these flags: they decide the last 4 digits.`;

export function Hook({ settings: s, set }: { settings: Settings; set: (patch: Partial<Settings>) => void }) {
	const wrong = clashOf(wantOf(s));
	/** `pair`: a delta is beside it; `joined`: and both are on */
	const button = ({ name, bit, needs }: Flag, when: string, pair: boolean, joined: boolean) => (
		<button
			key={bit}
			type="button"
			aria-pressed={has(s.flags, bit)}
			aria-label={name}
			title={name}
			onClick={() => set({ flags: toggle(s.flags, bit) })}
			className={cn(
				'h-6.5 rounded-md text-[0.8rem] font-medium transition-colors outline-none focus-visible:z-10 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50',
				// (a delta is never on alone: with what it needs it's one bar, whose end is darker)
				needs === undefined ? 'grow' : 'w-7 shrink-0',
				// (the word stays in the middle of the whole, under those without a delta)
				needs === undefined && (pair ? 'pl-7' : 'px-2'),
				joined && (needs === undefined ? 'rounded-r-none' : 'rounded-l-none'),
				has(s.flags, bit) ? cn('text-white', needs === undefined ? 'bg-ens-blue' : 'bg-blue-700') : 'text-muted-foreground hover:bg-muted hover:text-foreground',
			)}
		>
			{needs === undefined ? when : 'Δ'}
		</button>
	);
	return (
		<div className="grid min-w-0 gap-2.5">
			<div className="flex min-h-5 items-center gap-1.5 text-sm">
				<label className="flex items-center gap-2">
					<input type="checkbox" className="size-4 accent-blue-600" checked={s.hook} onChange={(e) => set({ hook: e.target.checked })} />
					Uniswap v4 Hook
				</label>
				<a
					href="https://developers.uniswap.org/docs/protocols/v4/concepts/hooks"
					target="_blank"
					rel="noreferrer"
					aria-label="About hooks, in Uniswap’s docs"
					title="About hooks, in Uniswap’s docs"
					className="-m-1 rounded-full p-1 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
				>
					<InfoIcon className="size-4" />
				</a>
				{s.hook && (
					<code className="ml-auto text-xs text-muted-foreground" title="The flags: the last 14 bits of the address">
						{flagsText(s.flags)}
					</code>
				)}
			</div>
			{s.hook && (
				<>
					{/* (where there's no delta, the other button is as wide as both) */}
					<div className="grid grid-cols-[minmax(0,max-content)_1fr_1fr] items-center gap-x-2 gap-y-1.5 text-sm">
						{ACTIONS.map(({ name, before, after }) => (
							<div key={name} role="group" aria-label={name} className="contents">
								<span className="text-right leading-4 text-muted-foreground">{name}</span>
								{[before, after].map((flags, i) => (
									<span key={i} className="flex rounded-lg border border-input bg-background p-0.5">
										{flags.map((x) => button(x, i ? 'After' : 'Before', flags.length > 1, flags.length > 1 && flags.every((y) => has(s.flags, y.bit))))}
									</span>
								))}
							</div>
						))}
					</div>
					{wrong ? <Problem>{clash(wrong)}</Problem> : !s.flags && <p className="text-xs leading-5 text-muted-foreground">Without any of these, only a pool with a dynamic fee can use the hook.</p>}
				</>
			)}
		</div>
	);
}
