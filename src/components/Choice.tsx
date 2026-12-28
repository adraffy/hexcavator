// Settings: a segmented control (one of a few options), a slider, and a label beside either.

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function Choice<T extends string | number>({
	label,
	value,
	options,
	onChange,
	disabled,
	look = 'normal',
	className,
}: {
	label: string;
	value: T | undefined;
	/** `color`: classes for when it's the one, instead of blue */
	options: readonly (readonly [value: T, text: ReactNode, title?: string, color?: string])[];
	onChange: (value: T) => void;
	disabled?: boolean;
	/** `large`: for icons, as wide as `--tool`; `small`: as high as a small button; `field`: without a border, for in one that's as high as a large field */
	look?: 'small' | 'normal' | 'large' | 'field';
	className?: string;
}) {
	return (
		<div role="radiogroup" aria-label={label} className={cn('inline-flex', look !== 'field' && 'border border-input bg-background', look === 'small' ? 'rounded-md p-px' : 'rounded-lg p-0.5', look !== 'small' && look !== 'field' && 'flex-wrap', className)}>
			{options.map(([v, text, title, color]) => (
				<button
					key={v}
					type="button"
					role="radio"
					aria-checked={v === value}
					title={title}
					disabled={disabled}
					onClick={() => onChange(v)}
					className={cn(
						'inline-flex items-center justify-center gap-1 font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50',
						look === 'small' ? 'h-6 rounded-[5px] px-1.5 text-xs' : 'rounded-md text-[0.8rem]',
						look === 'normal' && 'h-6.5 px-2 [&_svg]:size-3.5',
						look === 'field' && 'h-8.5 px-2 text-sm sm:px-2.5 [&_svg]:size-5',
						look === 'large' && 'relative h-9 w-(--tool,2.25rem) pointer-coarse:h-10 @min-[36rem]:h-10 [&_svg]:size-5 @min-[36rem]:[&_svg]:size-5.5',
						v === value ? (color ?? 'bg-ens-blue text-white') : 'text-muted-foreground hover:bg-muted hover:text-foreground',
					)}
				>
					{text}
				</button>
			))}
		</div>
	);
}

/** a setting, beside its label (lined up with the sliders) */
export function Option({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div className="grid grid-cols-[5.5rem_1fr] items-center gap-2 text-sm">
			<span className="text-muted-foreground">{label}</span>
			<div className="flex flex-wrap items-center gap-2">{children}</div>
		</div>
	);
}

/** a labeled range, its value on the right; double click: back to `reset`, which has a tick */
export function Slider({
	label,
	value,
	min,
	max,
	step = 1,
	reset,
	format = String,
	onChange,
}: {
	label: string;
	value: number;
	min: number;
	max: number;
	step?: number;
	reset?: number;
	format?: (v: number) => string;
	onChange: (v: number) => void;
}) {
	return (
		<label className="grid grid-cols-[5.5rem_1fr_2.75rem] items-center gap-2 text-sm">
			<span className="text-muted-foreground">{label}</span>
			<span className="relative flex">
				<input
					type="range"
					min={min}
					max={max}
					step={step}
					value={value}
					onChange={(e) => onChange(Number(e.target.value))}
					onDoubleClick={() => reset !== undefined && onChange(reset)}
					title={reset !== undefined ? `Double click for ${format(reset)}` : undefined}
					className="w-full accent-blue-600 dark:accent-ens-blue"
				/>
				{/* (the middle of the thumb, 1rem wide, goes from half of that to as much before the end) */}
				{reset !== undefined && <span aria-hidden="true" className="pointer-events-none absolute top-full h-1.5 w-0.5 -translate-x-1/2 rounded-full bg-muted-foreground" style={{ left: `calc(0.5rem + (100% - 1rem) * ${(reset - min) / (max - min)})` }} />}
			</span>
			<span className="text-right font-mono text-xs tabular-nums">{format(value)}</span>
		</label>
	);
}
