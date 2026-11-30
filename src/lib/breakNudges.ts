/** Workday micro-break nudges: when the next one is due. Pure, no Svelte. */
import type { Settings } from './types.ts';

export interface NudgeConfig {
	minutes: number;
	/** minutes after midnight */
	start: number;
	end: number;
	/** 0 = Sunday */
	days: number[];
}

export const NUDGE_DEFAULTS = { minutes: 45, start: '09:00', end: '17:00', days: [1, 2, 3, 4, 5] };

function toMinutes(hhmm: string | undefined, fallback: string): number {
	const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm ?? '') ?? /^(\d{1,2}):(\d{2})$/.exec(fallback)!;
	return Math.min(24 * 60, Number(m[1]) * 60 + Number(m[2]));
}

export function nudgeConfig(s: Pick<Settings, 'breakNudgeMinutes' | 'breakNudgeStart' | 'breakNudgeEnd' | 'breakNudgeDays'>): NudgeConfig {
	return {
		minutes: Math.max(10, Math.min(180, s.breakNudgeMinutes ?? NUDGE_DEFAULTS.minutes)),
		start: toMinutes(s.breakNudgeStart, NUDGE_DEFAULTS.start),
		end: toMinutes(s.breakNudgeEnd, NUDGE_DEFAULTS.end),
		days: s.breakNudgeDays ?? NUDGE_DEFAULTS.days
	};
}

function atMinutes(day: Date, minutes: number): number {
	return new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes).getTime();
}

/**
 * When the next nudge is due on `now`'s day (ms), counting from the last break (or app open),
 * or from the start of work hours if that's later. Null when today isn't a work day or the
 * next nudge would land after the end of work hours.
 */
export function nextNudgeAt(lastBreak: number, now: Date, cfg: NudgeConfig): number | null {
	if (!cfg.days.includes(now.getDay()) || cfg.end <= cfg.start) return null;
	const from = Math.max(lastBreak, atMinutes(now, cfg.start));
	const at = from + cfg.minutes * 60_000;
	return at <= atMinutes(now, cfg.end) ? at : null;
}

/** True when a nudge should show now. */
export function nudgeDue(lastBreak: number, now: Date, cfg: NudgeConfig): boolean {
	const at = nextNudgeAt(lastBreak, now, cfg);
	return at !== null && now.getTime() >= at;
}

/** True in the quiet lead-up (default one minute) before the next nudge. */
export function headsUpDue(lastBreak: number, now: Date, cfg: NudgeConfig, leadMs = 60_000): boolean {
	const at = nextNudgeAt(lastBreak, now, cfg);
	return at !== null && now.getTime() < at && now.getTime() >= at - leadMs;
}

/** End of today's work hours (ms), for "done for today"; at least `now`. */
export function endOfWorkday(now: Date, cfg: NudgeConfig): number {
	return Math.max(now.getTime(), atMinutes(now, cfg.end));
}
