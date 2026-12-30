// A dialog that makes a pattern: digits that come from something else, where they go, and how long that takes.

import { type ReactNode, useState } from 'react';
import { Choice, Option } from '@/components/Choice';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { formatCount, formatTime } from '@/lib/format';
import { costOf, patternOf, type Place } from '@/lib/make';
import type { Settings } from '@/lib/useSaved';
import { cn } from '@/lib/utils';

const PLACES = [
	['start', 'Start'],
	['end', 'End'],
	['anywhere', 'Anywhere'],
] as const;

/** `ends`: not anywhere */
export const Where = ({ place, ends, onChange }: { place: Place; ends?: boolean; onChange: (place: Place) => void }) => (
	<Option label="Where">
		<Choice
			label="Where"
			value={place}
			options={ends ? PLACES.slice(0, 2) : PLACES}
			onChange={onChange}
		/>
	</Option>
);

type Suggestion = {
	name: string;
	/** what to show, if it's not the digits */
	text?: string;
	digits: string;
	on: boolean;
	onPick: () => void;
};

/** some to start from, a row for each length, with how long that takes */
export const Suggestions = ({ settings, place, rows }: { settings: Settings; place: Place; rows: Suggestion[][] }) => (
	<div className="-mx-4 grid gap-2.5 border-t px-4 pt-3.5">
		{rows.map((list) => {
			const [{ digits }] = list;
			const seconds = costOf(patternOf([digits], place), settings)?.seconds;
			return (
				<div key={digits} className="grid grid-cols-[5.5rem_1fr] items-baseline gap-2">
					<span className="text-xs leading-5 text-muted-foreground">
						{digits.length} digits
						{seconds !== undefined && seconds < Infinity && <span className="block text-[0.6875rem] leading-4">{formatTime(seconds)}</span>}
					</span>
					<div className="flex flex-wrap gap-1.5">
						{list.map((x) => (
							<button
								key={x.name}
								type="button"
								title={x.name}
								onClick={x.onPick}
								className={cn('rounded-md border px-1.5 py-0.5 text-xs transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50', !x.text && 'font-mono', x.on ? 'border-ens-blue bg-ens-blue/10 dark:bg-ens-blue/20' : 'bg-background hover:bg-muted')}
							>
								{x.text ?? x.digits}
							</button>
						))}
					</div>
				</div>
			);
		})}
	</div>
);

export function Maker({
	name,
	icon,
	about,
	pattern,
	settings,
	onOpen,
	onUse,
	children,
}: {
	name: string;
	icon: ReactNode;
	about: ReactNode;
	/** as it would be typed; none as long as there's nothing to look for */
	pattern?: string;
	settings: Settings;
	onOpen?: () => void;
	onUse: (pattern: string) => void;
	children: ReactNode;
}) {
	const [open, setOpen] = useState(false);
	const cost = pattern ? costOf(pattern, settings) : undefined;
	const usable = !!cost && cost.salts < Infinity;
	return (
		<Dialog
			open={open}
			onOpenChange={(open) => {
				if (open) onOpen?.();
				setOpen(open);
			}}
		>
			<DialogTrigger asChild>
				<Button variant="outline" size="xs" className="px-1.5 max-[21rem]:px-1 sm:max-md:px-2 lg:px-2">
					{icon} {name}
				</Button>
			</DialogTrigger>
			{/* (on a phone the keyboard would cover it: there it waits for a tap) */}
			<DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto" onOpenAutoFocus={(e) => matchMedia('(pointer: coarse)').matches && e.preventDefault()}>
				<form
					className="contents"
					onSubmit={(e) => {
						e.preventDefault();
						// (React has the submit of a dialog bubble to the page's)
						e.stopPropagation();
						if (!usable) return;
						onUse(pattern!);
						setOpen(false);
					}}
				>
					<div className="grid gap-2 pr-8">
						<DialogTitle className="flex items-center gap-1.5 font-semibold [&>svg]:size-4">
							{icon} {name}
						</DialogTitle>
						<DialogDescription className="text-xs leading-5">{about}</DialogDescription>
					</div>
					{children}
					<div className="sticky -bottom-4 z-10 -mx-4 -mb-4 flex items-center justify-between gap-3 border-t bg-popover px-4 py-3">
						<div className="grid min-w-0 gap-0.5">
							<code className="font-medium wrap-anywhere">{pattern ?? '–'}</code>
							<span className="text-xs text-muted-foreground">
								{!cost ? 'Nothing to look for yet' : !usable ? 'Can’t be a hook with your flags' : `1 in ${formatCount(cost.salts)}${cost.seconds === undefined ? '' : ` • ${formatTime(cost.seconds)}`}`}
							</span>
						</div>
						<Button type="submit" disabled={!usable} className="bg-ens-blue text-white hover:bg-ens-blue/85">
							Use it
						</Button>
					</div>
				</form>
			</DialogContent>
		</Dialog>
	);
}
