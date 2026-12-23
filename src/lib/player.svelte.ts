import type { Routine, Segment, SessionEntry, Settings } from './types.ts';
import { clearResume, loadResume, saveResume, type ResumeState } from './storage.ts';
import { musclesFor, routineMuscles } from './muscles.ts';
import { beepFinish, beepMetronome, beepSideSwitch, beepStart, beepTick, speak, stopSpeaking, vibrate } from './audio.ts';
import { buildTimeline, repPosition } from './timeline.ts';
import { creditToday, logSession, recordCompletion } from './stores.svelte.ts';
import { formatSeconds } from './time.ts';
import { maybeRemindBackup } from './backup.ts';

export interface PlayerUiState {
	status: 'idle' | 'running' | 'paused' | 'finished';
	routineId: string | null;
	routineName: string;
	segments: Segment[];
	index: number;
	/** seconds remaining in the current segment (fractional) */
	remaining: number;
	/** seconds elapsed in the current segment */
	elapsed: number;
	/** reps segments: the rep currently in progress (1-based); 0 on holds and breaks */
	rep: number;
	speed: number;
	/** seconds actually played (skips don't add to it), in routine time */
	played: number;
	/** ended early but counted */
	partial: boolean;
	/** `at` of the session this run logged (null when it logged none), so the finish screen tags the right one */
	loggedAt: number | null;
}

export const player = $state<PlayerUiState>({
	status: 'idle',
	routineId: null,
	routineName: '',
	segments: [],
	index: 0,
	remaining: 0,
	elapsed: 0,
	rep: 0,
	speed: 1,
	played: 0,
	partial: false,
	loggedAt: null
});

/* ------------------------- engine internals ------------------------- */

let timer: ReturnType<typeof setInterval> | null = null;
let endAt = 0;
let lastTick = 0;
/** last rep announced on the current reps segment (0 when not a reps segment) */
let lastRep = 0;
/** last rep phase (0 = rep 1 up, 1 = rep 1 down, ...) clicked on */
let lastHalf = 0;
let finished = false;
let gentleRun = false;
/** wall-clock time of the last tick while running, for counting played time */
let lastNow = 0;
let settingsSnapshot: Settings | null = null;
/** Planned segment lengths, so restart drops any +15s extensions. */
let baseSeconds: number[] = [];
/** The routine as played (gentle applied) and whether it was the gentle version, for resume snapshots. */
let runRoutine: Routine | null = null;
let lastSave = 0;

/** Remaining seconds in the current segment, right now (endAt-based while running). */
function liveRemaining(): number {
	if (player.status !== 'running') return player.remaining;
	const speed = player.speed || settingsSnapshot?.playbackSpeed || 1;
	return Math.max(0, ((endAt - Date.now()) / 1000) * speed);
}

function persistResume(): void {
	if (!runRoutine || !player.routineId) return;
	if (player.played < 15 || (player.status !== 'running' && player.status !== 'paused')) return;
	lastSave = Date.now();
	saveResume({
		routineId: player.routineId,
		routine: $state.snapshot(runRoutine) as Routine,
		gentle: gentleRun,
		index: player.index,
		remaining: liveRemaining(),
		played: player.played,
		savedAt: Date.now(),
		segments: $state.snapshot(player.segments) as Segment[],
		base: [...baseSeconds]
	});
}

function clearTimer(): void {
	if (timer !== null) {
		clearInterval(timer);
		timer = null;
	}
	restoreTitle();
}

function updateTitle(): void {
	const seg = player.segments[player.index];
	if (seg && (player.status === 'running' || player.status === 'paused')) {
		const side = seg.side === 'left' ? 'L' : seg.side === 'right' ? 'R' : '';
		const paused = player.status === 'paused' ? 'Paused · ' : '';
		const rep = seg.reps ? `Rep ${player.rep}/${seg.reps} · ` : '';
		document.title = `${paused}${formatSeconds(player.remaining)} ${side ? side + ' · ' : ''}${rep}${seg.label} · ${player.routineName}`;
	} else {
		restoreTitle();
	}
}

/** Back to the player page's own title (svelte:head won't rewrite it while its value is unchanged). */
function restoreTitle(): void {
	if (typeof document === 'undefined') return;
	document.title = `${player.routineName || 'Routine'} · Stretch & Recovery`;
}

function enterSegment(index: number, settings: Settings, silent = false): void {
	player.index = index;
	const seg = player.segments[index];
	player.remaining = seg.seconds;
	player.elapsed = 0;
	lastTick = 0;
	// Reps segments open on rep 1 (the start beep already marks it).
	player.rep = seg.reps ? 1 : 0;
	lastRep = player.rep;
	lastHalf = 0;
	const speed = player.speed || settings.playbackSpeed || 1;
	endAt = Date.now() + (seg.seconds / speed) * 1000;

	if (silent) {
		updateTitle();
		return;
	}
	// Audible cues on segment entry.
	const volume = settings.audioVolume;
	if (seg.kind === 'stretch' && seg.switched) {
		if (settings.beepSideSwitch) beepSideSwitch(volume);
	} else if (seg.kind === 'stretch') {
		if (settings.beepStart) beepStart(volume);
	}
	// Without a start/side beep, the up click marks rep 1 itself.
	if (seg.reps && settings.beepReps && !(seg.switched ? settings.beepSideSwitch : settings.beepStart)) beepMetronome(true, volume);
	if (settings.voiceCues) speak(spokenCue(seg), volume);
	if (settings.vibrate) vibrate(seg.kind === 'break' ? 60 : [80, 60, 80]);
	updateTitle();
	persistResume();
}

/** What the voice says as a segment starts. */
function spokenCue(seg: Segment): string {
	if (seg.intro) return 'Get ready';
	if (seg.kind === 'break') return 'Rest';
	if (seg.switched) return 'Switch sides';
	const name = seg.stretch?.name ?? seg.label;
	const side = seg.side ? `, ${seg.side} side` : '';
	return seg.reps ? `${name}${side}, ${seg.reps} reps` : `${name}${side}`;
}

/** The rep in progress (1-based) after `elapsed` seconds of a reps segment. */
function repAt(seg: Segment, elapsed: number): number {
	return repPosition(seg, elapsed)?.rep ?? 0;
}

/** Rep phases started after `elapsed` seconds, minus one: even = up phase of a rep, odd = down. */
function halfAt(seg: Segment, elapsed: number): number {
	return repPosition(seg, elapsed)?.half ?? 0;
}

function tick(): void {
	const now = Date.now();
	const speed = player.speed || settingsSnapshot?.playbackSpeed || 1;
	const remainingRealMs = Math.max(0, endAt - now);
	if (lastNow) player.played += ((Math.min(now, endAt) - lastNow) / 1000) * speed;
	lastNow = now;
	player.remaining = (remainingRealMs / 1000) * speed;
	player.elapsed = Math.max(0, player.segments[player.index].seconds - player.remaining);

	// Reps: a high click as each up phase starts and a lower one as each down phase starts
	// (rep 1's up is covered by the start beep).
	const seg = player.segments[player.index];
	const pos = repPosition(seg, player.elapsed);
	if (pos) {
		if (pos.rep !== lastRep) {
			const advanced = pos.rep > lastRep;
			lastRep = pos.rep;
			player.rep = pos.rep;
			if (advanced && pos.rep % 5 === 0 && settingsSnapshot?.voiceCues) speak(String(pos.rep), settingsSnapshot.audioVolume);
		}
		if (pos.half !== lastHalf) {
			const advanced = pos.half > lastHalf;
			lastHalf = pos.half;
			if (advanced && settingsSnapshot?.beepReps) beepMetronome(pos.phase === 'up', settingsSnapshot.audioVolume);
		}
	}

	// Last-3-seconds countdown ticks (holds and breaks; reps segments have their own rep ticks).
	const ceil = Math.ceil(player.remaining);
	if (!seg.reps && settingsSnapshot && ceil <= 3 && ceil >= 1 && ceil !== lastTick && player.remaining > 0) {
		lastTick = ceil;
		if (settingsSnapshot.beepCountdown) beepTick(ceil, settingsSnapshot.audioVolume);
	}

	if (remainingRealMs <= 0) {
		advance();
		return;
	}
	updateTitle();
	if (Date.now() - lastSave >= 5000) persistResume();
}

function advance(): void {
	const settings = settingsSnapshot;
	if (!settings) return;
	if (player.index < player.segments.length - 1) {
		enterSegment(player.index + 1, settings);
	} else {
		finish(settings);
	}
}

function finish(settings: Settings, partial = false): void {
	clearTimer();
	clearResume();
	player.status = 'finished';
	player.partial = partial;
	if (!partial) {
		player.remaining = 0;
		player.elapsed = player.segments[player.index]?.seconds ?? 0;
	}
	if (settings.beepFinish) beepFinish(settings.audioVolume);
	if (settings.voiceCues) speak('All done', settings.audioVolume);
	if (settings.vibrate) vibrate([100, 60, 100, 60, 200]);
	if (!finished) {
		finished = true;
		if (player.routineId && Math.round(player.played) > 0) {
			player.loggedAt = logSession({
				routineId: player.routineId,
				name: player.routineName || 'Routine',
				seconds: Math.round(player.played),
				gentle: gentleRun || undefined,
				partial: partial || undefined,
				...playedDetail(partial)
			});
		}
		if (player.routineId) recordCompletion(player.routineId);
		creditToday();
		// The linked file (if any) was already updated by recordCompletion's save.
		if (settings.autoBackupOnFinish) maybeRemindBackup();
	}
}

function startTimer(): void {
	if (timer !== null) clearInterval(timer);
	lastNow = Date.now();
	// 25ms keeps rep clicks on the beat (a 100ms tick made metronome tempos audibly uneven).
	timer = setInterval(tick, 25);
}

/* ----------------------------- public API ----------------------------- */

/** Begin playback of a routine (call from a user-gesture handler so the
 *  AudioContext is allowed to run). */
/**
 * What was actually played: move names, muscles worked and loads used, from the moves reached
 * (all of them on a full finish; up to the current one when ended early).
 */
function playedDetail(partial: boolean): Pick<SessionEntry, 'moves' | 'muscles' | 'loads' | 'work'> {
	const reached = player.segments.slice(0, partial ? player.index + 1 : player.segments.length);
	const stretches = [...new Set(reached.flatMap((seg) => (seg.kind !== 'break' && seg.stretch ? [seg.stretch] : [])))];
	const moves = [...new Set(stretches.map((st) => st.name || 'Untitled stretch'))];
	const muscles = routineMuscles({ stretches }).map((m) => m.muscle);
	// One load entry per move name; the same move at two loads is logged as 'a / b'.
	const byName = new Map<string, string[]>();
	for (const st of stretches) {
		// Gentle plays use a lighter load (or none), which shouldn't show up in the load history.
		const load = gentleRun ? '' : st.load?.trim();
		if (!load) continue;
		const name = st.name || 'Untitled stretch';
		const list = byName.get(name) ?? [];
		if (!list.includes(load)) list.push(load);
		byName.set(name, list);
	}
	const loads = [...byName].map(([name, list]) => ({ name, load: list.join(' / ') }));
	const work = muscleWork(partial);
	return {
		...(moves.length && { moves }),
		...(muscles.length && { muscles }),
		...(loads.length && { loads }),
		...(work && { work })
	};
}

/**
 * Seconds each muscle group was worked: every move segment reached counts its length
 * (the current one only as far as it got), scaled down to the time actually played when
 * skips make the plan longer than that.
 */
function muscleWork(partial: boolean): Record<string, number> | undefined {
	const raw = new Map<string, number>();
	let planned = 0;
	const last = partial ? player.index : player.segments.length - 1;
	for (let i = 0; i <= last; i++) {
		const seg = player.segments[i];
		if (!seg) continue;
		const secs = i === player.index && partial ? Math.min(seg.seconds, player.elapsed) : seg.seconds;
		if (secs <= 0) continue;
		// Breaks count toward the planned time (played includes them) but give no work.
		planned += secs;
		if (seg.kind === 'break' || !seg.stretch) continue;
		for (const m of new Set(musclesFor(seg.stretch))) raw.set(m, (raw.get(m) ?? 0) + secs);
	}
	if (!raw.size) return undefined;
	const scale = planned > player.played && planned > 0 ? player.played / planned : 1;
	const out: Record<string, number> = {};
	for (const [m, v] of raw) {
		const secs = Math.round(v * scale);
		if (secs > 0) out[m] = secs;
	}
	return Object.keys(out).length ? out : undefined;
}

export function startPlayer(routine: Routine, currentSettings: Settings, gentle = false): void {
	gentleRun = gentle;
	clearTimer();
	settingsSnapshot = { ...currentSettings };
	player.speed = currentSettings.playbackSpeed || 1;
	finished = false;
	player.played = 0;
	player.partial = false;
	player.loggedAt = null;
	const segments = buildTimeline(routine, currentSettings);
	player.status = segments.length > 0 ? 'running' : 'idle';
	player.routineId = routine.id;
	player.routineName = routine.name;
	player.segments = segments;
	baseSeconds = segments.map((seg) => seg.seconds);
	runRoutine = routine;
	lastSave = Date.now();
	if (segments.length === 0) return;
	enterSegment(0, currentSettings);
	startTimer();
}

/** Resume an interrupted run, paused on the saved move so the play tap is the audio gesture. */
export function resumePlayer(saved: ResumeState, currentSettings: Settings): void {
	gentleRun = saved.gentle;
	clearTimer();
	settingsSnapshot = { ...currentSettings };
	player.speed = currentSettings.playbackSpeed || 1;
	finished = false;
	player.partial = false;
	player.loggedAt = null;
	const segments = resumeSegments(saved, currentSettings);
	player.routineId = saved.routineId;
	player.routineName = saved.routine.name;
	player.segments = segments;
	baseSeconds = saved.base?.length === segments.length ? [...saved.base] : segments.map((seg) => seg.seconds);
	runRoutine = saved.routine;
	lastSave = Date.now();
	if (segments.length === 0) {
		player.status = 'idle';
		return;
	}
	const index = Math.min(Math.max(0, saved.index), segments.length - 1);
	enterSegment(index, currentSettings, true);
	const seg = segments[index];
	player.remaining = Math.min(Math.max(0, saved.remaining), seg.seconds);
	player.played = saved.played;
	player.elapsed = Math.max(0, seg.seconds - player.remaining);
	if (seg.reps) {
		player.rep = repAt(seg, player.elapsed);
		lastRep = player.rep;
		lastHalf = halfAt(seg, player.elapsed);
	}
	player.status = 'paused';
	updateTitle();
}

/** The saved run's timeline: as it was played, or rebuilt for records saved before segments were kept. */
export function resumeSegments(saved: ResumeState, currentSettings: Settings): Segment[] {
	return saved.segments?.length ? saved.segments : buildTimeline(saved.routine, currentSettings);
}

const RESUME_MAX_AGE_MS = 6 * 60 * 60 * 1000;

/** Any fresh saved run (stale ones are cleared). */
export function pendingResume(): ResumeState | null {
	const s = loadResume();
	if (!s) return null;
	if (Date.now() - s.savedAt >= RESUME_MAX_AGE_MS) {
		clearResume();
		return null;
	}
	return s;
}

/** The saved run for this routine, if fresh. */
export function resumeFor(id: string): ResumeState | null {
	const s = pendingResume();
	return s && s.routineId === id ? s : null;
}

export function setPlaybackSpeed(speed: number): void {
	player.speed = speed;
	if (player.status === 'running') {
		endAt = Date.now() + (player.remaining / speed) * 1000;
	}
}

export function togglePause(): void {
	const speed = player.speed || settingsSnapshot?.playbackSpeed || 1;
	if (player.status === 'running') {
		player.remaining = Math.max(0, ((endAt - Date.now()) / 1000) * speed);
		const seg = player.segments[player.index];
		player.elapsed = Math.max(0, seg.seconds - player.remaining);
		player.rep = repAt(seg, player.elapsed);
		player.status = 'paused';
		clearTimer();
		stopSpeaking();
		updateTitle();
		persistResume();
	} else if (player.status === 'paused') {
		player.status = 'running';
		endAt = Date.now() + (player.remaining / speed) * 1000;
		lastTick = 0;
		startTimer();
		updateTitle();
	}
}

/** Back: restart the current segment, or step to the previous one if it only just started. */
export function back(): void {
	const settings = settingsSnapshot;
	if (!settings || player.segments.length === 0) return;
	// Like a music player: a press partway into a segment restarts it; a press near its start
	// (within 2 real seconds) steps back to the previous segment.
	const speed = player.speed || settings.playbackSpeed || 1;
	const intoSegment = player.elapsed / speed;
	enterSegment(intoSegment > 2 || player.index === 0 ? player.index : player.index - 1, settings);
	if (player.status !== 'running') {
		player.status = 'running';
		startTimer();
	}
}

/** Skip to the next segment; on the last segment, finish. */
export function skip(): void {
	const settings = settingsSnapshot;
	if (!settings || player.segments.length === 0) return;
	if (player.index < player.segments.length - 1) {
		enterSegment(player.index + 1, settings);
	} else {
		finish(settings);
	}
}

/** Jump directly to a segment from the in-player routine map. */
export function jumpTo(index: number): void {
	const settings = settingsSnapshot;
	if (!settings || player.status === 'idle' || index < 0 || index >= player.segments.length) return;
	enterSegment(index, settings);
	if (player.status === 'finished') player.status = 'running';
	if (player.status === 'running') {
		startTimer();
		updateTitle();
	}
}

/** Add time to the current hold or rest (not reps, whose length is set by the tempo). */
export function extend(seconds: number): void {
	const seg = player.segments[player.index];
	if (!seg || seg.reps || (player.status !== 'running' && player.status !== 'paused')) return;
	const speed = player.speed || settingsSnapshot?.playbackSpeed || 1;
	seg.seconds += seconds;
	player.remaining += seconds;
	if (player.status === 'running') endAt += (seconds / speed) * 1000;
	lastTick = 0;
}

/** End now but count it as done, like reaching the end. */
export function finishEarly(): void {
	if (settingsSnapshot && (player.status === 'running' || player.status === 'paused')) finish(settingsSnapshot, true);
}

/** Testing Mode Helper: Jump current segment remaining time directly to 3s to test countdown ticks. */
export function jumpToCountdown(seconds = 3): void {
	if (player.status === 'idle' || player.status === 'finished') return;
	const speed = player.speed || settingsSnapshot?.playbackSpeed || 1;
	player.remaining = seconds;
	endAt = Date.now() + (seconds / speed) * 1000;
	lastTick = 0;
	// Re-sync the rep counter to the new position silently (no tick for the jump itself).
	const seg = player.segments[player.index];
	if (seg) player.elapsed = Math.max(0, seg.seconds - seconds);
	if (seg?.reps) {
		player.rep = repAt(seg, player.elapsed);
		lastRep = player.rep;
		lastHalf = halfAt(seg, player.elapsed);
	}
	if (player.status === 'paused') {
		player.status = 'running';
		startTimer();
	}
	updateTitle();
}

/** Testing Mode Helper: Instant complete entire routine. */
export function instantComplete(): void {
	if (settingsSnapshot) {
		finish(settingsSnapshot);
	}
}

/** Restart the routine from the first segment (keeps playing). */
export function restart(): void {
	const settings = settingsSnapshot;
	if (!settings || player.segments.length === 0) return;
	finished = false;
	player.played = 0;
	player.partial = false;
	clearResume();
	player.segments.forEach((seg, i) => (seg.seconds = baseSeconds[i] ?? seg.seconds));
	enterSegment(0, settings);
	player.status = 'running';
	startTimer();
}

/** Stop playback and return to idle (also used when leaving the player). */
export function stopPlayer(): void {
	clearTimer();
	stopSpeaking();
	player.status = 'idle';
	player.routineId = null;
	player.routineName = '';
	player.segments = [];
	player.index = 0;
	player.remaining = 0;
	player.elapsed = 0;
	player.rep = 0;
	lastRep = 0;
	lastHalf = 0;
	player.speed = 1;
	player.played = 0;
	player.partial = false;
	settingsSnapshot = null;
}

/** Convenience: current segment or null. */
export function currentSegment(): Segment | null {
	return player.segments[player.index] ?? null;
}
