// Words written with hex digits: type one, try other digits for its letters, or start from a suggestion.

import { LanguagesIcon } from 'lucide-react';
import { useState } from 'react';
import { Problem } from '@/components/Field';
import { Maker, Where } from '@/components/Maker';
import { Input } from '@/components/ui/input';
import { formatTime } from '@/lib/format';
import { lettersOf, looksOf, spellings, waysOf, WORDS } from '@/lib/hexspeak';
import { costOf, patternOf, type Place } from '@/lib/make';
import { MOST } from '@/lib/patterns';
import type { Settings } from '@/lib/useSaved';
import { cn } from '@/lib/utils';

export function Hexspeak({ settings, typed, onUse }: { settings: Settings; /** what's in the box */ typed: string; onUse: (pattern: string) => void }) {
	const [word, setWord] = useState('coffee');
	/** the digits that were picked, by letter; the others have their first */
	const [picks, setPicks] = useState<(string | undefined)[]>([]);
	/** any spelling will do */
	const [any, setAny] = useState(false);
	const [place, setPlace] = useState<Place>('start');

	const letters = lettersOf(word);
	const ways = waysOf(letters);
	const digits = letters.map((c, i) => picks[i] ?? looksOf(c)[0]);
	const every = any && ways > 1 && ways <= MOST;
	const odd = [...new Set(letters.filter((c) => !looksOf(c)))];
	const pattern = letters.length && ways ? patternOf(every ? spellings(letters) : [digits.join('')], place) : undefined;

	const type = (text: string) => {
		// (what's picked stays with letters that are still there)
		const next = lettersOf(text);
		setPicks(next.map((c, i) => (c === letters[i] ? picks[i] : undefined)));
		setWord(text);
	};
	/** a word in the box that isn't one from here: that's the one to write */
	const onOpen = () => {
		const [, before, text, after] = /^(\*?)([\da-z]+)(\*?)$/i.exec(typed) ?? [];
		if (!text || typed === pattern || !/[g-z]/i.test(text) || new Set(text).size < 2 || !waysOf(lettersOf(text))) return;
		type(text);
		setPlace(!before ? 'start' : after ? 'anywhere' : 'end');
	};

	return (
		<Maker name="Hexspeak" icon={<LanguagesIcon />} about="Words with only hex digits: letters past f become digits that look like them." pattern={pattern} settings={settings} onOpen={onOpen} onUse={onUse}>
			<Input aria-label="Word" className="bg-background" spellCheck={false} autoComplete="off" autoCapitalize="off" placeholder="Type a word" value={word} aria-invalid={odd.length > 0} onFocus={(e) => e.target.select()} onChange={(e) => type(e.target.value)} />
			{letters.length > 0 && (
				<div className="flex flex-wrap gap-x-1 gap-y-3">
					{letters.map((c, i) => {
						const looks = [...looksOf(c)];
						return (
							<div key={i} role="radiogroup" aria-label={c} className="grid w-8 content-start justify-items-center gap-1">
								<span className="text-xs text-muted-foreground">{c}</span>
								{looks.length ? (
									looks.map((digit) => (
										<button
											key={digit}
											type="button"
											role="radio"
											aria-checked={every || digits[i] === digit}
											disabled={looks.length === 1}
											onClick={() => {
												setAny(false);
												setPicks(letters.map((_, k) => (k === i ? digit : picks[k])));
											}}
											className={cn(
												'h-8 w-full rounded-md border font-mono text-base transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
												looks.length === 1 ? 'border-transparent font-medium' : every || digits[i] === digit ? 'border-ens-blue bg-ens-blue text-white' : 'bg-background text-muted-foreground hover:bg-muted',
											)}
										>
											{digit}
										</button>
									))
								) : (
									<span className="flex h-8 w-full items-center justify-center rounded-md border border-dashed border-red-300 font-mono text-red-700 dark:border-red-800 dark:text-red-400">–</span>
								)}
							</div>
						);
					})}
				</div>
			)}
			{odd.length > 0 && <Problem>No digit looks like {odd.length > 1 ? `${odd.slice(0, -1).join(', ')} or ${odd.at(-1)}` : odd[0]}.</Problem>}
			<Where place={place} onChange={setPlace} />
			{ways > 1 && ways <= MOST && (
				<label className="flex items-center gap-2">
					<input type="checkbox" className="size-4 accent-blue-600" checked={any} onChange={(e) => setAny(e.target.checked)} />
					Any of its {ways} spellings
				</label>
			)}
			<div className="-mx-4 grid gap-2.5 border-t px-4 pt-3.5">
				{WORDS.map((words) => {
					const seconds = costOf(patternOf([spellings(lettersOf(words[0]))[0]], place), settings)?.seconds;
					return (
						<div key={words[0]} className="grid grid-cols-[5.5rem_1fr] items-baseline gap-2">
							<span className="text-xs leading-5 text-muted-foreground">
								{words[0].length} digits
								{seconds !== undefined && seconds < Infinity && <span className="block text-[0.6875rem] leading-4">{formatTime(seconds)}</span>}
							</span>
							<div className="flex flex-wrap gap-1.5">
								{words.map((x) => (
									<button
										key={x}
										type="button"
										title={x}
										onClick={() => {
											setWord(x);
											setPicks([]);
											setAny(false);
										}}
										className={cn('rounded-md border px-1.5 py-0.5 font-mono text-xs transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50', x === word ? 'border-ens-blue bg-ens-blue/10 dark:bg-ens-blue/20' : 'bg-background hover:bg-muted')}
									>
										{spellings(lettersOf(x))[0]}
									</button>
								))}
							</div>
						</div>
					);
				})}
			</div>
		</Maker>
	);
}
