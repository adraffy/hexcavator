// Text as the pattern: the digits of its bytes, so it's there for whoever reads the address as text.

import { TypeIcon } from 'lucide-react';
import { useState } from 'react';
import { Problem } from '@/components/Field';
import { Maker, Suggestions, Where } from '@/components/Maker';
import { Input } from '@/components/ui/input';
import { patternOf, type Place } from '@/lib/make';
import { BYTES, bytesOf, TEXTS } from '@/lib/text';
import type { Settings } from '@/lib/useSaved';

const digitsOf = (text: string) =>
	bytesOf(text)
		.map(([, digits]) => digits)
		.join('');

export function Text({ settings, onUse }: { settings: Settings; onUse: (pattern: string) => void }) {
	const [text, setText] = useState('gm');
	const [place, setPlace] = useState<Place>('start');
	const digits = digitsOf(text);
	const long = digits.length > 2 * BYTES;
	return (
		<Maker name="Text" icon={<TypeIcon />} about="An address with the bytes of a text or emoji: 2 digits a letter, 8 for most emoji." pattern={digits && !long ? patternOf([digits], place) : undefined} settings={settings} onUse={onUse}>
			<Input aria-label="Text" className="bg-background" spellCheck={false} autoComplete="off" autoCapitalize="off" placeholder="Type a text or emoji" value={text} aria-invalid={long} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} />
			{long ? (
				<Problem>
					An address has {BYTES} bytes: this is {digits.length / 2}.
				</Problem>
			) : (
				digits && (
					<div className="flex flex-wrap gap-x-3 gap-y-3">
						{bytesOf(text).map(([letter, digits], i) => (
							<div key={i} className="grid min-w-5 justify-items-center gap-1">
								<span className="text-base leading-6">{letter === ' ' ? '␣' : letter}</span>
								<code className="font-medium">{digits}</code>
							</div>
						))}
					</div>
				)
			)}
			{/* (anywhere it would be between two bytes half of the time, where nobody can read it) */}
			<Where ends place={place} onChange={setPlace} />
			<Suggestions settings={settings} place={place} rows={TEXTS.map((texts) => texts.map((x) => ({ name: `0x${digitsOf(x)}`, text: x, digits: digitsOf(x), on: x === text, onPick: () => setText(x) })))} />
		</Maker>
	);
}
