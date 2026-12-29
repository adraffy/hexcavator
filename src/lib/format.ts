/** 4.29 billion */
export function formatCount(n: number): string {
	if (n >= 1e15) {
		const [digits, exponent] = n.toExponential(1).split('e+');
		return `${digits} × 10${[...exponent].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)]).join('')}`;
	}
	return new Intl.NumberFormat('en', { notation: 'compact', compactDisplay: 'long', maximumSignificantDigits: n < 1000 ? 4 : 3 }).format(n);
}

/** salts per second */
export const formatSpeed = (n: number) => `${new Intl.NumberFormat('en', { maximumSignificantDigits: 3 }).format(n / 1e6)} MH/s`;

/** 95% */
export const formatChance = (p: number) => (p > 0.99 ? 'over 99%' : p < 0.01 ? 'under 1%' : `${Math.round(p * 100)}%`);

const UNITS = [
	['second', 1],
	['minute', 60],
	['hour', 3600],
	['day', 86400],
	['year', 31557600],
] as const;

/** the one to say it in */
const unitOf = (seconds: number) => UNITS.findLast(([, size]) => seconds >= size * (size > 1 ? 1.5 : 1)) ?? UNITS[0];

/** 45s, 3h: where there's little room */
export function formatShort(seconds: number): string {
	const [unit, size] = unitOf(seconds);
	return `${Math.round(seconds / size)}${unit[0]}`;
}

/** 45 seconds, 3.1 hours */
export function formatTime(seconds: number): string {
	if (seconds < 1) return 'under a second';
	const [unit, size] = unitOf(seconds);
	const n = seconds / size;
	const text = n >= 10 ? formatCount(Math.round(n)) : String(Number(n.toFixed(1)));
	return `${text} ${unit}${text === '1' ? '' : 's'}`;
}

/** 45 sec • 1.6 billion salts */
export const formatTook = ({ ms, tries }: { ms: number; tries: number }) => `${formatTime(ms / 1000).replace(/(?<=\d (sec|min))\w+/, '')} • ${formatCount(tries)} salts`;
