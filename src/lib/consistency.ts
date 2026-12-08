import type { Routine, SessionEntry } from './types.ts';
import { addDays, todayKey } from './time.ts';
import { dailyTarget, mondayOf, weekdayOf } from './frequency.ts';

/** Finished plays of a routine per day: the session log, topped up from the routine's own recent completions. */
export function playCounts(r: Routine, sessions: SessionEntry[]): Map<string, number> {
	const fromLog = new Map<string, number>();
	for (const s of sessions) if (s.routineId === r.id && !s.partial) fromLog.set(s.date, (fromLog.get(s.date) ?? 0) + 1);
	const fromRoutine = new Map<string, number>();
	for (const d of r.completions ?? []) fromRoutine.set(d, (fromRoutine.get(d) ?? 0) + 1);
	const out = new Map(fromLog);
	for (const [d, n] of fromRoutine) if (n > (out.get(d) ?? 0)) out.set(d, n);
	return out;
}

export interface WeekBar {
	/** Monday, YYYY-MM-DD */
	from: string;
	plays: number;
	/** plays planned that week, or null with no schedule/goal (or before it was set) */
	target: number | null;
}

export interface Consistency {
	total: number;
	last7: number;
	last30: number;
	lastPlayed: string | null;
	/** days since the last finished play (0 = today) */
	daysSince: number | null;
	/** what the plan is: fixed days, a weekly goal, or none */
	plan: 'schedule' | 'week' | null;
	/** planned plays hit over the last 4 weeks, 0-1; null with no plan or nothing planned yet */
	rate: number | null;
	done: number;
	planned: number;
	/** run of scheduled days met (plan 'schedule'), or of weeks met (weekly goal, or a week with any play) */
	streak: number;
	streakUnit: 'day' | 'week';
	/** average finished plays a week over the last 4 weeks */
	perWeek: number;
	/** last 8 weeks, oldest first, this week last */
	weeks: WeekBar[];
	/** plays ended early, all time */
	partial: number;
}

function daysBetween(a: string, b: string): number {
	const [y1, m1, d1] = a.split('-').map(Number);
	const [y2, m2, d2] = b.split('-').map(Number);
	return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}

/** How consistently a routine is played, against its schedule or weekly goal when it has one. */
export function routineConsistency(r: Routine, sessions: SessionEntry[], now: Date = new Date()): Consistency {
	const today = todayKey(now);
	const counts = playCounts(r, sessions);
	const on = (key: string) => counts.get(key) ?? 0;
	const days = [...counts.keys()].sort();
	const lastPlayed = days[days.length - 1] ?? null;
	const sumSince = (from: string) => days.filter((d) => d >= from && d <= today).reduce((n, d) => n + on(d), 0);

	const sched = r.schedule && r.schedule.days.length > 0 ? r.schedule : null;
	const weekly = !sched && r.frequency?.per === 'week' ? r.frequency : null;
	const plan: Consistency['plan'] = sched ? 'schedule' : weekly ? 'week' : null;
	const thisMonday = mondayOf(today);

	const isScheduled = (key: string) => !!sched && sched.days.includes(weekdayOf(key)) && (!sched.since || key >= sched.since);
	const weekTarget = (monday: string): number | null => {
		if (sched) {
			let t = 0;
			for (let i = 0; i < 7; i++) if (isScheduled(addDays(monday, i))) t += dailyTarget(sched);
			return t > 0 ? t : null;
		}
		if (weekly) return !weekly.since || addDays(monday, 6) >= weekly.since ? weekly.times : null;
		return null;
	};
	const weekPlays = (monday: string) => {
		let n = 0;
		for (let i = 0; i < 7; i++) n += on(addDays(monday, i));
		return n;
	};

	let done = 0;
	let planned = 0;
	let streak = 0;
	if (sched) {
		const target = dailyTarget(sched);
		// Last 28 days; today counts only once it's met, so an unfinished day isn't a miss yet.
		for (let i = 0; i < 28; i++) {
			const key = addDays(today, -i);
			if (!isScheduled(key) || (i === 0 && on(key) < target)) continue;
			planned += target;
			done += Math.min(on(key), target);
		}
		for (let i = 0; i < 730; i++) {
			const key = addDays(today, -i);
			if (sched.since && key < sched.since) break;
			if (!isScheduled(key)) continue;
			if (on(key) >= target) streak += 1;
			else if (i > 0) break;
		}
	} else {
		const want = (monday: string) => (weekly ? (weekTarget(monday) ?? 0) : 1);
		for (let w = 0; w < 5; w++) {
			const monday = addDays(thisMonday, -7 * w);
			const t = weekTarget(monday);
			const met = weekPlays(monday) >= want(monday);
			// Four full weeks, plus this one once it's met.
			if (weekly && t && (w > 0 || met)) {
				planned += t;
				done += Math.min(weekPlays(monday), t);
			}
		}
		for (let w = 0; w < 104; w++) {
			const monday = addDays(thisMonday, -7 * w);
			if (weekly && weekTarget(monday) === null) break;
			if (weekPlays(monday) >= want(monday) && want(monday) > 0) streak += 1;
			else if (w > 0) break;
		}
	}

	const weeks: WeekBar[] = [];
	for (let w = 7; w >= 0; w--) {
		const monday = addDays(thisMonday, -7 * w);
		weeks.push({ from: monday, plays: weekPlays(monday), target: weekTarget(monday) });
	}

	return {
		total: days.reduce((n, d) => n + on(d), 0),
		last7: sumSince(addDays(today, -6)),
		last30: sumSince(addDays(today, -29)),
		lastPlayed,
		daysSince: lastPlayed ? daysBetween(lastPlayed, today) : null,
		plan,
		rate: planned > 0 ? done / planned : null,
		done,
		planned,
		streak,
		streakUnit: sched ? 'day' : 'week',
		perWeek: Math.round((sumSince(addDays(thisMonday, -28)) - sumSince(thisMonday)) / 4 * 10) / 10,
		weeks,
		partial: sessions.filter((s) => s.routineId === r.id && s.partial).length
	};
}

/** This routine's logged plays, newest first. */
export function routineSessions(r: Routine, sessions: SessionEntry[]): SessionEntry[] {
	return sessions.filter((s) => s.routineId === r.id).sort((a, b) => b.at - a.at);
}
