// Beside the title: a miner in pixels, who digs hex digits out of blocks while a search does.

import { useEffect, useReducer, useRef } from 'react';
import { draw, FRAME, HEIGHT, WHOLE, WIDTH } from '@/lib/miner';

/** how many frames he's happy for */
const HAPPY = 40;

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
