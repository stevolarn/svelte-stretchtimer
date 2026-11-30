/**
 * "What's working" patterns from data the app already keeps: pain after practice days vs days off,
 * causes that go with higher pain, what helped the next day, nerve/night symptoms, and load over time.
 * Pure functions; patterns, not proof.
 */
import type { PainEntry, SessionEntry } from './types.ts';
import { tagLabel } from './painSpots.ts';
import { addDays, todayKey } from './time.ts';

export interface Mean {
	mean: number;
	n: number;
}

/** Fewest data points on each side before a comparison is shown. */
export const MIN_SAMPLES = 4;
/** Smallest difference (0-10 scale) worth calling out. */
export const MIN_DIFF = 1;

function mean(values: number[]): Mean {
	return { mean: values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0, n: values.length };
}

/** Highest score logged each day (YYYY-MM-DD → 0-10) from `from` to `to` inclusive. */
export function dailyPeak(log: PainEntry[], from: string, to: string): Map<string, number> {
	const out = new Map<string, number>();
	for (const e of log) {
		if (e.date < from || e.date > to) continue;
		out.set(e.date, Math.max(out.get(e.date) ?? 0, e.score));
	}
	return out;
}

export interface PracticeEffect {
	/** pain on days after a practice day */
	after: Mean;
	/** pain on days after a day off */
	off: Mean;
}

/**
 * Pain the day after practising vs the day after a day off, over the last `days` days.
 * Uses the next day so pain logged straight after a session doesn't bias the practice side.
 * Null until both sides have MIN_SAMPLES days.
 */
export function practiceEffect(log: PainEntry[], practised: string[], today: string = todayKey(), days = 60): PracticeEffect | null {
	const from = addDays(today, -days + 1);
	const peaks = dailyPeak(log, from, today);
	const did = new Set(practised);
	const after: number[] = [];
	const off: number[] = [];
	for (const [date, score] of peaks) (did.has(addDays(date, -1)) ? after : off).push(score);
	if (after.length < MIN_SAMPLES || off.length < MIN_SAMPLES) return null;
	return { after: mean(after), off: mean(off) };
}

export interface TagEffect {
	tag: string;
	label: string;
	with: Mean;
	without: Mean;
}

/** Causes whose entries average at least MIN_DIFF higher than entries without them, biggest gap first. */
export function causeEffects(log: PainEntry[], today: string = todayKey(), days = 60): TagEffect[] {
	const from = addDays(today, -days + 1);
	const entries = log.filter((e) => e.date >= from && e.date <= today && e.score > 0);
	const tags = new Set(entries.flatMap((e) => e.causes ?? []));
	const out: TagEffect[] = [];
	for (const tag of tags) {
		const w = mean(entries.filter((e) => e.causes?.includes(tag)).map((e) => e.score));
		const wo = mean(entries.filter((e) => !e.causes?.includes(tag)).map((e) => e.score));
		if (w.n < 3 || wo.n < 3 || w.mean - wo.mean < MIN_DIFF) continue;
		out.push({ tag, label: tagLabel(tag), with: w, without: wo });
	}
	return out.sort((a, b) => b.with.mean - b.without.mean - (a.with.mean - a.without.mean));
}

export interface HelpedEffect {
	tag: string;
	label: string;
	/** average fall in daily peak pain from the day it was tagged to the next day (positive = eased) */
	drop: number;
	/** the usual day-to-day fall from a sore day (days scoring at least as high as tagged days, on average) */
	usual: number;
	n: number;
}

/** "What helped" tags followed by a bigger next-day fall in pain than usual, at least 3 times; biggest gain first. */
export function helpedEffects(log: PainEntry[], today: string = todayKey(), days = 60): HelpedEffect[] {
	const from = addDays(today, -days + 1);
	const peaks = dailyPeak(log, from, today);
	const byTag = new Map<string, Set<string>>();
	for (const e of log) {
		if (e.date < from || e.date > today) continue;
		for (const t of e.helped ?? []) {
			if (!byTag.has(t)) byTag.set(t, new Set());
			byTag.get(t)!.add(e.date);
		}
	}
	// Sore days tend to be followed by better ones anyway, so compare with the usual next-day fall
	// after days at least as sore as the typical tagged day.
	const pairs: { score: number; drop: number }[] = [];
	for (const [d, score] of peaks) {
		const next = peaks.get(addDays(d, 1));
		if (next !== undefined) pairs.push({ score, drop: score - next });
	}
	const out: HelpedEffect[] = [];
	for (const [tag, dates] of byTag) {
		const drops: number[] = [];
		for (const d of dates) {
			const next = peaks.get(addDays(d, 1));
			const same = peaks.get(d);
			if (next !== undefined && same !== undefined) drops.push(same - next);
		}
		const m = mean(drops);
		if (m.n < 3) continue;
		const typical = mean([...dates].map((d) => peaks.get(d)).filter((v): v is number => v !== undefined)).mean;
		const base = mean(pairs.filter((p) => p.score >= Math.floor(typical)).map((p) => p.drop));
		const usual = base.n >= 3 ? base.mean : 0;
		if (m.mean - usual < 0.5) continue;
		out.push({ tag, label: tagLabel(tag), drop: m.mean, usual, n: m.n });
	}
	return out.sort((a, b) => b.drop - b.usual - (a.drop - a.usual));
}

/* ---------------------------- nerve and night symptoms ---------------------------- */

export type NerveKey = 'tingling' | 'numb' | 'weak' | 'night';

export const NERVE_LABELS: Record<NerveKey, string> = {
	tingling: 'Pins & needles',
	numb: 'Numbness',
	weak: 'Weakness',
	night: 'Woke at night'
};

export interface NerveCount {
	key: NerveKey;
	label: string;
	/** days with the symptom in the last `days` days */
	recent: number;
	/** days with it in the `days` before that */
	prior: number;
}

/** Which nerve/night symptoms an entry records (spot types plus the night flag). */
export function entryNerve(e: PainEntry): Set<NerveKey> {
	const out = new Set<NerveKey>();
	for (const s of e.spots ?? []) {
		for (const t of s.types ?? []) if (t === 'tingling' || t === 'numb' || t === 'weak') out.add(t);
	}
	if (e.night) out.add('night');
	return out;
}

/** Days with each nerve/night symptom, recent window vs the one before. Empty when none were ever logged. */
export function nerveSummary(log: PainEntry[], today: string = todayKey(), days = 28): NerveCount[] {
	const recentFrom = addDays(today, -days + 1);
	const priorFrom = addDays(recentFrom, -days);
	const sets: Record<NerveKey, { recent: Set<string>; prior: Set<string> }> = {
		tingling: { recent: new Set(), prior: new Set() },
		numb: { recent: new Set(), prior: new Set() },
		weak: { recent: new Set(), prior: new Set() },
		night: { recent: new Set(), prior: new Set() }
	};
	let any = false;
	for (const e of log) {
		if (e.date < priorFrom || e.date > today) continue;
		const keys = entryNerve(e);
		if (keys.size) any = true;
		for (const k of keys) (e.date >= recentFrom ? sets[k].recent : sets[k].prior).add(e.date);
	}
	if (!any) return [];
	return (Object.keys(sets) as NerveKey[]).map((key) => ({
		key,
		label: NERVE_LABELS[key],
		recent: sets[key].recent.size,
		prior: sets[key].prior.size
	}));
}

/** True when numbness or weakness turned up on more days recently than before (worth mentioning to a clinician). */
export function nerveRising(summary: NerveCount[]): boolean {
	return summary.some((c) => (c.key === 'numb' || c.key === 'weak') && c.recent >= 3 && c.recent > c.prior);
}

/* ---------------------------- load over time ---------------------------- */

export interface LoadStep {
	load: string;
	/** first session at this load, YYYY-MM-DD */
	from: string;
	/** sessions at this load */
	sessions: number;
}

export interface LoadHistory {
	name: string;
	steps: LoadStep[];
	/** average daily peak pain while on the first load vs the current one (null without pain data on both) */
	pain: { first: number; now: number } | null;
}

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Load used per exercise across logged sessions, oldest first, collapsing runs at the same load.
 * Most recently trained exercise first.
 */
export function loadHistories(sessions: SessionEntry[], log: PainEntry[] = [], today: string = todayKey()): LoadHistory[] {
	const by = new Map<string, { name: string; steps: LoadStep[]; last: number }>();
	const sorted = [...sessions].sort((a, b) => a.at - b.at);
	for (const s of sorted) {
		for (const l of s.loads ?? []) {
			const load = l.load.trim();
			if (!load) continue;
			const key = norm(l.name);
			let h = by.get(key);
			if (!h) by.set(key, (h = { name: l.name, steps: [], last: 0 }));
			h.last = s.at;
			const prev = h.steps[h.steps.length - 1];
			if (prev && norm(prev.load) === norm(load)) prev.sessions++;
			else h.steps.push({ load, from: s.date, sessions: 1 });
		}
	}
	const peaks = dailyPeak(log, '0000-00-00', today);
	const avgBetween = (from: string, to: string): number | null => {
		const v: number[] = [];
		for (const [d, score] of peaks) if (d >= from && d < to) v.push(score);
		return v.length ? mean(v).mean : null;
	};
	return [...by.values()]
		.sort((a, b) => b.last - a.last)
		.map(({ name, steps }) => {
			let pain: LoadHistory['pain'] = null;
			if (steps.length > 1) {
				const first = avgBetween(steps[0].from, steps[1].from);
				const now = avgBetween(steps[steps.length - 1].from, addDays(today, 1));
				if (first !== null && now !== null) pain = { first, now };
			}
			return { name, steps, pain };
		});
}

/** A load's weight when it reads as a number with an optional unit ("8 kg", "12.5lb", "10"). */
export function parseLoad(load: string): { value: number; unit: string } | null {
	const m = /^\s*(\d+(?:[.,]\d+)?)\s*(kg|kgs|lb|lbs|pounds?|kilos?)?\s*$/i.exec(load);
	if (!m) return null;
	const raw = (m[2] ?? '').toLowerCase();
	const unit = raw.startsWith('k') ? 'kg' : raw ? 'lb' : '';
	return { value: Number(m[1].replace(',', '.')), unit };
}

export interface LoadTrend {
	/** one point per load step, oldest first */
	points: { date: string; value: number }[];
	unit: string;
	/** current minus first */
	change: number;
}

/** A chartable weight history: every step reads as a number in the same unit, and there are two or more. */
export function loadTrend(h: LoadHistory): LoadTrend | null {
	if (h.steps.length < 2) return null;
	const parsed = h.steps.map((s) => ({ date: s.from, p: parseLoad(s.load) }));
	if (parsed.some((x) => !x.p)) return null;
	const unit = parsed[0].p!.unit;
	if (parsed.some((x) => x.p!.unit !== unit)) return null;
	const points = parsed.map((x) => ({ date: x.date, value: x.p!.value }));
	return { points, unit, change: points[points.length - 1].value - points[0].value };
}
