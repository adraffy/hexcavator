import type { ReactNode } from 'react';

/** a labeled input, with what goes along at the right of its label */
export function Field({ label, htmlFor, aside, children }: { label: string; htmlFor?: string; aside?: ReactNode; children: ReactNode }) {
	return (
		<div className="grid min-w-0 gap-1.5">
			<div className="flex min-h-7 flex-wrap items-center justify-between gap-x-3 gap-y-1">
				<label htmlFor={htmlFor} className="text-sm font-medium">
					{label}
				</label>
				{aside}
			</div>
			{children}
		</div>
	);
}

export const Problem = ({ children }: { children: ReactNode }) => <p className="text-xs text-red-700 dark:text-red-400">{children}</p>;
