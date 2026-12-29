// Patterns made from digits, for the dialogs.

import { clashOf, oddsOf, parsePattern } from './patterns';
import { type Settings, speedKey } from './useSaved';

/** where the digits go */
export type Place = 'start' | 'end' | 'anywhere';
/** as it's typed: any of these digits */
export const patternOf = (digits: string[], place: Place) => digits.map((x) => (place === 'start' ? `${x}*` : place === 'end' ? `*${x}` : `*${x}*`)).join(', ');

/** how many salts it takes to find a typed pattern, on average (with the hook's flags, if there are any), and how long that is if the speed is known */
export function costOf(text: string, s: Settings) {
	const parsed = parsePattern(text);
	if ('error' in parsed) return;
	const want = { ...parsed.want, hook: s.hook ? s.flags : undefined };
	const speed = s.speeds[speedKey(s)];
	const salts = clashOf(want) ? Infinity : 1 / oddsOf(want);
	return { salts, seconds: speed ? salts / speed : undefined };
}
