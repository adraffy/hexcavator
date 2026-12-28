// A search: batches of salts to the engine, and every match hashed again here.
//
// The salt, for CREATE2: [prefix, if any][random][nonce: bytes 23-26][epoch: bytes 27-30][random], and for CREATE3:
// [its sender and 0, or random][epoch: bytes 24-27][nonce: bytes 28-31]. The nonce counts up in the engine, the epoch every
// 2^32 salts, from a random one; that and the random bytes keep two searches from ever trying the same ones.

import { addressOf, messageOf, type Target, toHex } from './create2';
import type { Engine, Slot } from './engine';
import { found, isMatch, lengths, oddsOf, planOf, type Want } from './patterns';
import { spread } from './shader';
import { sleep } from './sleep';

/** what a prefix can be, at most: the bytes before the nonce */
export const MAX_PREFIX = 23;

/** the most to stop after */
export const MAX_LIMIT = 100;

export type Hit = {
	/** 40 lowercase digits */
	address: string;
	/** 64 digits */
	salt: string;
	/** what it matches (as long as it is, which may be longer than what was asked for) */
	want: Want;
	/** by the search until then, all its matches included: digging, without the pauses, and salts tried (older ones don't have it) */
	took?: { ms: number; tries: number };
};

export type SearchOptions = {
	target: Target;
	/** what the salt starts with, for CREATE2 */
	prefix?: Uint8Array;
	want: Want;
	/** stop after this many; without it, every match has to be longer than the last, until it's paused */
	limit?: number;
	/** stop after digging this long, without the pauses (what comes first, with a limit) */
	time?: number;
	/** whether to leave most of the GPU (or half of the CPU) to everything else; asked before every batch */
	gentle?: () => boolean;
	onHit: (hit: Hit) => void;
};

type Run = { on: boolean; from: number; over: Promise<unknown> };

export class Search {
	readonly options: SearchOptions;
	/** what it's looking for now, longer than at first after a match */
	want: Want;
	odds: number;
	/** salts tried */
	tries = 0;
	found = 0;
	/** it has all it should find */
	#full = false;
	/** it stopped because of the time */
	timeUp = false;
	/** the last time it ran: whether that's going on, since when, and when its last batches are back */
	#run: Run = { on: false, from: 0, over: Promise.resolve() };
	/** how long it ran, the times before */
	#ms = 0;
	#base: Uint8Array<ArrayBuffer>;
	#nonce = 0;
	#epoch = crypto.getRandomValues(new Uint32Array(1))[0];

	constructor(options: SearchOptions) {
		this.options = options;
		this.want = options.want;
		this.odds = oddsOf(options.want);
		this.#base = crypto.getRandomValues(new Uint8Array(32));
		const { target, prefix } = options;
		if (target.call === 'create2') this.#base.set(prefix?.subarray(0, MAX_PREFIX) ?? []);
		else if (target.sender) this.#base.set([...target.sender, 0]);
	}

	get running() {
		return this.#run.on;
	}

	/** it won't go on */
	get done() {
		return this.#full || this.timeUp;
	}

	/** how long it's been digging, without the pauses */
	get ms() {
		return this.#ms + (this.running ? performance.now() - this.#run.from : 0);
	}

	salt(nonce: number, epoch: number) {
		const v = this.#base.slice();
		const view = new DataView(v.buffer);
		// (how the shader puts the nonce into the lane)
		const at = this.options.target.call === 'create2' ? 23 : 28;
		view.setUint32(at, spread(nonce & 0xffff) | (spread(nonce >>> 16) << 1), true);
		view.setUint32(at === 23 ? 27 : 24, epoch, true);
		return v;
	}

	message(epoch: number) {
		return messageOf(this.options.target, this.salt(0, epoch));
	}

	/** until it's done or paused; it can go on after that */
	async run(engine: Engine) {
		if (this.done || this.running) return;
		// (a slot does one batch at a time, so the ones from before a pause have to be back)
		const { over } = this.#run;
		const run: Run = { on: true, from: performance.now(), over };
		this.#run = run;
		const pumps = engine.slots.map((slot, i) => over.then(() => this.#pump(run, engine, slot, i)));
		run.over = Promise.allSettled(pumps);
		try {
			await Promise.all(pumps);
		} catch (err) {
			throw engine.lost() ? new Error('The browser lost the GPU. Resume to reconnect.', { cause: err }) : err;
		} finally {
			this.#stop(run);
		}
	}

	pause() {
		this.#stop(this.#run);
	}

	#stop(run: Run) {
		if (!run.on) return;
		run.on = false;
		this.#ms += performance.now() - run.from;
	}

	async #pump(run: Run, engine: Engine, slot: Slot, index: number) {
		let count = engine.first;
		try {
			while (run.on) {
				if (this.ms >= (this.options.time ?? Infinity)) {
					// (what's still in the engine counts too)
					this.timeUp = true;
					break;
				}
				const gentle = this.options.gentle?.() ?? false;
				if (gentle && index >= engine.gentle.slots) {
					await sleep(100);
					continue;
				}
				const target = gentle ? engine.gentle.ms : engine.ms;
				/** a GPU's batches queue up behind each other, a core's don't */
				const queued = engine.kind === 'gpu' && !gentle ? engine.slots.length : 1;
				if (this.#nonce + count > 2 ** 32) {
					this.#nonce = 0;
					this.#epoch++;
				}
				const { want } = this;
				const [nonce, epoch] = [this.#nonce, this.#epoch];
				this.#nonce += count;
				const t = performance.now();
				const nonces = await slot({ message: this.message(epoch), nonce, count, want });
				const ms = Math.max(0.2, performance.now() - t) / queued;
				this.tries += count;
				for (const x of nonces) {
					if (this.#full) break;
					this.check(this.salt(x, epoch), want);
				}
				const next = Math.min(engine.most, count * Math.min(4, Math.max(0.25, target / ms)));
				count = Math.max(1, Math.floor(next / engine.grain)) * engine.grain;
				if (gentle && engine.gentle.rest && run.on) await sleep(ms * engine.gentle.rest);
			}
		} finally {
			this.#stop(run);
		}
	}

	/** a salt that matched `asked`, which may be shorter than `want` by now */
	check(salt: Uint8Array, asked: Want) {
		const { target, limit, onHit } = this.options;
		const address = addressOf(target, salt);
		if (!isMatch(asked, address) && planOf(asked).strict) throw new Error('A match was wrong: hashing the same salt again gives another address.');
		const { want } = this;
		if (!isMatch(want, address)) return;
		this.found++;
		const has = found(want, address);
		onHit({ address, salt: toHex(salt), want: has, took: { ms: this.ms, tries: this.tries } });
		if (limit || !('n' in has)) this.#full = this.found >= (limit ?? MAX_LIMIT);
		else if (has.n >= lengths(want)[1]) this.#full = true;
		else {
			this.want = { ...has, n: has.n + 1 };
			this.odds = oddsOf(this.want);
		}
		if (this.#full) this.pause();
	}
}
