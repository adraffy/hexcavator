// The search, for React: the engine, starting and pausing, and how it's going.

import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { type Engine, openEngine } from './engine';
import { Search, type SearchOptions } from './search';

/** `onCpu`: not on the GPU; `mode`: what the speed depends on, which can change while it's running */
export function useSearch(onCpu: boolean, mode: string, onSpeed: (speed: number) => void) {
	const [engine, setEngine] = useState<Engine>();
	const [current, setCurrent] = useState<{ key: string; search: Search }>();
	const [error, setError] = useState<string>();
	const [, tick] = useReducer((n: number) => n + 1, 0);
	const samples = useRef<[time: number, tries: number][]>([]);
	const [speed, setSpeed] = useState<number>();
	const running = current?.search.running ?? false;

	useEffect(() => {
		let gone = false;
		void openEngine(onCpu).then((e) => !gone && setEngine(e));
		return () => {
			gone = true;
		};
	}, [onCpu]);

	// how it's going, a few times a second; the speed is over the last 3 seconds
	useEffect(() => {
		if (!running || !current) return;
		const id = setInterval(() => {
			const list = samples.current;
			const now = performance.now();
			list.push([now, current.search.tries]);
			while (list.length > 2 && now - list[0][0] > 3000) list.shift();
			const [time, tries] = list[0];
			if (now - time > 400) setSpeed(((current.search.tries - tries) / (now - time)) * 1000);
			tick();
		}, 200);
		return () => clearInterval(id);
	}, [running, current]);

	// (not an average of before and after)
	const search = current?.search;
	useEffect(() => {
		if (search) samples.current = [[performance.now(), search.tries]];
	}, [mode, search]);

	/** starts, or goes on with what was paused if `key` (what's searched) is the same */
	const start = useCallback(
		async (key: string, options: () => SearchOptions) => {
			const resume = current?.key === key && !current.search.done ? current : undefined;
			const { search } = resume ?? { search: new Search(options()) };
			setError(undefined);
			setCurrent({ key, search });
			samples.current = [[performance.now(), search.tries]];
			try {
				let e = engine;
				if (!e || e.lost()) setEngine((e = await openEngine(onCpu)));
				const run = search.run(e);
				tick();
				await run;
			} catch (err) {
				setError((err as Error).message);
			}
			const [time, tries] = samples.current[0];
			const seconds = (performance.now() - time) / 1000;
			// (too short, and it's mostly about compiling the shader)
			if (seconds > 1) onSpeed((search.tries - tries) / seconds);
			tick();
		},
		[current, engine, onCpu, onSpeed],
	);

	const pause = () => {
		current?.search.pause();
		tick();
	};

	return { engine, current, running, speed: running ? speed : undefined, error, start, pause };
}
