import { CpuIcon, ZapIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Engine } from '@/lib/engine';
import { cn } from '@/lib/utils';

/** GPU ↔ CPU, which can be faster with many cores and a weak GPU; not while it's digging. Without a GPU it only says so */
export function EngineToggle({ engine, disabled, onChange }: { engine: Engine; disabled: boolean; onChange: (cpu: boolean) => void }) {
	const gpu = engine.kind === 'gpu';
	const label = (
		<>
			{gpu ? <ZapIcon className="text-amber-500" /> : <CpuIcon />} {gpu ? 'GPU' : 'CPU'}
		</>
	);
	if (engine.why)
		return (
			<span className="flex items-center gap-1 [&_svg]:size-4" title={`${engine.why} Digging with ${engine.name}`}>
				{label}
			</span>
		);
	return (
		<Button
			variant="ghost"
			size="sm"
			// (as clear while it's digging, when it only says which it is)
			className={cn(
				'gap-1 rounded-full px-2.5 text-sm font-normal disabled:opacity-100 [&_svg]:size-4!',
				gpu ? 'text-muted-foreground hover:bg-muted hover:text-foreground' : 'bg-amber-400/20 text-amber-800 hover:bg-amber-400/30 hover:text-amber-800 dark:text-amber-300 dark:hover:bg-amber-400/30 dark:hover:text-amber-300',
			)}
			title={gpu ? 'Digging on the GPU, with WebGPU. Click for the CPU' : `Digging with ${engine.name}. Click for the GPU`}
			disabled={disabled}
			onClick={() => onChange(gpu)}
		>
			{label}
		</Button>
	);
}
