// What's entered about the contract: its init code, and who deploys it.

import { keccak256 } from '@adraffy/keccak256';
import { checksum, CREATEX, toBytes, toHex } from './create2';

/** `raw`: takes the salt and the init code as calldata; else a function */
export type Factory = { name: string; address: string; call: 'raw' | 'safeCreate2' | 'deployCreate3'; about: string };

/** for CREATE2 */
export const FACTORIES: Factory[] = [
	{ name: 'Foundry', address: '0x4e59b44847b379578588920cA78FbF26c0B4956C', call: 'raw', about: 'The deterministic deployment proxy, which forge scripts use for new C{salt: …}()' },
	{ name: 'Safe', address: '0x914d7Fec6aaC8cd542e72Bca78B30650d45643d7', call: 'raw', about: "Safe's singleton factory: the same, on chains that need replay-protected transactions" },
	{ name: 'Immutable', address: '0x0000000000FFe8B47B3e2130213B802212439497', call: 'safeCreate2', about: "0age's ImmutableCreate2Factory: salts can be reserved for one sender" },
];

/** for CREATE3 */
export const CREATE3: Factory = { name: 'CreateX', address: `0x${checksum(CREATEX)}`, call: 'deployCreate3', about: 'CreateX, which is on almost every chain' };

export const factoryAt = (address: string) => FACTORIES.find((f) => f.address.toLowerCase() === address.trim().toLowerCase());

/** the one a salt is for, if it's known */
export const factoryOf = (x: { deployer: string; create3?: object }) => (x.create3 ? CREATE3 : factoryAt(`0x${x.deployer}`));

/** the longest init code (EIP-3860) */
export const MAX_INIT_CODE = 49152;

/** a contract that returns 42, to try it with */
export const EXAMPLE = '0x69602a60005260206000f3600052600a6016f3';

/** hex digits in `text`, or why not; `size`: how many bytes it has to have */
export function readHex(text: string, what: string, size?: number): { hex: string; error?: string } {
	const hex = text.trim().replace(/^0x/i, '').toLowerCase();
	if (!/^[\da-f]*$/.test(hex)) return { hex: '', error: `${what}: only hex digits, please` };
	if (size !== undefined && hex.length !== 2 * size) return { hex: '', error: hex ? `${what} is ${size} bytes, ${2 * size} digits: this has ${hex.length}` : `Enter ${what.toLowerCase()}` };
	if (hex.length % 2) return { hex: '', error: `${what}: an odd number of digits (${hex.length}), so one is missing or one too many` };
	return { hex };
}

/** an address's 40 digits */
export function readAddress(text: string, what: string): { hex: string; error?: string } {
	if (/^(0x)?$/i.test(text.trim())) return { hex: '', error: `Enter ${what.toLowerCase()} address` };
	const read = readHex(text, what, 20);
	if (read.error) return read;
	const digits = text.trim().replace(/^0x/i, '');
	if (/[a-f]/.test(digits) && /[A-F]/.test(digits) && checksum(read.hex) !== digits) return { hex: '', error: `${what}'s upper and lower case is wrong: check for a typo` };
	return read;
}

/** a deployer's, for CREATE2 */
export function readDeployer(text: string): { hex: string; error?: string } {
	const read = readAddress(text, 'The deployer');
	return read.hex === CREATEX ? { hex: '', error: 'CreateX hashes the salt before it uses it: to deploy with it, choose CREATE3 above' } : read;
}

/** the init code's digits; `text` can be a compiler's JSON too. `inArgs`: the error is in the arguments */
export function readInitCode(text: string, args: string): { hex: string; error?: string; inArgs?: boolean } {
	if (/__\$?\w/.test(text)) return { hex: '', error: 'The init code has libraries that are not linked yet' };
	const code = readHex(text, 'The init code');
	if (code.error) return code;
	if (!code.hex) return { hex: '', error: 'Enter the init code' };
	const rest = readHex(args, 'The constructor arguments');
	if (rest.error) return { ...rest, inArgs: true };
	const hex = code.hex + rest.hex;
	if (hex.length / 2 > MAX_INIT_CODE) return { hex: '', error: `The init code is too long: ${(hex.length / 2).toLocaleString('en')} bytes, more than ${MAX_INIT_CODE.toLocaleString('en')}` };
	return { hex };
}

/** 64 digits, if the init code is right */
export function initCodeHash(text: string, args: string): string | undefined {
	const code = readInitCode(text, args);
	return code.error ? undefined : toHex(keccak256(toBytes(code.hex)));
}

/** the init code in an artifact of Foundry, Hardhat or solc, else the text as it is */
export function fromArtifact(text: string): string {
	if (!text.trimStart().startsWith('{')) return text;
	try {
		const json = JSON.parse(text);
		const code = json.bytecode?.object ?? json.bytecode ?? json.evm?.bytecode?.object ?? json.data?.bytecode?.object;
		if (typeof code === 'string') return code;
	} catch {}
	return text;
}

/** what the salt has to start with, for a factory that only takes a sender's own salts */
export const requiredPrefix = (factory: Factory | undefined, prefix: string) => (factory?.call === 'safeCreate2' && !prefix ? '00'.repeat(20) : prefix);
