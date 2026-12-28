// Writes the compute shader: keccak-f walked symbolically into straight-line WGSL, where every value is one of
//   0: constant (the padding and the empty lanes), folded away here
//   1: the same for the whole batch, worked out once, before the loop
//   2: different for every salt
// That skips most of the first round, and only what the address words in use need is kept of the last one.
//
// WGSL has no 64-bit integers, so lanes are bit-interleaved, [even bits, odd bits]: a 64-bit rotation is then two 32-bit
// ones, each within a register, which GPUs do much faster than shifts across a pair (1.4x the salts on Apple's).

import { createMessage, proxyMessage } from './create2';

/** a uniform's u32s: 22 of the message (interleaved), 12 of the pattern, then the first nonce */
export const PARAMS = 36;
export const Q0 = 22;
export const NONCE = 34;

/** what the GPU looks for: the address words it reads, and a test of them and q0-q11 */
export type Plan = {
	/** a pipeline is compiled per key */
	key: string;
	words: string[];
	/** a WGSL condition (that's also JavaScript once the types are off, for the tests) */
	test: string;
	q: number[];
	/** the test is all of the pattern, else the CPU does the rest */
	strict: boolean;
};

/**
 * the first message, by its length: CREATE2's has 85 bytes, else it's CREATE3's (see messageOf). The nonce is 4 bytes of the
 * salt that are the high half of a lane: its low 16 bits are the even ones there, the others the odd ones
 */
export const layoutOf = (length: number) => ({ create3: length !== 85, /** with the padding */ lanes: (length >> 3) + 1, nonceAt: length === 85 ? 44 : length - 4 });

/** the 16 even bits, packed */
function evens(x: number) {
	x &= 0x55555555;
	x = (x | (x >>> 1)) & 0x33333333;
	x = (x | (x >>> 2)) & 0x0f0f0f0f;
	x = (x | (x >>> 4)) & 0x00ff00ff;
	return (x | (x >>> 8)) & 0xffff;
}
/** 16 bits, to the even ones */
export function spread(x: number) {
	x = (x | (x << 8)) & 0x00ff00ff;
	x = (x | (x << 4)) & 0x0f0f0f0f;
	x = (x | (x << 2)) & 0x33333333;
	return (x | (x << 1)) & 0x55555555;
}
/** a lane's even and odd bits */
export const interleave = (lo: number, hi: number): [number, number] => [evens(lo) | (evens(hi) << 16), evens(lo >>> 1) | (evens(hi >>> 1) << 16)];

const ROT = [0, 1, 62, 28, 27, 36, 44, 6, 55, 20, 3, 10, 43, 25, 39, 41, 45, 15, 21, 8, 18, 2, 61, 56, 14];
const RC = [
	0x1n, 0x8082n, 0x800000000000808an, 0x8000000080008000n, 0x808bn, 0x80000001n, 0x8000000080008081n, 0x8000000000008009n,
	0x8an, 0x88n, 0x80008009n, 0x8000000an, 0x8000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n,
	0x8000000000008002n, 0x8000000000000080n, 0x800an, 0x800000008000000an, 0x8000000080008081n, 0x8000000000008080n, 0x80000001n, 0x8000000080008008n,
].map((v) => interleave(Number(v & 0xffffffffn), Number(v >> 32n)));

/** what a test can read besides interleaved lanes 1-3 (digest bytes 12-31): a helper, of two others */
const WORDS: Record<string, [fn: string, x: string, y: string]> = {
	// address words, big-endian order but little-endian inside
	w0: ['high', 'e1', 'o1'],
	w1: ['low', 'e2', 'o2'],
	w2: ['high', 'e2', 'o2'],
	w3: ['low', 'e3', 'o3'],
	w4: ['high', 'e3', 'o3'],
	// all digits in order, 2 bits of each from the lowest up: 16 in a word (in the last one 8, and 8 to ignore). a: the even bits, b: the odd ones
	a0: ['digits', 'e1', 'e2'],
	a1: ['digits', 'e2', 'e3'],
	a2: ['digits', 'e3', 'e3'],
	b0: ['digits', 'o1', 'o2'],
	b1: ['digits', 'o2', 'o3'],
	b2: ['digits', 'o3', 'o3'],
	// which of those are letters
	c0: ['letters', 'a0', 'b0'],
	c1: ['letters', 'a1', 'b1'],
	c2: ['letters', 'a2', 'b2'],
};
/** with those that they're from, which come first */
const withSources = (words: string[]): string[] => [...new Set(words.flatMap((w) => [...withSources(WORDS[w]?.slice(1) ?? []), w]))];
/** WGSL (and JavaScript) for them, from the lanes */
export const wordSource = (words: string[]) =>
	withSources(words)
		.filter((w) => w in WORDS)
		.map((w) => `let ${w} = ${WORDS[w][0]}(${WORDS[w].slice(1).join(', ')});`)
		.join('\n');

/** what the tests may call: name, arguments, body */
export const HELPERS: [name: string, args: string[], body: string][] = [
	['spread', ['x'], 'let a = (x | (x << 8u)) & 0x00ff00ffu; let b = (a | (a << 4u)) & 0x0f0f0f0fu; let c = (b | (b << 2u)) & 0x33333333u; return (c | (c << 1u)) & 0x55555555u;'],
	['low', ['e', 'o'], 'return spread(e & 0xffffu) | (spread(o & 0xffffu) << 1u);'],
	['high', ['e', 'o'], 'return spread(e >> 16u) | (spread(o >> 16u) << 1u);'],
	['bswap', ['x'], 'return ((x & 0xffu) << 24u) | ((x & 0xff00u) << 8u) | ((x >> 8u) & 0xff00u) | (x >> 24u);'],
	['nibswap', ['x'], 'return ((x & 0x0f0f0f0fu) << 4u) | ((x >> 4u) & 0x0f0f0f0fu);'],
	['digits', ['x', 'y'], 'let a = (x >> 16u) | (y << 16u); return ((a & 0x33333333u) << 2u) | ((a >> 2u) & 0x33333333u);'],
	// (its 8, and its 4 or 2)
	['letters', ['a', 'b'], 'return b & (a | (b << 1u)) & 0xaaaaaaaau;'],
	// the digits that are 0
	['clear', ['x'], 'return ~(x | (x >> 1u)) & 0x55555555u;'],
	// a byte is a digit of e and one of o, so a lane's zero bytes are the zero digits of (e | o)
	['nonzero', ['x'], 'let a = x | (x >> 1u); return countOneBits((a | (a >> 2u)) & 0x11111111u);'],
];

type Value = number | { name: string; tier: number };
type Lane = [even: Value, odd: Value];

const lit = (v: number) => `0x${(v >>> 0).toString(16)}u`;
const str = (v: Value) => (typeof v === 'number' ? lit(v) : v.name);
export const roundConstants = (half: 0 | 1) => RC.map((v) => lit(v[half])).join(', ');
export const testParams = (test: string) => [...new Set(test.match(/\bq\d+/g) ?? [])].map((q) => `let ${q} = param(${Q0 + Number(q.slice(1))}u);`).join('\n');

/** the address of one salt, `nonce`, as WGSL: what to do before the loop, and in it. `length`: the first message's */
export function keccakSource(words: string[], length = 85): { before: string; loop: string } {
	let id = 0;
	let lines: { name: string; tier: number; expr: string; from: Value[] }[] = [];
	const emit = (expr: string, ...from: Value[]): Value => {
		const v = { name: `t${id++}`, tier: Math.max(...from.map((x) => (typeof x === 'number' ? 0 : x.tier))) };
		lines.push({ ...v, expr, from });
		return v;
	};
	const xor = (...values: Value[]): Value => {
		let constant = 0;
		const slow: Value[] = [];
		const fast: Value[] = [];
		for (const v of values) {
			if (typeof v === 'number') constant ^= v;
			else (v.tier > 1 ? fast : slow).push(v);
		}
		if (constant) slow.push(constant);
		const join = (a: Value[]) => (a.length > 1 ? emit(a.map(str).join(' ^ '), ...a) : (a[0] ?? 0));
		const s = join(slow);
		return !fast.length ? s : join(s === 0 ? fast : [...fast, s]);
	};
	/** ~a & b */
	const andNot = (a: Value, b: Value): Value => {
		if (typeof a === 'number' && typeof b === 'number') return ~a & b;
		if (b === 0 || a === -1) return 0;
		if (a === 0) return b;
		return emit(typeof a === 'number' ? `${lit(~a)} & ${str(b)}` : `~${str(a)} & ${str(b)}`, a, b);
	};
	const rot32 = (v: Value, n: number): Value => (!n ? v : typeof v === 'number' ? (v << n) | (v >>> (32 - n)) : emit(`(${v.name} << ${n}u) | (${v.name} >> ${32 - n}u)`, v));
	const rot = ([e, o]: Lane, n: number): Lane => (n % 2 ? [rot32(o, (n + 1) / 2), rot32(e, (n - 1) / 2)] : [rot32(e, n / 2), rot32(o, n / 2)]);
	/** a lane's bytes, moved up (or down) by `n` */
	const move = (lane: Lane, n: number) => lane.map((v) => emit(n > 0 ? `${str(v)} << ${4 * n}u` : `${str(v)} >> ${-4 * n}u`, v)) as Lane;
	const xorLanes = (...lanes: Lane[]): Lane => [xor(...lanes.map((x) => x[0])), xor(...lanes.map((x) => x[1]))];
	const round = (a: Lane[], rc: Lane): Lane[] => {
		const c = [0, 1, 2, 3, 4].map((x) => xorLanes(a[x], a[x + 5], a[x + 10], a[x + 15], a[x + 20]));
		const d = [0, 1, 2, 3, 4].map((x) => xorLanes(c[(x + 4) % 5], rot(c[(x + 1) % 5], 1)));
		const b: Lane[] = [];
		a.forEach((lane, i) => {
			const x = i % 5;
			const y = (i - x) / 5;
			b[y + 5 * ((2 * x + 3 * y) % 5)] = rot(xorLanes(lane, d[x]), ROT[i]);
		});
		const next = Array.from(b, (lane, i): Lane => {
			const x = i % 5;
			const b1 = b[i - x + ((x + 1) % 5)];
			const b2 = b[i - x + ((x + 2) % 5)];
			return [xor(lane[0], andNot(b1[0], b2[0])), xor(lane[1], andNot(b1[1], b2[1]))];
		});
		next[0] = xorLanes(next[0], rc);
		return next;
	};
	/** the lines so far that `results` need: [before the loop, in it] */
	const flush = (results: Value[]) => {
		const need = new Set(results.map(str));
		const out: [string[], string[]] = [[], []];
		for (const { name, tier, expr, from } of lines.reverse()) {
			if (!need.has(name)) continue;
			for (const v of from) need.add(str(v));
			out[tier > 1 ? 1 : 0].push(`let ${name} = ${expr};`);
		}
		lines = [];
		return out.map((x) => x.reverse().join('\n'));
	};

	/** CREATE3's next message: a constant one, and the hash before it (lanes 0-3) from `at` on, or without its first bytes */
	const chain = (message: Uint8Array, at: number, z: Lane[]) => {
		const block = new Uint8Array(200);
		block.set(message);
		block[message.length] = 1;
		block[135] |= 0x80;
		const view = new DataView(block.buffer);
		const up = ((at % 8) + 8) % 8;
		const skip = Math.floor(at / 8);
		return Array.from({ length: 25 }, (_, i): Lane => {
			const [here, before] = [z[i - skip], z[i - skip - 1]];
			// the third one has only the last 20 bytes (in lane 0: from the high half of the hash's lane 1)
			const parts = at < 0 && i === 0 ? [(z[1].map((v) => emit(`(${str(v)} >> 16u) << 8u`, v)) as Lane), move(z[2], up)] : [here && move(here, up), before && move(before, up - 8)];
			return xorLanes(interleave(view.getUint32(i * 8, true), view.getUint32(i * 8 + 4, true)), ...parts.filter((x) => x !== undefined));
		});
	};

	const { create3, lanes, nonceAt } = layoutOf(length);
	const p = 2 * (nonceAt >> 3);
	const a = Array.from({ length: 25 }, (_, i): Lane => {
		if (i === nonceAt >> 3) return [{ name: 'n0', tier: 2 }, { name: 'n1', tier: 2 }];
		if (i < lanes) return [{ name: `p${2 * i}`, tier: 1 }, { name: `p${2 * i + 1}`, tier: 1 }];
		return [0, i === 16 ? 0x80000000 | 0 : 0];
	});
	const state = Array.from({ length: 25 }, (_, i): Lane => [{ name: `s${2 * i}`, tier: 2 }, { name: `s${2 * i + 1}`, tier: 2 }]);
	const loop: string[] = [`let n0 = p${p} | (nonce << 16u);`, `let n1 = p${p + 1} | (nonce & 0xffff0000u);`];
	const [before, one] = begin(a, 'var ');
	loop.push(one);
	if (create3) for (const [message, at] of [[proxyMessage(new Uint8Array(32)), 21], [createMessage(new Uint8Array(20)), -10]] as const) loop.push(begin(chain(message, at, round(state, RC[23]).slice(0, 4)))[1]);
	const z = round(state, RC[23]);
	const digest: Record<string, Value> = { e1: z[1][0], o1: z[1][1], e2: z[2][0], o2: z[2][1], e3: z[3][0], o3: z[3][1] };
	const halves = withSources(words).filter((w) => w in digest);
	const last = flush(halves.map((k) => digest[k]))[1];
	return {
		before: [...Array.from({ length: Q0 }, (_, i) => `let p${i} = param(${i}u);`), before].join('\n'),
		loop: [
			...loop,
			last,
			...halves.map((k) => `let ${k} = ${str(digest[k])};`),
			wordSource(words),
		].join('\n'),
	};

	/** a message's rounds but the last, which is worked out with what's done with the hash */
	function begin(a: Lane[], declare = '') {
		const first = round(a, RC[0]).flat();
		const [before, one] = flush(first);
		// the others are in a loop: unrolled, it's 1.5x slower on Apple's GPUs (too long for their instruction cache)
		const next = round(state, [{ name: 'RCE[r]', tier: 2 }, { name: 'RCO[r]', tier: 2 }]).flat();
		const each = flush(next)[1];
		return [before, [one, ...first.map((v, i) => `${declare}s${i} = ${str(v)};`), 'for (var r = 1; r < 23; r++) {', each, ...next.map((v, i) => `s${i} = ${str(v)};`), '}'].join('\n')];
	}
}

export const WORKGROUP = 64;
/** salts per invocation */
export const LOOP = 16;
/** nonces a batch can report (more than one or two are only for patterns so easy that the rest don't matter) */
export const CAP = 255;

export function wgsl({ words, test }: Plan, length?: number) {
	const { before, loop } = keccakSource(words, length);
	return `
struct Params { d: array<vec4u, ${PARAMS / 4}> }
struct Hits { count: atomic<u32>, nonce: array<u32, ${CAP}> }
@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read_write> hits: Hits;
const RCE = array<u32, 24>(${roundConstants(0)});
const RCO = array<u32, 24>(${roundConstants(1)});
fn param(k: u32) -> u32 { return P.d[k >> 2u][k & 3u]; }
${HELPERS.map(([name, args, body]) => `fn ${name}(${args.map((x) => `${x}: u32`).join(', ')}) -> u32 { ${body} }`).join('\n')}
@compute @workgroup_size(${WORKGROUP})
fn main(@builtin(global_invocation_id) id: vec3u) {
${before}
${testParams(test)}
let start = param(${NONCE}u) + id.x * ${LOOP}u;
for (var i = 0u; i < ${LOOP}u; i++) {
let nonce = start + i;
${loop}
if (${test}) {
let slot = atomicAdd(&hits.count, 1u);
if (slot < ${CAP}u) { hits.nonce[slot] = nonce; }
}
}
}`;
}
