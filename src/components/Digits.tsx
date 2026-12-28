import { checksum } from '@/lib/create2';
import { cn } from '@/lib/utils';

/** an address (or a sketch of one: 40 characters), with the digits that matter pointed out; it wraps in the middle, digits under digits */
export function Digits({ text, strong, className }: { text: string; strong: Set<number>; className?: string }) {
	const shown = /^[\da-f]{40}$/.test(text) ? checksum(text) : text;
	const half = (from: number) => {
		const runs: { text: string; on: boolean }[] = [];
		for (let i = from; i < from + 20; i++) {
			const on = strong.has(i);
			const last = runs.at(-1);
			if (last?.on === on) last.text += shown[i];
			else runs.push({ text: shown[i], on });
		}
		return runs.map((r, i) => (
			<span key={i} className={r.on ? 'font-bold text-amber-700 dark:text-amber-400' : undefined}>
				{r.text}
			</span>
		));
	};
	return (
		<span className={cn('inline-block pl-[2ch] text-left font-mono -indent-[2ch] text-muted-foreground', className)}>
			<span className="inline-block indent-0">0x{half(0)}</span>
			<span className="inline-block indent-0">{half(20)}</span>
		</span>
	);
}
