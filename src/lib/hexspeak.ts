// Words with only hex digits, like c0ffee.

/** what a letter can be written with, the most readable first */
const LOOKS: Record<string, string> = { a: 'a4', b: 'b8', c: 'c', d: 'd', e: 'e3', f: 'f', g: '69', i: '1', l: '1', o: '0', q: '9', s: '5', t: '7', z: '2' };

/** the digits for a letter: none if nothing looks like it, itself if it's a digit */
export const looksOf = (letter: string) => (/\d/.test(letter) ? letter : (LOOKS[letter] ?? ''));

/** the letters and digits of what's typed, as many as an address has */
export const lettersOf = (text: string) => [...text.toLowerCase().replace(/[^\da-z]/g, '')].slice(0, 40);

/** in how many ways it can be written: 0 if a letter has no digit */
export const waysOf = (letters: string[]) => letters.reduce((n, c) => n * looksOf(c).length, 1);

/** all of them, the most readable first */
export const spellings = (letters: string[]): string[] => letters.reduce<string[]>((all, c) => all.flatMap((s) => [...looksOf(c)].map((digit) => s + digit)), ['']);

/** words to start from, by length */
export const WORDS = [
	['code', 'defi', 'base', 'safe', 'gold', 'doge', 'food', 'leet'],
	['based', 'delta', 'asset', 'blast', 'toast', 'solid', 'eagle'],
	['coffee', 'stable', 'castle', 'ballot', 'beetle', 'facade'],
	['classic', 'collect', 'acetate', 'seaside', 'badcode'],
	['deadbeef', 'cafebabe', 'feedface', 'codebase', 'delegate'],
	['satellite', 'associate'],
];
