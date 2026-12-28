// Keeps the computer from going to sleep while a search runs. Browsers can only do that by keeping the screen on, and only while
// the page can be seen: they let go of it when another tab is in front, so it's asked for again after that.

import { useEffect } from 'react';

export function useAwake(on: boolean) {
	useEffect(() => {
		if (!on || !('wakeLock' in navigator)) return;
		let gone = false;
		let asking = false;
		let lock: WakeLockSentinel | undefined;
		const ask = async () => {
			if (asking || document.hidden || (lock && !lock.released)) return;
			asking = true;
			try {
				lock = await navigator.wakeLock.request('screen');
				if (gone) await lock.release();
			} catch {
				// (it may not want to, as when the battery is low: then it's as without this)
			}
			asking = false;
		};
		void ask();
		document.addEventListener('visibilitychange', ask);
		return () => {
			gone = true;
			document.removeEventListener('visibilitychange', ask);
			void lock?.release();
		};
	}, [on]);
}
