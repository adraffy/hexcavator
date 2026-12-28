// The GPU: runs the shader over a batch of nonces, and reads the ones that hit.

import type { Engine, Slot } from './engine';
import { planOf } from './patterns';
import { CAP, interleave, layoutOf, LOOP, NONCE, PARAMS, type Plan, Q0, wgsl, WORKGROUP } from './shader';
import { sleep } from './sleep';

/** the spec's GPUBufferUsage and GPUMapMode (TypeScript doesn't have them) */
const [MAP_READ, COPY_SRC, COPY_DST, UNIFORM, STORAGE] = [0x1, 0x4, 0x8, 0x40, 0x80];
const READ = 1;

/** a batch is a multiple of this */
const GRAIN = WORKGROUP * LOOP;

/** what the shader is given: the message, the pattern and the first nonce */
export function paramsOf(message: Uint8Array, plan: Plan, nonce: number) {
	const block = new Uint8Array(88);
	block.set(message);
	// keccak's padding (its other end is in the shader)
	block[message.length] = 1;
	const view = new DataView(block.buffer);
	const params = new Uint32Array(PARAMS);
	for (let i = 0; i < layoutOf(message.length).lanes; i++) params.set(interleave(view.getUint32(i * 8, true), view.getUint32(i * 8 + 4, true)), i * 2);
	params.set(plan.q, Q0);
	params[NONCE] = nonce;
	return params;
}

/** the GPU, or why there's none */
export async function openGpu(): Promise<Engine> {
	if (!navigator.gpu) throw new Error(isSecureContext ? "This browser doesn't have WebGPU." : 'WebGPU needs https.');
	const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
	if (!adapter) throw new Error('The browser has WebGPU, but no GPU to run it on.');
	const device = await adapter.requestDevice();
	let lost = false;
	void device.lost.then(() => (lost = true));

	const pipelines = new Map<string, Promise<GPUComputePipeline>>();
	const prepare = (plan: Plan, length: number) => {
		const key = `${length} ${plan.key}`;
		let p = pipelines.get(key);
		if (!p) {
			p = device.createComputePipelineAsync({ layout: 'auto', compute: { module: device.createShaderModule({ code: wgsl(plan, length) }), entryPoint: 'main' } });
			pipelines.set(key, p);
		}
		return p;
	};

	// Firefox only looks for what's finished every 100 ms, or when more is submitted: so submit nothing, often, while there's
	// something to wait for (https://bugzilla.mozilla.org/show_bug.cgi?id=1870699: fixed in December 2026, so this can go once that's out)
	const slow = navigator.userAgent.includes('Firefox/');
	let waiting = 0;
	const nudge = async () => {
		while (waiting && !lost) {
			await sleep(4);
			device.queue.submit([]);
		}
	};

	const size = 4 * (1 + CAP);
	const slot = (): Slot => {
		const uniform = device.createBuffer({ size: PARAMS * 4, usage: UNIFORM | COPY_DST });
		const hits = device.createBuffer({ size, usage: STORAGE | COPY_SRC | COPY_DST });
		const read = device.createBuffer({ size, usage: MAP_READ | COPY_DST });
		return async ({ message, nonce, count, want }) => {
			const plan = planOf(want);
			const pipeline = await prepare(plan, message.length);
			device.queue.writeBuffer(uniform, 0, paramsOf(message, plan, nonce));
			const encoder = device.createCommandEncoder();
			encoder.clearBuffer(hits, 0, 4);
			const pass = encoder.beginComputePass();
			pass.setPipeline(pipeline);
			pass.setBindGroup(
				0,
				device.createBindGroup({
					layout: pipeline.getBindGroupLayout(0),
					entries: [
						{ binding: 0, resource: { buffer: uniform } },
						{ binding: 1, resource: { buffer: hits } },
					],
				}),
			);
			pass.dispatchWorkgroups(count / GRAIN);
			pass.end();
			encoder.copyBufferToBuffer(hits, 0, read, 0, size);
			device.queue.submit([encoder.finish()]);
			if (!waiting++ && slow) void nudge();
			try {
				await read.mapAsync(READ);
			} finally {
				waiting--;
			}
			const [found, ...nonces] = new Uint32Array(read.getMappedRange());
			read.unmap();
			return nonces.slice(0, found);
		};
	};
	const { description, vendor, architecture } = adapter.info;
	return {
		kind: 'gpu',
		name: description || [vendor, architecture].filter(Boolean).join(' ') || 'GPU',
		// two: one is queued while the other's hits are read. More would keep the screen waiting for longer (58 → 45 frames a second for
		// four), but where the browser hears late of what's finished (see above), waiting for that doesn't look like work with four: it
		// would keep the batches small
		slots: Array.from({ length: slow ? 4 : 2 }, slot),
		grain: GRAIN,
		first: GRAIN * 256,
		// (as many workgroups as a dispatch can have)
		most: GRAIN * 65535,
		// long enough to keep it busy, short enough for the screen to stay smooth
		ms: 50,
		gentle: { slots: 1, ms: 12, rest: 1 },
		lost: () => lost,
	};
}
