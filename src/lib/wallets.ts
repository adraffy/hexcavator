// The browser's wallets (EIP-6963: MetaMask, Ambire, Rabby, ...), only to ask for an address.

import { useSyncExternalStore } from 'react';

export type Wallet = {
	info: { uuid: string; name: string; icon: string; rdns: string };
	provider: { request: (args: { method: string }) => Promise<unknown> };
};

let wallets: Wallet[] = [];
const listeners = new Set<() => void>();

function onAnnounce(event: Event) {
	const { info, provider } = (event as CustomEvent<Wallet>).detail;
	if (!info?.rdns || !provider) return;
	if (wallets.some((w) => w.info.uuid === info.uuid)) return;
	wallets = [...wallets.filter((w) => w.info.rdns !== info.rdns), { info, provider }];
	listeners.forEach((fn) => fn());
}

if (typeof window !== 'undefined') {
	window.addEventListener('eip6963:announceProvider', onAnnounce);
	window.dispatchEvent(new Event('eip6963:requestProvider'));
}

function subscribe(fn: () => void) {
	listeners.add(fn);
	return () => listeners.delete(fn);
}

export function useWallets(): Wallet[] {
	return useSyncExternalStore(subscribe, () => wallets);
}

/** its address, which it may ask about first; undefined if you said no */
export async function askAddress({ info, provider }: Wallet): Promise<string | undefined> {
	try {
		const [address] = (await provider.request({ method: 'eth_requestAccounts' })) as string[];
		if (/^0x[\da-f]{40}$/i.test(address)) return address;
	} catch (err) {
		const { code, message } = err as { code?: number; message?: string };
		if (code === 4001) return;
		throw new Error(`${info.name}: ${message || "it didn't give an address"}`, { cause: err });
	}
	throw new Error(`${info.name} didn't give an address`);
}
