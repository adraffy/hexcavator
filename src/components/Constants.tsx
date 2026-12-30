// The digits of a constant or a sequence, as the pattern.

import { PiIcon } from 'lucide-react';
import { useState } from 'react';
import { Choice, Option, Slider } from '@/components/Choice';
import { Maker, Where } from '@/components/Maker';
import { type Constant, digitsOf, MATH, mostOf, PHYSICS, SEQUENCES, written } from '@/lib/constants';
import { patternOf, type Place } from '@/lib/make';
import type { Settings } from '@/lib/useSaved';
import { cn } from '@/lib/utils';

const USUAL = 6;
/** (with digits that are as high as the letters) */
const FONT = { fontFamily: "'STIX Two Text', 'Cambria Math', 'Times New Roman', serif" };

function Symbol({ children }: { children: string }) {
	const [, base, mark, small] = /^(.+)([_^])(.+)$/.exec(children) ?? [];
	if (!base) return children;
	return (
		<span>
			{base}
			{mark === '_' ? <sub>{small}</sub> : <sup>{small}</sup>}
		</span>
	);
}

export function Constants({ settings, onUse }: { settings: Settings; onUse: (pattern: string) => void }) {
	const [constant, setConstant] = useState(MATH[0]);
	const [inHex, setInHex] = useState(false);
	const [count, setCount] = useState(USUAL);
	const [place, setPlace] = useState<Place>('start');

	const physics = PHYSICS.includes(constant);
	const hex = inHex && !physics;
	/** (some have fewer than were asked for: the number stays, for the next one) */
	const most = mostOf(constant);
	const n = Math.min(count, most);
	const used = written(constant, n, hex);

	const group = (name: string, list: Constant[]) => (
		<div role="group" aria-label={name} className="grid gap-1.5">
			<span className="text-xs text-muted-foreground">{name}</span>
			<div className="grid grid-cols-5 gap-1.5">
				{list.map((x) => (
					<button
						key={x.symbol}
						type="button"
						aria-pressed={x === constant}
						aria-label={x.name}
						title={x.name}
						onClick={() => setConstant(x)}
						style={FONT}
						className={cn(
							'flex h-9 items-center justify-center rounded-lg border text-base transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:text-lg',
							x === constant ? 'border-ens-blue bg-ens-blue/10 dark:bg-ens-blue/20' : 'bg-background hover:bg-muted',
						)}
					>
						<Symbol>{x.symbol}</Symbol>
					</button>
				))}
			</div>
		</div>
	);
	return (
		<Maker name="Constants" icon={<PiIcon />} about="An address with the first digits of a constant or a sequence." pattern={patternOf([digitsOf(constant, n, hex)], place)} settings={settings} onUse={onUse}>
			{group('Math', MATH)}
			{group('Physics', PHYSICS)}
			{group('Sequences', SEQUENCES)}
			<div className="grid gap-0.5 border-t pt-3.5 -mx-4 px-4">
				<span className="text-xs text-muted-foreground">{constant.name}</span>
				<code className="text-sm text-muted-foreground">
					<span className="font-bold text-amber-700 dark:text-amber-400">{used}</span>
					{written(constant, physics ? most : constant.terms ? 18 : 24, hex).slice(used.length)}
					{!physics && '…'}
					{constant.power && (
						<>
							{' '}
							× 10<sup>{String(constant.power).replace('-', '−')}</sup>
						</>
					)}
				</code>
			</div>
			<Option label="Written in">
				<Choice
					label="Written in"
					value={Number(hex)}
					options={[
						[0, 'Decimal'],
						[1, 'Hex', physics ? 'It depends on the units, so in hex it’s nothing special' : undefined],
					]}
					onChange={(hex) => setInHex(!!hex)}
					disabled={physics}
				/>
			</Option>
			<Slider label="Digits" value={n} min={3} max={most} reset={Math.min(USUAL, most)} onChange={setCount} />
			<Where place={place} onChange={setPlace} />
		</Maker>
	);
}
