// How to deploy to an address that was found: code for your own script, that fails if it ends up anywhere else.

import { factoryOf, FACTORIES } from './contract';
import { checksum } from './create2';
import type { Found } from './useSaved';

export type Snippet = { name: string; code: string };

/** none for a deployer that isn't known */
export function snippets(x: Found): Snippet[] {
	const address = `0x${checksum(x.address)}`;
	const salt = `0x${x.salt}`;
	const factory = factoryOf(x);
	if (!factory) return [];
	const { address: to, call } = factory;
	const signature = `"${call}(bytes32,bytes)"`;
	return [
		{
			name: 'Solidity',
			code: (factory === FACTORIES[0]
				? [`MyContract c = new MyContract{salt: ${salt}}();`, `require(address(c) == ${address}, "another address");`]
				: [
						'bytes memory initCode = abi.encodePacked(type(MyContract).creationCode, abi.encode(/* constructor arguments */));',
						`(bool ok,) = ${to}.call(${call === 'raw' ? `abi.encodePacked(bytes32(${salt}), initCode)` : `abi.encodeWithSignature(${signature}, bytes32(${salt}), initCode)`});`,
						`require(ok && ${address}.code.length > 0, "not deployed");`,
					]
			).join('\n'),
		},
		{
			name: 'cast',
			code: `cast send ${to} ${call === 'raw' ? `${salt}\${INIT_CODE#0x}` : `${signature} ${salt} $INIT_CODE`} --rpc-url $RPC_URL --account $ACCOUNT`,
		},
	];
}
