// Uniswap v4 hooks: what one may do is in the last 14 bits of its address, and all of them have to be right.
// (https://github.com/Uniswap/v4-core/blob/main/src/libraries/Hooks.sol)

/** all the bits that count */
export const FLAGS = (1 << 14) - 1;

export type Flag = {
	/** as in Hooks.Permissions */
	name: string;
	bit: number;
	/** the flag that it needs: only what's called can return a delta */
	needs?: number;
};
/** before and after something: that it's called, and (for some) that it returns a delta */
export type Action = { name: string; before: Flag[]; after: Flag[] };

const action = (name: string, id: string, before: number, after: number, beforeDelta?: number, afterDelta?: number): Action => {
	const flags = (when: string, bit: number, delta?: number): Flag[] => [{ name: `${when}${id}`, bit }, ...(delta === undefined ? [] : [{ name: `${when}${id}ReturnDelta`, bit: delta, needs: bit }])];
	return { name, before: flags('before', before, beforeDelta), after: flags('after', after, afterDelta) };
};
export const ACTIONS = [
	action('Initialize', 'Initialize', 13, 12),
	action('Add liquidity', 'AddLiquidity', 11, 10, undefined, 1),
	action('Remove liquidity', 'RemoveLiquidity', 9, 8, undefined, 0),
	action('Swap', 'Swap', 7, 6, 3, 2),
	action('Donate', 'Donate', 5, 4),
];

const DELTAS = ACTIONS.flatMap((x) => [...x.before, ...x.after]).filter((x) => x.needs !== undefined);
export const has = (flags: number, bit: number) => !!((flags >> bit) & 1);

/** with what its deltas need, which Uniswap insists on */
export const withNeeded = (flags: number) => DELTAS.reduce((all, x) => (has(flags, x.bit) ? all | (1 << x.needs!) : all), flags);

/** one on or off: a delta brings what it needs along, and goes with it */
export const toggle = (flags: number, bit: number) => (has(flags, bit) ? DELTAS.reduce((all, x) => (x.needs === bit ? all & ~(1 << x.bit) : all), flags & ~(1 << bit)) : withNeeded(flags | (1 << bit)));

/** 0x00c0: the last 4 digits, if the 2 bits that don't count are 0 */
export const flagsText = (flags: number) => `0x${flags.toString(16).padStart(4, '0')}`;

/** undefined if it's not some */
export function readFlags(text = ''): number | undefined {
	const flags = /^0x[\da-f]{1,4}$/i.test(text) ? Number(text) : NaN;
	return flags <= FLAGS ? withNeeded(flags) : undefined;
}
