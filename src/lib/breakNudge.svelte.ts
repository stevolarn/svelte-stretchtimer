/** Runs the workday break nudges while the app is open (see breakNudges.ts for the timing). */
import { endOfWorkday, headsUpDue, nudgeConfig, nudgeDue } from './breakNudges.ts';
import { MICRO_BREAK_ID, microBreak, sessions, settings, shuffleMicroBreak } from './stores.svelte.ts';
import { clearResume, loadResume } from './storage.ts';

/** due = the card shows; soon = the quiet heads-up a minute before */
export const nudge = $state<{ due: boolean; soon: boolean }>({ due: false, soon: false });

const CHECK_MS = 30_000;
const NOTIFY_TAG = 'break-nudge';

const LAST_BREAK_KEY = 'stretchTimer.lastBreak';
const SNOOZE_KEY = 'stretchTimer.nudgeSnooze';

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

/** Put nudges off until `until` (ms); kept for the tab session so a reload doesn't undo it. */
function snoozeTill(until: number): void {
	snoozeUntil = until;
	try {
		sessionStorage.setItem(SNOOZE_KEY, String(until));
	} catch {
		// storage unavailable
	}
}

function recalledSnooze(): number {
	try {
		return Number(sessionStorage.getItem(SNOOZE_KEY)) || 0;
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
			data: { url: '/?nudge=start' }
		};
		// Action buttons (Chrome shows up to two; iOS ignores them and a tap still opens the app).
		const actions = [
			{ action: 'start', title: 'Start' },
			{ action: 'snooze', title: '10 min' }
		];
		if (reg) await reg.showNotification('Time for a micro-break', { ...options, actions } as NotificationOptions);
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
		nudge.soon = false;
		return;
	}
	const cfg = nudgeConfig(settings);
	const due = nudgeDue(base(), now, cfg);
	if (due && !nudge.due) {
		notified = false;
		// Pick the moves now so the card can list them.
		shuffleMicroBreak();
	}
	nudge.due = due;
	nudge.soon = !due && headsUpDue(base(), now, cfg);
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
	snoozeUntil = recalledSnooze();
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
	nudge.soon = false;
	notified = false;
	void clearNotifications();
}

function putOff(until: number): void {
	snoozeTill(until);
	nudge.due = false;
	nudge.soon = false;
	notified = false;
	void clearNotifications();
}

/** Put the nudge off for a few minutes (5, 10, 20 from the card; 10 from the notification). */
export function snoozeNudge(minutes = 10): void {
	putOff(Date.now() + minutes * 60_000);
}

/** In a meeting or deep in something: no nudges for a while (default an hour). */
export function busyFor(minutes = 60): void {
	putOff(Date.now() + minutes * 60_000);
}

/** No more nudges until tomorrow's work hours. */
export function doneForToday(): void {
	putOff(endOfWorkday(new Date(), nudgeConfig(settings)));
}

/** Start the micro-break from a nudge: counts as the break, and makes sure there are moves to play. */
export function takeNudge(): void {
	answerNudge();
	if (!microBreak.routine) shuffleMicroBreak();
	// A fresh break, not the one paused hours ago.
	if (loadResume()?.routineId === MICRO_BREAK_ID) clearResume();
}

/** Ask for notification permission (from a tap). Returns the result. */
export async function allowNudgeNotifications(): Promise<NotificationPermission | 'unsupported'> {
	if (typeof Notification === 'undefined') return 'unsupported';
	if (Notification.permission !== 'default') return Notification.permission;
	return Notification.requestPermission();
}
