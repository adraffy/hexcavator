// Makes docs/miner.gif, the README's picture of the miner, with what draws him on the page: bun test/miner-gif.ts

import { COLORS, draw, FRAME, HEIGHT, WHOLE, WIDTH } from '../src/lib/miner';

/** pixels for each of his, and blocks until it starts again (more than can be seen at once) */
const [SCALE, BLOCKS] = [4, 6];

/** what's behind him is see-through: color 0 */
const colors = ['', ...Object.values(COLORS)];
/** bits for a color */
const BITS = Math.ceil(Math.log2(colors.length));

/** a frame's colors, by their place in the list */
function pixelsOf(frame: number): Uint8Array {
	const pixels = new Uint8Array(WIDTH * HEIGHT);
	const fill = (color: number, x: number, y: number, w: number, h: number) => {
		for (let j = Math.max(0, y); j < Math.min(HEIGHT, y + h); j++) pixels.fill(color, j * WIDTH + Math.min(WIDTH, Math.max(0, x)), j * WIDTH + Math.min(WIDTH, Math.max(0, x + w)));
	};
	const canvas = {
		fillStyle: '',
		fillRect: (x: number, y: number, w: number, h: number) => fill(colors.indexOf(canvas.fillStyle), x, y, w, h),
		clearRect: (x: number, y: number, w: number, h: number) => fill(0, x, y, w, h),
	};
	draw(canvas, frame, undefined, BLOCKS);
	return pixels;
}

/** GIF's LZW: codes of a growing number of bits, in blocks of up to 255 bytes */
function pack(pixels: Iterable<number>): number[] {
	const [clear, end] = [1 << BITS, (1 << BITS) + 1];
	const bytes: number[] = [];
	let [buffer, filled] = [0, 0];
	let size = BITS + 1;
	const put = (code: number) => {
		buffer |= code << filled;
		for (filled += size; filled >= 8; filled -= 8, buffer >>>= 8) bytes.push(buffer & 255);
	};
	let codes = new Map<number, number>();
	let next = end + 1;
	put(clear);
	let run = -1;
	for (const x of pixels) {
		const longer = codes.get((run << 8) | x);
		if (run < 0) run = x;
		else if (longer !== undefined) run = longer;
		else {
			put(run);
			if (next < 4096) {
				if (next === 1 << size) size++;
				codes.set((run << 8) | x, next++);
			} else {
				put(clear);
				[codes, next, size] = [new Map(), end + 1, BITS + 1];
			}
			run = x;
		}
	}
	put(run);
	// (the reader has added one more by now)
	if (next === 1 << size && size < 12) size++;
	put(end);
	if (filled) bytes.push(buffer & 255);
	const blocks = [BITS];
	for (let i = 0; i < bytes.length; i += 255) {
		const block = bytes.slice(i, i + 255);
		blocks.push(block.length, ...block);
	}
	return [...blocks, 0];
}

const u16 = (n: number) => [n & 255, n >> 8];
const text = (s: string) => [...s].map((c) => c.charCodeAt(0));
const table = Array.from({ length: 1 << BITS }, (_, i) => (colors[i] ? [1, 3, 5].map((j) => parseInt(colors[i].slice(j, j + 2), 16)) : [0, 0, 0]));
const [width, height] = [WIDTH * SCALE, HEIGHT * SCALE];

const gif = [...text('GIF89a'), ...u16(width), ...u16(height), 0xf0 | (BITS - 1), 0, 0, ...table.flat()];
// again and again
gif.push(0x21, 0xff, 11, ...text('NETSCAPE2.0'), 3, 1, 0, 0, 0);
for (let frame = 0; frame < BLOCKS * WHOLE; frame++) {
	const pixels = pixelsOf(frame);
	const large = new Uint8Array(width * height).map((_, i) => pixels[Math.floor(i / width / SCALE) * WIDTH + Math.floor((i % width) / SCALE)]);
	// 8: cleared before the next one, 1: color 0 is see-through
	gif.push(0x21, 0xf9, 4, 8 | 1, ...u16(FRAME / 10), 0, 0);
	gif.push(0x2c, 0, 0, 0, 0, ...u16(width), ...u16(height), 0);
	for (const byte of pack(large)) gif.push(byte);
}
gif.push(0x3b);
await Bun.write(new URL('../docs/miner.gif', import.meta.url), new Uint8Array(gif));
console.log(`docs/miner.gif: ${width}x${height}, ${BLOCKS * WHOLE} frames, ${(gif.length / 1024).toFixed(0)} KB`);
