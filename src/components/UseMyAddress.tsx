import { useState } from 'react';
import { Problem } from '@/components/Field';
import { Button } from '@/components/ui/button';
import { checksum } from '@/lib/create2';
import { askAddress, useWallets, type Wallet } from '@/lib/wallets';

/** fills in the address of a wallet in the browser, if there is one; nothing else is asked of it */
export function UseMyAddress({ onAddress }: { onAddress: (address: string) => void }) {
	const wallets = useWallets();
	const [asked, setAsked] = useState<Wallet>();
	const [error, setError] = useState<string>();
	const ask = async (wallet: Wallet, button: HTMLElement) => {
		setAsked(wallet);
		setError(undefined);
		try {
			const address = await askAddress(wallet);
			// (not if this was left, or the digging began, before the wallet answered)
			if (address && button.isConnected && !button.matches(':disabled')) onAddress(`0x${checksum(address.slice(2))}`);
		} catch (err) {
			setError((err as Error).message);
		}
		setAsked(undefined);
	};
	if (!wallets.length) return;
	return (
		<>
			<div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
				{wallets.length > 1 && 'Use my address in'}
				{wallets.map((w) => (
					<Button key={w.info.rdns} type="button" variant="outline" size="xs" className="text-foreground" onClick={(e) => void ask(w, e.currentTarget)}>
						<img src={w.info.icon} alt="" className="size-3.5 rounded-sm" />
						{asked === w ? 'Look in your wallet…' : wallets.length > 1 ? w.info.name : 'Use my address'}
					</Button>
				))}
			</div>
			{error && <Problem>{error}</Problem>}
		</>
	);
}
