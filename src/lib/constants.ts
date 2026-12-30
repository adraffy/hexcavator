// The digits of π and others, and of sequences, in decimal or hex.

export type Constant = {
	/** `_` is before what's below the line, `^` before what's above it */
	symbol: string;
	name: string;
	value: string;
	/** of a sequence, instead of the value */
	terms?: number[];
	/** the power of ten that goes with it */
	power?: number;
};

/** from OEIS (50 decimals are 41 hex digits, more than an address has) */
export const MATH: Constant[] = [
	{ symbol: 'π', name: 'Pi', value: '3.14159265358979323846264338327950288419716939937510' },
	{ symbol: 'τ', name: 'Tau: 2π', value: '6.28318530717958647692528676655900576839433879875021' },
	{ symbol: 'e', name: 'Euler’s number', value: '2.71828182845904523536028747135266249775724709369995' },
	{ symbol: 'φ', name: 'The golden ratio', value: '1.61803398874989484820458683436563811772030917980576' },
	{ symbol: '√2', name: 'The square root of 2', value: '1.41421356237309504880168872420969807856967187537694' },
	{ symbol: '√3', name: 'The square root of 3', value: '1.73205080756887729352744634150587236694280525381038' },
	{ symbol: '√5', name: 'The square root of 5', value: '2.23606797749978969640917366873127623544061835961152' },
	{ symbol: 'ln 2', name: 'The natural logarithm of 2', value: '0.69314718055994530941723212145817656807550013436025' },
	{ symbol: 'ln 10', name: 'The natural logarithm of 10', value: '2.30258509299404568401799145468436420760110148862877' },
	{ symbol: 'γ', name: 'The Euler–Mascheroni constant', value: '0.57721566490153286060651209008240243104215933593992' },
	{ symbol: 'ζ(3)', name: 'Apéry’s constant', value: '1.20205690315959428539973816151144999076498629234049' },
	{ symbol: 'G', name: 'Catalan’s constant', value: '0.91596559417721901505460351493238411077414937428167' },
	{ symbol: 'δ', name: 'Feigenbaum’s delta', value: '4.66920160910299067185320382046620161725818557747576' },
	{ symbol: 'α', name: 'Feigenbaum’s alpha', value: '2.50290787509589282228390287321821578638127137672714' },
	{ symbol: 'K_0', name: 'Khinchin’s constant', value: '2.68545200106530644530971483548179569382038229399446' },
	{ symbol: 'A', name: 'The Glaisher–Kinkelin constant', value: '1.28242712910062263687534256886979172776768892732500' },
	{ symbol: 'ρ', name: 'The plastic ratio', value: '1.32471795724474602596090885447809734073440405690173' },
	{ symbol: 'Ω', name: 'The omega constant', value: '0.56714329040978387299996866221035554975381578718651' },
	{ symbol: 'e^π', name: 'Gelfond’s constant', value: '23.14069263277926900572908636794854738026610624260021' },
	{ symbol: 'λ', name: 'Conway’s constant', value: '1.30357726903429639125709911215255189073070250465940' },
];

/** from NIST: CODATA 2022. As many digits as are known; in hex they would be nothing special, as they depend on the units */
export const PHYSICS: Constant[] = [
	{ symbol: 'c', name: 'The speed of light, in m/s', value: '299792458' },
	{ symbol: 'h', name: 'Planck’s constant, in J s', value: '6.62607015', power: -34 },
	{ symbol: 'e', name: 'The elementary charge, in C', value: '1.602176634', power: -19 },
	{ symbol: 'k_B', name: 'Boltzmann’s constant, in J/K', value: '1.380649', power: -23 },
	{ symbol: 'N_A', name: 'Avogadro’s constant, per mol', value: '6.02214076', power: 23 },
	{ symbol: 'G', name: 'The gravitational constant, in m³/(kg s²)', value: '6.67430', power: -11 },
	{ symbol: '1/α', name: 'The inverse fine-structure constant', value: '137.035999177' },
	{ symbol: 'R', name: 'The molar gas constant, in J/(mol K)', value: '8.314462618' },
	{ symbol: 'g', name: 'Standard gravity, in m/s²', value: '9.80665' },
	{ symbol: 'm_e', name: 'The mass of an electron, in kg', value: '9.1093837139', power: -31 },
];

const sequence = (symbol: string, name: string, next: (before: number[]) => number): Constant => {
	const terms: number[] = [];
	while (terms.length < 40) terms.push(next(terms));
	return { symbol, name, value: '', terms };
};

/** numbers one after the other: in hex, each is */
export const SEQUENCES: Constant[] = [
	sequence('1 2 3', 'Counting', (x) => x.length + 1),
	sequence('2 3 5', 'The prime numbers', (x) => {
		let n = (x.at(-1) ?? 1) + 1;
		while (x.some((p) => n % p === 0)) n++;
		return n;
	}),
	sequence('1 1 2', 'The Fibonacci numbers', (x) => (x.length < 2 ? 1 : x.at(-1)! + x.at(-2)!)),
	sequence('1 2 4', 'The powers of two', (x) => 2 ** x.length),
	sequence('1 4 9', 'The square numbers', (x) => (x.length + 1) ** 2),
];

/** the most digits to use: more can't be found */
const MOST = 16;
export const mostOf = ({ value, terms }: Constant) => (terms ? MOST : Math.min(MOST, value.replace(/^0?\.|\./, '').length));

/** the first `n` digits, not rounded; a 0 before the point isn't one */
export function digitsOf({ value, terms }: Constant, n: number, hex: boolean): string {
	if (terms) return terms.map((x) => x.toString(hex ? 16 : 10)).join('').slice(0, n);
	const [before, after = ''] = value.split('.');
	const whole = before === '0' ? '' : hex ? BigInt(before).toString(16) : before;
	if (!hex) return (whole + after).slice(0, n);
	const count = Math.max(0, n - whole.length);
	return (whole + (count ? ((BigInt(after) * 16n ** BigInt(count)) / 10n ** BigInt(after.length)).toString(16).padStart(count, '0') : '')).slice(0, n);
}

/** the same with the point, if they get past it, or with spaces between the numbers */
export function written(x: Constant, n: number, hex: boolean): string {
	const digits = digitsOf(x, n, hex);
	if (x.terms) {
		let at = 0;
		return x.terms.map((term) => digits.slice(at, (at += term.toString(hex ? 16 : 10).length))).filter(Boolean).join(' ');
	}
	const [before, after] = x.value.split('.');
	if (before === '0') return `0.${digits}`;
	const whole = (hex ? BigInt(before).toString(16) : before).length;
	return after && digits.length > whole ? `${digits.slice(0, whole)}.${digits.slice(whole)}` : digits;
}
