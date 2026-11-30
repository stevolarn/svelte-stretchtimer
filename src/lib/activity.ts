/** Practice history for the journal: logged sessions, plus older plays known only from routine completions. */
import type { AppGoal, Routine, SessionEntry } from './types.ts';
import { addDays } from './time.ts';
import { isMuscle, muscleList, musclesFor, routineMuscles, type Muscle } from './muscles.ts';

export interface ActivityItem {
	date: string;
	/** ms; older plays without a session use local noon of the day */
	at: number;
	routineId: string;
	name: string;
	/** seconds played; undefined for older plays */
	seconds?: number;
	gentle?: boolean;
	partial?: boolean;
	moves: string[];
	muscles: Muscle[];
	loads: { name: string; load: string }[];
	/** seconds of work per muscle group (estimated from the routine when not recorded) */
	work: Partial<Record<Muscle, number>>;
	feel?: SessionEntry['feel'];
	/** moves/muscles worked out from the routine as it is now, not recorded at the time */
	estimated: boolean;
	/** known only from the routine's completion dates (no time or length) */
	older: boolean;
}

/**
 * Seconds per muscle from a routine's plan (hold or rep time, both sides, every set),
 * scaled to `seconds` when the actual length is known.
 */
function plannedWork(r: Routine, seconds?: number): Partial<Record<Muscle, number>> {
	const raw = new Map<Muscle, number>();
	let total = 0;
	const sets = Math.max(1, r.sets ?? 1);
	for (const st of r.stretches) {
		const secs = Math.max(0, st.durationSeconds) * (st.sides === 'two' ? 2 : 1) * sets;
		total += secs;
		for (const m of new Set(musclesFor(st))) raw.set(m, (raw.get(m) ?? 0) + secs);
	}
	const scale = seconds !== undefined && total > 0 ? Math.min(1, seconds / total) : 1;
	return Object.fromEntries([...raw].map(([m, v]) => [m, Math.round(v * scale)]));
}

/** Recorded work, else the routine's plan, else the session's length split across its muscles. */
function workFor(s: SessionEntry, r: Routine | undefined, muscles: Muscle[]): Partial<Record<Muscle, number>> {
	if (s.work) return Object.fromEntries(Object.entries(s.work).filter(([m]) => isMuscle(m)));
	if (r && r.stretches.length) return plannedWork(r, s.seconds);
	const each = muscles.length ? s.seconds / muscles.length : 0;
	return Object.fromEntries(muscles.map((m) => [m, Math.round(each)]));
}

function noon(key: string): number {
	const [y, m, d] = key.split('-').map(Number);
	return new Date(y, m - 1, d, 12).getTime();
}

/** Sessions and older completions between `from` and `to` (inclusive), newest first. */
export function activityItems(sessions: SessionEntry[], routines: Routine[], from: string, to: string): ActivityItem[] {
	const byId = new Map(routines.map((r) => [r.id, r]));
	const out: ActivityItem[] = [];
	const logged = new Map<string, number>();
	for (const s of sessions) {
		const key = `${s.routineId}|${s.date}`;
		logged.set(key, (logged.get(key) ?? 0) + 1);
		if (s.date < from || s.date > to) continue;
		const r = byId.get(s.routineId);
		const recorded = s.muscles !== undefined || s.moves !== undefined;
		const muscles: Muscle[] = recorded ? (s.muscles ?? []).filter(isMuscle) : r ? routineMuscles(r).map((m) => m.muscle) : [];
		out.push({
			date: s.date,
			at: s.at,
			routineId: s.routineId,
			name: s.name,
			seconds: s.seconds,
			gentle: s.gentle,
			partial: s.partial,
			moves: s.moves ?? (r ? r.stretches.map((st) => st.name) : []),
			muscles,
			work: workFor(s, r, muscles),
			feel: s.feel,
			loads: s.loads ?? [],
			estimated: !recorded && !!r,
			older: false
		});
	}
	// Plays from before session logging: one per completion date not already covered by a session.
	for (const r of routines) {
		const counts = new Map<string, number>();
		for (const d of r.completions ?? []) counts.set(d, (counts.get(d) ?? 0) + 1);
		for (const [d, n] of counts) {
			if (d < from || d > to) continue;
			const extra = n - (logged.get(`${r.id}|${d}`) ?? 0);
			for (let i = 0; i < extra; i++) {
				out.push({
					date: d,
					at: noon(d) - i,
					routineId: r.id,
					name: r.name || 'Routine',
					moves: r.stretches.map((st) => st.name),
					muscles: routineMuscles(r).map((m) => m.muscle),
					work: plannedWork(r),
					loads: [],
					estimated: true,
					older: true
				});
			}
		}
	}
	return out.sort((a, b) => b.at - a.at);
}

/** Per muscle group: how many plays worked it and the seconds of work it got, most work first. */
export function muscleTotals(items: ActivityItem[]): { muscle: Muscle; count: number; seconds: number }[] {
	const counts = new Map<Muscle, { count: number; seconds: number }>();
	for (const it of items) {
		for (const m of new Set(it.muscles)) {
			const c = counts.get(m) ?? { count: 0, seconds: 0 };
			c.count++;
			c.seconds += it.work[m] ?? 0;
			counts.set(m, c);
		}
	}
	return [...counts]
		.map(([muscle, c]) => ({ muscle, ...c }))
		.sort((a, b) => b.seconds - a.seconds || b.count - a.count || muscleList.indexOf(a.muscle) - muscleList.indexOf(b.muscle));
}

/* ----------------------------- practice summary ----------------------------- */

export interface PracticeWeek {
	/** Monday, 'YYYY-MM-DD' */
	start: string;
	/** distinct days with at least one play */
	days: number;
	sessions: number;
	/** seconds played, from logged sessions only (older plays have no length) */
	seconds: number;
}

function mondayOf(key: string): string {
	const [y, m, d] = key.split('-').map(Number);
	const dow = new Date(y, m - 1, d).getDay();
	return addDays(key, -((dow + 6) % 7));
}

/** The last `weeks` Monday-aligned weeks ending with the week of `today`, oldest first. */
export function practiceWeeks(items: ActivityItem[], today: string, weeks = 8): PracticeWeek[] {
	const first = addDays(mondayOf(today), -7 * (weeks - 1));
	const out: PracticeWeek[] = Array.from({ length: weeks }, (_, i) => ({ start: addDays(first, 7 * i), days: 0, sessions: 0, seconds: 0 }));
	const daySets = out.map(() => new Set<string>());
	for (const it of items) {
		if (it.date < first || it.date > today) continue;
		const i = out.findIndex((w) => w.start === mondayOf(it.date));
		if (i < 0) continue;
		out[i].sessions++;
		out[i].seconds += it.seconds ?? 0;
		daySets[i].add(it.date);
	}
	out.forEach((w, i) => (w.days = daySets[i].size));
	return out;
}

/** Days a week to aim for, per goal, from the Learn plans. */
export function weeklyTarget(goal: AppGoal | undefined): { days: number; label: string } {
	switch (goal) {
		case 'strength':
			return { days: 2, label: 'Aim: strength work on at least 2 days a week' };
		case 'flexibility':
			return { days: 5, label: 'Aim: stretch on at least 5 days a week' };
		case 'prevention':
			return { days: 5, label: 'Aim: a few minutes on most weekdays' };
		default:
			return { days: 5, label: 'Aim: a little on most days' };
	}
}

export const BODY_REGIONS: { id: string; label: string; muscles: Muscle[] }[] = [
	{ id: 'neck-shoulders', label: 'Neck & shoulders', muscles: ['neck', 'upper-traps', 'front-shoulders', 'rear-shoulders', 'rotator-cuff'] },
	{ id: 'chest-back', label: 'Chest & back', muscles: ['chest', 'upper-back', 'lats', 'lower-back'] },
	{ id: 'arms', label: 'Arms & hands', muscles: ['biceps', 'triceps', 'forearms', 'hands'] },
	{ id: 'core', label: 'Core', muscles: ['abs', 'obliques'] },
	{ id: 'hips', label: 'Hips & glutes', muscles: ['hip-flexors', 'glutes', 'outer-hips', 'adductors'] },
	{ id: 'legs', label: 'Legs', muscles: ['hamstrings', 'quads', 'calves', 'shins-feet'] }
];

/** For each body region: days since it was last worked (null = never in `items`). */
export function regionCoverage(items: ActivityItem[], today: string): { id: string; label: string; daysSince: number | null }[] {
	const dayMs = 86_400_000;
	const toDay = (key: string) => {
		const [y, m, d] = key.split('-').map(Number);
		return Math.round(Date.UTC(y, m - 1, d) / dayMs);
	};
	return BODY_REGIONS.map((r) => {
		let last: string | undefined;
		for (const it of items) {
			if (it.date <= today && (!last || it.date > last) && it.muscles.some((m) => r.muscles.includes(m))) last = it.date;
		}
		return { id: r.id, label: r.label, daysSince: last ? toDay(today) - toDay(last) : null };
	});
}
