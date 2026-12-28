// Which part of a snippet is what, to color it: only for what's in snippets.ts, so there's no need to know all of Solidity.

const KINDS = {
	comment: /\/\*.*?\*\//,
	string: /"[^"]*"/,
	// (`$` too: what to fill in)
	variable: /\$\{[^}]*\}|\$\w+/,
	number: /\b0x[\da-f]+\b|\b\d+\b/i,
	keyword: /\b(?:new|memory|type)\b|^cast\b|--[\w-]+/,
	type: /\b(?:bytes\d*|bool|address|MyContract)\b/,
	function: /\b\w+(?=\()/,
};
export type TokenKind = keyof typeof KINDS;
const ALL = new RegExp(Object.entries(KINDS).map(([kind, x]) => `(?<${kind}>${x.source})`).join('|'), 'gi');

/** all of it, in order; without a kind: the rest */
export function tokensOf(code: string): { text: string; kind?: TokenKind }[] {
	const tokens: { text: string; kind?: TokenKind }[] = [];
	let end = 0;
	for (const match of code.matchAll(ALL)) {
		if (match.index > end) tokens.push({ text: code.slice(end, match.index) });
		tokens.push({ text: match[0], kind: Object.entries(match.groups!).find(([, x]) => x !== undefined)![0] as TokenKind });
		end = match.index + match[0].length;
	}
	if (end < code.length) tokens.push({ text: code.slice(end) });
	return tokens;
}
