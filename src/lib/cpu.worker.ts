import url from '@adraffy/keccak256/wasm?url';
import { type KeccakExports, miner } from './cpu';
import type { Batch } from './engine';

const run = fetch(url)
	.then((res) => res.arrayBuffer())
	.then((bytes) => WebAssembly.instantiate(bytes))
	.then(({ instance }) => miner(instance.exports as KeccakExports));

self.onmessage = async (e: MessageEvent<Batch>) => self.postMessage((await run)(e.data));
