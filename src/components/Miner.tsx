// Beside the title: a miner in pixels, who digs hex digits out of blocks while a search does.

import { useEffect, useReducer, useRef, useState } from 'react';
import { draw, FRAME, HEIGHT, WHOLE, WIDTH } from '@/lib/miner';
import { cn } from '@/lib/utils';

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
	/** he's at nothing, so a click gets him to dig */
	const [ready, setReady] = useState(false);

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
		const moves = alone() || (!still && (digging || happy.current.left > 0));
		setReady(!digging && !moves);
		if (!moves) return;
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
				setReady(true);
			}
		});
		return () => cancelAnimationFrame(id);
	}, [digging, found, clicks]);

	const click = () => {
		if (!ready) return;
		until.current = frame.current + WHOLE;
		clicked();
	};
	return (
		// the title's hover, as high, but only when there's something to click for
		<div aria-hidden onClick={click} className={cn('-m-1.5 hidden h-13 rounded-lg px-1.5 md:block', ready && 'cursor-pointer hover:bg-muted/70')}>
			{/* (the ground is on the title's baseline. He needs what's above the box to hop) */}
			<canvas ref={canvas} width={WIDTH} height={HEIGHT} className="-mt-1.25 h-11 w-32 [image-rendering:pixelated]" />
		</div>
	);
}
