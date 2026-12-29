import type { RehabArea, RehabAreaState, RehabPlan, RehabStage, ProgressCheck, AppGoal, Flare, FunctionCheck, MorningCheck, PainArea, PainEntry, RepeatGroup, Routine, SessionEntry, SessionFeel, RoutineChange, Settings, StockStretch, Stretch, StreakState, StorageSnapshot } from './types.ts';
import { showToast } from './toast.svelte.ts';
import {
	deletePhotoData,
	getPhotoData,
	loadFunctionChecks,
	loadProgressChecks,
	saveProgressChecks,
	loadMorningChecks,
	loadPain,
	loadSessions,
	saveSessions,
	loadRoutines,
	loadSettings,
	loadStreak,
	recordSnapshot,
	requestPersistentStorage,
	saveFunctionChecks,
	saveMorningChecks,
	savePain,
	savePhotoData,
	saveRoutines,
	saveSettings,
	saveStreak,
	loadRehab,
	saveRehab,
	cleanRehabPlan
} from './storage.ts';
import { addDays, todayKey } from './time.ts';
import { fixersAvailable, repairGap, canRepairStreak } from './streak.ts';
import { uid } from './util.ts';
import { spreadTimes } from './frequency.ts';
import { easeRoutine, progressRoutine, type DoseChange } from './recovery.ts';
import { routinesFromMarkdown, routineToMarkdown } from './markdown.ts';
import { areaLabel, isRehabArea, newAreaState, planStretches, stageName } from './rehab.ts';
import { routineEquipment, type Equipment } from './stockTags.ts';
import { BASIC_EQUIPMENT } from './focus.ts';
import { starterCatalog, type StarterMetadata, type StarterRoutineKind } from './starterCatalog.ts';
import { stockStretches } from './stockStretches.ts';
import { clampMoveSets, clampReps, clampRepSeconds, clampRest, clampRounds } from './timeline.ts';
import { normalizeGroups } from './groups.ts';
import { isMuscle } from './muscles.ts';
import { autoSaveToFileHandle, isFileAutoBackupConnected } from './backup.ts';
import { syncReminderState } from './reminders.ts';
import { cleanSpots, cleanTags, entryAreas, isPainArea, PAIN_CAUSES, PAIN_HELPED } from './painSpots.ts';

export const routines = $state<Routine[]>(loadRoutines());
export const settings = $state<Settings>(loadSettings());
export const streak = $state<StreakState>(loadStreak());
export const painLog = $state<PainEntry[]>(loadPain());
export const sessions = $state<SessionEntry[]>(loadSessions());
export const morningChecks = $state<MorningCheck[]>(loadMorningChecks());
export const functionChecks = $state<FunctionCheck[]>(loadFunctionChecks());
export const progressChecks = $state<ProgressCheck[]>(loadProgressChecks());
export const rehab = $state<{ plan: RehabPlan | null }>({ plan: loadRehab() });

/**
 * Older data kept 'N× a day' goals and a one-routine-per-weekday plan; both
 * are now routine schedules. Returns whether anything changed.
 */
function migrateSchedules(): boolean {
	let changed = false;
	for (const r of routines) {
		if (r.frequency?.per === 'day') {
			r.schedule = { days: [0, 1, 2, 3, 4, 5, 6], times: spreadTimes(r.frequency.times), since: todayKey() };
			r.frequency = undefined;
			changed = true;
		}
	}
	settings.weekPlan?.forEach((id, day) => {
		const r = routines.find((item) => item.id === id);
		if (!r) return;
		r.schedule ??= { days: [], times: [], since: todayKey() };
		r.frequency = undefined;
		if (!r.schedule.days.includes(day)) r.schedule.days.push(day);
		changed = true;
	});
	if (settings.weekPlan) {
		settings.weekPlan = undefined;
		changed = true;
	}
	return changed;
}

// Auto-request persistent storage on startup in supported browsers
if (typeof window !== 'undefined') {
	void requestPersistentStorage().catch(() => {});
	void syncReminderState(settings, streak);
}

/** Blank routines just created; they're only saved once they get a stretch, and dropped if left empty. */
const drafts = new Set<string>();

function persistedRoutines(): Routine[] {
	for (const r of routines) if (drafts.has(r.id) && r.stretches.length > 0) drafts.delete(r.id);
	return routines.filter((r) => !drafts.has(r.id));
}

/** Add a blank routine that isn't saved until it has a stretch. */
export function addDraftRoutine(routine: Routine): void {
	drafts.add(routine.id);
	routines.push(routine);
}

/** What counts as "the dose": sets, and each move's hold or reps, sets and load. */
function doseFingerprint(r: Routine): string {
	const moves = r.stretches.map((s) => [s.id, s.mode === 'reps' ? `${clampReps(s.reps)}r` : `${s.durationSeconds}s`, s.sets ?? 1, s.load ?? ''].join(':'));
	// Sorted, so reordering moves isn't a dose change.
	return [r.sets ?? 1, ...moves.sort()].join('|');
}

/**
 * Note when each routine's dose last changed, however it changed (step up, ease off, the editor,
 * a rehab stage). A routine seen for the first time dates from its last logged change or creation.
 */
function trackDoses(list: Routine[]): void {
	const today = todayKey();
	for (const r of list) {
		const key = doseFingerprint(r);
		if (r.doseKey === key) continue;
		if (r.doseKey === undefined) {
			// No record yet: count from the last logged change or creation, but no further back than
			// the fortnight the old prompt looked at (editor changes were never logged).
			const last = r.history?.at(-1)?.date ?? '';
			const created = todayKey(new Date(r.createdAt || Date.now()));
			r.doseSince ??= [last, created, addDays(today, -13)].sort().at(-1);
		} else {
			const stack = r.prevDoses ?? [];
			const back = r.doseSince === today ? stack.findLastIndex((d) => d.key === key) : -1;
			if (back >= 0) {
				// Changed and changed straight back today (nudges in the editor, an Undo): not a new dose.
				r.doseSince = stack[back].since;
				r.doseAt = stack[back].at;
				r.prevDoses = stack.slice(0, back);
			} else {
				r.prevDoses = [...stack, { key: r.doseKey, since: r.doseSince, at: r.doseAt }].slice(-5);
				r.doseSince = today;
				r.doseAt = Date.now();
			}
		}
		r.doseKey = key;
	}
}

export function saveAll(): void {
	const kept = persistedRoutines();
	trackDoses(kept);
	saveRoutines(kept);
	saveSettings(settings);
	saveStreak(streak);
	saveSessions(sessions);
	recordSnapshot(kept, streak);
	void syncReminderState(settings, streak);
	if (isFileAutoBackupConnected()) {
		void autoSaveToFileHandle().catch(() => {});
	}
}

export function newStretch(): Stretch {
	return {
		id: uid(),
		name: '',
		description: '',
		sides: 'one',
		durationSeconds: 30,
		photoId: null
	};
}

/** A routine stretch built from a library entry; rep-based moves keep their reps and tempo. */
export function stretchFromStock(s: StockStretch): Stretch {
	const stretch: Stretch = {
		...newStretch(),
		name: s.name,
		description: s.description,
		sides: s.sides,
		durationSeconds: s.defaultSeconds,
		iconKey: s.iconKey
	};
	if (s.defaultReps !== undefined) {
		stretch.mode = 'reps';
		stretch.reps = clampReps(s.defaultReps);
		stretch.repSeconds = clampRepSeconds(s.repSeconds);
		stretch.durationSeconds = stretch.reps * stretch.repSeconds;
	}
	return stretch;
}

export function newRoutine(name = 'New routine', breakSeconds = 5): Routine {
	return { id: uid(), name, stretches: [], createdAt: Date.now(), breakSeconds };
}

type StarterStretch = Partial<Stretch> & Pick<Stretch, 'name' | 'description' | 'sides'>;

/**
 * Starter stretch copied from the stock library, optionally overriding its duration.
 * Rep-based stock moves come across as reps at their tempo; `reps` overrides the count
 * (and `durationSeconds` is ignored for them, since the duration follows from the reps).
 */
function stock(id: string, durationSeconds?: number, reps?: number): StarterStretch {
	const s = stockStretches.find((item) => item.id === id);
	if (!s) throw new Error(`Unknown stock stretch: ${id}`);
	const base = { name: s.name, description: s.description, sides: s.sides, iconKey: s.iconKey };
	if (s.defaultReps !== undefined) {
		const count = clampReps(reps ?? s.defaultReps);
		const tempo = clampRepSeconds(s.repSeconds);
		return { ...base, mode: 'reps', reps: count, repSeconds: tempo, durationSeconds: count * tempo };
	}
	return { ...base, durationSeconds: durationSeconds ?? s.defaultSeconds };
}

/**
 * A stock move at a prescribed dose: `sets` of either a hold (`seconds`) or `reps` at `repSeconds` each
 * (a hold-style stock move becomes reps when `reps` is given).
 */
function dose(
	id: string,
	opts: { sets?: number; seconds?: number; reps?: number; repSeconds?: number; load?: string }
): StarterStretch {
	const base = stock(id, opts.seconds, opts.reps);
	if (opts.reps !== undefined) {
		base.mode = 'reps';
		base.reps = clampReps(opts.reps);
		base.repSeconds = clampRepSeconds(opts.repSeconds ?? base.repSeconds);
		base.durationSeconds = base.reps * base.repSeconds;
	}
	if (opts.load) base.load = opts.load;
	if (opts.sets && opts.sets > 1) base.sets = clampMoveSets(opts.sets);
	return base;
}

const starterDefinitions: Record<
	StarterRoutineKind,
	{ stretches: StarterStretch[]; breakSeconds?: number; sets?: number }
> = {
	'desk-reset': {
		stretches: [
			{ name: 'Neck release', description: 'Relax your shoulders and gently look left and right.', sides: 'one', durationSeconds: 30, iconKey: 'neck-release' },
			{ name: 'Shoulder rolls', description: 'Roll slowly backwards, then reverse direction.', sides: 'one', durationSeconds: 45, iconKey: 'shoulder-rolls' },
			{ name: 'Wrist and forearm stretch', description: 'Keep your elbow straight and use the other hand for light pressure.', sides: 'two', durationSeconds: 30, iconKey: 'wrist-forearm' },
			{ name: 'Chest opener', description: 'Clasp your hands behind you or rest them on your lower back.', sides: 'one', durationSeconds: 45, iconKey: 'chest-opener' }
		]
	},
	'morning-mobility': {
		stretches: [
			{ name: 'Cat-cow', description: 'Move slowly between a rounded and gently extended spine.', sides: 'one', durationSeconds: 60, iconKey: 'cat-cow' },
			{ name: 'Low lunge', description: 'Keep your hips facing forward and breathe into the front of the hip.', sides: 'two', durationSeconds: 45, iconKey: 'low-lunge' },
			{ name: 'Standing side bend', description: 'Reach overhead and lengthen through the side body.', sides: 'two', durationSeconds: 30, iconKey: 'standing-side-bend' },
			{ name: 'Forward fold', description: 'Soften your knees and let your head and neck relax.', sides: 'one', durationSeconds: 60, iconKey: 'forward-fold' }
		]
	},
	'bedtime-wind-down': {
		stretches: [
			{ name: 'Child’s pose', description: 'Let your breath slow down as your back and shoulders relax.', sides: 'one', durationSeconds: 60, iconKey: 'childs-pose' },
			{ name: 'Seated forward fold', description: 'Keep the stretch gentle and let your neck soften.', sides: 'one', durationSeconds: 60, iconKey: 'hamstring-fold' },
			{ name: 'Reclined twist', description: 'Keep both shoulders heavy and move slowly between sides.', sides: 'two', durationSeconds: 45, iconKey: 'seated-twist' },
			{ name: 'Quiet breathing', description: 'Use this final minute to settle into a calm, comfortable rhythm.', sides: 'one', durationSeconds: 60, iconKey: 'neck-release' }
		]
	},
	'lower-body-reset': {
		stretches: [
			{ name: 'Calf stretch', description: 'Press through the heel and keep the toes pointing ahead.', sides: 'two', durationSeconds: 45, iconKey: 'standing-calf' },
			{ name: 'Quad stretch', description: 'Keep your knees close and hold onto a wall if needed.', sides: 'two', durationSeconds: 45, iconKey: 'quad-stretch' },
			{ name: 'Hamstring fold', description: 'Hinge from the hips and avoid forcing the range of motion.', sides: 'two', durationSeconds: 45, iconKey: 'hamstring-fold' },
			{ name: 'Hip flexor lunge', description: 'Tuck the pelvis gently and breathe into the front of the hip.', sides: 'two', durationSeconds: 45, iconKey: 'low-lunge' }
		]
	},
	'runner-recovery': {
		stretches: [
			{ name: 'Standing calf stretch', description: 'Use a wall for balance and ease the heel toward the floor.', sides: 'two', durationSeconds: 45, iconKey: 'standing-calf' },
			{ name: 'Figure-four stretch', description: 'Sit back slowly while keeping your standing knee comfortable.', sides: 'two', durationSeconds: 45, iconKey: 'pigeon-pose' },
			{ name: 'Hip flexor release', description: 'Keep your ribs stacked over your hips and breathe steadily.', sides: 'two', durationSeconds: 45, iconKey: 'low-lunge' },
			{ name: 'Forward fold', description: 'Finish with a relaxed fold and a few easy breaths.', sides: 'one', durationSeconds: 60, iconKey: 'forward-fold' }
		]
	},
	'full-body-mobility': {
		stretches: [
			{ name: 'Overhead reach', description: 'Reach through both hands and lengthen from your feet to your fingertips.', sides: 'one', durationSeconds: 45, iconKey: 'arm-circles' },
			{ name: 'Thoracic rotation', description: 'Rotate from your upper back while keeping your hips steady.', sides: 'two', durationSeconds: 45, iconKey: 'thoracic-rotation' },
			{ name: 'World’s greatest stretch', description: 'Move between the lunge and rotation with control.', sides: 'two', durationSeconds: 60, iconKey: 'worlds-greatest' },
			{ name: 'Full-body fold', description: 'Breathe out and release any remaining tension.', sides: 'one', durationSeconds: 60, iconKey: 'forward-fold' }
		]
	},
	'posture-fix': {
		stretches: [
			stock('iso-scapular-squeeze'),
			stock('dynamic-wall-angels'),
			stock('static-chest-opener'),
			stock('static-upper-trap'),
			stock('mob-thread-needle', 30),
			stock('static-puppy-pose')
		]
	},
	'lower-back-relief': {
		stretches: [
			stock('static-knees-to-chest'),
			stock('dynamic-cat-cow', 60),
			stock('static-sphinx'),
			stock('static-reclined-twist'),
			stock('static-reclined-figure-four'),
			stock('yoga-childs-pose', 60)
		]
	},
	'hip-opener': {
		stretches: [
			stock('mob-90-90-hip-switches'),
			stock('yoga-lizard'),
			stock('static-seated-butterfly'),
			stock('static-pigeon-pose'),
			stock('mob-frog-pose'),
			stock('static-couch-stretch')
		]
	},
	'pre-workout-warmup': {
		breakSeconds: 3,
		stretches: [
			stock('cardio-jumping-jacks', 30),
			stock('dynamic-arm-circles', 30),
			stock('dynamic-leg-swings', 20),
			stock('dynamic-hip-circles', 20),
			stock('dynamic-inchworm'),
			stock('dynamic-worlds-greatest', 30)
		]
	},
	'core-isometrics': {
		breakSeconds: 10,
		sets: 2,
		stretches: [
			stock('iso-plank', 30),
			stock('iso-side-plank', 20),
			stock('iso-bird-dog-hold', 20),
			stock('iso-glute-bridge-hold', 30),
			stock('iso-superman-hold', 20)
		]
	},
	'band-isometrics': {
		breakSeconds: 10,
		sets: 2,
		stretches: [
			stock('iso-band-pull-apart'),
			stock('iso-band-external-rotation'),
			stock('iso-band-serratus-wall-press'),
			stock('iso-band-bicep-hold'),
			stock('iso-band-tricep-lockout'),
			stock('iso-band-tension-plank')
		]
	},
	'isometric-flexibility': {
		stretches: [
			stock('iso-neck-press'),
			stock('iso-hamstring-contract-relax'),
			stock('iso-hip-flexor-contract-relax'),
			stock('iso-butterfly-knee-press')
		]
	},
	'wrist-relief': {
		stretches: [
			stock('dynamic-forearm-rotations'),
			stock('static-wrist-flexor'),
			stock('static-wrist-extensor'),
			stock('static-prayer-stretch'),
			stock('static-reverse-prayer'),
			stock('mob-tendon-glides'),
			stock('mob-wrist-circles', 30)
		]
	},
	'typing-break': {
		breakSeconds: 3,
		stretches: [
			stock('dynamic-shoulder-shrugs', 20),
			stock('mob-chin-tucks', 20),
			stock('static-wrist-flexor', 20),
			stock('static-wrist-extensor', 20),
			stock('mob-tendon-glides', 30),
			stock('static-chest-opener', 30)
		]
	},
	'nerve-glides': {
		sets: 2,
		stretches: [
			stock('mob-chin-tucks'),
			stock('mob-median-nerve-glide'),
			stock('mob-ulnar-nerve-glide'),
			stock('mob-radial-nerve-glide')
		]
	},
	'thoracic-outlet': {
		stretches: [
			stock('static-diaphragmatic-breathing'),
			stock('mob-chin-tucks'),
			stock('static-scalene-stretch'),
			stock('static-doorway-pec-stretch'),
			stock('iso-scapular-squeeze'),
			stock('mob-thoracic-extension'),
			stock('dynamic-shoulder-shrugs')
		]
	},
	'neck-shoulder-release': {
		stretches: [
			stock('dynamic-shoulder-rolls', 30),
			stock('static-upper-trap'),
			stock('static-levator-scapulae'),
			stock('static-scalene-stretch'),
			stock('static-cross-body-shoulder'),
			stock('mob-thread-needle', 30)
		]
	},
	'finger-band': {
		breakSeconds: 10,
		stretches: [
			stock('mob-tendon-glides', 30),
			stock('dynamic-finger-band-extensions'),
			stock('dynamic-finger-band-spreads'),
			stock('dynamic-thumb-band-abduction'),
			stock('iso-finger-band-open-hold'),
			stock('iso-thumb-band-hold'),
			stock('ecc-finger-band-slow-close'),
			stock('ecc-thumb-band-slow-return'),
			stock('static-prayer-stretch'),
			stock('static-wrist-flexor')
		]
	},
	'wrist-dumbbells': {
		breakSeconds: 0,
		sets: 3,
		stretches: [
			// 8 reps a side keeps three rounds near the old 18 minutes
			stock('dynamic-db-wrist-extension', undefined, 8),
			stock('dynamic-db-wrist-flexion', undefined, 8),
			stock('dynamic-db-pronation', undefined, 8),
			stock('dynamic-db-supination', undefined, 8),
			stock('dynamic-db-ulnar-deviation', undefined, 8),
			stock('dynamic-db-radial-deviation', undefined, 8)
		]
	},
	'elbow-relief': {
		breakSeconds: 10,
		stretches: [
			stock('mob-elbow-bend-turn'),
			stock('static-wall-biceps'),
			stock('static-wrist-flexor'),
			stock('static-wrist-extensor'),
			stock('iso-hand-wrist-extension'),
			stock('iso-hand-wrist-flexion'),
			stock('ecc-tennis-elbow'),
			stock('ecc-golfers-elbow')
		]
	},
	'shoulder-rehab': {
		breakSeconds: 10,
		stretches: [
			stock('mob-pendulum-swings'),
			stock('static-towel-shoulder'),
			stock('iso-doorframe-external-rotation'),
			stock('dynamic-forearm-wall-slides'),
			stock('dynamic-prone-ytw'),
			stock('iso-prone-cobra'),
			stock('static-towel-roll-chest')
		]
	},
	'rsi-upper-body': {
		breakSeconds: 5,
		stretches: [
			stock('mob-chin-tucks'),
			stock('static-neck-rotation'),
			stock('static-wall-pec'),
			stock('static-reach-round'),
			stock('iso-doorframe-external-rotation'),
			stock('mob-elbow-bend-turn'),
			stock('static-wrist-flexor'),
			stock('static-wrist-extensor'),
			stock('mob-tendon-glides'),
			stock('mob-median-nerve-glide')
		]
	},
	'neck-shoulder-strength': {
		breakSeconds: 5,
		stretches: [
			// 8 reps each keeps the whole circuit to about 3 minutes
			stock('dynamic-band-shrugs', undefined, 8),
			stock('dynamic-band-lateral-raise', undefined, 8),
			stock('dynamic-band-row', undefined, 8),
			stock('dynamic-band-reverse-fly', undefined, 8),
			stock('dynamic-band-wrist-extension', undefined, 8)
		]
	},
	'tennis-elbow-loading': {
		breakSeconds: 10,
		sets: 3,
		// Tyler twist 3 x 15 (see docs/research.md); the dumbbell slow lowers are in Elbow relief
		stretches: [stock('iso-hand-wrist-extension'), stock('ecc-tyler-twist')]
	},
	'golfers-elbow-loading': {
		breakSeconds: 10,
		sets: 3,
		stretches: [stock('iso-hand-wrist-flexion'), stock('ecc-reverse-tyler-twist')]
	},
	'wrist-forearm-strength': {
		breakSeconds: 10,
		stretches: [
			stock('dynamic-db-wrist-extension'),
			stock('dynamic-db-wrist-flexion'),
			stock('dynamic-db-pronation'),
			stock('dynamic-db-supination')
		]
	},
	// A typical physio home programme for wrist, forearm and shoulder blade, at the doses on the sheet.
	'physio-wrist-shoulder': {
		breakSeconds: 10,
		stretches: [
			dose('static-wrist-flexor', { seconds: 30, sets: 3 }),
			dose('static-wrist-extensor', { seconds: 30, sets: 3 }),
			dose('dynamic-finger-band-extensions', { reps: 25, sets: 3 }),
			dose('dynamic-db-wrist-flexion', { reps: 15, sets: 3, load: '7 lbs' }),
			dose('dynamic-db-wrist-extension', { reps: 15, sets: 3, load: '7 lbs' }),
			dose('dynamic-ball-squeeze', { reps: 25, sets: 3 }),
			dose('dynamic-prone-scapular-retraction', { reps: 12, sets: 3 }),
			dose('static-chest-opener', { seconds: 20, sets: 3 }),
			dose('static-doorway-pec-stretch', { seconds: 20, sets: 3 }),
			dose('dynamic-plank-scapular-protraction', { reps: 10, sets: 3 }),
			dose('dynamic-quadruped-scapular-protraction', { reps: 10, sets: 3 }),
			dose('dynamic-sidelying-external-rotation', { reps: 12, sets: 3, load: '5 lbs' }),
			dose('mob-chin-tucks', { reps: 10, repSeconds: 5, sets: 3 }),
			dose('dynamic-shoulder-rolls', { reps: 12, repSeconds: 3, sets: 3, load: '20 lbs' }),
			dose('static-upper-trap', { seconds: 20, sets: 3 }),
			dose('dynamic-thoracic-openers', { reps: 12, repSeconds: 4, sets: 2 })
		]
	},
	// Beginner full-body loop band session: 10 reps each (per side where one-sided), then 45 s of scissor kicks.
	'loop-band-full-body': {
		breakSeconds: 10,
		stretches: [
			stock('loop-band-external-rotation'),
			stock('loop-band-tricep-pushdown'),
			stock('loop-band-bicep-curl'),
			stock('loop-band-chest-pull-apart'),
			stock('loop-band-overhead-pull-down'),
			stock('loop-band-behind-back-pull-apart'),
			stock('loop-band-lateral-leg-raise'),
			stock('loop-band-glute-kickback'),
			stock('loop-band-front-leg-raise'),
			stock('loop-band-wide-squat'),
			stock('loop-band-narrow-squat'),
			stock('loop-band-glute-bridge'),
			stock('loop-band-supine-abduction'),
			stock('loop-band-straight-leg-abduction'),
			stock('loop-band-scissor-kicks')
		]
	},
	'neck-shoulder-wrist-stretch': {
		breakSeconds: 5,
		stretches: [
			stock('static-chair-overhead-triceps', 15),
			stock('static-chair-shoulder-cross', 15),
			stock('mob-chin-tucks', 15),
			stock('static-scalene-stretch', 15),
			stock('static-neck-rotation', 15),
			stock('static-neck-tilt', 15),
			stock('static-levator-scapulae', 15),
			stock('static-neck-release', 15),
			stock('dynamic-neck-half-circles', 15),
			stock('static-standing-side-bend', 15),
			stock('static-reverse-shoulder', 15),
			stock('static-upward-salute', 15),
			stock('mob-wrist-circles', 15),
			stock('static-wrist-flexor', 15),
			stock('static-wrist-extensor', 15),
			stock('static-chair-wrist-extension', 15),
			stock('dynamic-chair-shoulder-rolls', 15),
			stock('static-chair-overhead-reach', 15),
			stock('static-standing-diver', 15),
			stock('static-bear-hug', 15),
			stock('static-chest-opener', 15),
			stock('static-cactus-arms', 15),
			stock('static-doorway-pec-stretch', 15),
			stock('static-wall-pec', 15)
		]
	},
	'wrist-dumbbell-holds': {
		breakSeconds: 10,
		sets: 2,
		stretches: [
			stock('iso-db-wrist-extension-hold'),
			stock('iso-db-wrist-flexion-hold'),
			stock('iso-db-pronation-hold'),
			stock('iso-db-supination-hold'),
			stock('iso-db-ulnar-deviation-hold'),
			stock('iso-db-radial-deviation-hold')
		]
	},
	'pre-run-warm-up': {
		breakSeconds: 5,
		stretches: [
			stock('dynamic-heel-toe-rocks', 30),
			stock('dynamic-hip-circles', 20),
			stock('dynamic-leg-swings', 20),
			stock('dynamic-lateral-swings', 20),
			{
				...stock('dynamic-hamstring-scoops', 20),
				description: 'Set one heel forward with toes up. Hinge at the hips and sweep both hands down past the shin, then scoop back up. Keep the same heel forward until the side cue.'
			},
			stock('cali-reverse-lunges', 45)
		]
	},
	'runner-ankle-hip-mobility': {
		breakSeconds: 5,
		stretches: [
			stock('dynamic-heel-toe-rocks', 30),
			stock('dynamic-lying-ankle-circles', 25),
			stock('mob-90-90-hip-switches', 45),
			stock('dynamic-glute-bridge-pulses', 40),
			stock('static-low-lunge', 25)
		]
	},
	'full-body-stretch': {
		breakSeconds: 5,
		stretches: [
			stock('static-standing-side-bend', 25),
			stock('static-chest-opener', 30),
			stock('static-standing-quad', 30),
			stock('static-seated-hamstring', 30),
			stock('static-reclined-figure-four', 30),
			stock('static-knees-to-chest', 40)
		]
	},
	'upper-body-stretch': {
		breakSeconds: 5,
		stretches: [
			stock('static-chest-opener', 30),
			stock('static-cross-body-shoulder', 30),
			stock('static-overhead-triceps', 30),
			stock('static-standing-side-bend', 25),
			stock('static-puppy-pose', 40)
		]
	},
	'seated-posture-break': {
		breakSeconds: 5,
		stretches: [
			{ ...stock('dynamic-chair-shoulder-rolls', 30), sides: 'one' },
			stock('mob-chin-tucks', 30),
			stock('mob-thoracic-extension', 40),
			stock('static-chair-overhead-reach', 35),
			stock('static-chair-shoulder-cross', 25)
		]
	},
	'wall-posture-circuit': {
		breakSeconds: 5,
		stretches: [
			stock('dynamic-torso-rotations', 35),
			stock('dynamic-forearm-wall-slides', 40),
			stock('iso-wall-push-up-hold', 20),
			stock('iso-scapular-squeeze', 20),
			stock('static-wall-pec', 25)
		]
	},
	'gentle-floor-yoga': {
		breakSeconds: 8,
		stretches: [
			stock('dynamic-cat-cow', 45),
			stock('yoga-childs-pose', 45),
			stock('static-sphinx', 30),
			stock('yoga-happy-baby', 40),
			stock('static-reclined-twist', 30)
		]
	},
	'standing-yoga-basics': {
		breakSeconds: 8,
		stretches: [
			stock('static-upward-salute', 25),
			stock('yoga-chair-pose', 20),
			stock('yoga-warrior-two', 25),
			stock('yoga-triangle', 25),
			stock('yoga-tree-pose', 20)
		]
	},
	'mat-pilates-foundations': {
		breakSeconds: 8,
		stretches: [
			stock('static-diaphragmatic-breathing', 45),
			stock('pilates-heel-slides'),
			stock('pilates-tabletop-toe-taps'),
			stock('pilates-shoulder-bridge'),
			stock('dynamic-cat-cow', 40)
		]
	},
	'mat-pilates-hips-glutes': {
		breakSeconds: 8,
		stretches: [
			stock('pilates-shoulder-bridge'),
			stock('pilates-clamshells'),
			stock('iso-lying-side-leg-raise', 20),
			stock('static-reclined-figure-four', 30)
		]
	},
	'standing-balance-basics': {
		breakSeconds: 5,
		stretches: [
			stock('dynamic-heel-toe-rocks', 30),
			{ ...stock('dynamic-gate-openers', 40), sides: 'one' },
			stock('yoga-tree-pose', 20),
			stock('iso-front-leg-raise', 15)
		]
	},
	'low-impact-warm-up': {
		breakSeconds: 5,
		stretches: [
			stock('dynamic-torso-rotations', 40),
			stock('dynamic-arm-circles', 35),
			stock('dynamic-chest-flys', 35),
			stock('cali-air-squats', 45),
			{ ...stock('dynamic-side-lunges', 45), sides: 'one' }
		]
	}
};

/** Build a ready-to-play routine for people who want to start immediately. */
export function starterRoutine(kind: StarterRoutineKind): Routine {
	const definition = starterDefinitions[kind];
	const { title, routineName }: StarterMetadata = starterCatalog[kind];
	const routine = newRoutine(routineName ?? title, definition.breakSeconds);
	if (definition.sets) routine.sets = definition.sets;
	const stretches = definition.stretches;

	routine.stretches = stretches.map((stretch) => ({
		...newStretch(),
		...stretch,
		photoId: null
	}));
	return routine;
}

export function getRoutine(id: string): Routine | undefined {
	if (id === MICRO_BREAK_ID) return microBreak.routine ?? undefined;
	if (id === FOCUS_ID) return focusSession.routine ?? undefined;
	return routines.find((r) => r.id === id);
}

/* --------------------------- focus session --------------------------- */

/** A short one-off session on one body region, started from the journal; never saved with the routines. */
export const FOCUS_ID = 'focus';
export const focusSession = $state<{ routine: Routine | null }>({ routine: null });

/** Set up the focus session from library moves, one set each. */
export function startFocus(label: string, moves: StockStretch[]): Routine {
	const routine = newRoutine(`${label} focus`, 5);
	routine.id = FOCUS_ID;
	routine.stretches = moves.map(stretchFromStock);
	focusSession.routine = routine;
	return routine;
}

/** Append library moves to a saved routine, skipping any it already has. Returns how many were added. */
export function addMovesToRoutine(id: string, moves: StockStretch[]): number {
	const r = routines.find((item) => item.id === id);
	if (!r) return 0;
	const have = new Set(r.stretches.map((st) => st.name.trim().toLowerCase()));
	const fresh = moves.filter((m) => !have.has(m.name.toLowerCase()));
	if (!fresh.length) return 0;
	r.stretches = [...r.stretches, ...fresh.map(stretchFromStock)];
	saveAll();
	return fresh.length;
}

/* --------------------------- micro-break --------------------------- */

export const MICRO_BREAK_ID = 'micro-break';

/** Desk-friendly RSI moves in the typing break's order: shoulders, neck, wrist flexors, wrist extensors, hands, chest. */
const microPools = [
	['dynamic-shoulder-shrugs', 'dynamic-shoulder-rolls'],
	['mob-chin-tucks', 'static-neck-rotation', 'static-upper-trap'],
	['static-wrist-flexor', 'static-prayer-stretch'],
	['static-wrist-extensor', 'static-reverse-prayer', 'dynamic-forearm-rotations'],
	['mob-tendon-glides', 'mob-median-nerve-glide', 'static-thumb-tuck', 'mob-wrist-circles'],
	['static-chest-opener', 'static-reach-round', 'static-cactus-arms']
];

/** The current micro-break; never saved with the routines. */
export const microBreak = $state<{ routine: Routine | null }>({ routine: null });

function pick<T>(items: T[], count: number): T[] {
	const pool = [...items];
	for (let i = pool.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[pool[i], pool[j]] = [pool[j], pool[i]];
	}
	return pool.slice(0, count);
}

/** Shuffle up a fresh ~2-minute break: one move from each pool, 20 seconds each, split across sides where needed. */
export function shuffleMicroBreak(): Routine {
	const routine = newRoutine('2-minute micro-break', 3);
	routine.id = MICRO_BREAK_ID;
	routine.stretches = microStretches();
	microBreak.routine = routine;
	return routine;
}

/** Pain areas that point at each micro-break pool (same order as microPools). */
const microPoolAreas: PainArea[][] = [
	['shoulder', 'upper-back'],
	['neck'],
	['forearm-elbow'],
	['forearm-elbow'],
	['wrist-hand', 'thumb', 'fingers'],
	['chest']
];

const LAST_MICRO_KEY = 'stretchTimer.lastMicro';

function loadLastMicro(): string[] {
	try {
		const ids = JSON.parse(localStorage.getItem(LAST_MICRO_KEY) ?? '[]');
		return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
	} catch {
		return [];
	}
}

function saveLastMicro(ids: string[]): void {
	try {
		localStorage.setItem(LAST_MICRO_KEY, JSON.stringify(ids));
	} catch {
		// storage unavailable
	}
}

/** At most this many extra moves for sore areas, so the break stays short. */
const MICRO_EXTRA = 2;

/**
 * One move from each pool, preferring ones not in the last micro-break. Pools that match a
 * pain-journal area from the past fortnight get a second move (up to two extra in all).
 */
function microStretches(): Stretch[] {
	const last = new Set(loadLastMicro());
	const sore = new Set(recentPainAreas());
	let extra = 0;
	const ids = microPools.flatMap((pool, i) => {
		const fresh = pool.filter((id) => !last.has(id));
		const order = [...pick(fresh, fresh.length), ...pick(pool.filter((id) => last.has(id)), pool.length)];
		const want = extra < MICRO_EXTRA && pool.length > 1 && microPoolAreas[i].some((a) => sore.has(a)) ? 2 : 1;
		if (want === 2) extra++;
		return order.slice(0, want);
	});
	saveLastMicro(ids);
	return ids.map((id) => {
		const s = stock(id);
		return { ...newStretch(), ...s, durationSeconds: s.sides === 'two' ? 10 : 20, photoId: null };
	});
}

const GENTLE_HOLD = 0.65;
const GENTLE_MIN_HOLD = 10;

/** A shorter hold for the gentle version: about two thirds, in 5 s steps, never under 10 s (or above the original). */
export function gentleHold(seconds: number): number {
	if (seconds <= GENTLE_MIN_HOLD) return seconds;
	return Math.max(GENTLE_MIN_HOLD, Math.round((seconds * GENTLE_HOLD) / 5) * 5);
}

/**
 * Turn a routine into its bad-day version: the same moves at a lower dose.
 * Holds are about a third shorter, reps are halved, everything is one set,
 * and effortful or loaded moves carry a note to go at about half effort with a
 * lighter load or none.
 */
export function gentleVersion(r: Routine): Routine {
	const effortful = new Set(['eccentrics', 'isometrics', 'calisthenics', 'cardio']);
	const stretches = r.stretches.map((s): Stretch => {
		const known = stockStretches.find((item) => item.name === s.name);
		const loaded = !!s.load?.trim() || /dumbbell|\bband\b|weight|flexbar|tyler/i.test(s.name);
		const hard = loaded || s.mode === 'reps' || (!!known && effortful.has(known.type)) || /push-?up|plank/i.test(s.name);
		const note = known?.type === 'cardio' ? 'Gentle: an easy pace.' : 'Gentle: about half effort, well short of pain.';
		return {
			...s,
			sets: 1,
			durationSeconds: s.mode === 'reps' ? s.durationSeconds : gentleHold(s.durationSeconds),
			...(s.mode === 'reps' && { reps: Math.min(clampReps(s.reps), Math.max(3, Math.ceil(clampReps(s.reps) / 2))) }),
			...(loaded && { load: 'lighter or none' }),
			...(hard && { description: s.description ? `${note} ${s.description}` : note })
		};
	});
	return { ...r, name: `${r.name || 'Routine'} · gentle`, stretches: stretches.length ? stretches : microStretches(), sets: 1 };
}

/** Bad-day mode: every routine starts in its gentle version for the rest of today. */
export function setBadDay(on: boolean): void {
	settings.badDay = on ? todayKey() : undefined;
	saveSettings(settings);
}

export function isBadDay(today: string = todayKey()): boolean {
	return settings.badDay === today;
}

export { PAIN_AREAS } from './painSpots.ts';

/**
 * Add or replace a pain-journal entry. `originalAt` is the entry being edited (null for a new one).
 * Spots are tidied, `score` becomes their max and `areas` their coarse areas; entries with no spots
 * keep the given score and areas. Custom causes / helped values are remembered as chips.
 * Returns the saved entry's `at`.
 */
export function savePainEntry(originalAt: number | null, next: PainEntry): number {
	const spots = cleanSpots(next.spots);
	const causes = cleanTags(next.causes);
	const helped = cleanTags(next.helped);
	const note = typeof next.note === 'string' ? next.note.trim().slice(0, 2000) : '';
	const keep = painLog.filter((p) => p.at !== originalAt);
	let at = Math.round(next.at);
	while (keep.some((p) => p.at === at)) at += 1;
	const entry: PainEntry = {
		date: todayKey(new Date(at)),
		score: spots.length ? Math.max(...spots.map((p) => p.score)) : Math.min(10, Math.max(0, Math.round(next.score))),
		routineId: next.routineId ?? null,
		at,
		...(next.gentle && { gentle: true })
	};
	const areas = spots.length ? entryAreas({ spots }) : [...new Set((next.areas ?? []).filter(isPainArea))];
	if (areas.length) entry.areas = areas;
	if (spots.length) entry.spots = spots;
	if (causes.length) entry.causes = causes;
	if (helped.length) entry.helped = helped;
	if (note) entry.note = note;
	if (next.night) entry.night = true;
	keep.push(entry);
	keep.sort((a, b) => a.at - b.at);
	painLog.splice(0, painLog.length, ...keep);
	savePain(painLog);
	rememberCustom('customCauses', causes, PAIN_CAUSES);
	rememberCustom('customHelped', helped, PAIN_HELPED);
	return at;
}

function rememberCustom(key: 'customCauses' | 'customHelped', values: string[], presets: { id: string }[]): void {
	const known = new Set([...presets.map((p) => p.id), ...(settings[key] ?? []).map((v) => v.toLowerCase())]);
	const fresh = values.filter((v) => !known.has(v) && !known.has(v.toLowerCase()));
	if (!fresh.length) return;
	settings[key] = [...(settings[key] ?? []), ...fresh].slice(-30);
	saveSettings(settings);
}

/** Forget a custom cause / "what helped" chip (entries that used it keep the text). */
export function forgetCustomTag(key: 'customCauses' | 'customHelped', value: string): void {
	settings[key] = (settings[key] ?? []).filter((v) => v !== value);
	saveSettings(settings);
}

/** Delete one pain entry by its timestamp. */
export function deletePainEntry(at: number): void {
	const i = painLog.findIndex((p) => p.at === at);
	if (i === -1) return;
	painLog.splice(i, 1);
	savePain(painLog);
}

/** Delete a pain entry and offer an Undo toast that puts it back. */
export function deletePainEntryWithUndo(at: number): void {
	const i = painLog.findIndex((p) => p.at === at);
	if (i === -1) return;
	const [removed] = painLog.splice(i, 1);
	savePain(painLog);
	showToast(`Deleted pain ${removed.score}/10`, {
		action: 'Undo',
		onAction: () => {
			if (painLog.some((p) => p.at === removed.at)) return;
			painLog.splice(Math.min(i, painLog.length), 0, removed);
			savePain(painLog);
		}
	});
}

/** Record how the pain is right now (0-10), and optionally where. */
export function logPain(score: number, routineId: string | null, gentle = false, areas: PainArea[] = []): void {
	const where = [...new Set(areas.filter(isPainArea))];
	painLog.push({ date: todayKey(), score, routineId, at: Date.now(), ...(gentle && { gentle }), ...(where.length && { areas: where }) });
	savePain(painLog);
}

/** Set where the latest pain entry hurts (the area chips come after the score tap). */
export function setLastPainAreas(areas: PainArea[]): void {
	const last = painLog.at(-1);
	if (!last) return;
	const where = [...new Set(areas.filter(isPainArea))];
	if (where.length) last.areas = where;
	else delete last.areas;
	savePain(painLog);
}

/**
 * Save a "how are everyday tasks?" check-in (PSFS): up to three activities rated 0-10.
 * A second check-in on the same day replaces the first.
 */
export function logFunctionCheck(items: FunctionCheck['items'], flag = false): void {
	const clean = items
		.map((i) => ({ activity: i.activity.trim().slice(0, 80), score: Math.min(10, Math.max(0, Math.round(i.score))) }))
		.filter((i) => i.activity)
		.slice(0, 3);
	if (clean.length === 0) return;
	const today = todayKey();
	const kept = functionChecks.filter((c) => c.date !== today);
	functionChecks.splice(0, functionChecks.length, ...kept, { date: today, at: Date.now(), items: clean, ...(flag && { flag }) });
	saveFunctionChecks(functionChecks);
}

/** Remove the latest pain entry (undo for an accidental tap). */
export function undoLastPain(): void {
	painLog.pop();
	savePain(painLog);
}

/** Answer today's next-morning check, replacing an earlier answer today; keeps about two months. */
export function logMorningCheck(verdict: MorningCheck['verdict']): void {
	const today = todayKey();
	const cutoff = addDays(today, -60);
	const kept = morningChecks.filter((c) => c.date !== today && c.date >= cutoff);
	morningChecks.splice(0, morningChecks.length, ...kept, { date: today, verdict, at: Date.now() });
	saveMorningChecks(morningChecks);
}

/** Repeat blocks from an imported routine; members whose group didn't survive go back to single moves. */
function importGroups(routine: Routine, raw: unknown): void {
	const groups: RepeatGroup[] = [];
	if (Array.isArray(raw)) {
		for (const g of raw) {
			if (!isRecord(g) || typeof g.id !== 'string' || typeof g.rounds !== 'number' || !Number.isFinite(g.rounds)) continue;
			const group: RepeatGroup = { id: g.id, rounds: clampRounds(g.rounds) };
			const rest = clampRest(typeof g.restBetween === 'number' ? g.restBetween : undefined);
			if (rest > 0) group.restBetween = rest;
			groups.push(group);
		}
	}
	const ids = new Set(groups.map((g) => g.id));
	for (const s of routine.stretches) if (s.groupId && !ids.has(s.groupId)) delete s.groupId;
	if (groups.length) {
		routine.groups = groups;
		normalizeGroups(routine);
	}
}

export function addRoutine(routine: Routine): void {
	routines.push(routine);
	saveAll();
}

export function updateRoutine(id: string, patch: Partial<Routine>): void {
	const r = getRoutine(id);
	if (r) {
		Object.assign(r, patch);
		saveAll();
	}
}

/** Record a dose change on a routine, keeping the last ten. */
function logChange(r: Routine, kind: RoutineChange['kind'], note: string, area?: RehabArea): void {
	r.history = [...(r.history ?? []), { date: todayKey(), kind, note: note.slice(0, 200), at: Date.now(), ...(area && { area }) }].slice(-10);
}

/** Apply the next small step up (longer holds, more reps) and note it in the routine's history. */
export function stepUpRoutine(id: string): DoseChange | null {
	const r = getRoutine(id);
	if (!r) return null;
	const result = progressRoutine(r);
	if (result.changes.length === 0) return result;
	r.stretches = result.routine.stretches;
	r.progressAnswered = todayKey();
	logChange(r, 'progress', result.changes.join('; '));
	saveAll();
	return result;
}

/** Add one set (up to 20) as the progression step. */
export function addRoutineSet(id: string): void {
	const r = getRoutine(id);
	if (!r) return;
	const before = r.sets ?? 1;
	const after = Math.min(20, before + 1);
	r.sets = after;
	r.progressAnswered = todayKey();
	if (after !== before) logChange(r, 'set', `Sets ${before} → ${after}`);
	saveAll();
}

/**
 * Quick dose change from the editor: 'up' is the usual small step (holds +5s, reps +2),
 * 'down' about a quarter less. Applied at once with an Undo toast; returns what changed.
 * Undo only applies while the routine is as the change left it, so later edits are never lost.
 */
export function adjustDose(id: string, dir: 'up' | 'down', onUndo?: () => void): DoseChange | null {
	const r = getRoutine(id);
	if (!r) return null;
	const before = {
		stretches: r.stretches.map((s) => ({ ...s })),
		sets: r.sets,
		history: r.history ? [...r.history] : undefined,
		progressAnswered: r.progressAnswered,
		easeAnswered: r.easeAnswered
	};
	const result = dir === 'up' ? stepUpRoutine(id) : easeOffRoutine(id);
	if (!result) return null;
	if (result.changes.length === 0) {
		// Nothing to change, so don't leave the prompts answered.
		r.progressAnswered = before.progressAnswered;
		r.easeAnswered = before.easeAnswered;
		saveAll();
		return result;
	}
	const count = result.changes.length;
	const after = JSON.stringify([r.stretches, r.sets]);
	showToast(`${dir === 'up' ? 'Harder' : 'Easier'}: ${result.changes.length === 1 ? result.changes[0] : `${count} changes`}`, {
		action: 'Undo',
		onAction: () => {
			const now = getRoutine(id);
			if (!now) return;
			if (JSON.stringify([now.stretches, now.sets]) !== after) {
				showToast('The routine has changed since, so that wasn’t undone. Use Easier or Harder instead.');
				return;
			}
			Object.assign(now, before);
			saveAll();
			onUndo?.();
		}
	});
	return result;
}

/** Answer "ready to progress?" with "not yet". */
export function skipProgress(id: string): void {
	const r = getRoutine(id);
	if (!r) return;
	r.progressAnswered = todayKey();
	saveAll();
}

/** Do about a quarter less (a set, or shorter holds and fewer reps) and note it in the history. */
export function easeOffRoutine(id: string): DoseChange | null {
	const r = getRoutine(id);
	if (!r) return null;
	const result = easeRoutine(r);
	if (result.changes.length > 0) {
		r.stretches = result.routine.stretches;
		r.sets = result.routine.sets;
		logChange(r, 'ease', result.changes.join('; '));
	}
	r.easeAnswered = todayKey();
	saveAll();
	return result;
}

/** Answer "ease off?" with "not now". */
export function dismissEase(id: string): void {
	const r = getRoutine(id);
	if (!r) return;
	r.easeAnswered = todayKey();
	saveAll();
}

/** Star or unstar a library stretch. */
export function toggleFavouriteStretch(id: string): void {
	const list = settings.favouriteStretches ?? [];
	settings.favouriteStretches = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
	saveSettings(settings);
}

/** Remember a library stretch as recently added (newest first, last 20). */
export function noteRecentStretch(id: string): void {
	settings.recentStretches = [id, ...(settings.recentStretches ?? []).filter((x) => x !== id)].slice(0, 20);
	saveSettings(settings);
}

/** Pain areas logged with any pain in the last two weeks. */
export function recentPainAreas(): PainArea[] {
	const since = addDays(todayKey(), -14);
	return [...new Set(painLog.filter((e) => e.date >= since && e.score > 0).flatMap((e) => e.areas ?? []))];
}

/** Drop a new blank routine that was left without stretches (it was never saved). Returns true if dropped. */
export function discardIfEmpty(id: string): boolean {
	const idx = routines.findIndex((r) => r.id === id);
	if (idx < 0 || !drafts.has(id) || routines[idx].stretches.length > 0) return false;
	routines.splice(idx, 1);
	drafts.delete(id);
	return true;
}

export function deleteRoutine(id: string): void {
	removeRoutine(id)?.commit();
}

/**
 * Remove a routine but keep its photos until `commit`, so the removal can be
 * undone with `undo` (which puts it back where it was).
 */
export function removeRoutine(id: string): { routine: Routine; undo: () => void; commit: () => void } | null {
	const idx = routines.findIndex((r) => r.id === id);
	if (idx < 0) return null;
	const [removed] = routines.splice(idx, 1);
	saveAll();
	return {
		routine: removed,
		undo() {
			if (getRoutine(removed.id)) return;
			routines.splice(Math.min(idx, routines.length), 0, removed);
			saveAll();
		},
		commit() {
			if (getRoutine(removed.id)) return;
			for (const s of removed.stretches) {
				if (s.photoId) void deletePhotoData(s.photoId).catch(() => {});
			}
		}
	};
}

/** Delete a routine and offer an Undo toast; photos are removed once it expires. */
export function deleteRoutineWithUndo(id: string): void {
	const removal = removeRoutine(id);
	if (!removal) return;
	showToast(`Deleted “${removal.routine.name || 'Untitled routine'}”`, {
		action: 'Undo',
		onAction: removal.undo,
		onExpire: removal.commit
	});
}

/** Deep-copy a routine (and its photos) with fresh ids, then add it. */
export async function duplicateRoutine(id: string): Promise<Routine> {
	const src = getRoutine(id);
	if (!src) throw new Error('Routine not found');
	const copy: Routine = {
		...src,
		id: uid(),
		name: `${src.name} copy`,
		breakSeconds: src.breakSeconds,
		stretches: [],
		completions: [],
		// a copy starts its own dose history and prompts, and isn't the rehab plan's routine
		history: undefined,
		managed: undefined,
		doseKey: undefined,
		doseSince: undefined,
		doseAt: undefined,
		prevDoses: undefined,
		easeAnswered: undefined,
		progressAnswered: undefined,
		createdAt: Date.now()
	};
	for (const s of src.stretches) {
		const cs: Stretch = { ...s, id: uid(), photoId: null };
		if (s.photoId) {
			const data = await getPhotoData(s.photoId).catch(() => null);
			if (data) {
				cs.photoId = uid();
				await savePhotoData(cs.photoId, data).catch(() => {});
			}
		}
		copy.stretches.push(cs);
	}
	routines.push(copy);
	saveAll();
	return copy;
}

export function updateSettings(patch: Partial<Settings>): void {
	Object.assign(settings, patch);
	saveAll();
}

/* ---------------------------- goal ---------------------------- */

/** Pain features follow the goal: on for recovery, off otherwise (each can still be switched back on). */
export function goalPreset(goal: AppGoal): Partial<Settings> {
	const pain = goal === 'recovery';
	return { goal, painTracking: pain, morningCheck: pain, painAlerts: pain, functionChecks: pain };
}

/** Change the goal; the pain features only flip when moving between recovery and the other goals. */
export function setGoal(goal: AppGoal): void {
	const wasRecovery = (settings.goal ?? 'recovery') === 'recovery';
	updateSettings(wasRecovery === (goal === 'recovery') ? { goal } : goalPreset(goal));
}

/* ---------------------------- flare-ups ---------------------------- */

/** Hours until "how is the flare-up?" is asked (and asked again after Same or Worse). */
export const FLARE_CHECK_HOURS = 48;

export function startFlare(now: Date = new Date()): void {
	settings.flare = { start: todayKey(now), at: now.getTime(), checkAt: now.getTime() + FLARE_CHECK_HOURS * 3600_000 };
	saveAll();
}

/** True once the check-in is due. */
export function flareCheckDue(flare: Flare | undefined, now: number = Date.now()): boolean {
	return !!flare && now >= flare.checkAt;
}

/** Same or Worse: keep going and ask again in 48h. */
export function continueFlare(now: Date = new Date()): void {
	if (!settings.flare) return;
	settings.flare.checkAt = now.getTime() + FLARE_CHECK_HOURS * 3600_000;
	saveAll();
}

/** Ease every routine one step (except ones already eased in this flare-up). Returns how many changed. */
export function easeAllForFlare(): number {
	const flare = settings.flare;
	if (!flare) return 0;
	const done = new Set(flare.eased ?? []);
	let changed = 0;
	for (const r of routines) {
		if (r.id === MICRO_BREAK_ID || r.id === FOCUS_ID || done.has(r.id) || r.stretches.length === 0) continue;
		// The rehab plan eases every move but keeps its sets; the stages step back on their own.
		const result = r.managed === 'rehab' ? easeRoutine(r, () => true) : easeRoutine(r);
		if (result.changes.length === 0) continue;
		r.stretches = result.routine.stretches;
		r.sets = result.routine.sets;
		logChange(r, 'ease', `Flare-up: ${result.changes.join('; ')}`);
		done.add(r.id);
		changed++;
	}
	flare.eased = [...done];
	saveAll();
	return changed;
}

export function endFlare(outcome: Flare['outcome'], now: Date = new Date()): void {
	const flare = settings.flare;
	if (!flare) return;
	settings.flares = [...(settings.flares ?? []), { ...flare, end: todayKey(now), outcome }].slice(-30);
	settings.flare = undefined;
	saveAll();
}

/** Log a played session (finished or ended early) for the history on Stats. */
/** Log a play; returns its `at`. */
export function logSession(entry: Omit<SessionEntry, 'date' | 'at'>, now: Date = new Date()): number {
	const at = now.getTime();
	sessions.push({ ...entry, date: todayKey(now), at });
	if (sessions.length > 1000) sessions.splice(0, sessions.length - 1000);
	saveSessions(sessions);
	return at;
}

/**
 * Delete one played session from history (e.g. a test play): its session log, one of the routine's
 * plays that day, and the streak day if nothing else was played then. Shows an Undo toast.
 */
export function deleteSession(item: { routineId: string; date: string; at: number; older?: boolean; name?: string }): void {
	const before = {
		sessions: [...sessions],
		completions: new Map(routines.map((r) => [r.id, r.completions ? [...r.completions] : undefined]))
	};
	if (!item.older) {
		const i = sessions.findIndex((x) => x.at === item.at && x.routineId === item.routineId);
		if (i >= 0) sessions.splice(i, 1);
	}
	const r = getRoutine(item.routineId);
	const ci = r?.completions?.lastIndexOf(item.date) ?? -1;
	if (r?.completions && ci >= 0) r.completions = r.completions.filter((_, k) => k !== ci);
	const stillPlayed = sessions.some((x) => x.date === item.date) || routines.some((x) => x.completions?.includes(item.date));
	const removedStreakDay =
		!stillPlayed && !streak.repairedDates.includes(item.date) && streak.completedDates.includes(item.date);
	if (removedStreakDay) streak.completedDates = streak.completedDates.filter((d) => d !== item.date);
	saveAll();
	showToast(`Deleted ${item.name ? `“${item.name}”` : 'session'}`, {
		action: 'Undo',
		onAction: () => {
			sessions.splice(0, sessions.length, ...before.sessions);
			for (const x of routines) if (before.completions.has(x.id)) x.completions = before.completions.get(x.id);
			if (removedStreakDay && !streak.completedDates.includes(item.date)) {
				streak.completedDates = [...streak.completedDates, item.date].sort();
			}
			saveAll();
		}
	});
}

/** Record how the latest session of this routine felt (finish screen); null clears it. */
export function setSessionFeel(routineId: string, at: number, feel: SessionFeel | null): void {
	const last = sessions.findLast((s) => s.at === at && s.routineId === routineId);
	if (!last) return;
	if (feel) last.feel = feel;
	else delete last.feel;
	saveSessions(sessions);
}

/* ---------------------------- snapshot restoration ----------------------- */

/** Restore data from an automatic local snapshot point. */
export function restoreFromSnapshot(snapshot: StorageSnapshot): void {
	routines.length = 0;
	routines.push(...JSON.parse(JSON.stringify(snapshot.routines)));
	streak.completedDates = [...snapshot.streak.completedDates];
	streak.repairedDates = [...(snapshot.streak.repairedDates ?? [])];
	streak.fixersUsed = snapshot.streak.fixersUsed;
	reconcileRehab();
	saveAll();
}

/* ---------------------------- backup actions ---------------------------- */

export interface RoutineBackup {
	version: 1;
	exportedAt: string;
	routines: Routine[];
	photos: Record<string, string>;
	/** absent in backups made before pain and morning checks were included */
	pain?: PainEntry[];
	morning?: MorningCheck[];
	/** absent in backups made before the session history existed */
	sessions?: SessionEntry[];
	/** absent in backups made before function check-ins existed */
	function?: FunctionCheck[];
	/** absent in backups made before progress checks existed */
	progress?: ProgressCheck[];
	/** absent in backups made before rehab plans, or without one */
	rehab?: RehabPlan;
	/** absent in backups made before the streak was included */
	streak?: StreakState;
}

/** Serialize routines and their local photos into a portable JSON backup. */
export async function exportBackup(): Promise<string> {
	const photos: Record<string, string> = {};
	for (const routine of routines) {
		for (const stretch of routine.stretches) {
			if (!stretch.photoId) continue;
			const data = await getPhotoData(stretch.photoId).catch(() => null);
			if (data) photos[stretch.photoId] = data;
		}
	}
	const backup: RoutineBackup = {
		version: 1,
		exportedAt: new Date().toISOString(),
		routines: JSON.parse(JSON.stringify(persistedRoutines())) as Routine[],
		photos,
		pain: JSON.parse(JSON.stringify(painLog)) as PainEntry[],
		morning: JSON.parse(JSON.stringify(morningChecks)) as MorningCheck[],
		sessions: JSON.parse(JSON.stringify(sessions)) as SessionEntry[],
		function: JSON.parse(JSON.stringify(functionChecks)) as FunctionCheck[],
		progress: JSON.parse(JSON.stringify(progressChecks)) as ProgressCheck[],
		...(rehab.plan && { rehab: JSON.parse(JSON.stringify(rehab.plan)) as RehabPlan }),
		streak: {
			completedDates: [...streak.completedDates],
			repairedDates: [...streak.repairedDates],
			fixersUsed: streak.fixersUsed
		}
	};
	return JSON.stringify(backup, null, 2);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

/** A backed-up schedule, if it looks valid (keeping when it started, so missed days aren't reset). */
function importSchedule(value: unknown): Routine['schedule'] {
	if (!isRecord(value) || !Array.isArray(value.days) || !Array.isArray(value.times)) return undefined;
	const days = [...new Set(value.days.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
	const times = [
		...new Set(value.times.filter((t): t is string => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t)))
	].sort();
	return days.length ? { days, times, since: validDay(value.since) ? value.since : todayKey() } : undefined;
}

/** A backed-up schedule or weekly goal; old 'N× a day' goals become an every-day schedule. */
function importGoal(candidate: Record<string, unknown>): Pick<Routine, 'schedule' | 'frequency'> {
	const schedule = importSchedule(candidate.schedule);
	if (schedule) return { schedule };
	const f = candidate.frequency;
	if (!isRecord(f) || typeof f.times !== 'number') return {};
	const times = Math.max(1, Math.round(f.times));
	if (f.per === 'day') return { schedule: { days: [0, 1, 2, 3, 4, 5, 6], times: spreadTimes(times), since: todayKey() } };
	if (f.per === 'week') return { frequency: { per: 'week', times: Math.min(7, times), since: validDay(f.since) ? f.since : todayKey() } };
	return {};
}

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** A YYYY-MM-DD key from 2000 to tomorrow (allowing for time zones), so bad dates can't jump the queue. */
function validDay(value: unknown): value is string {
	return typeof value === 'string' && DATE_KEY.test(value) && value >= '2000-01-01' && !Number.isNaN(Date.parse(value)) && value <= addDays(todayKey(), 1);
}

/**
 * Merge backed-up pain scores, skipping ones already here (same timestamp), and
 * point them at the restored copies of their routines. Returns how many were added.
 */
function importPain(value: unknown, idMap: Map<string, string>): number {
	if (!Array.isArray(value)) return 0;
	const seen = new Set(painLog.map((p) => p.at));
	let added = 0;
	for (const p of value) {
		if (!isRecord(p) || !validDay(p.date)) continue;
		if (typeof p.score !== 'number' || p.score < 0 || p.score > 10 || typeof p.at !== 'number' || p.at > Date.now() + 86_400_000 || seen.has(p.at)) continue;
		const oldId = typeof p.routineId === 'string' ? p.routineId : null;
		// The micro-break has a fixed id and isn't in the routine list.
		const routineId =
			oldId === null || oldId === MICRO_BREAK_ID || oldId === FOCUS_ID
				? oldId
				: (idMap.get(oldId) ?? (routines.some((r) => r.id === oldId) ? oldId : null));
		const spots = cleanSpots(p.spots);
		const areas = spots.length ? entryAreas({ spots }) : Array.isArray(p.areas) ? [...new Set(p.areas.filter(isPainArea))] : [];
		const causes = cleanTags(p.causes);
		const helped = cleanTags(p.helped);
		const note = typeof p.note === 'string' ? p.note.trim().slice(0, 2000) : '';
		painLog.push({
			date: p.date,
			score: spots.length ? Math.max(...spots.map((s) => s.score)) : Math.round(p.score),
			routineId,
			at: p.at,
			...(p.gentle === true && { gentle: true }),
			...(areas.length && { areas }),
			...(spots.length && { spots }),
			...(causes.length && { causes }),
			...(helped.length && { helped }),
			...(note && { note }),
			...(p.night === true && { night: true })
		});
		seen.add(p.at);
		added += 1;
	}
	if (added) {
		painLog.sort((a, b) => a.at - b.at);
		savePain(painLog);
	}
	return added;
}

/** Valid {name, load} pairs from a backup. */
function cleanLoads(value: unknown): { name: string; load: string }[] {
	if (!Array.isArray(value)) return [];
	return value
		.filter((l): l is { name: string; load: string } => isRecord(l) && typeof l.name === 'string' && typeof l.load === 'string' && l.load.trim() !== '')
		.slice(0, 50)
		.map((l) => ({ name: l.name.slice(0, 80), load: l.load.trim().slice(0, 60) }));
}

/** Merge backed-up sessions, skipping ones already here (same timestamp) and mapping routine ids. */
/** Per-muscle seconds from a backup: known muscles, finite non-negative numbers only. */
function cleanWork(value: unknown): Record<string, number> | undefined {
	if (!isRecord(value)) return undefined;
	const out: Record<string, number> = {};
	for (const [k, v] of Object.entries(value)) if (isMuscle(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) out[k] = Math.round(v);
	return Object.keys(out).length ? out : undefined;
}

function importSessions(value: unknown, idMap: Map<string, string>): void {
	if (!Array.isArray(value)) return;
	const seen = new Set(sessions.map((s) => s.at));
	let added = 0;
	for (const s of value) {
		if (!isRecord(s) || !validDay(s.date) || typeof s.at !== 'number' || s.at > Date.now() + 86_400_000 || seen.has(s.at)) continue;
		if (typeof s.routineId !== 'string' || typeof s.name !== 'string' || typeof s.seconds !== 'number' || !(s.seconds >= 0)) continue;
		sessions.push({
			date: s.date,
			at: s.at,
			routineId: idMap.get(s.routineId) ?? s.routineId,
			name: s.name.slice(0, 80),
			seconds: Math.round(s.seconds),
			...(s.gentle === true && { gentle: true }),
			...(s.partial === true && { partial: true }),
			...(cleanLoads(s.loads).length && { loads: cleanLoads(s.loads) }),
			...(Array.isArray(s.moves) && s.moves.some((m) => typeof m === 'string') && {
				moves: s.moves.filter((m): m is string => typeof m === 'string').slice(0, 60).map((m) => m.slice(0, 80))
			}),
			...(Array.isArray(s.muscles) && s.muscles.some(isMuscle) && { muscles: [...new Set(s.muscles.filter(isMuscle))] }),
			...(cleanWork(s.work) && { work: cleanWork(s.work) }),
			...((s.feel === 'easy' || s.feel === 'right' || s.feel === 'hard') && { feel: s.feel })
		});
		seen.add(s.at);
		added += 1;
	}
	if (added) {
		sessions.sort((a, b) => a.at - b.at);
		if (sessions.length > 1000) sessions.splice(0, sessions.length - 1000);
		saveSessions(sessions);
	}
}

/** Merge backed-up morning checks for days that don't have one yet. */
function importMorning(value: unknown): number {
	if (!Array.isArray(value)) return 0;
	const days = new Set(morningChecks.map((c) => c.date));
	let added = 0;
	for (const c of value) {
		if (!isRecord(c) || !validDay(c.date) || days.has(c.date)) continue;
		if (c.verdict !== 'better' && c.verdict !== 'same' && c.verdict !== 'worse') continue;
		morningChecks.push({ date: c.date, verdict: c.verdict, at: typeof c.at === 'number' ? c.at : Date.now() });
		days.add(c.date);
		added += 1;
	}
	if (added) {
		morningChecks.sort((a, b) => a.date.localeCompare(b.date));
		saveMorningChecks(morningChecks);
	}
	return added;
}

/** Merge backed-up function check-ins for days that don't have one yet. */
function importFunction(value: unknown): number {
	if (!Array.isArray(value)) return 0;
	const days = new Set(functionChecks.map((c) => c.date));
	let added = 0;
	for (const c of value) {
		if (!isRecord(c) || !validDay(c.date) || days.has(c.date) || !Array.isArray(c.items)) continue;
		const items = c.items
			.filter((i): i is { activity: string; score: number } => isRecord(i) && typeof i.activity === 'string' && typeof i.score === 'number')
			.map((i) => ({ activity: i.activity.trim().slice(0, 80), score: Math.min(10, Math.max(0, Math.round(i.score))) }))
			.filter((i) => i.activity)
			.slice(0, 3);
		if (items.length === 0) continue;
		functionChecks.push({ date: c.date, at: typeof c.at === 'number' ? c.at : Date.now(), items, ...(c.flag === true && { flag: true }) });
		days.add(c.date);
		added += 1;
	}
	if (added) {
		functionChecks.sort((a, b) => a.date.localeCompare(b.date));
		saveFunctionChecks(functionChecks);
	}
	return added;
}

/** Merge backed-up progress checks: unknown ids are added; known ids gain any days they lack. */
function importProgress(value: unknown): number {
	if (!Array.isArray(value)) return 0;
	let added = 0;
	let changed = false;
	for (const c of value) {
		if (!isRecord(c) || typeof c.id !== 'string' || typeof c.name !== 'string' || !c.name.trim() || !Array.isArray(c.entries)) continue;
		const entries: ProgressCheck['entries'] = [];
		const seen = new Set<string>();
		for (const e of c.entries) {
			if (!isRecord(e) || !validDay(e.date) || seen.has(e.date) || typeof e.value !== 'number' || !Number.isFinite(e.value)) continue;
			seen.add(e.date);
			entries.push({ date: e.date, at: typeof e.at === 'number' ? e.at : Date.now(), value: e.value });
		}
		const unit = typeof c.unit === 'string' ? c.unit.trim().slice(0, 20) : '';
		const better = c.better === 'lower' ? 'lower' : 'higher';
		const name = c.name.trim().slice(0, 60);
		// Same id, else the same test added separately on another device.
		const existing =
			progressChecks.find((p) => p.id === c.id) ??
			progressChecks.find((p) => p.name.toLowerCase() === name.toLowerCase() && p.unit === unit && p.better === better);
		if (existing) {
			const have = new Set(existing.entries.map((e) => e.date));
			const fresh = entries.filter((e) => !have.has(e.date));
			if (fresh.length === 0) continue;
			existing.entries.push(...fresh);
			existing.entries.sort((a, b) => a.date.localeCompare(b.date));
			added += fresh.length;
			changed = true;
		} else {
			entries.sort((a, b) => a.date.localeCompare(b.date));
			progressChecks.push({
				id: c.id,
				name,
				unit,
				better,
				created: validDay(c.created) ? c.created : todayKey(),
				...(c.archived === true && { archived: true }),
				entries
			});
			added += entries.length;
			changed = true;
		}
	}
	if (changed) saveProgressChecks(progressChecks);
	return added;
}

/** Keep the well-formed dose-history entries (last ten) and prompt answers from a backup. */
function importHistory(candidate: Record<string, unknown>): Pick<Routine, 'history' | 'easeAnswered' | 'progressAnswered'> {
	// Without these, a restore would bring back an ease-off or progress prompt that was already answered.
	const answered = {
		...(validDay(candidate.easeAnswered) && { easeAnswered: candidate.easeAnswered }),
		...(validDay(candidate.progressAnswered) && { progressAnswered: candidate.progressAnswered })
	};
	if (!Array.isArray(candidate.history)) return answered;
	const kept: RoutineChange[] = [];
	for (const item of candidate.history) {
		if (!isRecord(item) || !validDay(item.date)) continue;
		if (item.kind !== 'progress' && item.kind !== 'set' && item.kind !== 'ease' && item.kind !== 'stage') continue;
		if (typeof item.note !== 'string') continue;
		kept.push({
			date: item.date,
			kind: item.kind,
			note: item.note.trim().slice(0, 200),
			...(isRehabArea(item.area) && { area: item.area }),
			...(typeof item.at === 'number' && Number.isFinite(item.at) && { at: item.at })
		});
	}
	return kept.length ? { ...answered, history: kept.slice(-10) } : answered;
}

/**
 * Name plus each move's name, sides and dose in order: how a routine is recognised when its id changed
 * (older restores gave fresh ids). A copy with different doses doesn't match, so it's added rather than lost.
 */
function routineFingerprint(name: string, stretches: unknown[]): string {
	const moves = stretches.flatMap((s) =>
		isRecord(s) && typeof s.name === 'string'
			? [[s.name.trim().toLowerCase(), s.sides === 'two' ? 2 : 1, typeof s.durationSeconds === 'number' ? s.durationSeconds : 30, typeof s.reps === 'number' ? s.reps : ''].join('|')]
			: []
	);
	return [name.trim().toLowerCase(), ...moves].join('\u0000');
}

/** Valid play dates from the last four weeks, as recordCompletion keeps them. */
function importCompletions(value: unknown): string[] {
	if (!Array.isArray(value)) return [];
	const cutoff = addDays(todayKey(), -27);
	return value.filter((d): d is string => validDay(d) && d >= cutoff).sort();
}

/** Per day, keep whichever side logged more plays, so restoring twice doesn't double-count. */
function mergeCompletions(local: string[], backup: string[]): string[] {
	const count = (list: string[]) => list.reduce((m, d) => m.set(d, (m.get(d) ?? 0) + 1), new Map<string, number>());
	const a = count(local);
	const b = count(backup);
	const out: string[] = [];
	for (const d of new Set([...a.keys(), ...b.keys()])) for (let i = 0; i < Math.max(a.get(d) ?? 0, b.get(d) ?? 0); i++) out.push(d);
	return out.sort();
}

/** Add backed-up streak days to this device's. Returns how many days were new. */
function importStreak(value: unknown): number {
	if (!isRecord(value) || !Array.isArray(value.completedDates)) return 0;
	const have = new Set(streak.completedDates);
	const backedUpDays = new Set(value.completedDates.filter(validDay));
	const fresh = [...backedUpDays].filter((d) => !have.has(d));
	if (fresh.length) streak.completedDates = [...streak.completedDates, ...fresh].sort();
	if (Array.isArray(value.repairedDates)) {
		const repairs = value.repairedDates.filter((d): d is string => typeof d === 'string' && backedUpDays.has(d));
		streak.repairedDates = [...new Set([...streak.repairedDates, ...repairs])].sort();
	}
	const spent = typeof value.fixersUsed === 'number' && Number.isInteger(value.fixersUsed)
		? Math.min(value.fixersUsed, 1000)
		: 0;
	streak.fixersUsed = Math.max(streak.fixersUsed, spent, streak.repairedDates.length);
	return fresh.length;
}

/** Routines from Markdown (see markdown.ts), added like a restore: ones already here are skipped. */
export async function importRoutinesMarkdown(text: string): Promise<{ added: number; matched: number; names: string[] }> {
	const parsed = routinesFromMarkdown(text);
	if (parsed.length === 0) throw new Error('No routines found. Start each routine with “# Name” and each move with “## Move name”.');
	// Skip only routines that are here exactly as written; an edited copy comes in as a new routine.
	const have = new Set(persistedRoutines().map((r) => routineToMarkdown(r)));
	const fresh = parsed.filter((p) => !have.has(routineToMarkdown(p as unknown as Routine)));
	const before = new Set(routines.map((r) => r.id));
	const result = fresh.length ? await importBackup(JSON.stringify(fresh), { fresh: true }) : { added: 0 };
	return { added: result.added, matched: parsed.length - fresh.length, names: routines.filter((r) => !before.has(r.id)).map((r) => r.name) };
}

export async function importBackup(raw: string, opts: { fresh?: boolean } = {}): Promise<{
	added: number;
	/** routines already on this device (same id, or same name and moves); left as they are */
	matched: number;
	skipped: number;
	streakDays: number;
	pain: number;
	morning: number;
	function: number;
	progress: number;
}> {
	const parsed: unknown = JSON.parse(raw);
	const source = Array.isArray(parsed) ? { routines: parsed, photos: {} } : parsed;
	if (!isRecord(source) || !Array.isArray(source.routines)) throw new Error('This file is not a valid Stretch & Recovery backup.');

	const photos = isRecord(source.photos) ? source.photos : {};
	let added = 0;
	let matched = 0;
	let skipped = 0;
	/** backed-up routine id -> the routine it now is here (restored copy or existing match), so history follows */
	const idMap = new Map<string, string>();
	/** existing routines already paired with a backed-up one, so two can't claim the same */
	const claimed = new Set<string>();
	const existingPrints = new Map<string, Routine[]>();
	for (const r of persistedRoutines()) {
		const key = routineFingerprint(r.name, r.stretches);
		existingPrints.set(key, [...(existingPrints.get(key) ?? []), r]);
	}
	for (const candidate of source.routines) {
		if (!isRecord(candidate) || typeof candidate.name !== 'string' || !Array.isArray(candidate.stretches)) {
			skipped += 1;
			continue;
		}
		const byId = typeof candidate.id === 'string' ? persistedRoutines().find((r) => r.id === candidate.id && !claimed.has(r.id)) : undefined;
		const existing = opts.fresh
			? undefined
			: byId ??
			existingPrints.get(routineFingerprint(candidate.name.trim() || 'Imported routine', candidate.stretches))?.find((r) => !claimed.has(r.id));
		if (existing) {
			// Already here: keep this device's version (it may have been edited since) but take any plays it lacks.
			claimed.add(existing.id);
			const plays = importCompletions(candidate.completions);
			if (plays.length) existing.completions = mergeCompletions(importCompletions(existing.completions), plays);
			if (typeof candidate.id === 'string') idMap.set(candidate.id, existing.id);
			matched += 1;
			continue;
		}
		const completions = importCompletions(candidate.completions);
		const routine: Routine = {
			id: uid(),
			name: candidate.name.trim() || 'Imported routine',
			createdAt: typeof candidate.createdAt === 'number' ? candidate.createdAt : Date.now(),
			breakSeconds: typeof candidate.breakSeconds === 'number' ? candidate.breakSeconds : undefined,
			sets: typeof candidate.sets === 'number' ? candidate.sets : undefined,
			cue: typeof candidate.cue === 'string' && candidate.cue.trim() ? candidate.cue.trim() : undefined,
			fallback: candidate.fallback === 'gentle' ? 'gentle' : undefined,
			progression: candidate.progression === 'reps-load' ? 'reps-load' : undefined,
			...importGoal(candidate),
			...importHistory(candidate),
			...(completions.length && { completions }),
			stretches: []
		};

		for (const item of candidate.stretches) {
			if (!isRecord(item) || typeof item.name !== 'string') continue;
			const originalPhotoId = typeof item.photoId === 'string' ? item.photoId : null;
			const stretch: Stretch = {
				id: uid(),
				name: item.name,
				description: typeof item.description === 'string' ? item.description : '',
				sides: item.sides === 'two' ? 'two' : 'one',
				durationSeconds: typeof item.durationSeconds === 'number' ? item.durationSeconds : 30,
				photoId: null,
				iconKey: typeof item.iconKey === 'string' ? item.iconKey : undefined
			};
			if (item.mode === 'hold' || item.mode === 'reps') stretch.mode = item.mode;
			if (typeof item.reps === 'number' && Number.isFinite(item.reps)) stretch.reps = clampReps(item.reps);
			if (typeof item.repSeconds === 'number' && Number.isFinite(item.repSeconds)) stretch.repSeconds = clampRepSeconds(item.repSeconds);
			if (typeof item.upSeconds === 'number' && Number.isFinite(item.upSeconds) && item.upSeconds > 0) stretch.upSeconds = Math.min(10, item.upSeconds);
			if (typeof item.restAfter === 'number' && Number.isFinite(item.restAfter) && item.restAfter > 0) stretch.restAfter = Math.min(600, Math.max(5, Math.round(item.restAfter)));
			if (typeof item.groupId === 'string') stretch.groupId = item.groupId;
			if (Array.isArray(item.muscles)) stretch.muscles = item.muscles.filter(isMuscle);
			if (typeof item.load === 'string' && item.load.trim()) stretch.load = item.load.trim().slice(0, 60).trimEnd();
			if (typeof item.sets === 'number' && Number.isFinite(item.sets) && item.sets > 1) stretch.sets = clampMoveSets(item.sets);
			if (isRehabArea(item.rehabArea)) stretch.rehabArea = item.rehabArea;
			if (originalPhotoId && typeof photos[originalPhotoId] === 'string') {
				stretch.photoId = uid();
				await savePhotoData(stretch.photoId, photos[originalPhotoId] as string).catch(() => {
					stretch.photoId = null;
				});
			}
			routine.stretches.push(stretch);
		}
		if (routine.stretches.length === 0) {
			skipped += 1;
			continue;
		}
		importGroups(routine, candidate.groups);
		routines.push(routine);
		claimed.add(routine.id);
		if (typeof candidate.id === 'string') idMap.set(candidate.id, routine.id);
		added += 1;
	}
	const streakDays = importStreak(source.streak);
	importSessions(source.sessions, idMap);
	importRehab(source.rehab, idMap);
	const pain = importPain(source.pain, idMap);
	const morning = importMorning(source.morning);
	const fn = importFunction(source.function);
	const progress = importProgress(source.progress);
	// Last, so the snapshot and linked file include everything restored above.
	saveAll();
	return { added, matched, skipped, streakDays, pain, morning, function: fn, progress };
}

/* --------------------------- Progress checks ---------------------------- */

export function addProgressCheck(name: string, unit: string, better: 'higher' | 'lower'): ProgressCheck {
	const trimmed = name.trim();
	if (!trimmed) throw new Error('A progress check needs a name.');
	const check: ProgressCheck = { id: uid(), name: trimmed, unit: unit.trim(), better, created: todayKey(), entries: [] };
	progressChecks.push(check);
	saveProgressChecks(progressChecks);
	return progressChecks[progressChecks.length - 1];
}

/** One entry per day: logging again the same day replaces it. */
export function logProgress(id: string, value: number, date: string = todayKey()): void {
	const check = progressChecks.find((c) => c.id === id);
	if (!check || !Number.isFinite(value)) return;
	const today = todayKey();
	if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today) date = today;
	const kept = check.entries.filter((e) => e.date !== date);
	kept.push({ date, at: Date.now(), value });
	kept.sort((a, b) => a.date.localeCompare(b.date));
	check.entries = kept;
	saveProgressChecks(progressChecks);
}

export function deleteProgressEntry(id: string, date: string): void {
	const check = progressChecks.find((c) => c.id === id);
	if (!check) return;
	check.entries = check.entries.filter((e) => e.date !== date);
	saveProgressChecks(progressChecks);
}

export function renameProgressCheck(id: string, name: string, unit: string): void {
	const check = progressChecks.find((c) => c.id === id);
	const trimmed = name.trim();
	if (!check || !trimmed) return;
	check.name = trimmed;
	check.unit = unit.trim();
	saveProgressChecks(progressChecks);
}

export function archiveProgressCheck(id: string, archived: boolean): void {
	const check = progressChecks.find((c) => c.id === id);
	if (!check) return;
	if (archived) check.archived = true;
	else delete check.archived;
	saveProgressChecks(progressChecks);
}

export function deleteProgressCheck(id: string): void {
	const i = progressChecks.findIndex((c) => c.id === id);
	if (i < 0) return;
	progressChecks.splice(i, 1);
	saveProgressChecks(progressChecks);
}

/* ----------------------------- Streak actions ----------------------------- */

/** Log a finished play against the routine's frequency goal. */
export function recordCompletion(id: string, now: Date = new Date()): void {
	const r = routines.find((item) => item.id === id);
	if (!r) return;
	const today = todayKey(now);
	const cutoff = addDays(today, -27);
	r.completions = [...(r.completions ?? []).filter((d) => d >= cutoff), today];
	saveAll();
}

/** Credit today as a completed day (idempotent per day). */
export function creditToday(now: Date = new Date()): void {
	const key = todayKey(now);
	if (!streak.completedDates.includes(key)) {
		streak.completedDates.push(key);
		streak.completedDates.sort();
		saveAll();
	}
}

/** Spend available fixers to completely repair a broken streak gap. */
export function applyFixer(): boolean {
	const gap = repairGap(streak);
	if (gap.length === 0) return false;
	const available = fixersAvailable(streak);
	if (available < gap.length) return false;

	streak.completedDates = [...streak.completedDates, ...gap].sort();
	streak.repairedDates = [...streak.repairedDates, ...gap].sort();
	streak.fixersUsed += gap.length;
	saveAll();
	return true;
}

/** Clear all streak history, resetting completed days and fixers. */
export function clearStreakHistory(): void {
	streak.completedDates = [];
	streak.repairedDates = [];
	streak.fixersUsed = 0;
	saveAll();
}

/* -------------------------- Testing Mode Helpers -------------------------- */

/** Simulate N days of consecutive streak up through today. */
export function simulateStreak(days = 7): void {
	const today = todayKey();
	const list: string[] = [];
	for (let i = 0; i < days; i++) {
		list.push(addDays(today, -i));
	}
	list.sort();
	streak.completedDates = list;
	streak.repairedDates = [];
	streak.fixersUsed = 0;
	saveAll();
}

/** Simulate a broken streak (gap yesterday) with a prior completed period so a fixer can repair it. */
export function simulateBrokenStreak(): void {
	const today = todayKey();
	const list: string[] = [];
	// Completed 2, 3, 4, 5, 6, 7, 8 days ago. Yesterday is missed.
	for (let i = 2; i <= 8; i++) {
		list.push(addDays(today, -i));
	}
	list.sort();
	streak.completedDates = list;
	streak.repairedDates = [];
	streak.fixersUsed = 0;
	saveAll();
}

/** Grant a streak fixer for testing. */
export function addTestFixer(): void {
	if (streak.fixersUsed > streak.repairedDates.length) {
		streak.fixersUsed -= 1;
	} else {
		// Add dummy historical dates to pass the 7-day multiplier
		const earliest = streak.completedDates[0] || todayKey();
		const extra: string[] = [];
		for (let i = 1; i <= 7; i++) {
			extra.push(addDays(earliest, -100 - i));
		}
		streak.completedDates.push(...extra);
		streak.completedDates.sort();
	}
	saveAll();
}

/** Seed rapid-test routines for feature validation. */
export function seedTestRoutines(): void {
	const r1 = newRoutine('⚡ 5s Quick Test Flow');
	r1.stretches = [
		{ ...newStretch(), name: 'Test Stretch A', durationSeconds: 5, sides: 'one', description: 'Testing 5s countdown and audio cues' },
		{ ...newStretch(), name: 'Test Stretch B', durationSeconds: 5, sides: 'one', description: 'Second stretch test' }
	];

	const r2 = newRoutine('🔄 2-Sided Quick Tester');
	r2.stretches = [
		{ ...newStretch(), name: 'Left/Right Test Stretch', durationSeconds: 5, sides: 'two', description: 'Testing Left → Beep → Right transition' }
	];

	routines.push(r1, r2);
	saveAll();
}


/**
 * A repeat block's last move used to rest after every round; now that rest plays once after the block.
 * Keep existing routines playing the same by turning it into the block's rest between rounds (once).
 */
function migrateGroupRests(): boolean {
	const KEY = 'stretchTimer.migratedGroupRests';
	if (localStorage.getItem(KEY)) return false;
	localStorage.setItem(KEY, '1');
	let changed = false;
	for (const r of routines) {
		for (const g of r.groups ?? []) {
			if (clampRest(g.restBetween) > 0) continue;
			const last = r.stretches.findLast((s) => s.groupId === g.id);
			const rest = clampRest(last?.restAfter);
			if (rest > 0) {
				g.restBetween = rest;
				changed = true;
			}
		}
	}
	return changed;
}

if (typeof window !== 'undefined') {
	const groupRests = migrateGroupRests();
	const schedules = migrateSchedules();
	if (groupRests || schedules || persistedRoutines().some((r) => r.doseKey === undefined)) saveAll();
}

/* ------------------------------- Rehab plan ------------------------------- */

function saveRehabPlan(): void {
	saveRehab(rehab.plan);
}

/** Restore a backed-up plan when there is none now and its routine came back with the backup. */
function importRehab(value: unknown, idMap: Map<string, string>): void {
	if (rehab.plan && rehabRoutine()) return;
	const plan = cleanRehabPlan(value);
	const routineId = plan && idMap.get(plan.routineId);
	const r = routineId ? getRoutine(routineId) : undefined;
	if (!plan || !r) return;
	r.managed = 'rehab';
	rehab.plan = { ...plan, routineId: r.id };
	saveRehabPlan();
	saveAll();
}

/** Kit for picking rehab moves: the basics, what the routine builder remembers, and what other routines use. */
export function rehabKit(): Set<Equipment> {
	const kit = new Set<Equipment>([...BASIC_EQUIPMENT, ...((settings.wizardEquipment ?? []) as Equipment[])]);
	for (const r of routines) if (r.managed !== 'rehab') for (const e of routineEquipment(r)) kit.add(e);
	return kit;
}

/** The plan's routine (undefined if it was deleted). */
export function rehabRoutine(): Routine | undefined {
	return rehab.plan ? routines.find((r) => r.id === rehab.plan!.routineId) : undefined;
}

function areaState(area: RehabArea): RehabAreaState | undefined {
	return rehab.plan?.areas.find((a) => a.area === area);
}

/** Start a plan with these areas at Settle and one daily routine for them all. */
export function startRehab(areas: { area: RehabArea; side?: RehabAreaState['side'] }[]): Routine | null {
	const unique = areas.filter((a, i) => isRehabArea(a.area) && areas.findIndex((b) => b.area === a.area) === i);
	if (!unique.length) return null;
	const today = todayKey();
	const plan: RehabPlan = { started: today, routineId: uid(), areas: unique.map((a) => newAreaState(a.area, today, a.side)) };
	const routine: Routine = {
		id: plan.routineId,
		name: 'Rehab plan',
		createdAt: Date.now(),
		managed: 'rehab',
		stretches: planStretches(plan, [], rehabKit()),
		schedule: { days: [0, 1, 2, 3, 4, 5, 6], times: [], since: today }
	};
	rehab.plan = plan;
	saveRehabPlan();
	addRoutine(routine);
	return routine;
}

/** Make the plan's routine again (after it was deleted), keeping each area's stage. */
export function rebuildRehabRoutine(): Routine | null {
	const plan = rehab.plan;
	if (!plan) return null;
	const existing = rehabRoutine();
	if (existing) return existing;
	const routine: Routine = {
		// Same id, so plays and pain logged against the old routine still count.
		id: plan.routineId,
		name: 'Rehab plan',
		createdAt: Date.now(),
		managed: 'rehab',
		stretches: planStretches(plan, [], rehabKit()),
		schedule: { days: [0, 1, 2, 3, 4, 5, 6], times: [], since: todayKey() }
	};
	plan.routineId = routine.id;
	saveRehabPlan();
	addRoutine(routine);
	return routine;
}

/** Move one area to another stage and re-pick its moves; other areas keep theirs. */
export function setAreaStage(area: RehabArea, to: RehabStage, reason: string): void {
	const plan = rehab.plan;
	const st = areaState(area);
	if (!plan || !st || st.stage === to) return;
	const from = st.stage;
	const today = todayKey();
	st.stage = to;
	st.stageStart = today;
	st.stageAt = Date.now();
	st.answered = undefined;
	st.backAnswered = undefined;
	st.history = [...st.history, { date: today, from, to, reason: reason.slice(0, 200) }].slice(-20);
	const r = rehabRoutine();
	if (r) {
		r.stretches = planStretches(plan, r.stretches, rehabKit(), new Set([area]));
		logChange(r, 'stage', `${areaLabel(area)}: ${stageName(from)} → ${stageName(to)}`, area);
	}
	saveRehabPlan();
	saveAll();
}

/** "Not yet" to moving an area up: asks again in a week. */
export function snoozeArea(area: RehabArea): void {
	const st = areaState(area);
	if (!st) return;
	st.answered = todayKey();
	saveRehabPlan();
	saveAll();
}

/** "Keep going" instead of stepping an area back: asks again in a week. */
export function keepGoingArea(area: RehabArea): void {
	const st = areaState(area);
	if (!st) return;
	st.backAnswered = todayKey();
	saveRehabPlan();
	saveAll();
}

export function setAreaSide(area: RehabArea, side: RehabAreaState['side']): void {
	const st = areaState(area);
	if (!st) return;
	if (side) st.side = side;
	else delete st.side;
	saveRehabPlan();
	saveAll();
}

/** Add an area at Settle; the others keep their moves. */
export function addRehabArea(area: RehabArea, side?: RehabAreaState['side']): void {
	const plan = rehab.plan;
	if (!plan || !isRehabArea(area) || areaState(area)) return;
	plan.areas.push(newAreaState(area, todayKey(), side));
	const r = rehabRoutine();
	if (r) r.stretches = planStretches(plan, r.stretches, rehabKit(), new Set([area]));
	saveRehabPlan();
	saveAll();
}

/** Drop an area and its moves; ends the plan when it was the last one. */
export function removeRehabArea(area: RehabArea): void {
	const plan = rehab.plan;
	if (!plan || !areaState(area)) return;
	if (plan.areas.length <= 1) return endRehab();
	plan.areas = plan.areas.filter((a) => a.area !== area);
	const r = rehabRoutine();
	if (r) r.stretches = planStretches(plan, r.stretches.filter((s) => s.rehabArea !== area), rehabKit(), new Set());
	saveRehabPlan();
	saveAll();
}

/** One small step up (longer holds, more reps) for one area's moves. */
export function stepUpArea(area: RehabArea): DoseChange | null {
	const r = rehabRoutine();
	if (!r) return null;
	const result = progressRoutine(r, (s) => s.rehabArea === area);
	if (result.changes.length === 0) return result;
	r.stretches = result.routine.stretches;
	logChange(r, 'progress', `${areaLabel(area)}: ${result.changes.join('; ')}`, area);
	saveAll();
	return result;
}

/** About a quarter less for one area's moves. */
export function easeArea(area: RehabArea): DoseChange | null {
	const r = rehabRoutine();
	if (!r) return null;
	const result = easeRoutine(r, (s) => s.rehabArea === area);
	if (result.changes.length === 0) return result;
	r.stretches = result.routine.stretches;
	logChange(r, 'ease', `${areaLabel(area)}: ${result.changes.join('; ')}`, area);
	saveAll();
	return result;
}

/**
 * Keep the plan and routines agreeing after routines were swapped wholesale (snapshot restore):
 * only the plan's routine is managed. A missing routine leaves the plan, so Home offers a rebuild.
 */
function reconcileRehab(): void {
	const id = rehab.plan?.routineId;
	for (const r of routines) if (r.managed === 'rehab' && r.id !== id) r.managed = undefined;
	const r = rehabRoutine();
	if (r) r.managed = 'rehab';
}

/** Stop the plan; the routine stays as an ordinary routine. */
export function endRehab(): void {
	const r = rehabRoutine();
	if (r) r.managed = undefined;
	rehab.plan = null;
	saveRehabPlan();
	saveAll();
}
