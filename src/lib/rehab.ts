/**
 * Staged rehab plan: each problem area moves through four stages (settle, load, strength,
 * return) on its own criteria, and all areas play as one daily routine.
 *
 * Criteria-based graded loading follows the tendinopathy and work-related arm and neck
 * pain evidence cited in Learn (APTA lateral elbow CPG, Andersen 2011, the BMJ
 * pain-monitoring model): move on when pain is settled and the load is tolerated,
 * step back when pain rises, rather than going by the calendar alone.
 */
import type {
	FunctionCheck,
	MorningCheck,
	PainArea,
	PainEntry,
	RehabArea,
	RehabAreaState,
	RehabPlan,
	RehabStage,
	Routine,
	SessionEntry,
	StockStretch,
	Stretch
} from './types.ts';
import { stockStretches } from './stockStretches.ts';
import { equipmentOf, type Equipment } from './stockTags.ts';
import { toStretch } from './generator.ts';
import { functionChange, MEANINGFUL_CHANGE } from './recovery.ts';
import { addDays, todayKey } from './time.ts';

/* --------------------------------- stages --------------------------------- */

export interface StageInfo {
	n: RehabStage;
	name: string;
	aim: string;
	cadence: string;
}

export const STAGES: StageInfo[] = [
	{ n: 1, name: 'Settle', aim: 'Calm things down: gentle range, nerve and tendon glides, light holds.', cadence: 'Daily, a few minutes' },
	{ n: 2, name: 'Load', aim: 'Start loading the tissue: steady holds and slow lowering with a light weight or band.', cadence: 'Most days' },
	{ n: 3, name: 'Strength', aim: 'Build strength and endurance: heavier slow reps and more of them.', cadence: 'Every other day is fine' },
	{ n: 4, name: 'Return', aim: 'Back to full work: a short maintenance set alongside your normal day.', cadence: 'Daily, short' }
];

export function stageName(n: number): string {
	return STAGES[n - 1]?.name ?? `Stage ${n}`;
}

/* --------------------------------- areas ---------------------------------- */

interface Move {
	id: string;
	/** used instead when the kit lacks what `id` needs */
	alt?: string;
}

export interface AreaInfo {
	id: RehabArea;
	label: string;
	hint: string;
	/** coarse pain areas, for entries without spots */
	painAreas: PainArea[];
	/** pain-map spots that count for this area */
	spots: string[];
	stages: Record<RehabStage, Move[]>;
}

export const REHAB_AREAS: AreaInfo[] = [
	{
		id: 'tennis-elbow',
		label: 'Tennis elbow',
		hint: 'Outer elbow, back of the forearm',
		painAreas: ['forearm-elbow'],
		spots: ['elbow-outer', 'forearm-top'],
		stages: {
			1: [{ id: 'mob-radial-nerve-glide' }, { id: 'iso-hand-wrist-extension' }, { id: 'mob-elbow-bend-turn' }],
			2: [
				{ id: 'ecc-tennis-elbow', alt: 'iso-hand-wrist-extension' },
				{ id: 'iso-db-supination-hold', alt: 'mob-elbow-bend-turn' },
				{ id: 'dynamic-band-wrist-extension', alt: 'iso-hand-wrist-extension' }
			],
			3: [
				{ id: 'ecc-tyler-twist' },
				{ id: 'dynamic-db-wrist-extension', alt: 'iso-hand-wrist-extension' },
				{ id: 'dynamic-db-supination', alt: 'dynamic-forearm-rotations' }
			],
			4: [{ id: 'ecc-tyler-twist' }, { id: 'dynamic-forearm-rotations' }]
		}
	},
	{
		id: 'golfers-elbow',
		label: 'Golfer’s elbow',
		hint: 'Inner elbow, palm side of the forearm',
		painAreas: ['forearm-elbow'],
		spots: ['elbow-inner', 'forearm-under'],
		stages: {
			1: [{ id: 'mob-ulnar-nerve-glide' }, { id: 'iso-hand-wrist-flexion' }, { id: 'static-wrist-flexor' }],
			2: [
				{ id: 'ecc-golfers-elbow', alt: 'iso-hand-wrist-flexion' },
				{ id: 'iso-db-pronation-hold', alt: 'dynamic-forearm-rotations' },
				{ id: 'iso-db-wrist-flexion-hold', alt: 'iso-hand-wrist-flexion' }
			],
			3: [
				{ id: 'ecc-reverse-tyler-twist' },
				{ id: 'dynamic-db-wrist-flexion', alt: 'iso-hand-wrist-flexion' },
				{ id: 'dynamic-db-pronation', alt: 'dynamic-forearm-rotations' }
			],
			4: [{ id: 'ecc-reverse-tyler-twist' }, { id: 'static-wrist-flexor' }]
		}
	},
	{
		id: 'wrist-hand',
		label: 'Wrist & hand',
		hint: 'Wrist, palm, fingers',
		painAreas: ['wrist-hand', 'fingers'],
		spots: ['wrist-palm', 'wrist-back', 'wrist-pinky-side', 'palm', 'hand-back', 'finger-index', 'finger-middle', 'finger-ring', 'finger-little', 'fingers-all'],
		stages: {
			1: [{ id: 'mob-tendon-glides' }, { id: 'mob-median-nerve-glide' }, { id: 'mob-wrist-circles' }],
			2: [{ id: 'iso-hand-wrist-extension' }, { id: 'iso-hand-wrist-flexion' }, { id: 'iso-ball-squeeze-hold', alt: 'mob-tendon-glides' }],
			3: [
				{ id: 'dynamic-db-wrist-flexion', alt: 'iso-hand-wrist-flexion' },
				{ id: 'dynamic-db-wrist-extension', alt: 'iso-hand-wrist-extension' },
				{ id: 'dynamic-ball-squeeze', alt: 'mob-tendon-glides' }
			],
			4: [{ id: 'mob-tendon-glides' }, { id: 'dynamic-ball-squeeze', alt: 'mob-wrist-circles' }]
		}
	},
	{
		id: 'thumb',
		label: 'Thumb',
		hint: 'Base of the thumb, thumb side of the wrist',
		painAreas: ['thumb'],
		spots: ['thumb-base', 'thumb', 'wrist-thumb-side'],
		stages: {
			1: [{ id: 'static-thumb-tuck' }, { id: 'mob-tendon-glides' }],
			2: [{ id: 'iso-thumb-band-hold', alt: 'static-thumb-tuck' }, { id: 'dynamic-ball-pinch', alt: 'mob-tendon-glides' }],
			3: [{ id: 'dynamic-thumb-band-abduction', alt: 'static-thumb-tuck' }, { id: 'dynamic-ball-pinch', alt: 'mob-tendon-glides' }],
			4: [{ id: 'dynamic-thumb-band-abduction', alt: 'static-thumb-tuck' }]
		}
	},
	{
		id: 'neck',
		label: 'Neck',
		hint: 'Neck and the top of the shoulders',
		painAreas: ['neck'],
		spots: ['neck-front', 'neck-side', 'neck-back', 'upper-trap', 'back-of-head'],
		stages: {
			1: [{ id: 'mob-chin-tucks' }, { id: 'static-neck-release' }, { id: 'static-levator-scapulae' }],
			2: [{ id: 'iso-deep-neck-flexor' }, { id: 'iso-neck-press' }],
			3: [{ id: 'iso-deep-neck-flexor' }, { id: 'dynamic-prone-ytw' }],
			4: [{ id: 'mob-chin-tucks' }, { id: 'dynamic-neck-half-circles' }]
		}
	},
	{
		id: 'shoulder',
		label: 'Shoulder',
		hint: 'Rotator cuff, front and outer shoulder',
		painAreas: ['shoulder'],
		spots: ['shoulder-front', 'shoulder-outer', 'shoulder-back'],
		stages: {
			1: [{ id: 'iso-scapular-squeeze' }, { id: 'iso-wall-shoulder-flexion' }],
			2: [{ id: 'iso-band-external-rotation', alt: 'iso-doorframe-external-rotation' }, { id: 'iso-band-row-hold', alt: 'iso-scapular-squeeze' }],
			3: [
				{ id: 'loop-band-external-rotation', alt: 'iso-doorframe-external-rotation' },
				{ id: 'dynamic-sidelying-external-rotation', alt: 'iso-doorframe-external-rotation' },
				{ id: 'dynamic-band-row', alt: 'dynamic-prone-scapular-retraction' }
			],
			4: [{ id: 'dynamic-wall-angels' }, { id: 'loop-band-external-rotation', alt: 'dynamic-prone-ytw' }]
		}
	},
	{
		id: 'chest-upper-back',
		label: 'Chest & upper back',
		hint: 'Desk posture: chest, between the shoulder blades',
		painAreas: ['chest', 'upper-back'],
		spots: ['chest', 'breastbone', 'ribs', 'shoulder-blade', 'between-blades', 'mid-back'],
		stages: {
			1: [{ id: 'static-doorway-pec-stretch' }, { id: 'mob-thoracic-extension' }, { id: 'iso-scapular-squeeze' }],
			2: [{ id: 'iso-doorway-pec-press' }, { id: 'iso-band-serratus-wall-press', alt: 'iso-wall-push-up-hold' }, { id: 'iso-band-row-hold', alt: 'iso-scapular-squeeze' }],
			3: [
				{ id: 'loop-band-chest-pull-apart', alt: 'dynamic-prone-scapular-retraction' },
				{ id: 'dynamic-prone-scapular-retraction' },
				{ id: 'iso-wall-push-up-hold' }
			],
			4: [{ id: 'dynamic-thoracic-openers' }, { id: 'loop-band-chest-pull-apart', alt: 'dynamic-prone-scapular-retraction' }]
		}
	}
];

const areaById = new Map(REHAB_AREAS.map((a) => [a.id, a]));

export function areaInfo(id: RehabArea): AreaInfo | undefined {
	return areaById.get(id);
}

export function areaLabel(id: RehabArea): string {
	return areaById.get(id)?.label ?? id;
}

export function isRehabArea(value: unknown): value is RehabArea {
	return typeof value === 'string' && areaById.has(value as RehabArea);
}

/** Rehab areas that fit the pain areas picked in onboarding or the journal. */
export function areasForPain(pain: PainArea[]): RehabArea[] {
	const out: RehabArea[] = [];
	for (const a of REHAB_AREAS) {
		// The elbow is split by side of the arm; the pain area alone can't tell which.
		if (a.id === 'golfers-elbow') continue;
		if (a.painAreas.some((p) => pain.includes(p))) out.push(a.id);
	}
	return out;
}

/* ----------------------------- building moves ----------------------------- */

const stockById = new Map(stockStretches.map((s) => [s.id, s]));

/** Moves that work without the kit their text mentions: a towel for the FlexBar, a doorframe for the band. */
const KIT_OPTIONAL = new Set(['ecc-tyler-twist', 'ecc-reverse-tyler-twist', 'iso-doorframe-external-rotation']);

function fits(s: StockStretch, kit: Set<Equipment>): boolean {
	return KIT_OPTIONAL.has(s.id) || equipmentOf(s).every((e) => e === 'none' || kit.has(e));
}

/** The library move for a template entry, or its stand-in when the kit is missing. */
export function resolveMove(m: Move, kit: Set<Equipment>): StockStretch | null {
	const main = stockById.get(m.id);
	if (main && fits(main, kit)) return main;
	const alt = m.alt ? stockById.get(m.alt) : undefined;
	if (alt && fits(alt, kit)) return alt;
	return null;
}

/** Moves per area, so a plan with many areas stays near a dozen moves. */
export function movesPerArea(areaCount: number): number {
	if (areaCount <= 3) return 3;
	if (areaCount <= 5) return 2;
	return Math.max(1, Math.floor(12 / areaCount));
}

/** Library moves for one area at one stage, at most `cap`, without repeats. */
export function stageMoves(area: RehabArea, stage: RehabStage, kit: Set<Equipment>, cap = 3): StockStretch[] {
	const info = areaById.get(area);
	if (!info) return [];
	const out: StockStretch[] = [];
	for (const m of info.stages[stage]) {
		const s = resolveMove(m, kit);
		if (s && !out.some((o) => o.id === s.id)) out.push(s);
		if (out.length >= cap) break;
	}
	return out;
}

/** Same move (stretches don't keep their library id, but keep its name). */
const sameMove = (a: Pick<Stretch, 'name'>, b: Pick<Stretch, 'name'>) => a.name === b.name;

/**
 * The plan routine's stretches. Areas not in `rebuild` keep their current stretches (and
 * doses, trimmed to the per-area cap); the rest get fresh moves for their stage. A move two areas share is kept once,
 * owned by the area at the lower stage so the gentler dose wins. Grouped by area, in
 * plan order.
 */
export function planStretches(
	plan: Pick<RehabPlan, 'areas'>,
	existing: Stretch[],
	kit: Set<Equipment>,
	rebuild: Set<RehabArea> = new Set(plan.areas.map((a) => a.area))
): Stretch[] {
	const cap = movesPerArea(plan.areas.length);
	const byArea = new Map<RehabArea, Stretch[]>();
	for (const a of plan.areas) {
		const kept = existing.filter((s) => s.rehabArea === a.area);
		if (!rebuild.has(a.area) && kept.length) {
			byArea.set(a.area, kept.slice(0, Math.max(cap, 1)));
			continue;
		}
		const intensity = a.stage === 1 ? 'easy' : 'normal';
		byArea.set(
			a.area,
			// Every candidate for now; capped after shared moves are taken, so an area still fills up.
			stageMoves(a.area, a.stage, kit, Infinity).map((s) => ({ ...toStretch(s, intensity), rehabArea: a.area }))
		);
	}
	// Lower stage first claims shared moves; ties go to plan order.
	const order = plan.areas.map((a, i) => ({ a, i })).sort((x, y) => x.a.stage - y.a.stage || x.i - y.i);
	const claimed: Stretch[] = [];
	const keep = new Map<RehabArea, Stretch[]>();
	for (const { a } of order) {
		const mine = (byArea.get(a.area) ?? []).filter((s) => !claimed.some((c) => sameMove(c, s))).slice(0, Math.max(cap, 1));
		claimed.push(...mine);
		keep.set(a.area, mine);
	}
	// Moves the user added in the editor (no area) stay, after the plan's own.
	const own = existing.filter((s) => !s.rehabArea && !claimed.some((c) => sameMove(c, s)));
	return [...plan.areas.flatMap((a) => keep.get(a.area) ?? []), ...own];
}

/* -------------------------------- readiness -------------------------------- */

export interface Criterion {
	label: string;
	ok: boolean;
}

export interface AreaReadiness {
	area: RehabArea;
	verdict: 'up' | 'hold' | 'back';
	/** what moving up needs (empty at stage 4) */
	met: Criterion[];
	/** why stepping back is suggested, when it is */
	backReason?: string;
	/** every criterion is met but "not yet" was answered in the last week */
	snoozed?: boolean;
	daysInStage: number;
}

export interface ReadinessInput {
	plan: RehabPlan;
	routine: Routine | undefined;
	painLog: PainEntry[];
	morningChecks: MorningCheck[];
	sessions: SessionEntry[];
	functionChecks: FunctionCheck[];
	flare: boolean;
	today?: string;
}

function dayNumber(key: string): number {
	const [y, m, d] = key.split('-').map(Number);
	return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
}

export function daysBetween(from: string, to: string): number {
	return dayNumber(to) - dayNumber(from);
}

/**
 * This area's score in a pain entry: the worst matching spot (on the chosen side) when the
 * entry has spots, the entry score when its coarse areas match, 0 when the entry names
 * other places only, and the plain score for an unplaced score logged after the plan routine.
 */
export function areaPainScore(e: PainEntry, a: RehabAreaState, routineId: string): number | null {
	const info = areaById.get(a.area);
	if (!info) return null;
	const side = a.side === 'left' || a.side === 'right' ? a.side : undefined;
	// An entry about other places says nothing about this area.
	if (e.spots?.length) {
		const hits = e.spots.filter((p) => info.spots.includes(p.spot) && (!side || !p.side || p.side === side)).map((p) => p.score);
		return hits.length ? Math.max(...hits) : null;
	}
	if (e.areas?.length) return e.areas.some((p) => info.painAreas.includes(p)) ? e.score : null;
	return e.routineId === routineId ? e.score : null;
}

function areaScores(log: PainEntry[], a: RehabAreaState, routineId: string, from: string, to: string): number[] {
	return log
		.filter((e) => e.date >= from && e.date <= to)
		.map((e) => areaPainScore(e, a, routineId))
		.filter((n): n is number => n !== null);
}

const avg = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

/** Pain criterion: at least two scores this week, averaging at most `limit` (none above `limit + 1`). */
function painOk(scores: number[], limit: number): { ok: boolean; known: boolean; label: string } {
	if (scores.length < 2) return { ok: false, known: false, label: '' };
	const mean = avg(scores);
	const worst = Math.max(...scores);
	return {
		ok: mean <= limit && worst <= limit + 1,
		known: true,
		label: `Pain this week ${mean.toFixed(1)} on average (aim ${limit} or less)`
	};
}

/** Rated full plays of the plan routine from `from` to today, after the `afterAt` timestamp when known. */
function rated(sessions: SessionEntry[], routineId: string, from: string, today: string, afterAt = 0): SessionEntry[] {
	return sessions
		.filter((s) => s.routineId === routineId && s.feel && !s.gentle && !s.partial && s.date >= from && s.date <= today && s.at > afterAt)
		.sort((a, b) => a.at - b.at);
}

const LIMITS: Record<1 | 2 | 3, { days: number; pain: number }> = {
	1: { days: 7, pain: 4 },
	2: { days: 14, pain: 3 },
	3: { days: 21, pain: 2 }
};

/** Whether one area is ready to move up, should hold, or should step back. */
export function areaReadiness(a: RehabAreaState, input: ReadinessInput): AreaReadiness {
	const today = input.today ?? todayKey();
	const routineId = input.plan.routineId;
	const r = input.routine;
	const daysInStage = Math.max(0, daysBetween(a.stageStart, today));
	const weekFrom = addDays(today, -6);
	const scores = areaScores(input.painLog, a, routineId, weekFrom, today);
	const ratedInStage = rated(input.sessions, routineId, a.stageStart, today, a.stageAt);
	const lastThree = ratedInStage.slice(-3);

	// --- step back (never from Settle) ---
	let backReason: string | undefined;
	const keepGoing = !!a.backAnswered && a.backAnswered > addDays(today, -7);
	if (a.stage > 1 && (!keepGoing || input.flare)) {
		const firstWeekEnd = addDays(a.stageStart, 6);
		const early = areaScores(input.painLog, a, routineId, a.stageStart, firstWeekEnd);
		const afterChange = ratedInStage.slice(-2);
		// Only a step up made in this stage counts; an older one was judged at the stage change.
		const lastStep = (r?.history ?? [])
			.filter(
				(h) =>
					(h.kind === 'progress' || h.kind === 'set') &&
					(!h.area || h.area === a.area) &&
					h.date >= a.stageStart &&
					(!a.stageAt || !h.at || h.at > a.stageAt)
			)
			.at(-1);
		const afterStep = lastStep ? rated(input.sessions, routineId, lastStep.date, today, Math.max(lastStep.at ?? 0, a.stageAt ?? 0)).slice(-2) : [];
		if (input.flare) backReason = 'You’re in a flare-up.';
		else if (daysInStage >= 7 && early.length >= 2 && scores.length >= 2 && avg(scores) >= avg(early) + 2) {
			backReason = `Pain here has risen from about ${avg(early).toFixed(1)} to ${avg(scores).toFixed(1)} since this stage began.`;
		} else if (afterChange.length === 2 && afterChange.every((s) => s.feel === 'hard')) {
			backReason = 'Your last two sessions felt hard.';
		} else if (afterStep.length === 2 && afterStep.every((s) => s.feel === 'hard')) {
			backReason = 'Both sessions since the last step up felt hard.';
		}
	}
	if (backReason) return { area: a.area, verdict: 'back', met: [], backReason, daysInStage };
	if (a.stage === 4) return { area: a.area, verdict: 'hold', met: [], daysInStage };

	const lim = LIMITS[a.stage as 1 | 2 | 3];
	const met: Criterion[] = [{ label: `${lim.days} days in this stage (day ${daysInStage + 1})`, ok: daysInStage >= lim.days }];

	const pain = painOk(scores, lim.pain);
	if (pain.known) met.push({ label: pain.label, ok: pain.ok });
	else {
		// No pain scores: go by how sessions felt.
		const ok = lastThree.length >= 2 && !lastThree.some((s) => s.feel === 'hard');
		met.push({ label: 'Recent sessions didn’t feel hard (rate them after you play, or log pain)', ok });
	}

	if (a.stage === 1) {
		const played = new Set((r?.completions ?? []).filter((d) => d >= weekFrom && d <= today)).size;
		met.push({ label: `Played on 5 of the last 7 days (${played} so far)`, ok: played >= 5 });
		met.push({ label: 'Not in a flare-up', ok: !input.flare });
	}
	if (a.stage === 2) {
		const steps = (r?.history ?? []).filter(
			(h) => (h.kind === 'progress' || h.kind === 'set') && h.date >= a.stageStart && (!h.area || h.area === a.area)
		).length;
		met.push({ label: 'Stepped up the dose at least once in this stage', ok: steps > 0 });
		if (pain.known) met.push({ label: 'Last sessions didn’t feel hard', ok: !lastThree.some((s) => s.feel === 'hard') });
	}
	if (a.stage === 3) {
		const since = input.functionChecks.filter((c) => c.date >= input.plan.started).sort((x, y) => x.date.localeCompare(y.date));
		if (since.length >= 2) {
			const change = functionChange(since);
			met.push({
				label: `Everyday tasks up ${MEANINGFUL_CHANGE}+ points since the plan began`,
				ok: !!change && change.change >= MEANINGFUL_CHANGE
			});
		}
	}
	const worse = input.morningChecks.filter((c) => c.date >= weekFrom && c.date <= today && c.verdict === 'worse').length;
	met.push({ label: 'No more than one worse morning this week', ok: worse < 2 });

	const allMet = met.every((c) => c.ok);
	const snoozed = allMet && !!a.answered && a.answered > addDays(today, -7);
	return { area: a.area, verdict: allMet && !snoozed ? 'up' : 'hold', met, daysInStage, ...(snoozed && { snoozed }) };
}

export function planReadiness(input: ReadinessInput): AreaReadiness[] {
	return input.plan.areas.map((a) => areaReadiness(a, input));
}

/** A new area at Settle. */
export function newAreaState(area: RehabArea, today: string = todayKey(), side?: RehabAreaState['side']): RehabAreaState {
	return { area, stage: 1, stageStart: today, history: [], ...(side && { side }) };
}
