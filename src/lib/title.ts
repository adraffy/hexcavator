// The tab's title: how the search is going, for when another tab is in front. What matters is first, as tabs are narrow.

import { formatShort } from './format';
import { patternText, short, type Want } from './patterns';

export type Progress = {
	running: boolean;
	/** it won't go on */
	done: boolean;
	/** it broke off */
	error?: boolean;
	found: number;
	/** the last match */
	best?: Want;
	/** stops after this many */
	limit?: number;
	/** seconds, if there's a time */
	left?: number;
};

const NAME = 'Hexcavator';

/** `p`: nothing if there was no search yet, or for something else than what's entered now */
export function titleOf(p?: Progress): string {
	if (!p) return NAME;
	const { best, found, limit = 1 } = p;
	/** the length (without a limit every match is longer than the last), or how many */
	const has = !best ? '' : limit > 1 ? `${found} of ${limit}` : 'n' in best ? short(best) : patternText(best);
	const parts = p.running
		? p.left === undefined
			? [has, has ? 'digging' : 'Digging']
			: [has || 'Digging', `${formatShort(p.left)} left`]
		: p.error
			? ['Stopped', has]
			: !p.done
				? ['Paused', has]
				: [has ? `Found ${has}` : 'Nothing found'];
	return `${parts.filter(Boolean).join(', ')} · ${NAME}`;
}
