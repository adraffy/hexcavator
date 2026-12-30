// The generated shader (run as JavaScript) and the CPU's miner against a slow reference, and every pattern against brute force.

import { expect, test } from 'bun:test';
import { keccak256 } from '@adraffy/keccak256';
import { addressOf, checksum, create2, CREATEX, createMessage, messageOf, proxyMessage, type Target, toBytes, toHex } from '../src/lib/create2';
import { type KeccakExports, miner } from '../src/lib/cpu';
import { readColor } from '../src/lib/color';
import { type Constant, digitsOf, MATH, mostOf, PHYSICS, SEQUENCES, written } from '../src/lib/constants';
import { CREATE3, FACTORIES } from '../src/lib/contract';
import { exported } from '../src/lib/exported';
import { formatShort, formatTook } from '../src/lib/format';
import { lettersOf, spellings, waysOf, WORDS } from '../src/lib/hexspeak';
import { tokensOf } from '../src/lib/highlight';
import { ACTIONS, FLAGS, flagsText, has, readFlags, toggle, withNeeded } from '../src/lib/hooks';
import { linkOf, readLink } from '../src/lib/link';
import { costOf, patternOf } from '../src/lib/make';
import { paramsOf } from '../src/lib/gpu';
import { caseOf, chanceOf, clashOf, describe, expected, found, gasSaved, isMatch, lengths, matched, MOST, oddsOf, parsePattern, patternText, planOf, scoreOf, short, sketch, suggested, testOf, type Typed, type Want, withCase } from '../src/lib/patterns';
import { Search } from '../src/lib/search';
import { snippets } from '../src/lib/snippets';
import { bytesOf, TEXTS } from '../src/lib/text';
import { titleOf } from '../src/lib/title';
import { rowOf, type Settings, stopOf, wantOf } from '../src/lib/useSaved';
import { HELPERS, interleave, keccakSource, NONCE, type Plan, roundConstants, testParams, wordSource } from '../src/lib/shader';
import { keccak256 as reference } from './reference';

const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const reverse = (s: string) => [...s].reverse().join('');
const count = (n: number) => Array.from({ length: n }, (_, i) => i);
const exact = (start: string, end = '', matchCase = false): Typed => ({ kind: 'exact', start, end, matchCase });
const any = (text: string): Want => (parsePattern(text) as { want: Want }).want;
const anywhere = (start: string, matchCase = false): Typed => ({ kind: 'exact', start, end: '', matchCase, anywhere: true });

/** WGSL's words and shifts, in JavaScript */
const js = (s: string) => s.replace(/\b(0x[\da-f]+|\d+)u\b/g, '$1').replace(/>>/g, '>>>').replace(/\blet /g, 'const ').replace(/\bvar /g, 'let ');
const PRELUDE = `
const countOneBits = (v) => { let n = 0; for (v >>>= 0; v; v = (v & (v - 1)) >>> 0) n++; return n; };
${HELPERS.map(([name, args, body]) => `function ${name}(${args}) { ${js(body)} }`).join('\n')}`;

function shader(plan: Plan, message: Uint8Array): (nonce: number, count: number) => number[] {
	const { before, loop } = keccakSource(plan.words, message.length);
	const run = make(plan, before, loop);
	return (nonce, count) => run(paramsOf(message, plan, nonce), count);
}

function make(plan: Plan, before: string, loop: string): (params: Uint32Array, count: number) => number[] {
	return new Function(
		'params',
		'count',
		`${PRELUDE}
const RCE = Int32Array.of(${js(roundConstants(0))}), RCO = Int32Array.of(${js(roundConstants(1))});
const param = (k) => params[k] | 0, hits = [];
${js(before)}
${js(testParams(plan.test))}
for (let i = 0; i < count; i++) {
const nonce = (param(${NONCE}) + i) | 0;
${js(loop)}
if (${js(plan.test)}) hits.push(nonce >>> 0);
}
return hits;`,
	) as never;
}

/** an address's 5 little-endian words */
const wordsOf = (address: string) => count(5).map((k) => new DataView(toBytes(address.slice(8 * k, 8 * k + 8)).buffer).getUint32(0, true));
const compiled = new Map<string, (...args: number[][]) => boolean>();
/** the GPU's test of an address */
function onGpu(plan: Plan) {
	const key = `${plan.words} ${plan.test}`;
	const test = compiled.get(key) ?? (new Function('l', 'q', `${PRELUDE} const [e1,o1,e2,o2,e3,o3] = l, [${count(12).map((i) => `q${i}`)}] = q; ${js(wordSource(plan.words))} return !!(${js(plan.test)});`) as never);
	compiled.set(key, test);
	return (address: string): boolean => {
		const w = wordsOf(address);
		return test([interleave(0, w[0]), interleave(w[1], w[2]), interleave(w[3], w[4])].flat(), count(12).map((i) => (plan.q[i] ?? 0) | 0));
	};
}
const onCpu = (want: Want) => {
	const test = testOf(want);
	return (address: string) => test(Uint32Array.of(0, 0, 0, ...wordsOf(address)));
};

const search = (want: Want, target = targets()[0]) => new Search({ target, prefix: random(20), want, onHit() {} });
/** a match of this length: a longer one doesn't always have it in it, as the same first and last 2 digits of 0x12…12 */
const isAsLong = (want: Want, address: string): boolean => (want.kind === 'any' ? want.wants.some((x) => isAsLong(x, address)) : want.kind === 'ends' && !want.mirror ? address.slice(0, want.n) === address.slice(-want.n) : isMatch(want, address));
/** how far a count can be from what the odds say: chance, and for a word anywhere and several at once, whose odds are an estimate, as much of it (too few, for easy ones that overlap) */
const within = (want: Want, mean: number, estimate: number) => 5 * Math.sqrt(mean) + 1 + (want.kind === 'any' || (want.kind === 'exact' && want.anywhere) ? estimate * mean : 0);
/** one of each kind */
const targets = (): Target[] => [{ call: 'create2', deployer: random(20), hash: random(32) }, { call: 'create3', sender: random(20) }, { call: 'create3' }];

const cpu = miner((await WebAssembly.instantiate(await Bun.file(Bun.resolveSync('@adraffy/keccak256/wasm', import.meta.dir)).arrayBuffer())).instance.exports as KeccakExports);

test('EIP-1014 examples', () => {
	for (const [deployer, salt, code, address] of [
		['00'.repeat(20), '00'.repeat(32), '00', '4D1A2e2bB4F88F0250f26Ffff098B0b30B26BF38'],
		[`deadbeef${'00'.repeat(16)}`, '00'.repeat(32), '00', 'B928f69Bb1D91Cd65274e3c79d8986362984fDA3'],
		[`deadbeef${'00'.repeat(16)}`, `${'00'.repeat(12)}feed${'00'.repeat(18)}`, '00', 'D04116cDd17beBE565EB2422F2497E06cC1C9833'],
		['00'.repeat(20), '00'.repeat(32), 'deadbeef', '70f2b2914A2a4b783FaEFb75f459A580616Fcb5e'],
		[`${'00'.repeat(16)}deadbeef`, `${'00'.repeat(28)}cafebabe`, 'deadbeef', '60f3f640a8508fC6a86d45DF051962668E1e8AC7'],
		[`${'00'.repeat(16)}deadbeef`, `${'00'.repeat(28)}cafebabe`, 'deadbeef'.repeat(11), '1d8bfDC5D46DC4f61D6b6115972536eBE6A8854C'],
		['00'.repeat(20), '00'.repeat(32), '', 'E33C0C7F7df4809055C3ebA6c09CFe4BaF1BD9e0'],
	])
		expect(checksum(create2(toBytes(deployer), toBytes(salt), keccak256(toBytes(code))))).toBe(address);
});

/** the address, with the slow reference */
const slowly = (t: Target, salt: Uint8Array) => {
	const hash = reference(messageOf(t, salt));
	return toHex((t.call === 'create2' ? hash : reference(createMessage(reference(proxyMessage(hash)).subarray(12)))).subarray(12));
};

test('CREATE3 like CreateX', () => {
	// what its own code gave (deployCreate3 on a local chain, called by the sender, and by another)
	const sender = toBytes('70997970c51812dc3a010c7d01b50e0d17dc79c8');
	const locked = toBytes('70997970c51812dc3a010c7d01b50e0d17dc79c8000102030405060708090a0b');
	expect(checksum(addressOf({ call: 'create3', sender }, locked))).toBe('f6675f70F40466F7b364A65E236588d59D09A013');
	expect(checksum(addressOf({ call: 'create3' }, locked))).toBe('474745f439E0160A186dF6E81a689Ee8739Dff2f');
	expect(checksum(addressOf({ call: 'create3' }, toBytes('1111111111111111111111111111111111111111aa0102030405060708090a0b')))).toBe('d904c25e3f5394a4D11E4b5f4C697AaaCd894081');
	// a locked search only makes the sender's salts
	const salt = toHex(search({ kind: 'zeros', n: 1 }, { call: 'create3', sender }).salt(0x89abcdef, 0xfedcba98));
	expect(salt.startsWith(`${toHex(sender)}00`)).toBe(true);
});

test('the shader hashes like the reference', () => {
	for (let i = 0; i < 40; i++) {
		for (const target of targets()) {
			const s = search({ kind: 'zeros', n: 1 }, target);
			const [nonce, epoch] = [0x89abcdef, 0xfedcba98];
			const address = slowly(target, s.salt(nonce, epoch));
			expect(addressOf(target, s.salt(nonce, epoch))).toBe(address);
			for (const k of count(5)) {
				const word = new DataView(toBytes(address.slice(8 * k, 8 * k + 8)).buffer).getUint32(0, true);
				for (const q of [word, word ^ 1]) {
					const plan = { key: '', words: [`w${k}`], test: `(w${k} ^ q0) == 0u`, q: [q], strict: true };
					expect(shader(plan, s.message(epoch))(nonce, 1)).toEqual(q === word ? [nonce] : []);
				}
			}
		}
	}
}, 60_000);

// (in parts, to run at the same time)
for (const [which, name] of ['CREATE2', 'locked CREATE3', 'open CREATE3'].entries()) for (const half of [1, 2]) test(`GPU and CPU find every match, no others, and as many as the odds say: ${name}, half ${half}`, () => {
	const wants = [
		{ kind: 'zeros', n: 1 }, { kind: 'zeros', n: 2 },
		{ kind: 'run', at: 'start', n: 2 }, { kind: 'run', at: 'start', n: 3 }, { kind: 'run', at: 'end', n: 2 }, { kind: 'run', at: 'end', n: 3 }, { kind: 'run', at: 'both', n: 2 },
		{ kind: 'ends', mirror: false, n: 1 }, { kind: 'ends', mirror: false, n: 2 }, { kind: 'ends', mirror: false, n: 3 },
		{ kind: 'ends', mirror: true, n: 1 }, { kind: 'ends', mirror: true, n: 2 }, { kind: 'ends', mirror: true, n: 3 },
		{ kind: 'bytes', n: 1 }, { kind: 'bytes', n: 2 },
		exact('a'), exact('', '7c'), exact('B', 'e'), exact('???????????4?1'), exact('', 'd??????????'), exact('????????????????????????9'),
		exact('xyx'), exact('xyxy'), exact('a?x', 'xx'), exact('g?????????g????????????h', 'h'), exact('xy????????zz', 'yx'),
		exact('#'), exact('', '@'), exact('@@#', '#@'), exact('1#?x????@', 'x#'), exact('######??#####?######', '???????'), exact('????????????????????????@#@'),
		anywhere('7'), anywhere('a7'), anywhere('00'), anywhere('c0F'), anywhere('abab'), anywhere('xxx'), anywhere('xyxy'), anywhere('0xx0'), anywhere('a??b'), anywhere(`e${'?'.repeat(20)}e`), anywhere(`x${'?'.repeat(37)}x`), anywhere(`1${'?'.repeat(38)}2`),
		anywhere('#'.repeat(9)), anywhere('@@@@@'), anywhere('#@#@#@#@'), anywhere('5#@?f'), anywhere('@x??x#'),
		any('dead*, a*, *b'), any('0{2}*, *11, *c0f*'), any('ab*, abc*, *ab*, *7'), any('xx*, *yy, 0*0, 12*21'), any('xyz*xyz, xyz*zyx, #{12}*, *@@@@@*'), any('aB*, *Cd, *eF*, 12*'),
		any('00*,11*,22*,33*,44*,55*,66*,77*,*88*,*99*,*aa,*bb,x*x,ab??cd*,*#@#@#@*,1x*x'),
	] as Want[];
	for (const want of wants.filter((_, i) => i % 2 === half - 1)) {
		const target = targets()[which];
		const s = search(want, target);
		const N = target.call === 'create2' ? 20000 : 5000;
		const address = (i: number) => addressOf(target, s.salt(i, 7));
		const matches = count(N).filter((i) => isAsLong(want, address(i)));
		const plan = planOf(want);
		// (upper and lower case is only looked at afterwards)
		const hits = plan.strict ? matches : count(N).filter((i) => isAsLong(withCase(want, false), address(i)));
		expect(shader(plan, s.message(7))(0, N)).toEqual(hits);
		expect(cpu({ message: s.message(7), nonce: 0, count: N, want })).toEqual(hits);
		const mean = N * oddsOf(want);
		expect(Math.abs(matches.length - mean)).toBeLessThan(within(want, mean, 0.05));
	}
}, 60_000);

test('long patterns: matches pass, near misses fail', () => {
	/** both, which have to agree */
	const testsOf = (want: Want) => {
		const [gpu, cpu] = [onGpu(planOf(want)), onCpu(want)];
		return (address: string) => {
			const is = gpu(address);
			expect(cpu(address)).toBe(is);
			return is;
		};
	};
	for (let i = 0; i < 100; i++) {
		for (let n = 4; n <= 24; n++) {
			const r = toHex(random(20));
			const cases: [Typed, string][] = [
				[{ kind: 'zeros', n }, '0'.repeat(n) + r.slice(n)],
				[{ kind: 'run', at: 'start', n }, r[0].repeat(n) + r.slice(n)],
				[{ kind: 'run', at: 'end', n }, r.slice(n) + r[0].repeat(n)],
				[{ kind: 'run', at: 'both', n }, r[0].repeat(n) + r.slice(0, 40 - 2 * n) + r[0].repeat(n)],
				[{ kind: 'ends', mirror: false, n }, r.slice(0, 40 - n) + r.slice(0, n)],
				[{ kind: 'ends', mirror: true, n }, r.slice(0, 40 - n) + reverse(r.slice(0, n))],
				...(n > 20 ? [] : [[exact(r.slice(0, n), r.slice(-n)), r] as [Typed, string]]),
				[exact(checksum(r).slice(0, n), '', true), r],
			];
			for (const [want, address] of cases) {
				if ('n' in want && want.n > lengths(want)[1]) continue;
				expect(sketch(want)).toHaveLength(40);
				const least = 'n' in want ? want.n : 1;
				expect(scoreOf(want, address)).toBeGreaterThanOrEqual(least);
				const run = testsOf(want);
				expect(run(address)).toBe(true);
				expect(matched(want, address).size).toBe(want.kind === 'ends' || ('at' in want && want.at === 'both') || ('end' in want && want.end) ? 2 * n : n);
				// other first and last digits, that aren't each other's either
				const miss = (parseInt(address[0], 16) ^ 5).toString(16) + address.slice(1, -1) + (parseInt(address[39], 16) ^ 3).toString(16);
				expect(scoreOf(want, miss)).toBeLessThan(least);
				expect(run(miss)).toBe(false);
				// the same among others, which don't match
				const [first, last] = [(parseInt(address[0], 16) ^ 10).toString(16), (parseInt(address[39], 16) ^ 12).toString(16)];
				const others: Want = { kind: 'any', wants: [exact(first), want, exact('', last)] };
				const any = testsOf(others);
				expect([any(address), isMatch(others, address), any(miss), found(others, address)]).toEqual([true, true, false, found(want, address)]);
				expect([any(first + address.slice(1)), any(address.slice(0, -1) + last)]).toEqual([true, true]);
			}
		}
	}
}, 60_000);

test('0-9 and a-f, all the way', () => {
	const pick = (from: string) => from[random(1)[0] % from.length];
	for (let i = 0; i < 300; i++) {
		// which places are which, at random; the first two rounds: all the same
		const kinds = i < 2 ? '#@'[i].repeat(40) : count(40).map(() => pick('#@?')).join('');
		const want = exact(kinds);
		const address = [...kinds].map((c) => pick(c === '#' ? '0123456789' : c === '@' ? 'abcdef' : '0123456789abcdef')).join('');
		const [gpu, cpu] = [onGpu(planOf(want)), onCpu(want)];
		// one place at a time with the other sort of digit
		for (const at of [undefined, ...count(40)]) {
			const other = at === undefined ? address : address.slice(0, at) + pick(/\d/.test(address[at]) ? 'abcdef' : '0123456789') + address.slice(at + 1);
			const ok = at === undefined || kinds[at] === '?';
			expect([scoreOf(want, other), gpu(other), cpu(other)]).toEqual([Number(ok), ok, ok]);
		}
	}
	expect(1 / oddsOf(exact('#'.repeat(40)))).toBeCloseTo(1.6 ** 40, -3);
});

test('a word anywhere, at every place', () => {
	const pick = (from: string) => from[random(1)[0] % from.length];
	for (const word of ['c0ffee', 'dead?beef', 'xyxyxy', '0000000', '1#@#@x??x@1', 'abcdef0123456789abc', `7a${'?'.repeat(20)}#4x@@x`, '#'.repeat(25), `f${'?'.repeat(30)}12x45x`, '0123456789'.repeat(4)]) {
		const want = anywhere(word);
		const [gpu, cpu] = [onGpu(planOf(want)), onCpu(want)];
		for (const at of count(41 - word.length)) {
			const x = pick('0123456789abcdef');
			const text = [...word].map((c) => (c === 'x' ? x : c === 'y' ? '3' : c === '#' ? pick('0123456789') : c === '@' ? pick('abcdef') : c === '?' ? pick('0123456789abcdef') : c));
			const r = toHex(random(20));
			const address = r.slice(0, at) + text.join('') + r.slice(at + word.length);
			expect([scoreOf(want, address), gpu(address), cpu(address)]).toEqual([1, true, true]);
			const places = count(word.length).filter((i) => word[i] !== '?').map((i) => at + i);
			expect(places.every((i) => matched(want, address).has(i))).toBe(true);
			// any one digit changed: all three have to agree on whether it's still there
			for (const i of count(40)) {
				const other = address.slice(0, i) + pick('0123456789abcdef') + address.slice(i + 1);
				const is = scoreOf(want, other) === 1;
				expect([other, gpu(other), cpu(other)]).toEqual([other, is, is]);
			}
		}
		expect(sketch(want)).toHaveLength(40);
	}
	const address = '5aaeb6053f3e94c9b9a09f33669435e7ef1beaed';
	expect([scoreOf(anywhere('E7Ef1B', true), address), scoreOf(anywhere('e7Ef1B', true), address), scoreOf(anywhere('e7eF1b'), address)]).toEqual([1, 0, 1]);
	expect([...matched(anywhere('aae'), address)]).toEqual([1, 2, 3]);
	expect(oddsOf(anywhere('c0ffee')) / (35 / 16 ** 6)).toBeCloseTo(1, 4);
	expect(oddsOf(anywhere('c0ffee', true)) / (35 / 2 ** 29)).toBeCloseTo(1, 4);
});

test('upper and lower case', () => {
	const address = '5aaeb6053f3e94c9b9a09f33669435e7ef1beaed';
	expect(checksum(address)).toBe('5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed');
	expect(scoreOf(exact('5aAe', 'Aed', true), address)).toBe(1);
	expect(scoreOf(exact('5AAe', '', true), address)).toBe(0);
	expect(scoreOf(exact('5AAe'), address)).toBe(1);
	expect(oddsOf(exact('5aAe', '', true))).toBe(16 ** -4 * 2 ** -3);
});

test('typed patterns', () => {
	const is = (text: string, want: Want) => expect([text, parsePattern(text)]).toEqual([text, { want }]);
	is('00000000', { kind: 'zeros', n: 8 });
	is('0x0000*', { kind: 'zeros', n: 4 });
	is('xxxxxxxx', { kind: 'run', at: 'start', n: 8 });
	is('xx', { kind: 'run', at: 'start', n: 2 });
	is('...zzzz', { kind: 'run', at: 'end', n: 4 });
	is('*zz', { kind: 'run', at: 'end', n: 2 });
	is('zzz…zzz', { kind: 'run', at: 'both', n: 3 });
	is('x*x', { kind: 'ends', mirror: false, n: 1 });
	is('wxyz*wxyz', { kind: 'ends', mirror: false, n: 4 });
	is('0x1234…abcd', exact('1234', 'abcd'));
	is('0x wxyz ... zyxw', { kind: 'ends', mirror: true, n: 4 });
	is('dead*beef', exact('dead', 'beef'));
	is('0000*0000', exact('0000', '0000'));
	is('*0000', exact('', '0000'));
	is('dEaD*', exact('dEaD', '', true));
	is('DEAD', exact('DEAD'));
	is('12??56', exact('12??56'));
	is('5aaeb6053f3e94c9b9a09f33669435e7ef1beaed', exact('5aaeb6053f3e94c9b9a09f33669435e7ef1beaed'));
	is('dead*xxxx', exact('dead', 'xxxx'));
	is('XYxy', exact('xyxy'));
	is('xx*xxx', exact('xx', 'xxx'));
	is('xxyy*xxyy', exact('xxyy', 'xxyy'));
	is('wxyz*wxzy', exact('wxyz', 'wxzy'));
	is('#{40}', exact('#'.repeat(40)));
	is('0x@{4}*1{3}#', exact('@@@@', '111#'));
	is('0{8}', { kind: 'zeros', n: 8 });
	is('w{3}*w{3}', { kind: 'run', at: 'both', n: 3 });
	is('dE{2}', exact('dEE', '', true));
	is('*c0ffee*', anywhere('c0ffee'));
	is('0x*C0FFEE*', anywhere('C0FFEE'));
	is('...dEaD...', anywhere('dEaD', true));
	is('*0{6}*', anywhere('000000'));
	is('*xx*', anywhere('xx'));
	is('*1?@#*', anywhere('1?@#'));
	const several = (text: string, ...wants: Typed[]) => is(text, { kind: 'any', wants });
	several('dead*, beef*, *c0ffee*', exact('dead'), exact('beef'), anywhere('c0ffee'));
	several('0xdead*,0x*BEEF*,,', exact('dead'), anywhere('BEEF'));
	several('00*,xx*,xy*yx,dEaD*', { kind: 'zeros', n: 2 }, { kind: 'run', at: 'start', n: 2 }, { kind: 'ends', mirror: true, n: 2 }, exact('dEaD', '', true));
	is('dead*,', exact('dead'));
	is(' , 0000*', { kind: 'zeros', n: 4 });
	is('0{24}', { kind: 'zeros', n: 24 });
	expect(parsePattern('dead*, be!f')).toEqual({ error: "be!f: ! isn't a digit, a letter, #, @ or ?" });
	for (const text of ['k', '*x', 'xy*', 'x?y*z', '*x*']) expect([text, parsePattern(text)]).toEqual([text, { error: 'That matches every address: repeat a letter, like zz' }]);
	for (const text of ['', ' ', '0x', '*', '????', ',', 'dead*, *']) expect([text, parsePattern(text)]).toEqual([text, { error: '' }]);
	expect(parsePattern(Array(MOST).fill('dead*').join())).toHaveProperty('want');
	for (const text of [',', ' , ,', 'dead*, x', 'dead*, 1*2*3', Array(MOST + 1).fill('dead*').join(), '', '0x', '*', '????', 'x', '*x', 'xy', 'xy*', 'x?y*z', '1*2*3', 'dead!', '0'.repeat(41), '0'.repeat(25), 'x'.repeat(21), 'x{15}*x{15}', '#{41}', '#{', '{4}', '#{4', '#{100}', '?{4}', '#*#*#', '**', '*x*', '*?*', '*a*b', 'a*b*', '*a*b*', `*${'a'.repeat(41)}*`]) expect([text, 'error' in parsePattern(text)]).toEqual([text, true]);
	// what's shown for a pattern is what to type for it
	for (const n of [2, 4, 8, 10])
		for (const want of [
			{ kind: 'zeros', n }, { kind: 'run', at: 'start', n }, { kind: 'run', at: 'end', n }, { kind: 'run', at: 'both', n },
			{ kind: 'ends', mirror: false, n }, { kind: 'ends', mirror: true, n }, exact('dead', 'beef'), exact('1?2', ''), exact('', '1???3'), exact('xyxy', 'a?x'), exact('#@1', '@'), exact('#'.repeat(40)), exact('@'.repeat(12), '#'.repeat(9)), anywhere('c0ffee'), anywhere('dEaD', true), anywhere('#'.repeat(12)), anywhere('x??x'), any('dead*, *beef, *c0fFee*, 0000*, x*x'),
		] as Want[])
			is(patternText(want), want);
});

test('several at once: the odds, which one it was, and upper and lower case', () => {
	const odds = (text: string) => oddsOf(any(text));
	// what another one has in it adds nothing
	for (const [text, same] of [['dead*, dead1*', 'dead*'], ['dead1*, dead*, DEAD*', 'dead*'], ['*dead*, dead*, *dead, 12*dead', '*dead*'], ['*c0ff*, *c0ffee*', '*c0ff*'], ['0000*, xxxx*, x??x*', 'x??x*'], ['dEaD*, dead*', 'dead*'], ['#{4}*, 1234*', '#{4}*'], ['????1*, 12??1*', '????1*']]) expect([text, odds(text) / odds(same)]).toEqual([text, expect.closeTo(1, 9)]);
	expect(odds('dead*, dEaD*') / odds('dead*')).toBeCloseTo(1, 9);
	// the others add up
	expect(odds('dead*, beef*, *f00d') * 16 ** 4).toBeCloseTo(3, 3);
	expect(odds('dead*, *dead*') * 16 ** 4).toBeCloseTo(37, 1);
	expect(odds('dEaD*, 1234*') * 16 ** 4).toBeCloseTo(1 + 1 / 16, 3);
	expect(odds('dead*, dead1*, dea*') * 16 ** 3).toBeCloseTo(1, 9);
	const address = 'deadbeef3f3e94c9b9a09f33669435e7ef1beaed';
	const want = any('beef*, dea*, 00*, *aed, *f3f3*, 1*1');
	expect(found(want, address)).toEqual({ kind: 'any', wants: [exact('dea'), exact('', 'aed'), anywhere('f3f3')] });
	expect([...matched(want, address)].toSorted((a, b) => a - b)).toEqual([0, 1, 2, 7, 8, 9, 10, 37, 38, 39]);
	expect(found(any('beef*, 0*'), `000${address.slice(3)}`)).toEqual({ kind: 'zeros', n: 3 });
	expect(['dEaD*, beef*', 'dead*, beef*', 'dEaD*, bEEf*', '12*, xx*', '12*, dEaD*'].map((x) => caseOf(any(x)))).toEqual(['some', 'none', 'all', undefined, 'all']);
	expect(patternText(withCase(any('DEAD*, 12*, *Beef'), true))).toBe('DEAD*, 12*, *Beef');
	expect(patternText(withCase(any('DEAD*, 12*, *Beef'), false))).toBe('dead*, 12*, *beef');
	for (const want of [{ kind: 'zeros', n: 1 }, { kind: 'run', at: 'both', n: 2 }, { kind: 'ends', mirror: true, n: 1 }, { kind: 'bytes', n: 1 }] as Extract<Want, { n: number }>[]) {
		expect(suggested(want)).toBeWithin(...lengths(want));
		// (what's suggested takes a slow GPU a minute at most)
		expect(1 / oddsOf({ ...want, n: suggested(want) })).toBeLessThan(2 ** 30);
	}
});

test('a search raises the bar at every match, or stops after some', async () => {
	const slot = async (batch: Parameters<typeof cpu>[0]) => cpu(batch);
	const engine = { kind: 'cpu', name: '', slots: [slot, slot], grain: 256, first: 4096, most: 4096, ms: 50, gentle: { slots: 1, ms: 50, rest: 0 }, lost: () => false } as const;
	const start = (want: Want, limit?: number, until = Infinity, target = targets()[0]) => {
		const hits: { address: string; salt: string; want: Want }[] = [];
		const prefix = random(20);
		const s: Search = new Search({ target, prefix, want, limit, onHit: (hit) => hits.push(hit) > until - 1 && s.pause() });
		return { s, hits, prefix, run: () => s.run({ ...engine, slots: [...engine.slots] }) };
	};
	const up = start({ kind: 'zeros', n: 1 }, undefined, 3);
	await up.run();
	expect(up.s.done).toBe(false);
	const lengths = up.hits.map((x) => (x.want as { n: number }).n);
	expect(lengths).toEqual([...new Set(lengths)].toSorted((a, b) => a - b));
	for (const { address, salt } of up.hits) {
		expect(slowly(up.s.options.target, toBytes(salt))).toBe(address);
		expect(salt.startsWith(toHex(up.prefix))).toBe(true);
	}
	const five = start({ kind: 'zeros', n: 2 }, 5);
	await five.run();
	expect([five.hits.length, five.s.done, five.s.running]).toEqual([5, true, false]);
	for (const target of targets().slice(1)) {
		const { s, hits, run } = start({ kind: 'zeros', n: 2 }, 3, undefined, target);
		await run();
		expect(hits).toHaveLength(3);
		for (const { address, salt } of hits) expect([address, address.slice(0, 2)]).toEqual([slowly(s.options.target, toBytes(salt)), '00']);
	}
	const one = start(exact('a', 'b'), 1);
	await one.run();
	expect(one.hits).toHaveLength(1);
	expect(one.hits[0].address).toMatch(/^a.*b$/);
});

test('a search stops when its time is up, with the best until then', async () => {
	const slot = async (batch: Parameters<typeof cpu>[0]) => {
		// (so that what was asked for in time comes back too late)
		await new Promise((f) => setTimeout(f, 20));
		return cpu(batch);
	};
	const engine = { kind: 'cpu', name: '', slots: [slot, slot], grain: 256, first: 4096, most: 4096, ms: 50, gentle: { slots: 1, ms: 50, rest: 0 }, lost: () => false } as const;
	const go = async (want: Want, time: number, limit?: number) => {
		const hits: { address: string; want: Want }[] = [];
		const s: Search = new Search({ target: targets()[0], want, limit, time, onHit: (hit) => hits.push(hit) });
		await s.run({ ...engine, slots: [...engine.slots] });
		return { s, hits };
	};
	// one batch each, which counts, though it comes back after the time
	const late = await go({ kind: 'zeros', n: 1 }, 1);
	expect([late.s.timeUp, late.s.done, late.s.running, late.s.tries]).toEqual([true, true, false, 8192]);
	expect(late.hits.length).toBeGreaterThan(0);
	const lengths = late.hits.map((x) => (x.want as { n: number }).n);
	expect(lengths).toEqual([...new Set(lengths)].toSorted((a, b) => a - b));
	// nothing to find, and with a limit what comes first
	const none = await go({ kind: 'zeros', n: 20 }, 60);
	expect([none.s.timeUp, none.s.done, none.s.found, none.s.ms >= 60]).toEqual([true, true, 0, true]);
	const first = await go(exact('a', ''), 1e6, 1);
	expect([first.s.timeUp, first.s.done, first.hits.length]).toEqual([false, true, 1]);
	// a pause doesn't count
	const s: Search = new Search({ target: targets()[0], want: { kind: 'zeros', n: 20 }, time: 80, onHit() {} });
	const over = s.run({ ...engine, slots: [...engine.slots] });
	s.pause();
	await over;
	const { ms } = s;
	await new Promise((f) => setTimeout(f, 100));
	expect([s.done, s.ms]).toEqual([false, ms]);
	await s.run({ ...engine, slots: [...engine.slots] });
	expect([s.done, s.timeUp, s.ms >= 80]).toEqual([true, true, true]);
	await s.run({ ...engine, slots: [...engine.slots] });
	expect(s.running).toBe(false);
});

test('what to expect of a time', () => {
	expect(chanceOf({ kind: 'zeros', n: 1 }, 2)).toBeCloseTo(1 - (15 / 16) ** 2, 12);
	// (too unlikely for 1 - odds to be anything but 1)
	expect(chanceOf({ kind: 'zeros', n: 20 }, 1e6) / (1e6 * 16 ** -20)).toBeCloseTo(1, 6);
	const wants: Extract<Want, { n: number }>[] = [{ kind: 'zeros', n: 1 }, { kind: 'zeros', n: 9 }, { kind: 'run', at: 'both', n: 2 }, { kind: 'run', at: 'end', n: 3 }, { kind: 'ends', mirror: true, n: 1 }, { kind: 'bytes', n: 1 }];
	for (const w of wants) for (const salts of [10, 1e4, 2e11, 1e40]) {
		const [good, lucky] = expected(w, salts);
		const all = Array.from({ length: lengths(w)[1] - w.n + 1 }, (_, i) => w.n + i).filter((n) => chanceOf({ ...w, n }, salts) >= 0.5);
		expect(good.want).toEqual({ ...w, n: Math.max(w.n, ...all) });
		expect(good.chance).toBe(chanceOf(good.want, salts));
		if (good.want.n === lengths(w)[1]) expect(lucky).toBeUndefined();
		else expect([lucky!.want.n, lucky!.chance < 0.5]).toEqual([good.want.n + 1, true]);
		expect(short(good.want)).toContain(String(good.want.n));
	}
	// 10 minutes of an M4 Max
	expect(expected({ kind: 'zeros', n: 6 }, 350e6 * 600).map((x) => `${short(x!.want)} ${Math.round(100 * x!.chance)}`)).toEqual(['9 zeros 95', '10 zeros 17']);

	const zeros: Settings['wants']['zeros'] = { kind: 'zeros', n: 3 };
	const of = (x: Partial<Settings>) => stopOf({ kind: 'zeros', wants: { zeros, exact: exact('a', 'b') }, limit: 7, time: 2, ...x } as Settings);
	expect(of({ after: 'longer', by: 'hours' })).toEqual({});
	expect(of({ after: 'stop', by: 'salts' })).toEqual({ limit: 7 });
	expect(of({ after: 'stop', by: 'minutes' })).toEqual({ seconds: 120 });
	expect(of({ after: 'stop', by: 'hours', time: 0 })).toEqual({ seconds: 3600 });
	expect(of({ after: 'stop', by: 'days' })).toEqual({ seconds: 172800 });
	expect(of({ after: 'longer', by: 'salts', limit: 0, kind: 'exact' })).toEqual({ limit: 1 });
	expect(of({ after: 'longer', by: 'hours', kind: 'exact' })).toEqual({ limit: 1, seconds: 7200 });
});

test('how it is going, in the tab', () => {
	const zeros: Want = { kind: 'zeros', n: 8 };
	const word = exact('dead', 'beef');
	const is = (p: Parameters<typeof titleOf>[0], title: string) => expect(titleOf(p)).toBe(title);
	const [on, paused, done] = [{ running: true, done: false }, { running: false, done: false }, { running: false, done: true }];
	is(undefined, 'Hexcavator');
	is({ ...on, found: 0 }, 'Digging · Hexcavator');
	is({ ...on, found: 0, left: 7200 }, 'Digging, 2h left · Hexcavator');
	is({ ...on, found: 2, best: zeros }, '8 zeros, digging · Hexcavator');
	is({ ...on, found: 2, best: zeros, left: 45 * 60 }, '8 zeros, 45m left · Hexcavator');
	is({ ...on, found: 2, best: zeros, left: 0 }, '8 zeros, 0s left · Hexcavator');
	is({ ...on, found: 2, best: zeros, limit: 5 }, '2 of 5, digging · Hexcavator');
	is({ ...paused, found: 0, left: 60 }, 'Paused · Hexcavator');
	is({ ...paused, found: 2, best: zeros, left: 60 }, 'Paused, 8 zeros · Hexcavator');
	is({ ...paused, found: 2, best: zeros, error: true }, 'Stopped, 8 zeros · Hexcavator');
	is({ ...done, found: 2, best: zeros, left: 0 }, 'Found 8 zeros · Hexcavator');
	is({ ...done, found: 1, best: word, limit: 1 }, 'Found dead*beef · Hexcavator');
	is({ ...done, found: 5, best: word, limit: 5 }, 'Found 5 of 5 · Hexcavator');
	is({ ...done, found: 0, left: 0 }, 'Nothing found · Hexcavator');
	expect([0.4, 59, 89, 91, 5399, 5401, 86400 * 1.4, 86400 * 3, 31557600 * 2].map(formatShort)).toEqual(['0s', '59s', '89s', '2m', '90m', '2h', '34h', '3d', '2y']);
});

test("a repeated digit isn't an x, but can be typed as one", () => {
	for (const [text, same] of [['xxxxxxxx*', 'zzzzzzzz*'], ['*xxxxxxxx', '*zzzzzzzz'], ['xxxx*xxxx', 'zzzz*zzzz'], ['zzzzzzzz*', 'zzzzzzzz*']]) {
		const parsed = parsePattern(text);
		expect('want' in parsed && patternText(parsed.want)).toBe(same);
		expect(parsePattern(same)).toEqual(parsed);
	}
});

test('links: what one has is what was searched for, and nothing else changes', () => {
	const [a, b] = [`0x${checksum(toHex(random(20)))}`, `0x${checksum(toHex(random(20)))}`];
	const settings = (more: Partial<Settings> = {}, want: Want = { kind: 'zeros', n: 6 }): Settings => {
		const wants: Settings['wants'] = {
			zeros: { kind: 'zeros', n: 3 }, run: { kind: 'run', at: 'start', n: 3 }, ends: { kind: 'ends', mirror: false, n: 3 }, bytes: { kind: 'bytes', n: 3 },
			exact: { kind: 'exact', start: '123', end: '', matchCase: false },
		};
		return { call: 'create2', locked: true, sender: a, deployer: b, given: 'code', code: '0x6001', args: '', hash: '', prefix: '', hook: false, flags: 0xc0, after: 'stop', by: 'salts', limit: 7, time: 10, gentle: true, speeds: { x: 1 }, ...more, kind: rowOf(want), wants: { ...wants, [rowOf(want)]: want } };
	};
	const codeHash = toHex(keccak256(toBytes('6001')));
	const link = (s: Settings) => linkOf(s, s.code === '0x6001' ? codeHash : undefined);
	const wants: Want[] = [
		{ kind: 'zeros', n: 8 }, { kind: 'run', at: 'both', n: 4 }, { kind: 'ends', mirror: true, n: 4 }, { kind: 'bytes', n: 5 },
		exact('dead', 'beef'), exact('dEaD', '', true), exact('DEAD', '', true), exact('#'.repeat(40)), exact('1?2', '@#x?x'), anywhere('c0ffee'), anywhere('C0FFEE', true), anywhere('@'.repeat(12)),
		any('dead*, *beef, *c0ffee*'), any('dEaD*, beef*, 0000*'), withCase(any('DEAD*, bEEF*, 12*'), true),
	];
	const setups: Partial<Settings>[] = [{}, { prefix: a }, { given: 'hash', hash: `0x${'ab'.repeat(32)}` }, { given: 'hash', hash: '0xnope' }, { given: 'hash' }, { deployer: '' }, { deployer: 'a b&c=d#e' }, { code: '0x600' }, { call: 'create3' }, { call: 'create3', locked: false }, { call: 'create3', sender: '' }];
	const theirs = settings({ deployer: a, sender: b, code: '0x6002', prefix: '0x99', limit: 2, gentle: false }, { kind: 'zeros', n: 1 });
	for (const want of wants)
		for (const setup of setups) {
			const s = settings(setup, want);
			const at = link(s);
			expect(new URL(at, 'https://raffy.xyz/hexcavator/').hash).toBe(at);
			// a reload changes nothing
			const own = readLink(at, s);
			expect([{ ...s, ...own.patch }, own.typed]).toEqual([s, undefined]);
			// someone else has the same search then, and the rest as it was
			const t = { ...theirs, ...readLink(at, theirs).patch };
			expect(t.wants[t.kind]).toEqual(want);
			expect(t.call).toBe(s.call);
			if (s.call === 'create3') expect([t.locked, t.locked ? t.sender : '']).toEqual([s.locked, s.locked ? s.sender : '']);
			else expect([t.deployer, t.prefix]).toEqual([s.deployer, s.prefix]);
			if (s.call === 'create2' && s.code === '0x6001') expect([t.given, t.hash]).toEqual(['hash', s.given === 'hash' ? s.hash : `0x${codeHash}`]);
			expect([t.code, t.limit, t.after, t.gentle, t.speeds]).toEqual([theirs.code, theirs.limit, theirs.after, theirs.gentle, theirs.speeds]);
			if (s.code === '0x6001') expect(link(t)).toBe(at);
			// a hook, and none, whatever they had before
			expect([t.hook, wantOf(s) === s.wants[s.kind], link({ ...s, flags: 0x3fff })]).toEqual([false, true, at]);
			const hooked = { ...s, hook: true, flags: 0x20c0 };
			const mine = link(hooked);
			expect(new URL(mine, 'https://raffy.xyz/hexcavator/').hash).toBe(mine);
			expect({ ...hooked, ...readLink(mine, hooked).patch }).toEqual(hooked);
			expect(wantOf({ ...theirs, ...readLink(mine, theirs).patch })).toEqual({ ...want, hook: 0x20c0 });
			expect(wantOf({ ...hooked, ...readLink(at, hooked).patch })).toEqual(want);
		}
	expect(link(settings({ call: 'create3', hook: true }, { kind: 'zeros', n: 4 }))).toBe(`#p=0000*&hook=0x00c0&create3=${a}`);
	expect(readLink('#p=1*2*3&hook=0x0080', theirs)).toEqual({ patch: { hook: true, flags: 0x80 }, typed: '1*2*3' });
	expect(readLink('#p=00*&hook=0x4000', theirs).patch).not.toHaveProperty('hook');
	expect(readLink('#create3=anyone', { ...theirs, hook: true }).patch).not.toHaveProperty('hook');
	expect(link(settings({ call: 'create3' }, anywhere('c0ffee')))).toBe(`#p=*c0ffee*&create3=${a}`);
	expect(link(settings({ call: 'create3', locked: false }, exact('dEaD', '', true)))).toBe('#p=dEaD*&create3=anyone');
	expect(link(settings({ call: 'create3', locked: false }, exact('DEAD', '', true)))).toBe('#p=DEAD*&case=1&create3=anyone');
	expect(link(settings({ call: 'create3', locked: false }, any('dead*, beef*, *c0ffee*')))).toBe('#p=dead*,beef*,*c0ffee*&create3=anyone');
	expect(link(settings({}, exact('dead', 'beef')))).toBe(`#p=dead*beef&create2=${b}&hash=0x${codeHash}`);
	// other links, and broken ones: an entry that's wrong is shown, what isn't one does nothing
	for (const [text, patch, typed] of [['', {}], ['#', {}], ['#hello', {}], ['#p=1*2*3', {}, '1*2*3'], ['#bytes=99', {}], ['#bytes=x', {}], ['#p=%zz', {}, '%zz'], ['#create3=anyone', { call: 'create3', locked: false }], ['#create3=', { call: 'create3', locked: true, sender: '' }]] as [string, object, string?][])
		expect([text, readLink(text, theirs)]).toEqual([text, { patch, typed }]);
});

test("a hook's flags: the GPU and the CPU agree, and as many match as the odds say", () => {
	/** an address with these flags */
	const hooked = (address: string, flags: number) => address.slice(0, 36) + ((parseInt(address.slice(36), 16) & ~FLAGS) | flags).toString(16).padStart(4, '0');
	const wants = [
		{ kind: 'zeros', n: 1 }, { kind: 'run', at: 'start', n: 2 }, { kind: 'run', at: 'end', n: 2 }, { kind: 'run', at: 'end', n: 5 }, { kind: 'run', at: 'both', n: 2 }, { kind: 'run', at: 'both', n: 4 },
		{ kind: 'ends', mirror: false, n: 1 }, { kind: 'ends', mirror: false, n: 2 }, { kind: 'ends', mirror: true, n: 2 }, { kind: 'bytes', n: 1 }, { kind: 'bytes', n: 2 }, { kind: 'bytes', n: 3 },
		exact('a'), exact('', 'c0'), exact('', '0??0'), exact('', 'C???', true), exact('B', '#', true), exact('xy', 'x'), exact('', 'x??x'), exact('', '@#'), exact('', '1@??'),
		anywhere('7'), anywhere('c0'), anywhere('00c'), anywhere('xx'), anywhere('0c0'), anywhere('#'.repeat(7)), anywhere(`1${'?'.repeat(36)}c`), anywhere(`x${'?'.repeat(38)}x`),
		any('a*, *b, 0*'), any('*c0, 1*'), any('xx*, *a7*, *xx'),
	] as Want[];
	const N = 4000;
	const some = count(N).map(() => toHex(random(20)));
	for (const flags of [0xc0, 0, FLAGS, 0x20c0, 0x1111, 0x2000, 0x0a7]) {
		const addresses = some.map((x) => hooked(x, flags));
		for (const want of wants) {
			const w: Want = { ...want, hook: flags };
			const [plan, cpu] = [planOf(w), onCpu(w)];
			const gpu = onGpu(plan);
			// (how many: only what passes is looked at the slow way, once both are known to be right for the first few hundred)
			const matches = addresses.filter((x) => cpu(x) && isAsLong(want, x)).length;
			const bad: unknown[] = [];
			const check = (what: string, address: string, ok: boolean) => ok || bad.push([what, address]);
			for (const [i, address] of addresses.slice(0, 400).entries()) {
				const is = isAsLong(want, address);
				check('score', address, isMatch(w, address) === isMatch(want, address));
				const passes = is || (!plan.strict && isAsLong(withCase(want, false), address));
				check('GPU', address, gpu(address) === passes);
				check('CPU', address, cpu(address) === passes);
				if (!is) continue;
				// any one of the 14 bits is wrong
				const wrong = hooked(address, flags ^ (1 << (i % 14)));
				check('wrong bit', wrong, !isMatch(w, wrong) && !gpu(wrong) && !cpu(wrong));
				check('found', address, Bun.deepEquals(found(w, address), { ...found(want, address), hook: flags }));
				check('matched', address, [36, 37, 38, 39].every((k) => matched(w, address).has(k)));
			}
			expect([flags, want, bad.slice(0, 3)]).toEqual([flags, want, []]);
			const mean = N * oddsOf(w) * 2 ** 14;
			expect([flags, want, matches, mean, Math.abs(matches - mean) < within(want, mean, 0.1)]).toEqual([flags, want, matches, mean, true]);
			// no odds: there's none, which is said
			if (want.kind !== 'any') expect(clashOf(w) === undefined).toBe(oddsOf(w) > 0);
			expect(sketch(w)).toHaveLength(40);
			expect(sketch(w).slice(37)).toMatch(new RegExp(flagsText(flags).slice(-3), 'i'));
			expect(patternText(w)).toBe(patternText(want));
		}
	}
	// hashed, by the shader and by the CPU: with the flags that one of them has
	for (const target of targets()) {
		const N = 3000;
		const s = search({ kind: 'zeros', n: 1 }, target);
		const addresses = count(N).map((i) => addressOf(target, s.salt(i, 7)));
		const one = addresses[N >> 1];
		const w: Want = { ...exact(one[0]), hook: parseInt(one.slice(36), 16) & FLAGS };
		const hits = count(N).filter((i) => isMatch(w, addresses[i]));
		expect(hits).toContain(N >> 1);
		expect(shader(planOf(w), s.message(7))(0, N)).toEqual(hits);
		expect(cpu({ message: s.message(7), nonce: 0, count: N, want: w })).toEqual(hits);
	}
}, 60_000);

test("a hook's flags: names, on and off, and what's shown", () => {
	// as in Hooks.sol: the bit of each
	const all = ACTIONS.flatMap((x) => [...x.before, ...x.after]);
	expect(Object.fromEntries(all.map((x) => [x.name, x.bit]))).toEqual({
		beforeInitialize: 13, afterInitialize: 12, beforeAddLiquidity: 11, afterAddLiquidity: 10, beforeRemoveLiquidity: 9, afterRemoveLiquidity: 8, beforeSwap: 7, afterSwap: 6, beforeDonate: 5, afterDonate: 4,
		beforeSwapReturnDelta: 3, afterSwapReturnDelta: 2, afterAddLiquidityReturnDelta: 1, afterRemoveLiquidityReturnDelta: 0,
	});
	/** isValidHookAddress, as far as the deltas go */
	const valid = (flags: number) => [[3, 7], [2, 6], [1, 10], [0, 8]].every(([delta, needs]) => !has(flags, delta) || has(flags, needs));
	for (const flags of count(FLAGS + 1).filter((x) => x % 7 === 0 && valid(x)))
		for (const { bit } of all) {
			const next = toggle(flags, bit);
			expect([valid(next), has(next, bit)]).toEqual([true, !has(flags, bit)]);
			expect(readFlags(flagsText(next))).toBe(next);
		}
	expect([toggle(0, 3), toggle(0x88, 7), withNeeded(0b1111)]).toEqual([0x88, 0, 0x5cf]);
	expect(['0xc0', '0x00C0', '0x8', '0x4000', '0x', 'c0', '', undefined, '0x000c0', '-1'].map((x) => readFlags(x))).toEqual([0xc0, 0xc0, 0x88, undefined, undefined, undefined, undefined, undefined, undefined, undefined]);

	const hook = 0xc0;
	const zeros: Want = { kind: 'zeros', n: 4, hook };
	expect(sketch(zeros)).toBe(`0000${'·'.repeat(33)}0c0`);
	expect(sketch({ kind: 'ends', mirror: false, n: 4, hook })).toBe(`w0c0${'·'.repeat(32)}w0c0`);
	expect(sketch({ kind: 'ends', mirror: true, n: 2, hook })).toBe(`0c${'·'.repeat(35)}0c0`);
	expect(describe(zeros)).toBe('4 leading zeros, as a Uniswap v4 hook (0x00c0)');
	expect([short(zeros), short({ kind: 'bytes', n: 3, hook })]).toEqual(['4 zeros', '3 zero bytes']);
	expect(1 / oddsOf(zeros)).toBeCloseTo(16 ** 4 * 2 ** 14, 0);
	expect([exact('', 'beef'), exact('#'.repeat(40)), { kind: 'run', at: 'end', n: 4 } as Want].map((w) => clashOf({ ...w, hook }))).toEqual([exact('', 'beef'), exact('#'.repeat(40)), { kind: 'run', at: 'end', n: 4 }].map((w) => ({ ...w, hook })) as Want[]);
	expect(clashOf({ ...any('dead*, *beef'), hook })).toEqual(exact('', 'beef'));
	expect([clashOf(exact('', 'beef')), clashOf({ ...exact('', '00c0'), hook }), clashOf({ ...any('dead*, *c0'), hook })]).toEqual([undefined, undefined, undefined]);
	for (const w of [{ kind: 'zeros', n: 1 }, { kind: 'run', at: 'start', n: 2 }, { kind: 'ends', mirror: false, n: 1 }, { kind: 'bytes', n: 1 }] as Extract<Want, { n: number }>[]) {
		const usual = suggested({ ...w, hook });
		expect(usual).toBeWithin(...lengths(w));
		expect(1 / oddsOf({ ...w, n: usual, hook })).toBeLessThanOrEqual(2 ** 30);
		// a longer one each time, and still a hook
		expect(expected({ ...w, hook }, 1e12).map((x) => x?.want.hook)).toEqual([hook, hook]);
	}
});

test('exported salts are enough to get their addresses again', () => {
	const want: Want = { kind: 'zeros', n: 1 };
	const [deployer, hash, sender] = [toHex(random(20)), toHex(random(32)), random(20)];
	const plain = random(32);
	const locked = Uint8Array.from([...sender, 0, ...random(11)]);
	const targets: [Target, Uint8Array][] = [
		[{ call: 'create2', deployer: toBytes(deployer), hash: toBytes(hash) }, plain],
		[{ call: 'create3' }, plain],
		[{ call: 'create3', sender }, locked],
	];
	const list = exported(
		targets.map(([t, salt]) => ({
			address: addressOf(t, salt),
			salt: toHex(salt),
			want,
			deployer: t.call === 'create2' ? deployer : CREATEX,
			hash: t.call === 'create2' ? hash : '',
			create3: t.call === 'create3' ? { sender: t.sender && toHex(t.sender) } : undefined,
			took: { ms: 1234.5678, tries: 5 },
			time: 0,
		})),
	);
	const file = JSON.parse(JSON.stringify(list)) as { [k: string]: string }[];
	expect(file.map((x) => x.type)).toEqual(['CREATE2', 'CREATE3', 'CREATE3']);
	for (const x of file) {
		const t: Target = x.type === 'CREATE2' ? { call: 'create2', deployer: toBytes(x.deployer), hash: toBytes(x.initCodeHash) } : { call: 'create3', sender: x.deployer ? toBytes(x.deployer) : undefined };
		expect(x.address).toBe(`0x${checksum(addressOf(t, toBytes(x.salt)))}`);
	}
	expect([file[1].factory, file[1].deployer, file[0].factory]).toEqual([`0x${checksum(CREATEX)}`, undefined as never, undefined as never]);
	expect(list[0]).toMatchObject({ seconds: 1.235, tried: 5, found: '1970-01-01T00:00:00.000Z' });
});

test('colored code is still the same code', () => {
	const [address, salt] = [toHex(random(20)), toHex(random(32))];
	const all = [...FACTORIES, CREATE3].flatMap((f) => snippets({ address, salt, want: { kind: 'zeros', n: 1 }, deployer: f.address.slice(2).toLowerCase(), hash: '', create3: f === CREATE3 ? {} : undefined, time: 0 }));
	expect(all).toHaveLength(8);
	for (const { name, code } of all) {
		const tokens = tokensOf(code);
		expect(tokens.map((x) => x.text).join('')).toBe(code);
		const of = (kind?: string) => tokens.filter((x) => x.kind === kind).map((x) => x.text);
		// the salt is one number (with cast there's a deployer that has the init code right after it)
		expect(of('number')).toContain(`0x${salt}`);
		if (name === 'cast') expect([of('keyword'), of('variable').slice(1)]).toEqual([['cast', '--rpc-url', '--account'], ['$RPC_URL', '$ACCOUNT']]);
		else expect([of('type').includes('MyContract'), of('function').includes('require'), of('variable')]).toEqual([true, true, []]);
		// what's left are names and signs
		expect(of().join(' ')).not.toMatch(/"|0x|\$|\/\*/);
	}
	expect(tokensOf('')).toEqual([]);
});

test('gas saved: 12 for each zero byte, wherever it is', () => {
	// (the difference in gas used that anvil has for a call with each of these, to the first one)
	for (const [address, gas] of [
		['1111111111111111111111111111111111111111', 0],
		['0000000011111111111111111111111111111111', 48],
		['1100110011110011111111110011111111111111', 48],
		['0000000111111111111111111111111111111111', 36],
		['0111011101110111111111111111111111111111', 0],
	] as const)
		expect(gasSaved(address)).toBe(gas);
});

test('hexspeak: every spelling of a word, and none if a letter has no digit', () => {
	const of = (word: string) => spellings(lettersOf(word));
	expect(of('leet')).toEqual(['1ee7', '1e37', '13e7', '1337']);
	expect(of('Bad Goose')[0]).toBe('bad6005e');
	expect([of('1337'), of('uniswap'), waysOf(lettersOf('uniswap'))]).toEqual([['1337'], [], 0]);
	for (const words of WORDS)
		for (const word of words) {
			const all = of(word);
			expect([word, all.length, new Set(all).size, words[0].length]).toEqual([word, waysOf(lettersOf(word)), all.length, word.length]);
			expect(all.every((x) => /^[\da-f]+$/.test(x))).toBe(true);
		}
	// (as patterns: any of them is as many times as likely)
	expect((['start', 'end', 'anywhere'] as const).map((x) => patternOf(['1ee7', '1337'], x))).toEqual(['1ee7*, 1337*', '*1ee7, *1337', '*1ee7*, *1337*']);
	const s = { speeds: { create2: 65536 }, call: 'create2', cpu: false } as unknown as Settings;
	expect(costOf('1ee7*', s)).toEqual({ salts: 65536, seconds: 1 });
	expect(costOf(patternOf(of('leet'), 'start'), s)?.seconds).toBeCloseTo(0.25);
	// (a hook's flags are the last 14 bits: 1ee7 has others)
	expect([costOf('*1ee7', { ...s, hook: true, flags: 0x1ee7 & FLAGS })?.salts, costOf('*1ee7', { ...s, hook: true, flags: 0 })?.salts]).toEqual([65536, Infinity]);
});

test('the digits of constants, worked out', () => {
	const ONE = 10n ** 70n;
	const times = (a: bigint, b: bigint) => (a * b) / ONE;
	/** where a rising function is 0, between 0 and 4 */
	const zero = (f: (x: bigint) => bigint) => {
		let [low, high] = [0n, 4n * ONE];
		while (high - low > 1n) {
			const x = (low + high) >> 1n;
			if (f(x) < 0n) low = x;
			else high = x;
		}
		return low;
	};
	const root = (n: bigint) => zero((x) => times(x, x) - n * ONE);
	/** a sum until its parts are nothing */
	const sum = (part: (i: bigint) => bigint, from = 0n) => {
		let all = 0n;
		for (let i = from, x = part(i); x; x = part(++i)) all += x;
		return all;
	};
	const sign = (i: bigint) => (i % 2n ? -1n : 1n);
	const arctan = (n: bigint) => sum((i) => (sign(i) * ONE) / ((2n * i + 1n) * n ** (2n * i + 1n)));
	const exp = (x: bigint) => {
		let part = ONE;
		return ONE + sum((i) => (part = times(part, x) / i), 1n);
	};
	/** of a / b, close to 1 */
	const ln = (a: bigint, b: bigint) => {
		const x = ((a - b) * ONE) / (a + b);
		let power = x;
		return 2n * sum((i) => (i ? (power = times(power, times(x, x))) : power) / (2n * i + 1n));
	};
	/** 2i over i */
	const middle = (i: bigint) => {
		let c = 1n;
		for (let k = 1n; k <= i; k++) c = (c * (i + k)) / k;
		return c;
	};
	const pi = 4n * (4n * arctan(5n) - arctan(239n));
	const [ln2, ln5] = [ln(2n, 1n), ln(5n, 1n)];
	// (Brent and McMillan's, with 64)
	const gamma = () => {
		let [a, b] = [-6n * ln2, ONE];
		let [u, v] = [a, b];
		for (let k = 1n; b; k++) {
			b = (b * 4096n) / (k * k);
			a = ((a * 4096n) / k + b) / k;
			u += a;
			v += b;
		}
		return (u * ONE) / v;
	};
	const values: Record<string, bigint> = {
		π: pi,
		τ: 2n * pi,
		e: exp(ONE),
		φ: (ONE + root(5n)) / 2n,
		'√2': root(2n),
		'√3': root(3n),
		'√5': root(5n),
		'ln 2': ln2,
		'ln 10': ln2 + ln5,
		γ: gamma(),
		'ζ(3)': (5n * sum((i) => (-sign(i) * ONE) / (i ** 3n * middle(i)), 1n)) / 2n,
		G: (times(pi, ln(2n * ONE + root(3n), ONE)) + 3n * sum((i) => ONE / ((2n * i + 1n) ** 2n * middle(i)))) / 8n,
		ρ: zero((x) => times(times(x, x), x) - x - ONE),
		Ω: zero((x) => times(x, exp(x)) - ONE),
		'e^π': exp(pi),
	};
	const known = MATH.filter((x) => !(x.symbol in values)).map((x) => x.symbol);
	expect(known).toEqual(['δ', 'α', 'K_0', 'A', 'λ']);
	for (const x of MATH) {
		expect(x.value).toMatch(/^\d{1,2}\.\d{50}$/);
		if (!(x.symbol in values)) continue;
		for (const n of [3, 6, 16, 40])
			for (const base of [10n, 16n]) {
				const whole = values[x.symbol] / ONE;
				const after = n - (whole ? whole.toString(Number(base)).length : 0);
				const digits = ((values[x.symbol] * base ** BigInt(after)) / ONE).toString(Number(base)).padStart(n, '0');
				expect([x.symbol, digitsOf(x, n, base === 16n)]).toEqual([x.symbol, digits]);
			}
	}
	const at = (list: Constant[], symbol: string) => list.find((x) => x.symbol === symbol)!;
	// (the ones that Blowfish, RC5, a hash with the golden ratio and SHA-256 have)
	expect(['π', 'e', 'φ', '√2', '√3', 'e^π', 'ln 2'].map((x) => written(at(MATH, x), 9, true))).toEqual(['3.243f6a88', '2.b7e15162', '1.9e3779b9', '1.6a09e667', '1.bb67ae85', '17.24046eb', '0.b17217f7d']);
	// what there is of others, with the point where it is
	expect(PHYSICS.map((x) => mostOf(x))).toEqual([9, 9, 10, 7, 9, 6, 12, 10, 6, 11]);
	expect(['c', 'h', '1/α'].map((x) => [3, 6, 40].map((n) => written(at(PHYSICS, x), n, false)))).toEqual([
		['299', '299792', '299792458'],
		['6.62', '6.62607', '6.62607015'],
		['137', '137.035', '137.035999177'],
	]);
});

test('sequences, text and colors, as digits', () => {
	const shown = (hex: boolean) => SEQUENCES.map((x) => [digitsOf(x, 8, hex), written(x, 16, hex)]);
	expect(shown(false)).toEqual([
		['12345678', '1 2 3 4 5 6 7 8 9 10 11 12 1'],
		['23571113', '2 3 5 7 11 13 17 19 23 29'],
		['11235813', '1 1 2 3 5 8 13 21 34 55 89'],
		['12481632', '1 2 4 8 16 32 64 128 256'],
		['14916253', '1 4 9 16 25 36 49 64 81 1'],
	]);
	expect(shown(true).slice(0, 2)).toEqual([
		['12345678', '1 2 3 4 5 6 7 8 9 a b c d e f 1'],
		['2357bd11', '2 3 5 7 b d 11 13 17 1d 1f'],
	]);
	const digits = (text: string) => bytesOf(text).map(([, x]) => x);
	expect(['ENS', 'é 🦄', '❤️', '👩‍🚀', ''].map(digits)).toEqual([['45', '4e', '53'], ['c3a9', '20', 'f09fa684'], ['e29da4'], ['f09f91a9e2808df09f9a80'], []]);
	// (each row is of one length)
	expect(TEXTS.map((row) => [...new Set(row.map((x) => digits(x).join('').length))])).toEqual([[4], [6], [8], [10]]);
	expect(['#3889ff', ' 38F ', 'FF6347', '#12345', '#12', ''].map(readColor)).toEqual(['3889ff', '3388ff', 'ff6347', undefined, undefined, undefined]);
});

test('what a match took: without the pauses', async () => {
	const text = (seconds: number) => formatTook({ ms: seconds * 1000, tries: 9.47e9 });
	expect([0.4, 1, 26, 300, 11160].map(text)).toEqual(['under a second', '1 sec', '26 sec', '5 min', '3.1 hours'].map((x) => `${x} • 9.47 billion salts`));
	let give = false;
	const slot = async (batch: Parameters<typeof cpu>[0]) => {
		await new Promise((f) => setTimeout(f, 5));
		return give ? cpu(batch) : [];
	};
	const engine = { kind: 'cpu', name: '', slots: [slot], grain: 256, first: 256, most: 256, ms: 5, gentle: { slots: 1, ms: 5, rest: 0 }, lost: () => false } as const;
	const took: { ms: number; tries: number }[] = [];
	const s: Search = new Search({ target: targets()[0], want: { kind: 'zeros', n: 1 }, limit: 1, onHit: (hit) => took.push(hit.took!) });
	const wait = (ms: number) => new Promise((f) => setTimeout(f, ms));
	for (let i = 0; i < 2; i++) {
		const run = s.run({ ...engine, slots: [...engine.slots] });
		await wait(60);
		s.pause();
		await run;
		const { ms } = s;
		await wait(1000);
		expect(s.ms).toBe(ms);
	}
	give = true;
	await s.run({ ...engine, slots: [...engine.slots] });
	expect(took).toHaveLength(1);
	expect(took[0].ms).toBeGreaterThanOrEqual(118);
	expect(took[0].ms).toBeLessThan(1000);
	expect([took[0].tries, s.done]).toEqual([s.tries, true]);
	expect(s.ms).toBeGreaterThanOrEqual(took[0].ms);
});

test('pausing and going on at once, and gentle in the middle', async () => {
	let [busy, most, batches] = [0, 0, 0];
	/** each slot can only do one batch at a time */
	const slots = [0, 1].map(() => {
		let mine = 0;
		return async () => {
			expect(++mine).toBe(1);
			most = Math.max(most, ++busy);
			batches++;
			await new Promise((f) => setTimeout(f, 5));
			mine--;
			busy--;
			return [];
		};
	});
	const engine = { kind: 'cpu', name: '', slots, grain: 256, first: 256, most: 256, ms: 5, gentle: { slots: 1, ms: 5, rest: 0 }, lost: () => false } as const;
	let gentle = false;
	const s = new Search({ target: targets()[0], want: { kind: 'zeros', n: 16 }, gentle: () => gentle, onHit() {} });
	const wait = (ms: number) => new Promise((f) => setTimeout(f, ms));
	const runs = [s.run(engine)];
	await wait(20);
	for (let i = 0; i < 3; i++) {
		s.pause();
		expect(s.running).toBe(false);
		runs.push(s.run(engine));
		expect(s.running).toBe(true);
	}
	await wait(40);
	// the runs before are over, and that didn't stop the last one
	await Promise.all(runs.slice(0, -1));
	expect([s.running, most]).toEqual([true, 2]);
	gentle = true;
	await wait(20);
	most = 0;
	await wait(60);
	expect(most).toBe(1);
	gentle = false;
	await wait(150);
	expect(most).toBe(2);
	s.pause();
	await runs.at(-1);
	const end = batches;
	await wait(20);
	expect([batches, busy]).toEqual([end, 0]);
});
