// The salts that were found; the open one with everything to use it.

import { ChevronRightIcon, DownloadIcon, GemIcon, Trash2Icon } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Choice } from '@/components/Choice';
import { Code } from '@/components/Code';
import { CopyButton } from '@/components/CopyButton';
import { Digits } from '@/components/Digits';
import { Panel } from '@/components/Row';
import { Button } from '@/components/ui/button';
import { factoryOf } from '@/lib/contract';
import { checksum } from '@/lib/create2';
import { download } from '@/lib/exported';
import { formatTook } from '@/lib/format';
import { describe, gasSaved, matched, zeroBytes } from '@/lib/patterns';
import { snippets } from '@/lib/snippets';
import type { Found } from '@/lib/useSaved';
import { cn } from '@/lib/utils';

/** when the page was opened: what's found after that is pointed out once, as it comes in */
const OPENED = Date.now();

function Value({ label, value, shown = value, aside }: { label: string; value: string; shown?: ReactNode; aside?: string }) {
	return (
		<div className="grid min-w-0 gap-0.5">
			<span className="flex justify-between gap-3 text-xs text-muted-foreground">
				{label} {aside && <span className="text-right">{aside}</span>}
			</span>
			<span className="flex min-w-0 items-start gap-1">
				<code className="min-w-0 text-xs break-all sm:text-sm">{shown}</code>
				<CopyButton bare value={value} label={label.toLowerCase()} />
			</span>
		</div>
	);
}

/** the gas that's saved, and the bytes that do */
const SAVES = 'text-emerald-700 dark:text-emerald-400';

/** 4 zero bytes: 48 gas less in calldata */
function gasText(address: string) {
	const n = zeroBytes(address);
	return `${n} zero ${n === 1 ? 'byte' : 'bytes'}: ${gasSaved(address)} gas less in calldata`;
}

/** an address with its 00 bytes pointed out */
function ZeroBytes({ address }: { address: string }) {
	// (byte by byte from the start, so that a 0 of one and a 0 of the next aren't one)
	const runs = checksum(address).match(/(?:00)+|(?:(?!00)..)+/g) ?? [];
	return (
		<>
			0x
			{runs.map((x, i) => (
				<span key={i} className={x.startsWith('00') ? cn('font-bold', SAVES) : undefined}>
					{x}
				</span>
			))}
		</>
	);
}

function Details({ x }: { x: Found }) {
	const factory = factoryOf(x);
	const sender = x.create3?.sender;
	const list = snippets(x);
	const [name, setName] = useState('Solidity');
	const { code } = list.find((c) => c.name === name) ?? list[0] ?? {};
	return (
		<div className="grid min-w-0 gap-3 border-t px-3 py-3">
			<Value label="Salt" value={`0x${x.salt}`} aside={x.took && formatTook(x.took)} />
			<div className="grid gap-x-4 gap-y-2 md:grid-cols-2">
				<Value label="Address" value={`0x${checksum(x.address)}`} shown={<ZeroBytes address={x.address} />} />
				<Value label={`${x.create3 ? 'Factory' : 'Deployer'}${factory ? ` (${factory.name})` : ''}`} value={`0x${checksum(x.deployer)}`} />
			</div>
			{x.hash && <Value label="Init code hash" value={`0x${x.hash}`} />}
			{sender && <Value label="Deployer" value={`0x${checksum(sender)}`} />}
			{code ? (
				<div className="grid min-w-0 gap-1.5">
					<div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
						<span>{code.startsWith('cast') ? 'Fill in $INIT_CODE, $RPC_URL and $ACCOUNT' : 'For a forge script, while it broadcasts'}</span>
						<span className="flex items-center gap-2">
							{list.length > 1 && <Choice look="small" label="Code for" value={name} options={list.map((c) => [c.name, c.name === 'cast' ? <code key="name">cast</code> : c.name] as const)} onChange={setName} />}
							<CopyButton value={code} label="code" tooltip="Copy the code">
								Copy
							</CopyButton>
						</span>
					</div>
					<Code code={code} />
				</div>
			) : (
				<p className="text-sm text-muted-foreground">To deploy with it, give the salt to your contract.</p>
			)}
		</div>
	);
}

export function Salts({
	found,
	open,
	hash,
	onOpen,
	onRemove,
}: {
	found: Found[];
	open?: Found;
	/** of the init code that's entered */
	hash?: string;
	onOpen: (x?: Found) => void;
	/** undefined: all */
	onRemove: (x?: Found) => void;
}) {
	if (!found.length) return null;
	return (
		<Panel
			title={found.length === 1 ? 'Mined Salt' : `Mined Salts (${found.length})`}
			icon={<GemIcon />}
			// (green, as is the address box with a match)
			tone="norm"
			corner={
				<span className="flex gap-1.5 text-muted-foreground">
					<Button variant="outline" size="xs" onClick={() => download(found)} aria-label="Export" title="Save these salts as a JSON file">
						<DownloadIcon /> <span className="max-sm:hidden">Export</span>
					</Button>
					{found.length > 1 && (
						<Button variant="outline" size="xs" onClick={() => confirm(`Forget all ${found.length} salts?`) && onRemove()} aria-label="Clear All" title="Forget all of these salts">
							<Trash2Icon /> <span className="max-sm:hidden">Clear All</span>
						</Button>
					)}
				</span>
			}
		>
			<ul className="grid max-h-[40rem] min-w-0 gap-1.5 overflow-y-auto px-3 pt-1 pb-3">
				{found.map((x) => {
					const isOpen = x.address === open?.address;
					return (
						<li key={x.address} className={cn('min-w-0 rounded-lg border bg-card', isOpen && 'border-ens-blue', x.time > OPENED && 'animate-found')}>
							<div className="flex min-w-0 items-center gap-1 pr-1.5">
								<button type="button" title={describe(x.want)} aria-expanded={isOpen} onClick={() => onOpen(isOpen ? undefined : x)} className="flex min-w-0 flex-1 items-center gap-1 rounded-lg py-2 pr-1 pl-1.5 text-left sm:gap-1.5 sm:pr-3 sm:pl-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
									<ChevronRightIcon className={cn('size-4 shrink-0 text-muted-foreground transition-transform', isOpen && 'rotate-90')} />
									<span className="grid min-w-0 flex-1 grid-cols-[1fr_auto] items-center gap-x-2 md:gap-x-3 min-[54rem]:grid-cols-[auto_1fr_auto]">
										<Digits text={x.address} strong={matched(x.want, x.address)} className="text-[0.6875rem] min-[23rem]:text-xs min-[25rem]:text-sm" />
										{/* (when it's narrow: beside the address, and what's below it) */}
										<span className="row-span-2 grid justify-items-end text-[0.625rem] text-muted-foreground min-[22rem]:text-xs md:flex md:items-center md:gap-3 min-[54rem]:order-last min-[54rem]:col-start-3 min-[54rem]:row-span-1">
											{gasSaved(x.address) > 0 && (
												<span className={cn('whitespace-nowrap', SAVES)} title={gasText(x.address)}>
													−{gasSaved(x.address)} gas
												</span>
											)}
											<code>{x.create3 ? 'CREATE3' : 'CREATE2'}</code>
										</span>
										{x.hash && x.hash !== hash && <span className="text-xs text-muted-foreground min-[54rem]:text-right">another contract</span>}
									</span>
								</button>
								<CopyButton value={`0x${x.salt}`} label="Salt" tooltip={`0x${x.salt}`}>
									<span className="max-[22rem]:hidden">Salt</span>
								</CopyButton>
								<Button variant="ghost" size="icon-xs" className="text-muted-foreground" aria-label="Forget this salt" title="Forget this salt" onClick={() => onRemove(x)}>
									<Trash2Icon />
								</Button>
							</div>
							{isOpen && <Details x={x} />}
						</li>
					);
				})}
			</ul>
		</Panel>
	);
}
