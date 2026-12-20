import type { FunctionCheck, MorningCheck, PainEntry, Routine, SessionEntry, Stretch } from './types.ts';
import { addDays, todayKey } from './time.ts';
import { clampReps, clampRepSeconds } from './timeline.ts';
import { swapToVariant, variantOf } from './variants.ts';
import { stockFor } from './muscles.ts';

/*
 * Rehab helpers built on the tendon pain-monitoring model (Silbernagel 2007):
 * some pain during or after exercise is acceptable as long as it stays
 * moderate and has settled by the next morning. A worse next morning means
 * ease off; a calm fortnight means it's safe to think about progressing.
 */

export type PainZone = 'green' | 'amber' | 'red';

/** Pain right after a session: 0-2 comfortable, 3-5 acceptable if it settles, 6+ too much. */
export function painZone(score: number): PainZone {
	return score <= 2 ? 'green' : score <= 5 ? 'amber' : 'red';
}

export const zoneAdvice: Record<PainZone, string> = {
	green: 'Comfortable — a good level to work at.',
	amber: 'Acceptable, as long as it settles by tomorrow morning.',
	red: 'More than ideal. Try the gentle version next time.'
};

/**
 * Ask how it feels the morning after a routine was played, until it's answered or
 * something is done today. Uses routine plays, not streak days, which fixers can fill in.
 */
export function needsMorningCheck(
	routines: Routine[],
	completedDates: string[],
	checks: MorningCheck[],
	today: string = todayKey()
): boolean {
	const yesterday = addDays(today, -1);
	return (
		routines.some((r) => r.completions?.includes(yesterday)) &&
		!completedDates.includes(today) &&
		!checks.some((c) => c.date === today)
	);
}

export function morningVerdict(checks: MorningCheck[], today: string = todayKey()): MorningCheck['verdict'] | null {
	return checks.findLast((c) => c.date === today)?.verdict ?? null;
}

function average(scores: number[]): number | null {
	return scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
}

export interface PainTrend {
	rising: boolean;
	reason: string;
}

/**
 * Rising when the last 7 days average at least 1.5 points above the 7 before
 * (two or more entries in each), or when two mornings this week were worse.
 */
export function painTrend(log: PainEntry[], checks: MorningCheck[], today: string = todayKey()): PainTrend {
	const weekStart = addDays(today, -6);
	const priorStart = addDays(today, -13);
	const recent = log.filter((p) => p.date >= weekStart && p.date <= today).map((p) => p.score);
	const prior = log.filter((p) => p.date >= priorStart && p.date < weekStart).map((p) => p.score);
	const now = recent.length >= 2 ? average(recent) : null;
	const before = prior.length >= 2 ? average(prior) : null;
	if (now !== null && before !== null && now >= before + 1.5) {
		return { rising: true, reason: `Pain this week averages ${now.toFixed(1)}, up from ${before.toFixed(1)} the week before.` };
	}
	const worse = checks.filter((c) => c.date >= weekStart && c.verdict === 'worse').length;
	if (worse >= 2) return { rising: true, reason: `${worse} mornings this week felt worse than before.` };
	return { rising: false, reason: '' };
}

/** Days with a finished routine among the last `days`, today included. */
export function daysPractised(completedDates: string[], days = 30, today: string = todayKey()): number {
	const from = addDays(today, -(days - 1));
	return completedDates.filter((d) => d >= from && d <= today).length;
}

export interface ProgressReady {
	/** days played at the current dose (or in the last two weeks, before doses were tracked) */
	plays: number;
	/** counted since the dose last changed, rather than over the last two weeks */
	atDose?: boolean;
	/** highest pain score after a full play (pain route only) */
	worst: number;
	/** decided from "how did that feel?" answers rather than pain scores */
	byFeel?: boolean;
}

/** Full (not gentle, not ended early) plays of a routine since `from` that were rated, oldest first. */
/**
 * Whether something logged on `date` (at ms `at`) falls inside a window starting `from`. On the day
 * the dose changed, only what came after the change counts: earlier plays were at the old dose.
 */
function inDoseWindow(r: Routine, from: string, date: string, at?: number): boolean {
	if (date < from) return false;
	if (date === r.doseSince && from === r.doseSince && r.doseAt) return at !== undefined && at > r.doseAt;
	return true;
}

function ratedPlays(r: Routine, sessions: SessionEntry[], from: string, today: string): SessionEntry[] {
	return sessions
		.filter((s) => s.routineId === r.id && s.feel && !s.gentle && !s.partial && inDoseWindow(r, from, s.date, s.at) && s.date <= today)
		.sort((a, b) => a.at - b.at);
}

/** Default for how many days at one dose, with little pain, before a step up is suggested. */
export const PROGRESS_AFTER_DEFAULT = 6;
/** Reps-then-load: full plays at the current dose before a step (1HP TNET: 3-4 days). */
export const REPS_LOAD_AFTER = 4;
/** Pain up to this after a full play counts as "little pain" (the green zone). */
const LOW_PAIN = 3;

/** Distinct days a routine was played in full (not gentle, not ended early) from `from` to `today`. */
export function playDays(r: Routine, sessions: SessionEntry[], from: string, today: string = todayKey()): number {
	const days = new Set<string>();
	const logged = new Set<string>();
	for (const s of sessions) {
		if (s.routineId !== r.id || s.date < from || s.date > today) continue;
		logged.add(s.date);
		if (!inDoseWindow(r, from, s.date, s.at)) continue;
		if (!s.gentle && !s.partial) days.add(s.date);
	}
	// Plays from before session logging, or restored without their sessions.
	for (const d of r.completions ?? []) if (inDoseWindow(r, from, d) && d <= today && !logged.has(d)) days.add(d);
	return days.size;
}

/** Where "at this dose" starts: when the dose last changed, looking back six weeks at most. */
export function doseWindowStart(r: Routine, today: string = todayKey()): string {
	const floor = addDays(today, -41);
	return r.doseSince && r.doseSince > floor ? r.doseSince : floor;
}

/**
 * Suggest a step up once a routine has been played on `after` (default 6) days at its current
 * dose with little pain: no score above 3 after a full play, no play rated hard, and no worse
 * mornings in the last two weeks. Three easy-rated plays on two or more days also count.
 * Quiet for a fortnight after the prompt is answered. The choice is the user's; this only
 * decides when to ask.
 */
export function readyToProgress(
	r: Routine,
	log: PainEntry[],
	checks: MorningCheck[],
	today: string = todayKey(),
	sessions: SessionEntry[] = [],
	after: number = PROGRESS_AFTER_DEFAULT
): ProgressReady | null {
	const fortnight = addDays(today, -13);
	const repsLoad = r.progression === 'reps-load' && r.managed !== 'rehab';
	if (repsLoad && !r.stretches.some((s) => s.mode === 'reps')) return null;
	// Reps then load: a step at most once a week, after a few days at the current dose.
	if (repsLoad) after = REPS_LOAD_AFTER;
	const quiet = repsLoad ? addDays(today, -6) : fortnight;
	if (r.progressAnswered && r.progressAnswered >= quiet) return null;
	if (repsLoad && r.doseSince && r.doseSince > addDays(today, -7)) return null;
	if (checks.some((c) => c.date >= fortnight && c.verdict === 'worse')) return null;
	const atDose = !!r.doseSince;
	const from = atDose ? doseWindowStart(r, today) : fortnight;
	const scores = log.filter((p) => p.routineId === r.id && !p.gentle && inDoseWindow(r, from, p.date, p.at) && p.date <= today).map((p) => p.score);
	const worst = scores.length ? Math.max(...scores) : 0;
	if (worst > LOW_PAIN) return null;
	const rated = ratedPlays(r, sessions, from, today);
	if (rated.some((s) => s.feel === 'hard')) return null;
	const plays = playDays(r, sessions, from, today);
	if (plays >= Math.max(2, Math.round(after))) return { plays, worst, ...(atDose && { atDose }) };
	const lastThree = rated.slice(-3);
	// Easy on at least two different days, so one keen afternoon doesn't count as a trend.
	const easyDays = new Set(lastThree.map((s) => s.date)).size;
	if (!repsLoad && lastThree.length === 3 && easyDays >= 2 && lastThree.every((s) => s.feel === 'easy')) {
		return { plays: Math.max(plays, lastThree.length), worst, byFeel: true, ...(atDose && { atDose }) };
	}
	return null;
}

/* ------------------------- graded dose changes ------------------------- */

export interface DoseChange {
	routine: Routine;
	/** one line per stretch (or set) that changes, for a preview before applying */
	changes: string[];
	/** advice that can't be applied automatically, e.g. a heavier load */
	tips: string[];
}

const HOLD_CAP = 60;
const REPS_CAP = 15;
const HOLD_FLOOR = 10;
const REPS_FLOOR = 3;
/** Reps-then-load: climb by this to the top, then a little more load and back to the bottom. */
const RL_STEP = 2;
const RL_TOP = 25;
const RL_BOTTOM = 15;

/**
 * A load string with a little more weight: '1 kg' → '1.5 kg', '2lb' → '3lb' (0.5 kg or 1 lb,
 * about the same). Null when there's no weight in it to add to (a band, 'light').
 */
export function heavierLoad(load: string | undefined): string | null {
	return stepLoad(load, 1);
}

/** The first weight in a load string moved by one step (0.5 kg or 1 lb) each way; null if none or it would reach 0. */
function stepLoad(load: string | undefined, dir: 1 | -1): string | null {
	const m = load?.match(/(\d+(?:[.,]\d+)?)\s*(kg|kgs|lb|lbs|pounds?)\b/i);
	if (!load || !m || m.index === undefined) return null;
	const step = m[2].toLowerCase().startsWith('kg') ? 0.5 : 1;
	const next = Math.round((parseFloat(m[1].replace(',', '.')) + dir * step) * 100) / 100;
	if (next <= 0) return null;
	const text = m[1].includes(',') ? String(next).replace('.', ',') : String(next);
	return load.slice(0, m.index) + text + load.slice(m.index + m[1].length);
}

/** Reps then load: +2 reps up to 25, then a little more load and back to 15. Holds stay as they are. */
function progressRepsLoad(r: Routine, only?: (s: Stretch) => boolean): DoseChange {
	const changes: string[] = [];
	const tips: string[] = [];
	const stretches = r.stretches.map((s) => {
		if ((only && !only(s)) || s.mode !== 'reps') return { ...s };
		const reps = clampReps(s.reps);
		if (reps < RL_TOP) {
			const next = Math.min(RL_TOP, reps + RL_STEP);
			changes.push(`${stretchName(s)}: ${reps} → ${next} reps`);
			return withReps(s, next);
		}
		const load = heavierLoad(s.load);
		if (!load) {
			tips.push(`${stretchName(s)}: at ${reps} reps, add about 0.5 kg (1 lb), set the load and drop back to ${RL_BOTTOM} reps`);
			return { ...s };
		}
		changes.push(`${stretchName(s)}: ${s.load} → ${load}, ${reps} → ${RL_BOTTOM} reps`);
		return { ...withReps(s, RL_BOTTOM), load };
	});
	return { routine: { ...r, stretches }, changes, tips };
}

/**
 * Reps then load, one step back for rep moves: 2 fewer reps (not below 15); at exactly 15 with a
 * weight, the previous step (one load step lighter at 25 reps); below 15, 2 fewer reps.
 * Holds ease the usual way; sets are dropped only when no move can ease.
 */
function easeRepsLoad(r: Routine, only?: (s: Stretch) => boolean): DoseChange {
	const changes: string[] = [];
	const holds = easeRoutine({ ...r, progression: undefined }, (s) => s.mode !== 'reps' && (!only || only(s)));
	const stretches = r.stretches.map((s, i) => {
		if (s.mode !== 'reps') return holds.routine.stretches[i];
		if (only && !only(s)) return { ...s };
		const reps = clampReps(s.reps);
		const lighter = reps === RL_BOTTOM ? stepLoad(s.load, -1) : null;
		if (lighter) {
			changes.push(`${stretchName(s)}: ${s.load} → ${lighter}, ${reps} → ${RL_TOP} reps`);
			return { ...withReps(s, RL_TOP), load: lighter };
		}
		const next = reps > RL_BOTTOM ? Math.max(RL_BOTTOM, reps - RL_STEP) : Math.max(REPS_FLOOR, reps - RL_STEP);
		if (next >= reps) return { ...s };
		changes.push(`${stretchName(s)}: ${reps} → ${next} reps`);
		return withReps(s, next);
	});
	const all = [...changes, ...holds.changes];
	if (all.length === 0 && !only && (r.sets ?? 1) > 1) return easeRoutine({ ...r, progression: undefined });
	return { routine: { ...r, stretches }, changes: all, tips: [] };
}

function stretchName(s: Stretch): string {
	return s.name || 'Untitled stretch';
}

function withReps(s: Stretch, reps: number): Stretch {
	const tempo = clampRepSeconds(s.repSeconds);
	return { ...s, reps, repSeconds: tempo, durationSeconds: reps * tempo };
}

/** Swap to the next move along its ladder, with a line for the preview. Not on rehab-plan routines (stages pick those). */
function laddered(r: Routine, s: Stretch, dir: 'easier' | 'harder', changes: string[]): Stretch | null {
	if (r.managed === 'rehab') return null;
	const target = variantOf(s, dir);
	if (!target) return null;
	// Don't make a duplicate of a move the routine already has.
	if (r.stretches.some((x) => x.id !== s.id && stockFor(x)?.id === target.id)) return null;
	const next = swapToVariant(s, target, dir);
	const dose = next.mode === 'reps' ? `${next.reps} reps` : `${next.durationSeconds}s`;
	changes.push(`${stretchName(s)} → ${next.name} (${dir} move, ${dose})`);
	return next;
}

/**
 * One small step up: holds +5s (up to 60s) and reps +2 (up to 15). At the cap, a move with a
 * harder version swaps to it at that move's starting dose; otherwise at 15 reps the
 * next step is a heavier load and back to 10 reps, which the user makes in the editor.
 * Sets are left alone; an extra set is its own choice (change one thing at a time).
 * With `only`, just the matching stretches change (one rehab area).
 */
export function progressRoutine(r: Routine, only?: (s: Stretch) => boolean): DoseChange {
	if (r.progression === 'reps-load' && r.managed !== 'rehab') return progressRepsLoad(r, only);
	const changes: string[] = [];
	const tips: string[] = [];
	const stretches = r.stretches.map((s) => {
		if (only && !only(s)) return { ...s };
		if (s.mode === 'reps') {
			const reps = clampReps(s.reps);
			if (reps >= REPS_CAP) {
				const harder = laddered(r, s, 'harder', changes);
				if (harder) return harder;
				tips.push(`${stretchName(s)}: at ${reps} reps, try a heavier load and drop back to 10`);
				return { ...s };
			}
			const next = Math.min(REPS_CAP, reps + 2);
			changes.push(`${stretchName(s)}: ${reps} → ${next} reps`);
			return withReps(s, next);
		}
		if (s.durationSeconds >= HOLD_CAP) return laddered(r, s, 'harder', changes) ?? { ...s };
		const next = Math.min(HOLD_CAP, s.durationSeconds + 5);
		changes.push(`${stretchName(s)}: ${s.durationSeconds}s → ${next}s`);
		return { ...s, durationSeconds: next };
	});
	return { routine: { ...r, stretches }, changes, tips };
}

/**
 * About 25% less: with more than one set, drop a set and leave the moves alone;
 * otherwise shorten holds (to the nearest 5s, at least 10s) and cut reps (at least 3).
 * A move already at that floor swaps to its easier version, if it has one.
 * With `only`, just the matching stretches change and sets (which cover every move) stay.
 */
export function easeRoutine(r: Routine, only?: (s: Stretch) => boolean): DoseChange {
	if (r.progression === 'reps-load' && r.managed !== 'rehab') return easeRepsLoad(r, only);
	const sets = r.sets ?? 1;
	if (sets > 1 && !only) {
		return {
			routine: { ...r, stretches: r.stretches.map((s) => ({ ...s })), sets: sets - 1 },
			changes: [`One set fewer: ${sets} → ${sets - 1}`],
			tips: []
		};
	}
	const changes: string[] = [];
	const stretches = r.stretches.map((s) => {
		if (only && !only(s)) return { ...s };
		if (s.mode === 'reps') {
			const reps = clampReps(s.reps);
			const next = Math.max(REPS_FLOOR, Math.round(reps * 0.75));
			if (next >= reps) return laddered(r, s, 'easier', changes) ?? { ...s };
			changes.push(`${stretchName(s)}: ${reps} → ${next} reps`);
			return withReps(s, next);
		}
		const next = Math.max(HOLD_FLOOR, Math.round((s.durationSeconds * 0.75) / 5) * 5);
		if (next >= s.durationSeconds) return laddered(r, s, 'easier', changes) ?? { ...s };
		changes.push(`${stretchName(s)}: ${s.durationSeconds}s → ${next}s`);
		return { ...s, durationSeconds: next };
	});
	return { routine: { ...r, stretches }, changes, tips: [] };
}

export interface EaseReason {
	reason: string;
}

/**
 * Suggest easing off when the last two full (not gentle) plays of this routine in the past
 * week both scored 6+, the last two rated full plays both felt hard, or two mornings this
 * week were worse the day after playing it.
 * Quiet for a week after the prompt is answered.
 */
export function needsEasing(
	r: Routine,
	log: PainEntry[],
	checks: MorningCheck[],
	today: string = todayKey(),
	sessions: SessionEntry[] = []
): EaseReason | null {
	const from = addDays(today, -6);
	if (r.easeAnswered && r.easeAnswered >= from) return null;
	const rated = ratedPlays(r, sessions, from, today).slice(-2);
	if (rated.length === 2 && rated.every((s) => s.feel === 'hard')) {
		return { reason: 'You rated your last two plays of this routine as hard.' };
	}
	const recent = log
		.filter((p) => p.routineId === r.id && !p.gentle && p.date >= from && p.date <= today)
		.sort((a, b) => a.at - b.at)
		.slice(-2);
	if (recent.length === 2 && recent.every((p) => painZone(p.score) === 'red')) {
		return { reason: `Your last two pain scores after this routine were ${recent[0].score} and ${recent[1].score} out of 10.` };
	}
	const played = new Set(r.completions ?? []);
	// Completions don't say whether a play was gentle; the pain scores do, when there are any.
	const gentleOnly = (day: string) => {
		const scores = log.filter((p) => p.routineId === r.id && p.date === day);
		return scores.length > 0 && scores.every((p) => p.gentle);
	};
	const worse = checks.filter((c) => {
		const before = addDays(c.date, -1);
		return c.verdict === 'worse' && c.date >= from && c.date <= today && played.has(before) && !gentleOnly(before);
	}).length;
	if (worse >= 2) return { reason: `${worse} mornings this week felt worse the day after this routine.` };
	return null;
}

/* ------------------------- function and outcomes ------------------------- */

/*
 * Thresholds from docs/research.md: a change of about 2 points is the smallest that
 * matters on both the 0-10 pain scale and the PSFS; re-measure every 2-4 weeks; no
 * meaningful progress after about 6 weeks of steady work is a reason to get checked.
 */
export const MEANINGFUL_CHANGE = 2;
const FUNCTION_EVERY_DAYS = 14;
const NOT_IMPROVING_DAYS = 42;

/** A baseline function check first, then one a fortnight. */
export function functionCheckDue(checks: FunctionCheck[], today: string = todayKey()): boolean {
	const last = checks.at(-1);
	return !last || last.date <= addDays(today, -FUNCTION_EVERY_DAYS);
}

/** Average score of a check, counting only the activities in `only` when given; null if none count. */
export function checkScore(check: FunctionCheck, only?: Set<string>): number | null {
	const scores = check.items.filter((i) => !only || only.has(i.activity.trim().toLowerCase())).map((i) => i.score);
	return average(scores);
}

export interface FunctionChangeResult {
	baseline: number;
	latest: number;
	/** latest - baseline; positive = better */
	change: number;
	meaningful: boolean;
}

/**
 * The activities rated at both the first and the latest check (lower-cased), so averages compare
 * like with like; undefined (count everything) when they share none.
 */
export function trackedActivities(checks: FunctionCheck[]): Set<string> | undefined {
	if (checks.length < 2) return undefined;
	const key = (a: string) => a.trim().toLowerCase();
	const last = checks[checks.length - 1];
	const shared = new Set(checks[0].items.map((i) => key(i.activity)).filter((a) => last.items.some((i) => key(i.activity) === a)));
	return shared.size > 0 ? shared : undefined;
}

/**
 * First check against the latest, averaged over the activities both rated (or over
 * all of each when they share none). Null until there are two checks.
 */
export function functionChange(checks: FunctionCheck[]): FunctionChangeResult | null {
	if (checks.length < 2) return null;
	const first = checks[0];
	const last = checks[checks.length - 1];
	const only = trackedActivities(checks);
	const baseline = checkScore(first, only);
	const latest = checkScore(last, only);
	if (baseline === null || latest === null) return null;
	const change = latest - baseline;
	return { baseline, latest, change, meaningful: Math.abs(change) >= MEANINGFUL_CHANGE };
}

export interface TaskHistory {
	/** as last written */
	activity: string;
	/** one score per check that rated it, oldest first */
	points: { date: string; score: number }[];
	/** latest minus first; undefined with a single score */
	change?: number;
}

/** Each everyday task's scores across check-ins (matched case-insensitively), most recently rated first. */
export function taskHistories(checks: FunctionCheck[]): TaskHistory[] {
	const by = new Map<string, TaskHistory & { last: number }>();
	const sorted = [...checks].sort((a, b) => a.date.localeCompare(b.date));
	sorted.forEach((c, i) => {
		const seen = new Set<string>();
		for (const it of c.items) {
			const key = it.activity.trim().toLowerCase();
			// One score per task per check, even if it was typed twice.
			if (!key || seen.has(key) || !Number.isFinite(it.score)) continue;
			seen.add(key);
			let h = by.get(key);
			if (!h) by.set(key, (h = { activity: it.activity.trim(), points: [], last: i }));
			h.activity = it.activity.trim();
			h.last = i;
			h.points.push({ date: c.date, score: it.score });
		}
	});
	return [...by.values()]
		.sort((a, b) => b.last - a.last || a.activity.localeCompare(b.activity))
		.map(({ activity, points }) => ({
			activity,
			points,
			...(points.length > 1 && { change: points[points.length - 1].score - points[0].score })
		}));
}

/** When the next check-in is due (today when one is already due). */
export function nextFunctionCheck(checks: FunctionCheck[], today: string = todayKey()): string {
	if (!checks.length) return today;
	const latest = checks.reduce((d, c) => (c.date > d ? c.date : d), checks[0].date);
	const next = addDays(latest, FUNCTION_EVERY_DAYS);
	return next < today ? today : next;
}

export interface NotImproving {
	reason: string;
}

/**
 * After six weeks or more of records, flag when neither measure shows a meaningful gain:
 * pain (first fortnight against the last, if it started at 3 or more) hasn't dropped by 2,
 * and function (if it started below 8) hasn't risen by 2. Measures with too little data,
 * or no room to improve, are left out; with none left there's nothing to say.
 */
export function notImproving(
	log: PainEntry[],
	checks: FunctionCheck[],
	today: string = todayKey()
): NotImproving | null {
	const dates = [...log.map((p) => p.date), ...checks.map((c) => c.date)].sort();
	const start = dates[0];
	if (!start || start > addDays(today, -NOT_IMPROVING_DAYS)) return null;

	const verdicts: boolean[] = [];
	const parts: string[] = [];
	const early = average(log.filter((p) => p.date < addDays(start, 14)).map((p) => p.score));
	const lateScores = log.filter((p) => p.date > addDays(today, -14)).map((p) => p.score);
	const late = lateScores.length >= 2 ? average(lateScores) : null;
	if (early !== null && late !== null && early >= 3) {
		const stuck = early - late < MEANINGFUL_CHANGE;
		verdicts.push(stuck);
		if (stuck) parts.push(`pain ${shift(early - late, early, late)}`);
	}
	const fn = functionChange(checks);
	const lastCheck = checks[checks.length - 1];
	// only a recent check says anything about now
	if (fn && fn.baseline < 8 && lastCheck.date > addDays(checks[0].date, 20) && lastCheck.date > addDays(today, -NOT_IMPROVING_DAYS)) {
		const stuck = fn.change < MEANINGFUL_CHANGE;
		verdicts.push(stuck);
		if (stuck) parts.push(`your activity scores ${shift(fn.change, fn.baseline, fn.latest)}`);
	}
	if (verdicts.length === 0 || verdicts.some((v) => !v)) return null;
	const note = parts.some((p) => p.includes('only a little')) ? ` A real change is usually ${MEANINGFUL_CHANGE} points or more.` : '';
	return { reason: `After six weeks, ${parts.join(' and ')}.${note}` };
}

/** How a score moved, phrased so a small gain reads as a gain. `gain` is positive when things got better. */
function shift(gain: number, from: number, to: number): string {
	const range = `from about ${from.toFixed(1)} to ${to.toFixed(1)}`;
	if (gain >= 0.5) return `improved only a little, ${range}`;
	if (gain <= -0.5) return `got worse, ${range}`;
	return `stayed about the same, around ${to.toFixed(1)}`;
}
