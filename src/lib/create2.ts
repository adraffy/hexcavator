// CREATE2 and CREATE3 on the CPU, with @adraffy/keccak256 (WASM, verified in Lean). Every salt the GPU finds is hashed again here
// before it's shown, so a mistake in the shader or a driver can't give a wrong one.

import { keccak256 } from '@adraffy/keccak256';

/** hex, with or without 0x, to bytes */
export const toBytes = (hex: string) => Uint8Array.from(hex.replace(/^0x/i, '').match(/../g) ?? [], (x) => parseInt(x, 16));

/** bytes to hex, without 0x */
export const toHex = (v: Uint8Array) => Array.from(v, (x) => x.toString(16).padStart(2, '0')).join('');

/** the 85 bytes that are hashed: 0xff, the deployer (20), the salt (32), the init code's hash (32) */
export function create2Message(deployer: Uint8Array, salt: Uint8Array, hash: Uint8Array) {
	const v = new Uint8Array(85);
	v[0] = 0xff;
	v.set(deployer, 1);
	v.set(salt, 21);
	v.set(hash, 53);
	return v;
}

/** the address: 40 lowercase digits, without 0x */
export const create2 = (deployer: Uint8Array, salt: Uint8Array, hash: Uint8Array) => toHex(keccak256(create2Message(deployer, salt, hash)).subarray(12));

/** the only CREATE3 factory here: https://github.com/pcaversaccio/createx (the same on every chain) */
export const CREATEX = 'ba5ed099633d3b313e4d5f7bdc1305d3c28ba5ed';
/** the hash of the init code of CREATE3's proxy, 67363d3d37363d34f03d5260086018f3 */
const PROXY = '21c35dbe1b344a2488cf3321d6ce542f8e9f305544ff09e4993a62319a497c1f';

/** what's deployed how: all that an address depends on, besides the salt */
export type Target =
	| { call: 'create2'; deployer: Uint8Array; /** the init code's */ hash: Uint8Array }
	/** with CreateX. `sender`: the only one who can use the salts, which start with it and a zero byte; without: anyone can */
	| { call: 'create3'; sender?: Uint8Array };

/**
 * what's hashed, with the salt in it. For CREATE3 that's the first of three (`chain`): CreateX hashes the salt, after its
 * sender (32 bytes) if it's locked to one
 */
export function messageOf(t: Target, salt: Uint8Array) {
	if (t.call === 'create2') return create2Message(t.deployer, salt, t.hash);
	const v = new Uint8Array(t.sender ? 64 : 32);
	if (t.sender) v.set(t.sender, 12);
	v.set(salt, v.length - 32);
	return v;
}

/** CREATE3's second message: that hash is the salt of a proxy, which is always the same code */
export const proxyMessage = (salt: Uint8Array) => create2Message(toBytes(CREATEX), salt, toBytes(PROXY));

/** the third: the proxy deploys the contract with CREATE, as its first (RLP of its address and nonce 1) */
export function createMessage(proxy: Uint8Array) {
	const v = new Uint8Array(23);
	v.set([0xd6, 0x94]);
	v.set(proxy, 2);
	v[22] = 1;
	return v;
}

/** the address: 40 lowercase digits, without 0x */
export function addressOf(t: Target, salt: Uint8Array) {
	const hash = keccak256(messageOf(t, salt));
	return toHex((t.call === 'create2' ? hash : keccak256(createMessage(keccak256(proxyMessage(hash)).subarray(12)))).subarray(12));
}

/** EIP-55's upper and lower case, for 40 digits */
export function checksum(address: string) {
	const s = address.toLowerCase();
	const h = toHex(keccak256(new TextEncoder().encode(s)));
	return [...s].map((c, i) => (parseInt(h[i], 16) > 7 ? c.toUpperCase() : c)).join('');
}
