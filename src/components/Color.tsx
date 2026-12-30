// A color as the pattern: the 6 digits that CSS has for it.

import { PaletteIcon } from 'lucide-react';
import { useState } from 'react';
import { Problem } from '@/components/Field';
import { Maker, Where } from '@/components/Maker';
import { Input } from '@/components/ui/input';
import { COLORS, readColor } from '@/lib/color';
import { patternOf, type Place } from '@/lib/make';
import type { Settings } from '@/lib/useSaved';
import { cn } from '@/lib/utils';

export function Color({ settings, onUse }: { settings: Settings; onUse: (pattern: string) => void }) {
	const [text, setText] = useState('#3889ff');
	/** the last one that was a color */
	const [color, setColor] = useState('3889ff');
	const [place, setPlace] = useState<Place>('start');
	const read = readColor(text);
	const type = (text: string) => {
		setText(text);
		setColor(readColor(text) ?? color);
	};
	return (
		<Maker name="Color" icon={<PaletteIcon />} about="An address with the 6 digits of a color." pattern={read && patternOf([read], place)} settings={settings} onUse={onUse}>
			<div className="flex gap-2">
				<input type="color" aria-label="Pick a color" value={`#${color}`} onChange={(e) => type(e.target.value)} className="h-8 w-14 shrink-0 cursor-pointer rounded-lg border border-input bg-background p-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-moz-color-swatch]:rounded [&::-moz-color-swatch]:border-0 [&::-webkit-color-swatch]:rounded [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0" />
				<Input aria-label="Color" className="bg-background font-mono" spellCheck={false} autoComplete="off" autoCapitalize="off" placeholder="#3889ff or tomato" value={text} aria-invalid={!read && !!text.trim()} onFocus={(e) => e.target.select()} onChange={(e) => type(e.target.value)} />
			</div>
			{!read && !!text.trim() && <Problem>That’s not a color: use 6 digits, 3, or a name that CSS has.</Problem>}
			<div className="grid grid-cols-6 gap-1.5">
				{COLORS.map((name) => (
					<button
						key={name}
						type="button"
						aria-label={name}
						aria-pressed={read === readColor(name)}
						title={`${name}: #${readColor(name)}`}
						onClick={() => type(name)}
						style={{ backgroundColor: name }}
						className={cn('h-9 rounded-lg border border-black/10 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 dark:border-white/10', read === readColor(name) && 'ring-2 ring-foreground ring-offset-2 ring-offset-popover')}
					/>
				))}
			</div>
			<Where place={place} onChange={setPlace} />
		</Maker>
	);
}
