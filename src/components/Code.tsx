import { type TokenKind, tokensOf } from '@/lib/highlight';

const COLORS: Record<TokenKind, string> = {
	comment: 'text-muted-foreground italic',
	string: 'text-emerald-700 dark:text-emerald-400',
	variable: 'text-rose-700 dark:text-rose-400',
	// (the salt and the addresses: the color of digits elsewhere)
	number: 'text-amber-700 dark:text-amber-400',
	keyword: 'text-violet-700 dark:text-violet-400',
	type: 'text-teal-700 dark:text-teal-300',
	function: 'text-blue-700 dark:text-blue-300',
};

/** a snippet, in color */
export const Code = ({ code }: { code: string }) => (
	<pre className="min-w-0 rounded-md border bg-background p-2.5 text-xs leading-5 break-all whitespace-pre-wrap">
		{tokensOf(code).map(({ text, kind }, i) => (
			<span key={i} className={kind && COLORS[kind]}>
				{text}
			</span>
		))}
	</pre>
);
