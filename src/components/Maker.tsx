// A dialog that makes a pattern: digits that come from something else, where they go, and how long that takes.

import { type ReactNode, useState } from 'react';
import { Choice, Option } from '@/components/Choice';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { formatCount, formatTime } from '@/lib/format';
import { costOf, type Place } from '@/lib/make';
import type { Settings } from '@/lib/useSaved';

export const Where = ({ place, onChange }: { place: Place; onChange: (place: Place) => void }) => (
	<Option label="Where">
		<Choice
			label="Where"
			value={place}
			options={[
				['start', 'Start'],
				['end', 'End'],
				['anywhere', 'Anywhere'],
			]}
			onChange={onChange}
		/>
	</Option>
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
				<Button variant="outline" size="xs">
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
