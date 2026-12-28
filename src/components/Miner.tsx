// Beside the title: a miner in pixels, who digs hex digits out of blocks while a search does.

import { useEffect, useReducer, useRef } from 'react';

const [WIDTH, HEIGHT] = [64, 22];
/** milliseconds a frame, and how many of them he's happy for */
const FRAME = 70;
const HAPPY = 40;

const COLORS = {
	helmet: '#fbbf24', lamp: '#fff7d6', skin: '#f0b07c', shirt: '#3b82f6', boots: '#57534e', eye: '#292524',
	handle: '#b45309', iron: '#a8a29e', dirt: '#92653a', dark: '#7a5230', light: '#ab7a48', ground: '#78716c', found: '#22c55e',
};
type Color = keyof typeof COLORS;

const KEYS: Record<string, Color> = { Y: 'helmet', W: 'lamp', S: 'skin', E: 'eye', B: 'shirt', K: 'boots' };
const MINER = ['  YYYY', ' YYYYYY', ' YYYYYYW', 'YYYYYYYY', '  SSSS', '  SSES', '  SSSS', ' BBBBB', ' BBBBB', ' BBBBB', ' BBBBB', ' BB BB', ' KK KKK'];
/** 0-f: 5 rows of 3 pixels each, as bits */
const DIGITS = ['75557', '26227', '71747', '71717', '55711', '74717', '74757', '71122', '75757', '75717', '25755', '65656', '34443', '65556', '74647', '74644'];

/** frames from one hit to the next, hits for a block, and for the next one to move up */
const [SWING, HITS, NEXT] = [10, 3, 6];
const WHOLE = SWING * HITS + NEXT;
/** where the first block is, and how far apart they are */
const [BLOCK, STEP] = [21, 11];

/** always the same, for the same number: 0 to 1 */
function noise(n: number) {
	const x = Math.sin(n * 127.1 + 11.7) * 43758.5;
	return x - Math.floor(x);
}

/** the pickaxe's angle, in degrees: it goes up slowly and down fast (`t` from 0 to 1) */
const angle = (t: number) => (t < 0.55 ? -70 - 15 * Math.sin((t / 0.55) * (Math.PI / 2)) : t < 0.75 ? -85 + ((t - 0.55) / 0.2) * 90 : 5 - ((t - 0.75) / 0.25) * 75);

/** `hops`: he found something, and hops (since this many frames) */
function draw(g: CanvasRenderingContext2D, frame: number, hops?: number) {
	const happy = hops !== undefined;
	const box = (x: number, y: number, color: Color, w = 1, h = 1) => {
		g.fillStyle = COLORS[color];
		g.fillRect(Math.round(x), Math.round(y), w, h);
	};
	const digit = (n: number, x: number, y: number, color: Color) => [...DIGITS[n]].forEach((row, j) => [4, 2, 1].forEach((bit, i) => Number(row) & bit && box(x + i, y + j, color)));
	const chips = (x: number, y: number, age: number, seed: number) => {
		for (let i = 0; i < 7; i++) {
			const [vx, vy] = [(noise(seed + i) - 0.5) * 2.4, -noise(seed + i + 9) * 2 - 0.4];
			box(x + vx * age, y + vy * age + 0.22 * age * age, i % 3 ? 'light' : 'dark');
		}
	};

	g.clearRect(0, 0, WIDTH, HEIGHT);
	box(0, HEIGHT - 1, 'ground', WIDTH);

	// the blocks: `at` is the first one's number, `t` how far he is with it
	const [at, t] = [Math.floor(frame / WHOLE), frame % WHOLE];
	const gone = t - SWING * HITS;
	const hits = Math.min(HITS, Math.floor((t + 3) / SWING));
	const hidden = (n: number) => Math.floor(noise(n + 3) * 16);
	for (let i = gone < 0 ? 0 : 1; i < 6; i++) {
		const x = BLOCK + i * STEP - (gone < 0 ? 0 : (gone / NEXT) * STEP);
		const seed = (at + i) * 7;
		box(x, 10, 'dirt', 10, 11);
		box(x, 10, 'light', 10);
		box(x, 20, 'dark', 10);
		for (let j = 0; j < 5; j++) box(x + 1 + Math.floor(noise(seed + j) * 8), 12 + Math.floor(noise(seed + j + 40) * 7), j % 2 ? 'dark' : 'light');
		if (i === 0) for (let j = 0; j < hits * 4; j++) box(x + 5 + Math.round(Math.sin(j * 1.7) * (j / 3)), 11 + (j % 9), 'eye');
		digit(hidden(at + i), x + 4, 13, i === 0 && hits > 1 ? 'helmet' : 'dark');
	}
	if (gone >= 0) {
		chips(BLOCK + 5, 14, gone, at);
		digit(hidden(at), BLOCK + 4, 11 - gone * 1.6, 'helmet');
	} else if (!happy && hits && (t + 3) % SWING < 3) chips(BLOCK, 15, ((t + 3) % SWING) + 1, t);

	// him
	const hop = happy ? Math.abs(Math.sin(hops / 3)) * 3 : 0;
	MINER.forEach((row, j) => [...row].forEach((c, i) => c !== ' ' && box(4 + i, 8 - hop + j, KEYS[c])));
	const a = ((happy ? -75 : angle(gone < 0 ? (t % SWING) / SWING : 0.2)) * Math.PI) / 180;
	const [dx, dy] = [Math.cos(a), Math.sin(a)];
	const [x, y, length] = [12, 16 - hop, 9];
	for (let i = 0; i <= length; i += 0.5) box(x + dx * i, y + dy * i, 'handle');
	for (let i = -4; i <= 4; i += 0.5) {
		const r = length - (i * i) / 9;
		box(x + dx * r - dy * i, y + dy * r + dx * i, Math.abs(i) > 3 ? 'lamp' : 'iron');
	}
	box(11, 15 - hop, 'skin', 2, 2);
	if (happy) digit(0, 20, 3 - hop / 2, 'found');
}

/** if less motion is asked for */
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * `found`: something else than before when there's a match. He's still when nothing is going on, but for one block when the page
 * loads, and one at a click. With less motion he's always still, but for the click.
 */
export function Miner({ digging, found }: { digging: boolean; found?: unknown }) {
	const canvas = useRef<HTMLCanvasElement>(null);
	/** goes on where it was */
	const frame = useRef(0);
	/** the frame that he digs to without a search */
	const until = useRef<number>(undefined);
	/** frames left to be happy for, and about what */
	const happy = useRef({ left: 0, about: found });
	const [clicks, clicked] = useReducer((n: number) => n + 1, 0);

	useEffect(() => {
		const g = canvas.current!.getContext('2d')!;
		const still = calm();
		until.current ??= still ? 0 : WHOLE;
		if (digging) until.current = 0;
		if (found !== happy.current.about) happy.current = { left: found === undefined || still ? 0 : HAPPY, about: found };
		const alone = () => frame.current < until.current!;
		// (he puts the block back that he wasn't done with)
		if (!digging && !alone()) frame.current -= frame.current % WHOLE;
		// after the last one of a search he stays like that
		const pose = found !== undefined && !digging ? 0 : undefined;
		draw(g, frame.current, alone() ? undefined : pose);
		if (!alone() && (still || (!digging && !happy.current.left))) return;
		let last = 0;
		let id = requestAnimationFrame(function next(now) {
			id = requestAnimationFrame(next);
			if (now - last < FRAME) return;
			last = now;
			if (happy.current.left) draw(g, frame.current, HAPPY - happy.current.left--);
			else if (digging || alone()) draw(g, ++frame.current);
			else {
				draw(g, frame.current, pose);
				cancelAnimationFrame(id);
			}
		});
		return () => cancelAnimationFrame(id);
	}, [digging, found, clicks]);

	const click = () => {
		// (not while he's at something)
		if (digging || happy.current.left || frame.current < until.current!) return;
		until.current = frame.current + WHOLE;
		clicked();
	};
	return <canvas ref={canvas} width={WIDTH} height={HEIGHT} aria-hidden onClick={click} className="-my-1 hidden h-11 w-32 cursor-pointer [image-rendering:pixelated] md:block" />;
}
