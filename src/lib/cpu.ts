// Without a GPU: a worker per core, each with its own instance of @adraffy/keccak256's module, called directly.

import { createMessage, proxyMessage } from './create2';
import type { Batch, Engine, Slot } from './engine';
import { testOf } from './patterns';
import { layoutOf, spread } from './shader';

export type KeccakExports = { memory: WebAssembly.Memory; hash: (length: number, mode: number) => void };

/** where the module reads its input (see its src/core.ts) */
const INPUT = 512;

/** runs a batch on this thread */
export function miner({ memory, hash }: KeccakExports) {
	const bytes = new Uint8Array(memory.buffer);
	const view = new DataView(memory.buffer);
	const digest = new Uint32Array(memory.buffer, 0, 8);
	const proxy = proxyMessage(new Uint8Array(32));
	const create = createMessage(new Uint8Array(20));
	return ({ message, nonce, count, want }: Batch): number[] => {
		const test = testOf(want);
		const { create3, nonceAt } = layoutOf(message.length);
		const hits: number[] = [];
		bytes.set(message, INPUT);
		for (let i = 0; i < count; i++) {
			const n = nonce + i;
			view.setUint32(INPUT + nonceAt, spread(n & 0xffff) | (spread(n >>> 16) << 1), true);
			// (the module pads in place, after the message, which stays)
			hash(message.length, 0);
			if (create3) {
				bytes.set(proxy, INPUT);
				bytes.copyWithin(INPUT + 21, 0, 32);
				hash(proxy.length, 0);
				bytes.set(create, INPUT);
				bytes.copyWithin(INPUT + 2, 12, 32);
				hash(create.length, 0);
				bytes.set(message, INPUT);
			}
			if (test(digest)) hits.push(n);
		}
		return hits;
	};
}

export function openCpu(): Engine {
	const cores = navigator.hardwareConcurrency || 4;
	const slot = (): Slot => {
		let worker: Worker | undefined;
		return (batch) =>
			new Promise((resolve, reject) => {
				worker ??= new Worker(new URL('./cpu.worker.ts', import.meta.url), { type: 'module' });
				worker.onmessage = (e: MessageEvent<number[]>) => resolve(e.data);
				worker.onerror = (e) => reject(new Error(e.message || "A worker didn't start"));
				worker.postMessage(batch);
			});
	};
	return {
		kind: 'cpu',
		name: `${cores} CPU ${cores === 1 ? 'core' : 'cores'}`,
		slots: Array.from({ length: cores }, slot),
		grain: 256,
		first: 1 << 14,
		most: 1 << 24,
		ms: 100,
		gentle: { slots: Math.ceil(cores / 2), ms: 50, rest: 0 },
		lost: () => false,
	};
}
