// What does the work: the GPU, or without one every core of the CPU.

import { openCpu } from './cpu';
import { openGpu } from './gpu';
import type { Want } from './patterns';

/** try `count` salts, from `nonce` */
export type Batch = {
	/** what's hashed (first), with 0 as the nonce: its length says what for (see layoutOf) */
	message: Uint8Array<ArrayBuffer>;
	nonce: number;
	count: number;
	want: Want;
};

/** the nonces that match (or may: see patterns.ts) */
export type Slot = (batch: Batch) => Promise<number[]>;

export type Engine = {
	kind: 'gpu' | 'cpu';
	name: string;
	/** why it's not the GPU */
	why?: string;
	/** batches that run at once */
	slots: Slot[];
	/** a batch: a multiple of `grain`, `first` to begin with, at most `most`; then as many as take `ms` */
	grain: number;
	first: number;
	most: number;
	ms: number;
	/** gentle: how many slots, how long a batch, and the rest after each, in batches */
	gentle: { slots: number; ms: number; rest: number };
	/** it's gone (eg. the driver restarted), open another */
	lost: () => boolean;
};

export async function openEngine(): Promise<Engine> {
	try {
		// to try the CPU: ?cpu
		if (new URLSearchParams(location.search).has('cpu')) throw new Error('?cpu is in the address.');
		return await openGpu();
	} catch (err) {
		return { ...openCpu(), why: (err as Error).message };
	}
}
