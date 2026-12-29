// What an address can be searched for. The GPU's test (`planOf`) never misses one; where it lets others through (patterns
// longer than the 8 digits of a word, upper and lower case) those are rare, and `scoreOf` sorts them out on the CPU.

import { checksum } from './create2';
import { FLAGS, flagsText } from './hooks';
import { interleave, type Plan } from './shader';

type Pattern =
	/** zeros at the start */
	| { kind: 'zeros'; n: number }
	/** one digit, any, over and over */
	| { kind: 'run'; at: 'start' | 'end' | 'both'; n: number }
	/** the same digits, any, at the start and the end (or in reverse) */
	| { kind: 'ends'; mirror: boolean; n: number }
	/**
	 * these digits at the start and the end; `#` is 0-9, `@` is a-f, `?` is any, and a letter past f is any too but always
	 * the same. `anywhere`: `start` can be anywhere, and there's no `end`
	 */
	| { kind: 'exact'; start: string; end: string; matchCase: boolean; anywhere?: boolean }
	/** 00 bytes, anywhere */
	| { kind: 'bytes'; n: number }
	/** one of these, whichever */
	| { kind: 'any'; wants: Typed[] };

/**
 * `hook`: the address is also that of a Uniswap v4 hook with these flags, which are its last 14 bits (not in `wants`, only
 * around them). Each function has that apart, on top, so that without it nothing is different
 */
export type Want = Pattern & { hook?: number };

/** what can be typed, one at a time */
export type Typed = Exclude<Want, { kind: 'bytes' | 'any' }>;
type Exact = Extract<Want, { kind: 'exact' }>;
/** what has a length, so that there's a longer one */
export type Sized = Extract<Want, { n: number }>;

/** the lengths to pick from: up to far more than anyone can find, to see how long that takes */
export const lengths = (w: Want): [min: number, max: number] => (w.kind === 'run' ? [2, w.at === 'both' ? 14 : 20] : w.kind === 'zeros' ? [1, 24] : [1, 18]);

/** a length to start with: seconds for a GPU, a minute at most */
export function suggested(w: Want): number {
	const both = w.kind === 'run' && w.at === 'both';
	// (the flags are as much work as 3.5 digits)
	if (w.hook !== undefined) return w.kind === 'run' ? (both ? 2 : 5) : w.kind === 'bytes' ? 3 : 4;
	return w.kind === 'zeros' ? 6 : w.kind === 'run' ? (both ? 4 : 8) : w.kind === 'bytes' ? 5 : 4;
}

/** how many can be looked for at once */
export const MOST = 16;

const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);
const reverse = (s: string) => [...s].reverse().join('');
const pairs = (s: string) => s.match(/../g) ?? [];

/** 00 bytes, wherever they are */
export const zeroBytes = (address: string) => pairs(address).filter((x) => x === '00').length;
/** what they save where the address is in a transaction's data: each is 4 gas there, any other byte is 16 */
export const gasSaved = (address: string) => 12 * zeroBytes(address);

/** the pattern alone */
const plain = <T extends Want>(w: T): T => ({ ...w, hook: undefined });
/** where a hook's flags are: the last 3 digits, and 2 bits of the one before */
const HOOK_AT = 36;
const isHook = (flags: number, address: string) => (parseInt(address.slice(HOOK_AT), 16) & FLAGS) === flags;
/** whether a digit can be at this place of a hook's address */
const inHook = (flags: number, i: number, digit: string) => i < HOOK_AT || !((parseInt(digit, 16) ^ (flags >> (4 * (39 - i)))) & (i === HOOK_AT ? 3 : 15));

/** the 40 digits of an exact pattern */
const template = ({ start, end }: { start: string; end: string }) => start.padEnd(40 - end.length, '?') + end;
/** for each place that it can be at */
const templates = (w: Exact) => (w.anywhere ? range(0, 41 - w.start.length).map((i) => template({ start: '?'.repeat(i) + w.start, end: '' })) : [template(w)]);

/** the same for all that can be typed */
const placesOf = (w: Typed) => (w.kind === 'exact' ? templates(w) : [look(w).replaceAll('·', '?')]);

/** pairs of places that have to have the same digit: where each letter past f is, and is next */
function linksOf(template: string) {
	const last = new Map<string, number>();
	return [...template].flatMap((c, i) => {
		if (!/[g-z]/.test(c)) return [];
		const before = last.get(c);
		last.set(c, i);
		return before === undefined ? [] : [[before, i] as const];
	});
}

/** only the digits that are given */
const fixed = (template: string) => template.replace(/[g-z#@]/g, '?');

/** whether a digit is a letter, where `#` and `@` say which */
const isLetter = (digit: string) => digit > '9';
const sorted = (template: string, address: string) => [...template].every((c, i) => (c !== '#' && c !== '@') || isLetter(address[i]) === (c === '@'));

/** where a digit is: which of the 5 little-endian words, and how far to shift it down */
const place = (i: number) => [i >> 3, 8 * ((i >> 1) & 3) + (i % 2 ? 0 : 4)] as const;

/** how many digits from the start are the same */
function runLength(s: string) {
	let n = 1;
	while (n < s.length && s[n] === s[0]) n++;
	return n;
}

function fits(template: string, address: string, matchCase: boolean) {
	const [want, got] = matchCase ? [template, checksum(address)] : [template.toLowerCase(), address];
	return [...fixed(want)].every((c, i) => c === '?' || c === got[i]) && sorted(want, address) && linksOf(want).every(([i, j]) => address[i] === address[j]);
}

/** the chance that random digits fit all of these (and are a hook's) */
function chance(templates: string[], matchCase: boolean, hook?: number): number {
	/** places with the same number have to have the same digit */
	const same = range(0, templates[0].length);
	for (const [i, j] of templates.flatMap(linksOf)) {
		const [a, b] = [same[i], same[j]];
		same.forEach((x, k) => x === a && (same[k] = b));
	}
	let odds = 1;
	for (const id of new Set(same)) {
		const places = same.flatMap((x, i) => (x === id ? [i] : []));
		const given = places.flatMap((i) => templates.map((t) => t[i]).filter((c) => /[^?g-z]/.test(c)));
		const digits = [...'0123456789abcdef'].filter((x) => given.every((c) => (c === '#' || c === '@' ? isLetter(x) === (c === '@') : c.toLowerCase() === x)) && (hook === undefined || places.every((i) => inHook(hook, i, x))));
		odds *= digits.length / 16 ** places.length;
		if (!matchCase) continue;
		for (const i of places) {
			const cases = new Set(templates.map((t) => t[i]).filter((c) => /[a-f]/i.test(c)));
			odds *= [1, 0.5][cases.size] ?? 0;
		}
	}
	return odds;
}

/** whether all that match `b` match `a` too: `dead*` has `dead1*` in it, `xxxx*` has `0000*` */
function covers(a: Typed, b: Typed): boolean {
	const cased = a.kind === 'exact' && a.matchCase;
	if (cased && !(b.kind === 'exact' && b.matchCase)) return false;
	// (one that's anywhere: where it is doesn't matter if the other is too, and in the middle no other has it)
	const places = placesOf(b);
	const there = places[places.length >> 1];
	const odds = chance([there], cased) * (1 - 1e-9);
	return placesOf(a).some((t) => [...t].every((c, i) => c === '?' || there[i] !== '?') && chance([t, there], cased) >= odds);
}

/** how much of it an address (40 lowercase digits) has: at least `n` is a match, or 1 if exact */
export function scoreOf(w: Want, address: string): number {
	if (w.hook !== undefined && !isHook(w.hook, address)) return 0;
	switch (w.kind) {
		case 'zeros':
			return address.length - address.replace(/^0+/, '').length;
		case 'run': {
			const [start, end] = [runLength(address), runLength(reverse(address))];
			return w.at === 'start' ? start : w.at === 'end' ? end : address[0] === address[39] ? Math.min(start, end) : 0;
		}
		case 'ends': {
			if (!w.mirror) return range(1, 21).findLast((n) => address.slice(0, n) === address.slice(-n)) ?? 0;
			const n = range(0, 20).findIndex((i) => address[i] !== address[39 - i]);
			return n < 0 ? 20 : n;
		}
		case 'bytes':
			return zeroBytes(address);
		case 'exact':
			return Number(templates(w).some((t) => fits(t, address, w.matchCase)));
		case 'any':
			return Number(w.wants.some((x) => isMatch(x, address)));
	}
}

export const isMatch = (w: Want, address: string) => scoreOf(w, address) >= ('n' in w ? w.n : 1);

/** what a match has: as long as it is, and only those of several that it is */
export function found(w: Want, address: string): Want {
	if (w.hook !== undefined) return { ...found(plain(w), address), hook: w.hook };
	if (w.kind !== 'any') return 'n' in w ? { ...w, n: scoreOf(w, address) } : w;
	const wants = w.wants.filter((x) => isMatch(x, address)).map((x) => found(x, address) as Typed);
	return wants.length === 1 ? wants[0] : { kind: 'any', wants };
}

/** the chance that at least `n` of so many bytes are 0 */
function bytesOdds(n: number, among: number) {
	let sum = 0;
	let ways = 1;
	for (let k = 0; k <= among; k++) {
		if (k >= n) sum += ways * (1 / 256) ** k * (255 / 256) ** (among - k);
		ways = (ways * (among - k)) / (k + 1);
	}
	return sum;
}

/** the chance that an address is a hook's with these flags and matches: 0 if they need other digits than the pattern does */
function hookOdds(w: Want, hook: number): number {
	const flags = 1 / (FLAGS + 1);
	switch (w.kind) {
		case 'bytes': {
			// the last byte is one or not, and the one before has only 2 bits that can be anything
			const n = w.n - Number(!(hook & 0xff));
			const other = hook >> 8 ? 0 : 1 / 4;
			return flags * (other * bytesOdds(n - 1, 18) + (1 - other) * bytesOdds(n, 18));
		}
		case 'any':
			// (as good as independent, once it's a hook)
			return flags * -Math.expm1(ownOf(w.wants).reduce((sum, x) => sum + Math.log1p(-Math.min(1, hookOdds(x, hook) / flags)), 0));
		case 'exact':
			if (w.anywhere) {
				// where the flags are it's likelier, or can't be; before them it's as without
				const before = Math.max(0, HOOK_AT + 1 - w.start.length);
				const places = templates(w);
				let none = before ? Math.log1p(-anywhereOdds(w, before)) : 0;
				let most = 0;
				for (const i of range(before, places.length)) {
					const once = chance([places[i]], w.matchCase, hook);
					// (not another one if it's also a few places earlier, as in anywhereOdds)
					const again = Math.max(0, ...range(Math.max(0, i + 1 - w.start.length), i).map((j) => chance([places[i], places[j]], w.matchCase, hook)));
					none += Math.log1p(-Math.min(1, (once - again) / flags));
					most = Math.max(most, once);
				}
				return Math.max(most, flags * -Math.expm1(none));
			}
	}
	return chance(placesOf(w), w.kind === 'exact' && w.matchCase, hook);
}

/** the chance that a word is at one of so many places */
function anywhereOdds(w: Exact, places: number) {
	const n = w.start.length;
	const once = chance([w.start], w.matchCase);
	// one that's also a few places earlier (0000 in 00000) isn't another one. The likeliest distance is nearly all of those, so this is within a few percent
	const again = Math.max(0, ...range(1, n).map((i) => chance([w.start.padEnd(n + i, '?'), w.start.padStart(n + i, '?')], w.matchCase))) / once;
	return -Math.expm1(Math.log1p(-once) + (places - 1) * Math.log1p(-once * (1 - again)));
}

/** the ones that count, likeliest first: one that another has in it adds nothing */
function ownOf(wants: Typed[]) {
	const all = wants.map((x) => [x, oddsOf(x)] as const).sort((a, b) => b[1] - a[1]);
	return all.filter(([x], i) => !all.slice(0, i).some(([a]) => covers(a, x))).map(([x]) => x);
}

/** the chance that an address matches */
export function oddsOf(w: Want): number {
	if (w.hook !== undefined) return hookOdds(w, w.hook);
	switch (w.kind) {
		case 'zeros':
		case 'ends':
			return 16 ** -w.n;
		case 'run':
			return 16 ** -(w.at === 'both' ? 2 * w.n - 1 : w.n - 1);
		case 'bytes':
			return bytesOdds(w.n, 20);
		case 'exact':
			return w.anywhere ? anywhereOdds(w, 41 - w.start.length) : chance([template(w)], w.matchCase);
		case 'any':
			// (as good as independent)
			return -Math.expm1(ownOf(w.wants).reduce((sum, x) => sum + Math.log1p(-oddsOf(x)), 0));
	}
}

/** what can't be a hook's address with these flags, as it needs other digits where they are: all of it, or one of several */
export const clashOf = (w: Want): Want | undefined => (w.hook === undefined ? undefined : parts(w).find((x) => !hookOdds(x, w.hook!)));

/** which digits of a match to point out */
export function matched(w: Want, address: string): Set<number> {
	if (w.hook !== undefined) return new Set([...matched(plain(w), address), ...range(HOOK_AT, 40)]);
	switch (w.kind) {
		case 'zeros':
			return new Set(range(0, w.n));
		case 'run':
			return new Set([...(w.at === 'end' ? [] : range(0, w.n)), ...(w.at === 'start' ? [] : range(40 - w.n, 40))]);
		case 'ends':
			return new Set([...range(0, w.n), ...range(40 - w.n, 40)]);
		case 'bytes':
			return new Set(pairs(address).flatMap((x, i) => (x === '00' ? [2 * i, 2 * i + 1] : [])));
		case 'exact':
			return new Set(templates(w).filter((t) => fits(t, address, w.matchCase)).flatMap((t) => [...t].flatMap((c, i) => (c === '?' ? [] : [i]))));
		case 'any':
			return new Set(w.wants.filter((x) => isMatch(x, address)).flatMap((x) => [...matched(x, address)]));
	}
}

/** `#{40}` for 40 of them */
const shorten = (text: string) => text.replace(/([#@])\1{8,}/g, (all, c) => `${c}{${all.length}}`);

/** in words, to follow "Looking for" */
export function describe(w: Want): string {
	if (w.hook !== undefined) return `${describe(plain(w))}, as a Uniswap v4 hook (${flagsText(w.hook)})`;
	switch (w.kind) {
		case 'zeros':
			return `${w.n} leading ${w.n === 1 ? 'zero' : 'zeros'}`;
		case 'run':
			return `a digit ${w.n} times ${{ start: 'at the start', end: 'at the end', both: 'at both ends' }[w.at]}`;
		case 'ends':
			return w.n === 1 ? 'the same first and last digit' : w.mirror ? `the first ${w.n} digits mirrored at the end` : `the same first and last ${w.n} digits`;
		case 'bytes':
			return `${w.n} zero ${w.n === 1 ? 'byte' : 'bytes'}`;
		case 'exact':
			if (w.anywhere) return `${patternText(w).slice(1, -1)} anywhere`;
			if (/^#{40}$/.test(template(w))) return 'digits only (0-9)';
			if (/^@{40}$/.test(template(w))) return 'letters only (a-f)';
			return `0x${patternText(w)}`;
		case 'any':
			return w.wants.map(describe).join(', or ');
	}
}

/** the same, only how long it is */
export function short(w: Sized): string {
	switch (w.kind) {
		case 'zeros':
			return `${w.n} ${w.n === 1 ? 'zero' : 'zeros'}`;
		case 'bytes':
			return describe(plain(w));
		default:
			return w.kind === 'run' && w.at !== 'both' ? `${w.n} digits` : `${w.n} at both ends`;
	}
}

export type Chance = { want: Sized; chance: number };
/** how likely it is to find one among this many salts */
export function chanceOf(w: Want, salts: number): number {
	const odds = oddsOf(w);
	// (1 - (1 - odds) ** salts, for odds that are too small for that)
	return odds >= 1 ? 1 : -Math.expm1(salts * Math.log1p(-odds));
}
/** what to expect of this many salts, when every match has to be longer than the last: the longest that's more likely than not (or the shortest that's asked for), and the next one, with luck */
export function expected(w: Sized, salts: number): [likely: Chance, lucky?: Chance] {
	const at = (n: number): Chance => {
		const want = { ...w, n };
		return { want, chance: chanceOf(want, salts) };
	};
	const most = lengths(w)[1];
	let likely = at(w.n);
	while (likely.want.n < most) {
		const next = at(likely.want.n + 1);
		if (next.chance < 0.5) return [likely, next];
		likely = next;
	}
	return [likely];
}

/** letters past f, for digits that can be anything but have to be the same: `n` different ones */
const LETTERS = 'ghijklmnopqrstuvwxyz';
const letters = (n: number) => LETTERS.slice(-n);

/** as many zero bytes, spread out */
const sketchBytes = (n: number, among: number) =>
	range(0, 20)
		.map((i) => (i < among && (i * n) % among < n ? '00' : '··'))
		.join('');

/** what a match looks like, 40 characters: `·` is any digit. Of several, the first */
export function sketch(w: Want): string {
	if (w.hook === undefined) return look(w);
	const digits = [...(w.kind === 'bytes' ? sketchBytes(w.n - Number(!(w.hook & 0xff)), 18) : look(w))];
	// (the digit before these stays as it is: it's any of 4)
	for (const i of range(HOOK_AT + 1, 40)) {
		const [before, digit] = [digits[i], flagsText(w.hook).at(i - 40)!];
		if (before.toLowerCase() === digit) continue;
		digits.forEach((c, k) => (k === i || (c === before && /[g-z]/.test(c))) && (digits[k] = digit));
	}
	return digits.join('');
}

/** the same, of the pattern alone */
function look(w: Want): string {
	switch (w.kind) {
		case 'zeros':
			return '0'.repeat(w.n).padEnd(40, '·');
		case 'run': {
			// (not x, which looks like the one of 0x)
			const run = 'z'.repeat(w.n);
			return w.at === 'start' ? run.padEnd(40, '·') : w.at === 'end' ? run.padStart(40, '·') : run.padEnd(40 - w.n, '·') + run;
		}
		case 'ends': {
			const start = letters(w.n);
			return start.padEnd(40 - w.n, '·') + (w.mirror ? reverse(start) : start);
		}
		case 'bytes':
			return sketchBytes(w.n, 20);
		case 'exact': {
			// (anywhere: in the middle, but not across it, which is where it wraps when it's narrow)
			const n = w.start.length;
			const t = w.anywhere ? template({ start: w.start.padStart(n > 20 ? (40 + n) >> 1 : 20, '?'), end: '' }) : template(w);
			return (w.matchCase ? t : t.toLowerCase()).replaceAll('?', '·');
		}
		case 'any':
			return look(w.wants[0]);
	}
}

/** a pattern as you'd type it (nothing for zero bytes, which can be anywhere, nor of a hook) */
export function patternText(w: Want): string {
	if (w.kind === 'bytes') return '';
	if (w.kind === 'any') return w.wants.map(patternText).join(', ');
	if (w.kind === 'exact' && w.anywhere) return `*${shorten(w.matchCase ? w.start : w.start.toLowerCase())}*`;
	return shorten(look(w).replace(/·{4,}/, '*').replaceAll('·', '?'));
}

const parts = (w: Want) => (w.kind === 'any' ? w.wants : [w]);
const hasLetters = (w: Want): w is Exact => w.kind === 'exact' && /[a-f]/i.test(w.start + w.end);
/** in how many of those with letters upper and lower case matter: all, some or none; or there are no letters */
export function caseOf(w: Want): 'all' | 'some' | 'none' | undefined {
	const cased = parts(w).filter(hasLetters);
	const n = cased.filter((x) => x.matchCase).length;
	return !cased.length ? undefined : n === cased.length ? 'all' : n ? 'some' : 'none';
}
/** if they do, although the text doesn't say so by having both */
export const hasFlag = (w: Want) => parts(w).some((x) => hasLetters(x) && x.matchCase && !isMixed(x.start + x.end));
export function withCase<T extends Want>(w: T, matchCase: boolean): T {
	if (w.kind === 'any') return { ...w, wants: w.wants.map((x) => withCase(x, matchCase)) };
	return hasLetters(w) ? { ...w, matchCase } : w;
}
const isMixed = (digits: string) => /[a-f]/.test(digits) && /[A-F]/.test(digits);

/** the patterns that are typed: one, or a few with commas between them, for any of those. The error is '' as long as there's nothing to look for yet */
export function parsePattern(text: string): { want: Want } | { error: string } {
	const texts = text.split(',').filter((x) => x.trim());
	if (texts.length < 2) return parseOne(texts[0] ?? '');
	if (texts.length > MOST) return { error: `${MOST} patterns at most: these are ${texts.length}` };
	const wants: Typed[] = [];
	for (const x of texts) {
		const parsed = parseOne(x);
		if ('error' in parsed) return { error: parsed.error && `${x.trim()}: ${parsed.error}` };
		wants.push(parsed.want);
	}
	return { want: { kind: 'any', wants } };
}

/** (a letter past f that's there once is any digit) */
const EVERY = 'That matches every address: repeat a letter, like zz';

/**
 * a pattern that's typed: `*` is the rest (so is `…` or `...`, as in a shortened address), `?` any digit, `#` 0-9,
 * `@` a-f, hex is itself, and a letter past f any digit but always the same; `{8}` after one of them is 8 of it. With a
 * `*` on both sides it's anywhere. One of the other kinds if it is one (those can get longer), else exact
 */
function parseOne(text: string): { want: Typed } | { error: string } {
	const parts = text
		.replace(/\s/g, '')
		.replace(/^0x/i, '')
		.replace(/[g-z]/gi, (c) => c.toLowerCase())
		.replace(/([\da-z?#@])\{(\d\d?)\}/gi, (_, c, n) => c.repeat(n))
		.split(/…|\.{2,}|\*+/);
	const anywhere = parts.length === 3 && !parts[0] && !parts[2];
	if (parts.length > 2 && !anywhere) return { error: 'There can only be one *, or one on both sides: *c0ffee*' };
	const [start, end = ''] = anywhere ? [parts[1]] : parts;
	const digits = start + end;
	const odd = /[^\da-z?#@]/i.exec(digits);
	if (odd && '{}'.includes(odd[0])) return { error: 'To repeat something, put how many after it: #{40}' };
	if (odd) return { error: `${odd[0]} isn't a digit, a letter, #, @ or ?` };
	if (digits.length > 40) return { error: `An address has 40 digits: this is ${digits.length}` };
	if (!digits.replaceAll('?', '')) return { error: '' };
	const sized = (want: Typed & { n: number }) => (want.n > lengths(want)[1] ? { error: `That's too long to ever find: ${lengths(want)[1]} at most` } : { want });
	if (!anywhere && !end && /^0+$/.test(start)) return sized({ kind: 'zeros', n: start.length });
	if (!anywhere && /^[g-z]+$/.test(digits)) {
		if (digits.length === 1) return { error: EVERY };
		if (new Set(digits).size === 1 && !(start.length === 1 && end) && (!start || !end || start === end)) return sized({ kind: 'run', at: !end ? 'start' : !start ? 'end' : 'both', n: (start || end).length });
		if (new Set(start).size === start.length) {
			if (start === end) return sized({ kind: 'ends', mirror: false, n: start.length });
			if (start === reverse(end)) return sized({ kind: 'ends', mirror: true, n: start.length });
		}
	}
	const want: Typed = { kind: 'exact', start, end, matchCase: isMixed(digits), ...(anywhere && { anywhere }) };
	return oddsOf(want) === 1 ? { error: EVERY } : { want };
}

const swap32 = (x: number) => (((x & 0xff) << 24) | ((x & 0xff00) << 8) | ((x >>> 8) & 0xff00) | (x >>> 24)) >>> 0;
/** the first and last `n` digits of a word */
const top = (n: number) => (n >= 8 ? 0xffffffff : (~0 << (32 - 4 * n)) >>> 0);
const bottom = (n: number) => (n >= 8 ? 0xffffffff : 16 ** n - 1);
/** a WGSL constant */
const hex = (x: number) => `0x${(x >>> 0).toString(16)}u`;

/** the GPU's test. Address words w0-w4 are little-endian, e1-o3 the interleaved lanes they're from */
export function planOf(w: Want): Plan {
	if (w.hook !== undefined) {
		const { key, words, test, q, strict } = planOf(plain(w));
		const [mask, flags] = [FLAGS, w.hook].map((x) => interleave(0, swap32(x)).map(hex));
		return { key: `${key} hook ${w.hook}`, words: [...new Set([...words, 'e3', 'o3'])], test: `(${test}) && (((e3 ^ ${flags[0]}) & ${mask[0]}) | ((o3 ^ ${flags[1]}) & ${mask[1]})) == 0u`, q, strict };
	}
	switch (w.kind) {
		case 'zeros':
			// the fast one: half a lane, as it is
			return { key: 'zeros', words: ['e1', 'o1'], test: '((e1 & q0) | (o1 & q1)) == 0u', q: interleave(0, swap32(top(w.n))), strict: w.n <= 8 };
		case 'run': {
			const n = Math.min(w.n, 8) - 1;
			const start = '((bswap(w0) ^ (bswap(w0) << 4u)) & q0)';
			const end = '((bswap(w4) ^ (bswap(w4) >> 4u)) & q1)';
			const [words, test] = {
				start: [['w0'], `${start} == 0u`] as const,
				end: [['w4'], `${end} == 0u`] as const,
				both: [['w0', 'w4'], `(${start} | ${end} | (((w0 >> 4u) ^ (w4 >> 24u)) & 15u)) == 0u`] as const,
			}[w.at];
			return { key: `run-${w.at}`, words: [...words], test, q: [n ? top(n) : 0, bottom(n)], strict: w.n <= 8 };
		}
		case 'ends':
			if (w.mirror) return { key: 'mirror', words: ['w0', 'w4'], test: '((bswap(w0) ^ nibswap(w4)) & q0) == 0u', q: [top(w.n)], strict: w.n <= 8 };
			if (w.n <= 8) return { key: 'ends', words: ['w0', 'w4'], test: '(((bswap(w0) >> q0) ^ bswap(w4)) & q1) == 0u', q: [32 - 4 * w.n, bottom(w.n)], strict: true };
			// the first 8, and those that they're the same as
			if (w.n === 16) return { key: 'ends-16', words: ['w0', 'w3'], test: '(w0 ^ w3) == 0u', q: [], strict: false };
			{
				const at = 40 - w.n;
				const [a, b] = [at >> 3, (at >> 3) + 1].map((k) => `w${k}`);
				return { key: `ends-${a}`, words: ['w0', a, b], test: `(bswap(w0) ^ ((bswap(${a}) << q0) | (bswap(${b}) >> q1))) == 0u`, q: [4 * (at % 8), 32 - 4 * (at % 8)], strict: false };
			}
		case 'bytes':
			return {
				key: 'bytes',
				words: ['e1', 'o1', 'e2', 'o2', 'e3', 'o3'],
				test: '(nonzero((e1 | o1) >> 16u) + nonzero(e2 | o2) + nonzero(e3 | o3)) <= q0',
				q: [20 - w.n],
				strict: true,
			};
		case 'exact': {
			if (w.anywhere) return anywherePlan(w);
			// 8 digits of padding, so that digits pair up into lanes 1-3
			const t = `${'?'.repeat(8)}${fixed(template(w).toLowerCase())}`;
			const halves = (digit: (c: string, i: number) => string) =>
				[0, 16, 32].flatMap((i) => {
					const [lo, hi] = [i, i + 8].map((j) => swap32(parseInt([...t.slice(j, j + 8)].map((c, k) => digit(c, j + k)).join(''), 16)));
					return interleave(lo, hi);
				});
			const mask = halves((c) => (c === '?' ? '0' : 'f'));
			const value = halves((c) => (c === '?' ? '0' : c));
			const used = range(0, 6).filter((i) => mask[i] || i === 1);
			const words = used.map((i) => ['e1', 'o1', 'e2', 'o2', 'e3', 'o3'][i]);
			const tests = used.map((i, k) => `((${words[k]} ^ q${i + 6}) & q${i})`);
			// a digit is a letter if its 8 and its 4 or 2 are set: in a lane's halves that's a bit of o, and those of e and o beside it
			const kinds = `${'?'.repeat(8)}${template(w)}`;
			const letter = halves((_, i) => ('#@'.includes(kinds[i]) ? '8' : '0'));
			const wanted = halves((_, i) => (kinds[i] === '@' ? '8' : '0'));
			for (const lane of [1, 2, 3]) {
				const i = 2 * lane - 1;
				if (!letter[i]) continue;
				words.push(`e${lane}`, `o${lane}`);
				tests.push(`(((o${lane} & (e${lane} | (o${lane} << 1u))) ^ ${hex(wanted[i])}) & ${hex(letter[i])})`);
			}
			for (const link of linksOf(template(w).toLowerCase())) {
				const [[a, x], [b, y]] = link.map(place);
				words.push(`w${a}`, `w${b}`);
				tests.push(`(((w${a} >> ${x}u) ^ (w${b} >> ${y}u)) & 15u)`);
			}
			const test = `(${tests.join(' | ')}) == 0u`;
			return { key: `exact ${test}`, words: [...new Set(words)], test, q: [...mask, ...value], strict: !w.matchCase };
		}
		case 'any': {
			// (their constants go into the code: there are too many for q)
			const plans = w.wants.map(planOf);
			const test = plans.map((p) => `(${p.test.replace(/\bq(\d+)\b/g, (_, i) => hex(p.q[i]))})`).join(' | ');
			return { key: `any ${test}`, words: [...new Set(plans.flatMap((p) => p.words))], test, q: [], strict: plans.every((p) => p.strict) };
		}
	}
}

/** what a word that can be anywhere needs: which digit it has at `i`, or whether that's a letter, or that it's the same as at `j` */
type Need = { i: number; digit: number } | { i: number; letter: boolean } | { i: number; j: number };
function needsOf(word: string): Need[] {
	const single = [...word].flatMap((c, i): Need[] => (c === '#' || c === '@' ? [{ i, letter: c === '@' }] : /[\da-f]/.test(c) ? [{ i, digit: parseInt(c, 16) }] : []));
	return [...single, ...linksOf(word).map(([i, j]) => ({ i, j }))];
}

/** all the places at once: shifted by `i` digits, a word has what's `i` places after each. What differs from what's needed is or'ed together, and it's where nothing does */
function anywherePlan(w: Exact): Plan {
	const found = (needs: Need[]) => {
		const tests = range(0, 3).flatMap((k) => {
			const places = range(16 * k, Math.min(16 * k + 16, 41 - w.start.length)).reduce((all, i) => all | (1 << (2 * (i % 16))), 0);
			if (!places) return [];
			const after = (name: string, i: number) => {
				const [word, shift] = [k + (i >> 4), 2 * (i % 16)];
				if (!shift) return `${name}${word}`;
				return word > 1 ? `(${name}2 >> ${shift}u)` : `((${name}${word} >> ${shift}u) | (${name}${word + 1} << ${32 - shift}u))`;
			};
			const differs = needs.flatMap((x) => {
				if ('j' in x) return ['a', 'b'].map((name) => `(${after(name, x.i)} ^ ${after(name, x.j)})`);
				if ('letter' in x) return [`(${after('c', x.i)} ^ ${hex(x.letter ? 0xaaaaaaaa : 0)})`];
				return interleave(x.digit, 0).map((bits, i) => `(${after('ab'[i], x.i)} ^ ${hex(bits * 0x55555555)})`);
			});
			return [`(clear(${differs.join(' | ')}) & ${hex(places)})`];
		});
		return `(${tests.join(' | ')}) != 0u`;
	};
	const needs = needsOf(w.start.toLowerCase());
	// the first 4 digits (or as much of something else), then all of it: few salts get that far, and a GPU's threads do it together
	let first = 0;
	for (let bits = 0; first < needs.length && bits < 16; first++) {
		const x = needs[first];
		bits += 'letter' in x ? -Math.log2(x.letter ? 6 / 16 : 10 / 16) : 4;
	}
	const test = [...(first < needs.length ? [found(needs.slice(0, first))] : []), found(needs)].join(' && ');
	return { key: `anywhere ${test}`, words: [...new Set(test.match(/\b[abc][012]\b/g))], test, q: [], strict: !w.matchCase };
}

/** the same, 8 places at a time, which rarely takes more than two digits of the word */
function anywhereTest(w: Exact): (digest: Uint32Array) => boolean {
	const needs = needsOf(w.start.toLowerCase()).map((x) => ({ i: x.i, j: 'j' in x ? x.j : -1, sort: 'letter' in x, value: 'digit' in x ? x.digit * 0x11111111 : 'letter' in x && x.letter ? 0x88888888 : 0 }));
	const places = range(0, 5).map((k) => range(8 * k, Math.min(8 * k + 8, 41 - w.start.length)).reduce((all, i) => all | (1 << (28 - 4 * (i % 8))), 0));
	const words = new Uint32Array(10);
	const after = (k: number, i: number) => {
		const shift = 4 * (i & 7);
		k += i >> 3;
		return shift ? (words[k] << shift) | (words[k + 1] >>> (32 - shift)) : words[k];
	};
	return (d) => {
		for (let k = 0; k < 5; k++) words[k] = swap32(d[k + 3]);
		for (let k = 0; k < 5; k++) {
			let left = places[k];
			for (let n = 0; left && n < needs.length; n++) {
				const { i, j, sort, value } = needs[n];
				let x = after(k, i);
				if (j >= 0) x ^= after(k, j);
				else x = (sort ? x & ((x << 1) | (x << 2)) & 0x88888888 : x) ^ value;
				x |= x >>> 1;
				left &= ~(x | (x >>> 2));
			}
			if (left) return true;
		}
		return false;
	};
}

/** the CPU's test, of a digest as 8 little-endian words: one word where that's enough, as it is where it can be */
export function testOf(w: Want): (digest: Uint32Array) => boolean {
	if (w.hook !== undefined) {
		const is = testOf(plain(w));
		const [mask, flags] = [FLAGS, w.hook].map(swap32);
		return (d) => ((d[7] ^ flags) & mask) === 0 && is(d);
	}
	switch (w.kind) {
		case 'zeros': {
			const mask = swap32(top(w.n));
			return (d) => (d[3] & mask) === 0;
		}
		case 'run': {
			const n = Math.min(w.n, 8) - 1;
			const [first, last] = [n ? top(n) : 0, bottom(n)];
			const start = (x: number) => ((x ^ (x << 4)) & first) === 0;
			const end = (x: number) => ((x ^ (x >>> 4)) & last) === 0;
			if (w.at === 'start') return (d) => start(swap32(d[3]));
			if (w.at === 'end') return (d) => end(swap32(d[7]));
			return (d) => (((d[3] >>> 4) ^ (d[7] >>> 24)) & 15) === 0 && start(swap32(d[3])) && end(swap32(d[7]));
		}
		case 'ends': {
			const n = Math.min(w.n, 8);
			const [mask, shift] = [top(n), 32 - 4 * n];
			// (in reverse: the last word as it is, each byte's digits swapped)
			if (w.mirror) return (d) => ((swap32(d[3]) ^ (((d[7] & 0x0f0f0f0f) << 4) | ((d[7] >>> 4) & 0x0f0f0f0f))) & mask) === 0;
			if (w.n <= 8) return (d) => ((swap32(d[3]) ^ (swap32(d[7]) << shift)) & mask) === 0;
			if (w.n === 16) return (d) => d[3] === d[6];
			const at = 40 - w.n;
			const [k, left, right] = [3 + (at >> 3), 4 * (at % 8), 32 - 4 * (at % 8)];
			return (d) => (swap32(d[3]) ^ ((swap32(d[k]) << left) | (swap32(d[k + 1]) >>> right))) === 0;
		}
		case 'bytes':
			return (d) => {
				let zeros = 0;
				for (let i = 3; i < 8; i++) {
					const x = d[i];
					zeros += Number(!(x & 0xff)) + Number(!(x & 0xff00)) + Number(!(x & 0xff0000)) + Number(!(x >>> 24));
				}
				return zeros >= w.n;
			};
		case 'exact': {
			if (w.anywhere) return anywhereTest(w);
			const links = linksOf(template(w).toLowerCase()).map(([i, j]) => [...place(i), ...place(j)]);
			const t = fixed(template(w).toLowerCase());
			const checks = range(0, 5).flatMap((i) => {
				const word = [...t.slice(8 * i, 8 * i + 8)];
				const mask = swap32(parseInt(word.map((c) => (c === '?' ? '0' : 'f')).join(''), 16));
				return mask ? [[i + 3, mask, swap32(parseInt(word.map((c) => (c === '?' ? '0' : c)).join(''), 16))] as const] : [];
			});
			const kinds = range(0, 5).flatMap((i) => {
				const word = [...template(w).slice(8 * i, 8 * i + 8)];
				const [mask, letters] = ['#@', '@'].map((which) => swap32(parseInt(word.map((c) => (which.includes(c) ? '8' : '0')).join(''), 16)));
				return mask ? [[i + 3, mask, letters] as const] : [];
			});
			return (d) => {
				for (const [i, mask, value] of checks) if ((d[i] ^ value) & mask) return false;
				// (a letter: its 8 and its 4 or 2 are set)
				for (const [i, mask, letters] of kinds) if (((d[i] & ((d[i] << 1) | (d[i] << 2))) ^ letters) & mask) return false;
				for (const [a, x, b, y] of links) if (((d[a + 3] >>> x) ^ (d[b + 3] >>> y)) & 15) return false;
				return true;
			};
		}
		case 'any': {
			const tests = w.wants.map(testOf);
			return (d) => tests.some((is) => is(d));
		}
	}
}
