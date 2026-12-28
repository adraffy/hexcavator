// What's searched for, in the address after the `#`: to share it, and so that a tab keeps its own. Nothing of it is sent to the server.
//
//   #p=*c0ffee*&create3=0x…            the only address that can use the salts, or `anyone`
//   #p=dead*,beef*&create3=0x…          any of several
//   #p=dead*beef&create2=0x…&hash=0x…  the deployer and the init code's hash; `salt`: what that starts with
//   #p=0000*&hook=0x00c0&create3=0x…   also a Uniswap v4 hook, with these flags
//
// `case`: upper and lower case count, if the pattern has only one of them (else they do anyway); `bytes=5` for zero bytes, which can't be typed.

import { initCodeHash } from './contract';
import { flagsText, readFlags } from './hooks';
import { hasFlag, lengths, parsePattern, patternText, withCase } from './patterns';
import { rowOf, type Settings } from './useSaved';

/** what's entered goes in as it is, also if it's wrong: then that shows where it's opened. `hash`: the init code's, if it's right */
export function linkOf(s: Settings, hash?: string): string {
	const want = s.wants[s.kind];
	const parts: [string, string][] = [want.kind === 'bytes' ? ['bytes', String(want.n)] : ['p', patternText(want).replaceAll(' ', '')]];
	if (hasFlag(want)) parts.push(['case', '1']);
	if (s.hook) parts.push(['hook', flagsText(s.flags)]);
	if (s.call === 'create3') parts.push(['create3', s.locked ? s.sender : 'anyone']);
	else {
		parts.push(['create2', s.deployer]);
		if (s.given === 'hash') parts.push(['hash', s.hash]);
		else if (hash) parts.push(['hash', `0x${hash}`]);
		if (s.prefix) parts.push(['salt', s.prefix]);
	}
	// (`?`, `@` and `,` can stay)
	return `#${parts.map(([k, v]) => `${k}=${encodeURIComponent(v).replace(/%(3F|40|2C)/g, decodeURIComponent)}`).join('&')}`;
}

/** what a link changes in the settings; `typed`: its pattern, if that's wrong */
export function readLink(link: string, s: Settings): { patch: Partial<Settings>; typed?: string } {
	const params = new URLSearchParams(link.replace(/^#/, ''));
	const get = (name: string) => params.get(name)?.trim();
	const patch: Partial<Settings> = {};
	let typed: string | undefined;

	const pattern = get('p');
	const bytes = Number(get('bytes'));
	const [min, max] = lengths(s.wants.bytes);
	if (pattern !== undefined) {
		const parsed = parsePattern(pattern);
		if ('error' in parsed) typed = pattern;
		else {
			const want = params.has('case') ? withCase(parsed.want, true) : parsed.want;
			Object.assign(patch, { kind: rowOf(want), wants: { ...s.wants, [rowOf(want)]: want } });
		}
	} else if (Number.isInteger(bytes) && bytes >= min && bytes <= max) Object.assign(patch, { kind: 'bytes', wants: { ...s.wants, bytes: { kind: 'bytes', n: bytes } } });

	// (a pattern without it is one without it)
	if (typed !== undefined || patch.kind) {
		const flags = readFlags(get('hook'));
		if (flags !== undefined) Object.assign(patch, { hook: true, flags });
		else if (s.hook) patch.hook = false;
	}

	const [sender, deployer, hash] = [get('create3'), get('create2'), get('hash')];
	if (sender !== undefined) Object.assign(patch, { call: 'create3' }, sender === 'anyone' ? { locked: false } : { locked: true, sender });
	else if (deployer !== undefined) {
		Object.assign(patch, { call: 'create2', deployer, prefix: get('salt') ?? '' });
		// (what's entered can stay if it's the same, as after a reload: the init code instead of only its hash)
		const same = s.given === 'hash' ? s.hash : `0x${initCodeHash(s.code, s.args)}`;
		if (hash !== undefined && hash.toLowerCase() !== same.toLowerCase()) Object.assign(patch, { given: 'hash', hash });
	}
	return { patch, typed };
}
