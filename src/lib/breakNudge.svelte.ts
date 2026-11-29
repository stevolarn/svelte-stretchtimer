/** Runs the workday break nudges while the app is open (see breakNudges.ts for the timing). */
import { nudgeConfig, nudgeDue } from './breakNudges.ts';
import { sessions, settings } from './stores.svelte.ts';

export const nudge = $state<{ due: boolean }>({ due: false });

const CHECK_MS = 30_000;
const NOTIFY_TAG = 'break-nudge';

const LAST_BREAK_KEY = 'stretchTimer.lastBreak';

let opened = Date.now();
/** last nudge answered or time in the player; kept for the tab session so a reload doesn't restart the clock */
let lastBreak = 0;

function rememberBreak(at: number): void {
	lastBreak = at;
	try {
		sessionStorage.setItem(LAST_BREAK_KEY, String(at));
	} catch {
		// storage unavailable
	}
}

function recalledBreak(): number {
	try {
		return Number(sessionStorage.getItem(LAST_BREAK_KEY)) || 0;
	} catch {
		return 0;
	}
}

/** Clear a nudge notification left in the tray once it's dealt with here. */
async function clearNotifications(): Promise<void> {
	try {
		const reg = await navigator.serviceWorker?.getRegistration();
		for (const n of (await reg?.getNotifications({ tag: NOTIFY_TAG })) ?? []) n.close();
	} catch {
		// nothing to clear
	}
}
let snoozeUntil = 0;
let notified = false;

/** The base the next nudge counts from: app open, the last answered nudge, or the last session played. */
function base(): number {
	return Math.max(opened, lastBreak, sessions[sessions.length - 1]?.at ?? 0);
}

async function notify(): Promise<void> {
	if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
	try {
		const reg = await navigator.serviceWorker?.getRegistration();
		const options: NotificationOptions = {
			body: 'Two minutes for your neck, shoulders and wrists.',
			tag: NOTIFY_TAG,
			icon: '/icon-192.png',
			data: { url: '/player/micro-break' }
		};
		if (reg) await reg.showNotification('Time for a micro-break', options);
		else new Notification('Time for a micro-break', options);
	} catch {
		// notifications unavailable; the in-app card still shows
	}
}

function check(onPlayer: () => boolean): void {
	const now = new Date();
	// Time in the player counts as a break, whether or not the session is finished.
	if (onPlayer()) rememberBreak(now.getTime());
	if (!settings.breakNudges || onPlayer() || now.getTime() < snoozeUntil) {
		nudge.due = false;
		return;
	}
	const due = nudgeDue(base(), now, nudgeConfig(settings));
	if (due && !nudge.due) notified = false;
	nudge.due = due;
	if (due && !notified && document.visibilityState === 'hidden') {
		notified = true;
		void notify();
	}
}

/** Start checking; returns a cleanup. `onPlayer` says whether a routine is playing (no nudges then). */
export function startBreakNudges(onPlayer: () => boolean): () => void {
	// Within a tab session, count from the last break rather than the reload.
	const recalled = recalledBreak();
	opened = recalled || Date.now();
	if (!recalled) rememberBreak(opened);
	const run = () => check(onPlayer);
	const timer = setInterval(run, CHECK_MS);
	document.addEventListener('visibilitychange', run);
	run();
	return () => {
		clearInterval(timer);
		document.removeEventListener('visibilitychange', run);
	};
}

/** Taken or skipped: the next nudge counts from now. */
export function answerNudge(): void {
	rememberBreak(Date.now());
	nudge.due = false;
	notified = false;
	void clearNotifications();
}

export function snoozeNudge(minutes = 10): void {
	snoozeUntil = Date.now() + minutes * 60_000;
	nudge.due = false;
	notified = false;
	void clearNotifications();
}

/** Ask for notification permission (from a tap). Returns the result. */
export async function allowNudgeNotifications(): Promise<NotificationPermission | 'unsupported'> {
	if (typeof Notification === 'undefined') return 'unsupported';
	if (Notification.permission !== 'default') return Notification.permission;
	return Notification.requestPermission();
}
