// Waiting, also in a tab that's in the background: browsers run a page's own timers once a second there (later once a
// minute), but not a worker's.

let worker: Worker | undefined;
let count = 0;
const waiting = new Map<number, () => void>();

export function sleep(ms: number): Promise<void> {
	// (the tests have no page)
	if (typeof document === 'undefined') return new Promise((f) => setTimeout(f, ms));
	if (!worker) {
		const source = 'onmessage = ({ data: [id, ms] }) => setTimeout(() => postMessage(id), ms)';
		worker = new Worker(URL.createObjectURL(new Blob([source], { type: 'text/javascript' })));
		worker.onmessage = ({ data }: MessageEvent<number>) => {
			waiting.get(data)?.();
			waiting.delete(data);
		};
	}
	const id = count++;
	return new Promise((f) => {
		waiting.set(id, f);
		worker!.postMessage([id, ms]);
	});
}
