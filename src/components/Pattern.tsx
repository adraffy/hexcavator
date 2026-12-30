// What to look for in the address.

import { RegexIcon } from 'lucide-react';
import { Choice, Option, Slider } from '@/components/Choice';
import { Color } from '@/components/Color';
import { Constants } from '@/components/Constants';
import { Problem } from '@/components/Field';
import { Hexspeak } from '@/components/Hexspeak';
import { Hook } from '@/components/Hook';
import { Panel } from '@/components/Row';
import { Text } from '@/components/Text';
import { Input } from '@/components/ui/input';
import { caseOf, lengths, parsePattern, patternText, suggested, type Want, withCase } from '@/lib/patterns';
import { type Kind, rowOf, type Settings } from '@/lib/useSaved';
import { cn } from '@/lib/utils';

/** `about`: on hover */
const KINDS: [kind: Kind, name: string, about: string][] = [
	['zeros', 'Leading zeros', 'The most zeros at the start'],
	['run', 'Repeated digit', 'One digit over and over, whichever it is'],
	['ends', 'Matched affix', 'The same digits at the start and the end, whichever they are'],
	['bytes', 'Zero bytes', '00 bytes wherever they are, which make calldata with the address cheaper'],
	['exact', 'Custom', 'Anything else you type above'],
];

const Strong = ({ children }: { children: string }) => <strong className="font-semibold text-foreground">{children}</strong>;
const Chip = ({ children }: { children: string }) => <code className="rounded border bg-muted px-1 py-px font-medium whitespace-nowrap text-foreground">{children}</code>;

export function Pattern({
	settings: s,
	set,
	typed,
	onType,
	disabled,
}: {
	settings: Settings;
	set: (patch: Partial<Settings>) => void;
	/** what's being typed, else it's the pattern as text */
	typed?: string;
	onType: (text?: string) => void;
	disabled: boolean;
}) {
	const parsed = typed === undefined ? undefined : parsePattern(typed);
	/** '' if there's nothing to look for yet: that needs no words */
	const problem = parsed && 'error' in parsed ? parsed.error : undefined;
	const type = (text: string) => {
		onType(text);
		const parsed = parsePattern(text);
		if ('want' in parsed) set({ kind: rowOf(parsed.want), wants: { ...s.wants, [rowOf(parsed.want)]: parsed.want } });
	};
	/** one that's made, not typed */
	const use = (text: string) => {
		type(text);
		onType(undefined);
	};
	const want = s.wants[s.kind];
	const cased = caseOf(want);
	const usual = (w: Want) => suggested({ ...w, hook: s.hook ? s.flags : undefined });
	const change = (next: Want) => {
		if ('n' in next) next.n = Math.min(Math.max(next.n, lengths(next)[0]), lengths(next)[1]);
		onType(undefined);
		set({ wants: { ...s.wants, [s.kind]: next } });
	};
	return (
		<Panel title="Pattern" icon={<RegexIcon />}>
			<fieldset disabled={disabled} className="grid min-w-0 gap-3.5 px-3 pb-4">
				<div className="grid min-w-0 gap-1.5">
					<Input
						id="pattern"
						aria-label="Pattern"
						className="bg-background font-mono"
						spellCheck={false}
						autoComplete="off"
						autoCapitalize="off"
						placeholder="dead*beef"
						value={typed ?? patternText(want)}
						aria-invalid={problem !== undefined}
						onChange={(e) => type(e.target.value)}
						onBlur={() => problem === undefined && onType(undefined)}
					/>
					{/* (all four in a line, down to 320 pixels) */}
					<div className="flex flex-wrap gap-1 min-[22rem]:gap-1.5">
						<Hexspeak settings={s} typed={typed ?? patternText(want)} onUse={use} />
						<Text settings={s} onUse={use} />
						<Constants settings={s} onUse={use} />
						<Color settings={s} onUse={use} />
					</div>
					<p className="text-xs leading-5 text-muted-foreground">
						Hex digits, <Chip>#</Chip> for 0-9, <Chip>@</Chip> for a-f, <Chip>?</Chip> for any, and <Chip>g-z</Chip> for any digit too, but the same letter is the same digit each time.{' '}
						<Chip>*</Chip> is the rest: <Chip>dead*</Chip> at the start, <Chip>*beef</Chip> at the end, <Chip>*c0ffee*</Chip> anywhere. <Chip>{'■{n}'}</Chip> is n of <Chip>■</Chip>, like{' '}
						<Chip>{'#{40}'}</Chip> for no letters at all. Put a <Chip>,</Chip> between several to find any.
					</p>
					{problem && <Problem>{problem}</Problem>}
				</div>
				{/* lines from edge to edge */}
				<div role="radiogroup" aria-label="Pattern" className="-mx-3 grid gap-1.5 border-y px-3 py-3.5">
					{KINDS.map(([kind, name, about]) => (
						<button
							key={kind}
							type="button"
							role="radio"
							aria-checked={kind === s.kind}
							title={about}
							onClick={() => {
								onType(undefined);
								set({ kind });
							}}
							className={cn(
								'flex min-w-0 items-center justify-between gap-3 rounded-lg border px-2.5 py-2 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50',
								kind === s.kind ? 'border-ens-blue bg-ens-blue/10 dark:bg-ens-blue/20' : 'bg-background hover:bg-muted',
							)}
						>
							<span className="shrink-0 text-sm font-medium">{name}</span>
							<code className="text-right text-xs wrap-anywhere text-muted-foreground">{patternText(s.wants[kind]) || '*00*00*'}</code>
						</button>
					))}
				</div>

				{want.kind === 'run' && (
					<Option label="Where">
						<Choice
							label="Where"
							value={want.at}
							options={[
								['start', 'Start'],
								['end', 'End'],
								['both', 'Both'],
							]}
							onChange={(at) => {
								const next = { ...want, at };
								// (from one's usual length to the other's: both ends are twice the digits)
								change(want.n === usual(want) ? { ...next, n: usual(next) } : next);
							}}
							disabled={disabled}
						/>
					</Option>
				)}
				{want.kind === 'ends' && (
					<Option label="The end is">
						<Choice
							label="The end is"
							value={Number(want.mirror)}
							options={[
								[0, 'Same', '0x1234*1234'],
								[1, 'Mirrored', '0x1234*4321'],
							]}
							onChange={(mirror) => change({ ...want, mirror: !!mirror })}
							disabled={disabled}
						/>
					</Option>
				)}
				{cased && (
					<label className="flex items-center gap-2 text-sm">
						<input
							type="checkbox"
							className="size-4 accent-blue-600"
							ref={(e) => {
								if (e) e.indeterminate = cased === 'some';
							}}
							checked={cased === 'all'}
							onChange={(e) => change(withCase(want, e.target.checked))}
						/>
						Match upper and lower case
					</label>
				)}
				{'n' in want && <Slider label="At least" value={want.n} min={lengths(want)[0]} max={lengths(want)[1]} reset={usual(want)} onChange={(n) => change({ ...want, n })} />}
				{/* (the only one that can't be typed, so that nothing above explains it) */}
				{want.kind === 'bytes' && (
					<p className="text-xs leading-5 text-muted-foreground">
						Finds addresses with many <Chip>00</Chip> bytes, in any position. They save gas when the address is used in a contract call: a zero byte costs <Strong>4 gas</Strong>, any other byte costs <Strong>16 gas</Strong>.
					</p>
				)}
				<div className={cn('-mx-3 px-3', (cased || 'n' in want) && 'border-t pt-3.5')}>
					<Hook settings={s} set={set} />
				</div>
			</fieldset>
		</Panel>
	);
}
