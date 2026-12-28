// What does the work: the GPU, or every core of the CPU, without one or if that's picked.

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
	/** why it can't be the GPU */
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

/** the ones that are open: going back to one doesn't take another device, or more workers */
let gpu: Engine | undefined;
let cpu: Engine | undefined;

export async function openEngine(onCpu: boolean): Promise<Engine> {
	cpu ??= openCpu();
	if (onCpu) return cpu;
	try {
		if (!gpu || gpu.lost()) gpu = await openGpu();
		return gpu;
	} catch (err) {
		return { ...cpu, why: (err as Error).message };
	}
}
