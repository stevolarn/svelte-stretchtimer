/** Practice history for the journal: logged sessions, plus older plays known only from routine completions. */
import type { Routine, SessionEntry } from './types.ts';
import { isMuscle, muscleList, routineMuscles, type Muscle } from './muscles.ts';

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
	/** moves/muscles worked out from the routine as it is now, not recorded at the time */
	estimated: boolean;
	/** known only from the routine's completion dates (no time or length) */
	older: boolean;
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
		out.push({
			date: s.date,
			at: s.at,
			routineId: s.routineId,
			name: s.name,
			seconds: s.seconds,
			gentle: s.gentle,
			partial: s.partial,
			moves: s.moves ?? (r ? r.stretches.map((st) => st.name) : []),
			muscles: recorded ? (s.muscles ?? []).filter(isMuscle) : r ? routineMuscles(r).map((m) => m.muscle) : [],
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
					loads: [],
					estimated: true,
					older: true
				});
			}
		}
	}
	return out.sort((a, b) => b.at - a.at);
}

/** How many plays worked each muscle group, most first. */
export function muscleTotals(items: ActivityItem[]): { muscle: Muscle; count: number }[] {
	const counts = new Map<Muscle, number>();
	for (const it of items) for (const m of new Set(it.muscles)) counts.set(m, (counts.get(m) ?? 0) + 1);
	return [...counts]
		.map(([muscle, count]) => ({ muscle, count }))
		.sort((a, b) => b.count - a.count || muscleList.indexOf(a.muscle) - muscleList.indexOf(b.muscle));
}
