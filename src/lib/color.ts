// Colors, as the 6 digits that CSS has for them.

let canvas: CanvasRenderingContext2D | null | undefined;
/** one of CSS's names, which the browser knows */
function named(name: string): string | undefined {
	canvas ??= document.createElement('canvas').getContext('2d');
	if (!canvas) return;
	// (what isn't a color leaves it as it was)
	const [a, b] = ['#000000', '#ffffff'].map((before) => {
		canvas!.fillStyle = before;
		canvas!.fillStyle = name;
		return canvas!.fillStyle;
	});
	return a === b && a.startsWith('#') ? a.slice(1) : undefined;
}

/** 6 digits of what's typed: #38f, 3889ff or tomato */
export function readColor(text: string): string | undefined {
	const word = text.trim().toLowerCase();
	const hex = /^#?([\da-f]{3}|[\da-f]{6})$/.exec(word)?.[1];
	if (hex) return hex.length === 3 ? hex.replace(/./g, '$&$&') : hex;
	return /^[a-z]+$/.test(word) ? named(word) : undefined;
}

/** to start from */
export const COLORS = ['tomato', 'coral', 'orange', 'gold', 'limegreen', 'turquoise', 'dodgerblue', 'royalblue', 'rebeccapurple', 'orchid', 'hotpink', 'chocolate'];
