import type { Routine, Segment, Settings, Stretch } from './types.ts';
import { illustrationExercise } from './stockStretches.ts';

/** Clamp a duration to a sane positive value. */
export function clampSeconds(value: number, min = 1, max = 3600): number {
	if (!Number.isFinite(value)) return min;
	return Math.min(max, Math.max(min, Math.round(value)));
}

/**
 * Build the playable timeline from a routine + settings:
 * one-sided stretches become a single segment, two-sided stretches become
 * Left then Right segments using the same shared duration, and (when enabled) a fixed break is inserted
 * between consecutive stretches and before the first one. The whole set is repeated `routine.sets` times, with a break
 * between sets.
 */
export function buildTimeline(routine: Routine, settings: Settings): Segment[] {
	const totalSets = clampSeconds(routine.sets ?? 1, 1, 99);
	const breakSecs =
		routine.breakSeconds !== undefined
			? Math.max(0, Math.round(routine.breakSeconds))
			: Math.max(0, Math.round(settings.breakSeconds));
	const set = buildSet(routine, settings, breakSecs);
	const segments: Segment[] = [];
	// A get-ready rest before the first stretch, the same length as the breaks between them.
	if (settings.breaksEnabled && breakSecs > 0 && set.length > 0) {
		const intro: Segment = { kind: 'break', stretch: null, side: null, seconds: breakSecs, label: 'Get ready', intro: true };
		if (totalSets > 1) Object.assign(intro, { set: 1, totalSets });
		segments.push(intro);
	}
	if (totalSets === 1) return [...segments, ...set];

	// A manual rest after the last move stands in for the break between sets.
	const lastRest = clampRest(routine.stretches[routine.stretches.length - 1]?.restAfter);
	for (let n = 1; n <= totalSets; n++) {
		if (n > 1 && set.length > 0 && (lastRest > 0 || (settings.breaksEnabled && breakSecs > 0))) {
			segments.push({
				kind: 'break',
				stretch: null,
				side: null,
				seconds: lastRest > 0 ? lastRest : breakSecs,
				label: lastRest > 0 ? 'Rest' : 'Break',
				set: n,
				totalSets
			});
		}
		for (const seg of set) segments.push({ ...seg, set: n, totalSets });
	}
	return segments;
}

/** A move's manual rest after it: 0 (none) or 5-600 seconds. */
export function clampRest(value: number | undefined): number {
	if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return 0;
	return clampSeconds(value, 5, 600);
}

/** Seconds one side of a stretch lasts: holds use durationSeconds, reps use reps x seconds-per-rep. */
export function stretchSeconds(stretch: Routine['stretches'][number]): number {
	if (stretch.mode !== 'reps') return clampSeconds(stretch.durationSeconds);
	return hundredths(clampReps(stretch.reps) * clampRepSeconds(stretch.repSeconds));
}

/** Round to 0.01s, which keeps rep tempos exact enough for a metronome (e.g. 60/45 bpm). */
export function hundredths(value: number): number {
	return Math.round(value * 100) / 100;
}

export function clampReps(value: number | undefined): number {
	return clampSeconds(value ?? 10, 1, 50);
}

/** Seconds per rep (up + down), 1-20, to 0.01s so tempos like 1.2s up / 1.2s down (50 bpm) fit. */
export function clampRepSeconds(value: number | undefined): number {
	const v = value ?? 3;
	if (!Number.isFinite(v)) return 1;
	return Math.min(20, Math.max(1, hundredths(v)));
}

type RepTempo = Partial<Pick<Stretch, 'name' | 'iconKey' | 'repSeconds' | 'upSeconds'>>;

/** Up and down seconds of one rep; eccentric defaults reserve most of the time for lowering. */
export function repPhaseSeconds(stretch: RepTempo): { up: number; down: number } {
	const total = clampRepSeconds(stretch.repSeconds);
	const up = stretch.upSeconds;
	if (typeof up === 'number' && Number.isFinite(up) && up > 0 && up < total) return { up, down: total - up };
	const stock = illustrationExercise(stretch.name, stretch.iconKey);
	const fraction = stock?.defaultUpSeconds && stock.repSeconds
		? stock.defaultUpSeconds / stock.repSeconds
		: stock?.type === 'eccentrics' ? 0.2 : 0.5;
	const defaultUp = fraction === 0.5 ? total / 2 : Math.min(10, total - 0.5, Math.max(0.5, total - 10, hundredths(total * fraction)));
	return { up: defaultUp, down: total - defaultUp };
}

/** Up/down for the editor's steppers (each 0.5-10s, to 0.01s). */
export function repPhaseEditable(stretch: RepTempo): { up: number; down: number } {
	const total = clampRepSeconds(stretch.repSeconds);
	const { up } = repPhaseSeconds(stretch);
	const u = Math.min(10, Math.max(0.5, hundredths(up)));
	return { up: u, down: Math.min(10, Math.max(0.5, hundredths(total - u))) };
}

/** Beats per minute when each up and each down phase is one beat (from the average phase length). */
export function repBpm(stretch: { repSeconds?: number; upSeconds?: number }): number {
	return Math.round(120 / clampRepSeconds(stretch.repSeconds));
}

/** Seconds text to at most 2 decimals: 2 → "2", 1.2 → "1.2", 1.333 → "1.33". */
export function secondsText(x: number): string {
	return String(hundredths(x));
}

export interface RepPosition {
	/** rep in progress, 1-based */
	rep: number;
	phase: 'up' | 'down';
	/** phases started so far minus one: 0 = rep 1 up, 1 = rep 1 down, 2 = rep 2 up, ... */
	half: number;
	/** length of the current phase */
	phaseSeconds: number;
	/** seconds left in the current phase */
	phaseRemaining: number;
}

/** Where `elapsed` seconds into a reps segment falls: which rep, up or down, and time left in that phase. */
export function repPosition(seg: Segment, elapsed: number): RepPosition | null {
	if (!seg.reps || !seg.repSeconds) return null;
	const total = seg.repSeconds;
	const up = seg.upSeconds && seg.upSeconds > 0 && seg.upSeconds < total ? seg.upSeconds : total / 2;
	const t = Math.max(0, elapsed);
	const rep = Math.min(seg.reps, Math.floor(t / total) + 1);
	const within = Math.min(total, t - (rep - 1) * total);
	const isUp = within < up;
	const phaseSeconds = isUp ? up : total - up;
	const phaseRemaining = Math.max(0, isUp ? up - within : total - within);
	return { rep, phase: isUp ? 'up' : 'down', half: (rep - 1) * 2 + (isUp ? 0 : 1), phaseSeconds, phaseRemaining };
}

/** Sets of a single move (per-move sets, separate from routine.sets). */
export function clampMoveSets(value: number | undefined): number {
	return clampSeconds(value ?? 1, 1, 10);
}

function stretchSegment(stretch: Routine['stretches'][number], side: Segment['side'], moveSet = 1, moveSets = 1): Segment {
	const seg: Segment = {
		kind: 'stretch',
		stretch,
		side,
		seconds: stretchSeconds(stretch),
		label: stretch.name || 'Stretch'
	};
	if (moveSets > 1) {
		seg.moveSet = moveSet;
		seg.moveSets = moveSets;
	}
	if (stretch.mode === 'reps') {
		seg.reps = clampReps(stretch.reps);
		seg.repSeconds = clampRepSeconds(stretch.repSeconds);
		seg.upSeconds = repPhaseSeconds(stretch).up;
	}
	return seg;
}

export function clampRounds(value: number | undefined): number {
	return clampSeconds(value ?? 2, 2, 20);
}

/** The routine's moves as consecutive blocks: a repeat block's members with its rounds, or a single move played once. */
export function routineBlocks(
	routine: Routine
): { stretches: Routine['stretches']; rounds: number; groupId?: string; restBetween: number }[] {
	const groups = new Map((routine.groups ?? []).map((g) => [g.id, g]));
	const blocks: { stretches: Routine['stretches']; rounds: number; groupId?: string; restBetween: number }[] = [];
	for (const stretch of routine.stretches) {
		const group = stretch.groupId ? groups.get(stretch.groupId) : undefined;
		const prev = blocks[blocks.length - 1];
		if (group && prev?.groupId === group.id) prev.stretches.push(stretch);
		else
			blocks.push({
				stretches: [stretch],
				rounds: group ? clampRounds(group.rounds) : 1,
				groupId: group?.id,
				restBetween: group ? clampRest(group.restBetween) : 0
			});
	}
	return blocks;
}

function buildSet(routine: Routine, settings: Settings, breakSecs: number): Segment[] {
	const segments: Segment[] = [];

	const pushBreak = () => {
		if (settings.breaksEnabled && breakSecs > 0) {
			segments.push({ kind: 'break', stretch: null, side: null, seconds: breakSecs, label: 'Break' });
		}
	};
	/** After a move: its manual rest if it has one, else the automatic break. */
	const pushRestAfter = (stretch: Routine['stretches'][number]) => {
		const rest = clampRest(stretch.restAfter);
		if (rest > 0) segments.push({ kind: 'break', stretch: null, side: null, seconds: rest, label: 'Rest' });
		else pushBreak();
	};

	const blocks = routineBlocks(routine);
	blocks.forEach((block, b) => {
		for (let round = 1; round <= block.rounds; round++) {
			block.stretches.forEach((stretch, j) => {
				const start = segments.length;
				// Per-move sets run back to back (each side in turn), with a break between sets.
				const moveSets = clampMoveSets(stretch.sets);
				for (let n = 1; n <= moveSets; n++) {
					if (n > 1) pushBreak();
					if (stretch.sides === 'one') {
						segments.push(stretchSegment(stretch, null, n, moveSets));
					} else {
						const first = settings.firstSide === 'right' ? 'right' : 'left';
						segments.push(stretchSegment(stretch, first, n, moveSets));
						pushBreak();
						segments.push({ ...stretchSegment(stretch, first === 'left' ? 'right' : 'left', n, moveSets), switched: true });
					}
				}
				if (block.rounds > 1) {
					for (let k = start; k < segments.length; k++) {
						if (segments[k].kind === 'stretch') Object.assign(segments[k], { round, rounds: block.rounds });
					}
				}
				// Rest after every move except the very last one of the routine. Between a block's rounds the
				// block's rest between rounds (or the automatic break) plays; the last move's own rest plays
				// once, after the whole block.
				const lastOfRound = j === block.stretches.length - 1;
				const lastOfRoutine = b === blocks.length - 1 && round === block.rounds && lastOfRound;
				if (lastOfRound && round < block.rounds) {
					if (block.restBetween > 0) segments.push({ kind: 'break', stretch: null, side: null, seconds: block.restBetween, label: 'Rest' });
					else pushBreak();
				} else if (!lastOfRoutine) pushRestAfter(stretch);
			});
		}
	});
	return segments;
}

/** Tempo of one rep: show the up/down split when it is asymmetric or explicitly configured. */
export function repTempoText(stretch: RepTempo): string {
	const total = clampRepSeconds(stretch.repSeconds);
	const { up, down } = repPhaseSeconds(stretch);
	if (up === total / 2 && stretch.upSeconds === undefined) return `${total}s`;
	return `${secondsText(up)}s↑ ${secondsText(down)}s↓`;
}

export function timelineTotal(segments: Segment[]): number {
	return segments.reduce((sum, s) => sum + s.seconds, 0);
}

/** Short summary of a stretch's duration and sides, e.g. "45s · one side" or "30s each side". */
export function stretchDurationLabel(stretch: Routine['stretches'][number]): string {
	const time =
		stretch.mode === 'reps'
			? `${clampReps(stretch.reps)} reps · ${repTempoText(stretch)}`
			: durationText(stretch.durationSeconds);
	const sets = clampMoveSets(stretch.sets);
	const dose = sets > 1 ? `${sets} × ${time}` : time;
	return stretch.sides === 'one' ? `${dose} · one side` : `${dose} each side`;
}

/** Compact duration: '45s' under a minute, otherwise '1:30'. */
export function durationText(seconds: number): string {
	const s = Math.max(0, Math.round(seconds));
	return s < 60 ? `${s}s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
