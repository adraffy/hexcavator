// Text as its bytes in UTF-8, two digits each.

/** how many an address has */
export const BYTES = 20;

const segmenter = 'Segmenter' in Intl ? new Intl.Segmenter() : undefined;
/** what's seen as one letter or emoji */
const lettersOf = (text: string) => (segmenter ? Array.from(segmenter.segment(text), (x) => x.segment) : [...text]);

/** each letter with its digits (without what only asks for an emoji's colors: that's 3 bytes more, and it's the same emoji) */
export const bytesOf = (text: string): [letter: string, digits: string][] =>
	lettersOf(text.replaceAll('\ufe0f', '')).map((x) => [x, Array.from(new TextEncoder().encode(x), (b) => b.toString(16).padStart(2, '0')).join('')]);

/** to start from, by how many digits they have */
export const TEXTS = [
	['gm', 'GM', 'hi', 'Ξ', 'π'],
	['ENS', 'ETH', 'DAO', 'NFT', '₿', '♥'],
	['DeFi', 'moon', '🦄', '🚀', '🔥', '💎'],
	['wagmi', 'hello'],
];
