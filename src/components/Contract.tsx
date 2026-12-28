// What gets deployed how, and by whom: all that an address depends on, besides the salt.

import { TriangleAlertIcon } from 'lucide-react';
import { Choice } from '@/components/Choice';
import { CopyButton } from '@/components/CopyButton';
import { Field, Problem } from '@/components/Field';
import { Panel } from '@/components/Row';
import { Input } from '@/components/ui/input';
import { UseMyAddress } from '@/components/UseMyAddress';
import { CREATE3, EXAMPLE, FACTORIES, factoryAt, fromArtifact } from '@/lib/contract';
import type { Settings } from '@/lib/useSaved';
import { cn } from '@/lib/utils';

const MONO = 'font-mono md:text-xs bg-background';

/** something that the address depends on */
const Part = ({ children }: { children: string }) => <strong className="font-medium text-foreground">{children}</strong>;

/** (in the color of the digits that are looked for) */
const SALT = <strong className="font-medium text-amber-700 dark:text-amber-400">mined salt</strong>;

export function Contract({
	settings: s,
	set,
	codeSize,
	hash,
	errors,
	disabled,
}: {
	settings: Settings;
	set: (patch: Partial<Settings>) => void;
	/** in bytes */
	codeSize?: number;
	/** the init code's, 64 digits */
	hash?: string;
	errors: { deployer?: string; contract?: string; /** that's in the constructor's arguments */ inArgs?: boolean; prefix?: string; sender?: string };
	disabled: boolean;
}) {
	const factory = factoryAt(s.deployer);
	const setCode = (text: string) => set({ code: fromArtifact(text).trim() });
	return (
		<Panel
			title={
				// (as high as the other titles, so that the boxes line up)
				<Choice
					look="small"
					label="Deploy with"
					className="-my-0.5"
					value={s.call}
					options={[
						['create2', <code key="name">CREATE2</code>],
						['create3', <code key="name">CREATE3</code>],
					]}
					onChange={(call) => set({ call })}
					disabled={disabled}
				/>
			}
		>
			<fieldset disabled={disabled} className="grid min-w-0 gap-4 px-3 pt-1 pb-4">
				<div className="grid gap-1.5">
					<p className="text-sm text-muted-foreground">
						{s.call === 'create3' ? (
							<>
								The address depends {s.locked ? <>on the <Part>deployer</Part> and</> : 'only on'} the {SALT}. The contract can still change. Uses{' '}
								<a href="https://createx.rocks/" target="_blank" rel="noreferrer" className="text-foreground underline underline-offset-3 hover:decoration-2">
									{CREATE3.name}
								</a>
								, which is {CREATE3.about}.
							</>
						) : (
							<>
								The address depends on the <Part>deployer</Part>, the <Part>init code</Part> and the {SALT}.
							</>
						)}
					</p>
					{s.call === 'create3' && (
						<p className="flex items-center gap-1.5 text-sm text-amber-800 dark:text-amber-300">
							<TriangleAlertIcon className="size-4 shrink-0" /> Digging takes 3x longer.
						</p>
					)}
				</div>
				<hr className="-mx-3" />

				{s.call === 'create3' && (
					<Field
						label="Deployer"
						htmlFor="sender"
						aside={
							<Choice
								look="small"
								label="Deployer"
								value={Number(s.locked)}
								options={[
									[1, 'Specific', 'Only one address can use the salts'],
									[0, 'Anyone', 'Any address can use the salts'],
								]}
								onChange={(locked) => set({ locked: !!locked })}
								disabled={disabled}
							/>
						}
					>
						{s.locked ? (
							<>
								<Input id="sender" className={MONO} spellCheck={false} autoComplete="off" placeholder="0x…" value={s.sender} aria-invalid={!!errors.sender} onChange={(e) => set({ sender: e.target.value.trim() })} />
								{errors.sender && <Problem>{errors.sender}</Problem>}
								<UseMyAddress onAddress={(sender) => set({ sender })} />
							</>
						) : (
							<p className="text-xs text-amber-800 dark:text-amber-300">Anyone who sees a salt can deploy something else at its address, on every chain where you haven't yet.</p>
						)}
					</Field>
				)}

				{s.call === 'create2' && (
					<>
						<Field label="Deployer" htmlFor="deployer" aside={<Choice look="small" label="Known factories" value={factory?.address} options={FACTORIES.map((f) => [f.address, f.name, f.about] as const)} onChange={(deployer) => set({ deployer })} disabled={disabled} />}>
							<Input id="deployer" className={MONO} spellCheck={false} autoComplete="off" placeholder="0x…" value={s.deployer} aria-invalid={!!errors.deployer} onChange={(e) => set({ deployer: e.target.value.trim() })} />
							{errors.deployer ? <Problem>{errors.deployer}</Problem> : <p className="text-xs text-muted-foreground">{factory ? `${factory.about}.` : 'Your own contract, which has to use the salt as it is.'}</p>}
						</Field>

						<Field
							label={s.given === 'code' ? 'Init code' : 'Init code hash'}
							htmlFor={s.given}
							aside={
								<Choice
									look="small"
									label="What you have"
									value={s.given}
									options={[
										['code', 'Code'],
										['hash', 'Hash'],
									]}
									onChange={(given) => set({ given })}
									disabled={disabled}
								/>
							}
						>
							{s.given === 'hash' ? (
								<Input id="hash" className={MONO} spellCheck={false} autoComplete="off" placeholder="0x…" value={s.hash} aria-invalid={!!errors.contract} onChange={(e) => set({ hash: e.target.value.trim() })} />
							) : (
								<>
									<textarea
										id="code"
										rows={3}
										spellCheck={false}
										placeholder="0x6080…, or drop an artifact (.json)"
										value={s.code}
										aria-invalid={!!errors.contract && !errors.inArgs}
										onChange={(e) => setCode(e.target.value)}
										onDragOver={(e) => e.preventDefault()}
										onDrop={(e) => {
											const file = e.dataTransfer.files[0];
											if (!file) return;
											e.preventDefault();
											void file.text().then(setCode);
										}}
										className={cn(
											'w-full min-w-0 resize-y rounded-lg border border-input px-2.5 py-1.5 text-base break-all outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40',
											MONO,
										)}
									/>
									<Input
										aria-label="Constructor arguments"
										className={MONO}
										spellCheck={false}
										autoComplete="off"
										placeholder="Constructor arguments, ABI-encoded (if any)"
										value={s.args}
										aria-invalid={!!errors.contract && errors.inArgs}
										onChange={(e) => set({ args: e.target.value.trim() })}
									/>
								</>
							)}
							{errors.contract ? (
								<Problem>{errors.contract}</Problem>
							) : (
								s.given === 'code' &&
								hash && (
									<div className="grid min-w-0 gap-0.5 text-xs text-muted-foreground">
										<span>
											{s.code === EXAMPLE && !s.args ? 'An example: a contract that returns 42. ' : ''}
											{codeSize?.toLocaleString('en')} bytes, with the hash
										</span>
										<span className="flex min-w-0 items-center gap-1">
											<code className="min-w-0 break-all">0x{hash}</code>
											<CopyButton bare size="sm" value={`0x${hash}`} label="init code hash" />
										</span>
									</div>
								)
							)}
						</Field>

						<Field label="Salt starts with" htmlFor="prefix">
							<Input id="prefix" className={MONO} spellCheck={false} autoComplete="off" placeholder="Anything" value={s.prefix} aria-invalid={!!errors.prefix} onChange={(e) => set({ prefix: e.target.value.trim() })} />
							{errors.prefix ? (
								<Problem>{errors.prefix}</Problem>
							) : (
								<p className="text-xs text-muted-foreground">
									{factory?.call === 'safeCreate2'
										? 'The address that will send it, so that only it can. If empty, 20 zero bytes: anyone can.'
										: 'Up to 23 bytes, for deployers that check it (some want your address).'}
								</p>
							)}
						</Field>
					</>
				)}
			</fieldset>
		</Panel>
	);
}
