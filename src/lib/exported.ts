// The salts that were found, as a file to keep.

import { checksum } from './create2';
import type { Found } from './useSaved';

/** named as on the page: CREATE3's deployer is the only one who can use the salt, if there's one */
export const exported = (found: Found[]) =>
	found.map((x) => ({
		type: x.create3 ? 'CREATE3' : 'CREATE2',
		address: `0x${checksum(x.address)}`,
		salt: `0x${x.salt}`,
		factory: x.create3 && `0x${checksum(x.deployer)}`,
		deployer: x.create3 ? x.create3.sender && `0x${checksum(x.create3.sender)}` : `0x${checksum(x.deployer)}`,
		initCodeHash: x.create3 ? undefined : `0x${x.hash}`,
		found: new Date(x.time).toISOString(),
		seconds: x.took && Math.round(x.took.ms) / 1000,
		tried: x.took?.tries,
	}));

export function download(found: Found[]) {
	const url = URL.createObjectURL(new Blob([`${JSON.stringify(exported(found), null, '\t')}\n`], { type: 'application/json' }));
	const a = document.createElement('a');
	a.href = url;
	a.download = 'hexcavator-salts.json';
	a.click();
	setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
