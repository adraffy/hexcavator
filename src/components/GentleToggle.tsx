import { TurtleIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Engine } from '@/lib/engine';
import { cn } from '@/lib/utils';

/** full speed ↔ gentle, also while it's digging */
export function GentleToggle({ kind, on, onChange }: { kind: Engine['kind']; on: boolean; onChange: (on: boolean) => void }) {
	const about = `leaves ${kind === 'gpu' ? 'most of the GPU' : 'half of the CPU'} to everything else, so that other apps stay smooth`;
	return (
		<Button
			variant="ghost"
			size="icon"
			className={cn('rounded-full text-muted-foreground hover:bg-muted hover:text-foreground [&_svg]:size-[18px]', on && 'bg-[#8b5a2b] text-white hover:bg-[#9c6a38] hover:text-white dark:hover:bg-[#9c6a38]')}
			aria-label="Gentle"
			aria-pressed={on}
			title={on ? `Gentle: ${about}. Click for full speed` : `Full speed. Click for gentle: ${about}`}
			onClick={() => onChange(!on)}
		>
			<TurtleIcon />
		</Button>
	);
}
