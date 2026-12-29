export type Side = 'left' | 'right';

export interface Stretch {
	id: string;
	name: string;
	description: string;
	/** one = single duration, two = left/right sides sharing this duration */
	sides: 'one' | 'two';
	durationSeconds: number;
	/** 'hold' (timed, the default when undefined) or 'reps' (count reps at a tempo) */
	mode?: 'hold' | 'reps';
	/** reps mode: number of reps (1-50) */
	reps?: number;
	/** reps mode: seconds per rep, i.e. tempo (1-20); the up and down phases together */
	repSeconds?: number;
	/** reps mode: seconds of the up (lifting) phase; the rest of repSeconds is the down phase. Unset = even split */
	upSeconds?: number;
	/** free-text load, e.g. 'red band' or '1 kg' (reps or holds) */
	load?: string;
	/** repeat block this move belongs to (see Routine.groups); members of a block sit next to each other */
	groupId?: string;
	/** a manual rest (seconds) after this move, played in place of the automatic break; unset/0 = none */
	restAfter?: number;
	/** sets of this move done back to back, with the routine's break between them; 1 (default) to 10 */
	sets?: number;
	/** key into the IndexedDB photo store, null when no photo */
	photoId: string | null;
	/** key for stock illustration (e.g. 'cat-cow', 'childs-pose') */
	iconKey?: string;
	/** muscle keys from muscles.ts the user picked; undefined = use the library entry's */
	muscles?: string[];
	/** rehab plan area this move belongs to (plan routine only) */
	rehabArea?: RehabArea;
}

export type MovementType =
	| 'all'
	| 'static'
	| 'dynamic'
	| 'isometrics'
	| 'eccentrics'
	| 'calisthenics'
	| 'mobility'
	| 'yoga'
	| 'cardio';

export type MovementPosition = 'all' | 'standing' | 'seated' | 'floor';

export type BodyArea = 'all' | 'upper-body' | 'spine' | 'hips' | 'legs' | 'full-body';

export type StockCategory = BodyArea;

export interface StockStretch {
	id: string;
	name: string;
	type: 'static' | 'dynamic' | 'isometrics' | 'eccentrics' | 'calisthenics' | 'mobility' | 'yoga' | 'cardio';
	position: 'standing' | 'seated' | 'floor';
	area: 'upper-body' | 'spine' | 'hips' | 'legs' | 'full-body';
	category?: 'upper-body' | 'spine' | 'hips' | 'legs' | 'full-body';
	description: string;
	sides: 'one' | 'two';
	defaultSeconds: number;
	/** rep-based move: default rep count (defaultSeconds is kept as a fallback) */
	defaultReps?: number;
	/** rep-based move: seconds per rep */
	repSeconds?: number;
	/** Default duration of the active phase for exercises with a prescribed hold. */
	defaultUpSeconds?: number;
	iconKey: string;
}

export interface RepeatGroup {
	id: string;
	/** times the block plays, 2-20 */
	rounds: number;
	/** rest between rounds (5-600 s), played instead of the automatic break; 0/absent = off. The last move's
	 * own rest (restAfter) plays once, after the whole block. */
	restBetween?: number;
}

export interface Routine {
	id: string;
	name: string;
	stretches: Stretch[];
	createdAt: number;
	breakSeconds?: number;
	/** how many times to play the full set; 1 (default) = once, no repeats */
	sets?: number;
	/** repeat blocks: consecutive moves sharing a groupId are played together `rounds` times */
	groups?: RepeatGroup[];
	/** fixed weekdays (and optional times) to do this routine */
	schedule?: RoutineSchedule;
	/** flexible goal: N plays a week on any days ('day' is migrated into schedule on load) */
	frequency?: RoutineFrequency;
	/** 'YYYY-MM-DD' for each finished play, one entry per play, last four weeks only */
	completions?: string[];
	/** if-then habit cue: the existing habit this routine follows, e.g. 'pour my morning coffee' */
	cue?: string;
	/** the if-then plan B for a busy or sore day: a 2-minute micro-break (the default) or the gentle version */
	fallback?: 'micro' | 'gentle';
	/**
	 * how 'Step up' progresses: undefined = holds +5s, reps +2 up to 15; 'reps-load' (1HP TNET) = reps +2 up to 25,
	 * then the load goes up a little (0.5 kg / 1 lb) and reps drop back to 12; offered at most once a week.
	 */
	progression?: 'reps-load';
	/** 'YYYY-MM-DD' the last "ready to progress?" prompt was answered, so it waits a fortnight */
	progressAnswered?: string;
	/** 'YYYY-MM-DD' the last "ease off?" prompt was answered (eased or dismissed), so it waits a week */
	easeAnswered?: string;
	/** dose changes made from the progress and ease prompts, oldest first, last ten only */
	history?: RoutineChange[];
	/** 'rehab' = the rehab plan's routine; its moves are re-picked when an area changes stage */
	managed?: 'rehab';
	/** fingerprint of the current doses (holds, reps, sets, loads), to notice any change however it's made */
	doseKey?: string;
	/** 'YYYY-MM-DD' the doses last changed: sessions since then are "at this dose" */
	doseSince?: string;
	/** ms the dose last changed, so plays earlier that same day count toward the old dose */
	doseAt?: number;
	/** the last few doses before this one, so changing straight back (same day) restores their count */
	prevDoses?: { key: string; since?: string; at?: number }[];
}

export interface RoutineChange {
	/** 'YYYY-MM-DD' */
	date: string;
	/** 'progress' = longer holds / more reps, 'set' = an extra set, 'ease' = lighter, 'stage' = rehab stage change */
	kind: 'progress' | 'set' | 'ease' | 'stage';
	note: string;
	/** rehab area the change applied to; undefined = the whole routine */
	area?: RehabArea;
	/** ms timestamp (absent in older entries) */
	at?: number;
}

/* ------------------------------- rehab plan ------------------------------- */

export type RehabArea = 'tennis-elbow' | 'golfers-elbow' | 'wrist-hand' | 'thumb' | 'neck' | 'shoulder' | 'chest-upper-back';

export type RehabStage = 1 | 2 | 3 | 4;

export interface RehabAreaState {
	area: RehabArea;
	/** which side hurts; undefined = both or not set */
	side?: 'left' | 'right' | 'both';
	stage: RehabStage;
	/** 'YYYY-MM-DD' this stage began */
	stageStart: string;
	/** ms timestamp of the stage change, so sessions earlier that day don't count */
	stageAt?: number;
	/** 'YYYY-MM-DD' "not yet" was last answered to moving up */
	answered?: string;
	/** 'YYYY-MM-DD' "keep going" was last answered to stepping back */
	backAnswered?: string;
	/** stage changes, oldest first */
	history: { date: string; from: RehabStage; to: RehabStage; reason: string }[];
}

export interface RehabPlan {
	/** 'YYYY-MM-DD' */
	started: string;
	routineId: string;
	areas: RehabAreaState[];
}

export interface RoutineSchedule {
	/** Date.getDay() values: 0 = Sunday */
	days: number[];
	/** 'HH:MM' local times, sorted; empty = once, any time of day */
	times: string[];
	/** 'YYYY-MM-DD' the schedule was set up, so reviews skip days before it */
	since?: string;
}

export interface RoutineFrequency {
	per: 'day' | 'week';
	times: number;
	/** 'YYYY-MM-DD' the goal was set, so reviews skip weeks before it */
	since?: string;
}

export interface PainEntry {
	/** 'YYYY-MM-DD' */
	date: string;
	/** 0 = no pain, 10 = worst */
	score: number;
	routineId: string | null;
	at: number;
	/** logged after the gentle version, so it doesn't count toward progressing */
	gentle?: boolean;
	/** where it hurts (coarse); derived from `spots` when those exist */
	areas?: PainArea[];
	/** journal detail: each sore spot with its own score; `score` is then their max */
	spots?: PainSpotEntry[];
	/** preset cause ids (painSpots.ts) or custom text */
	causes?: string[];
	/** preset "what helped" ids or custom text */
	helped?: string[];
	note?: string;
	/** symptoms woke them in the night (logged in the journal; counted with nerve symptoms) */
	night?: boolean;
}

export type PainSide = 'left' | 'right';

export type PainType = 'aching' | 'sharp' | 'burning' | 'stiff' | 'throbbing' | 'shooting' | 'tingling' | 'numb' | 'weak' | 'cramping';

export interface PainSpotEntry {
	/** a PAIN_SPOTS id */
	spot: string;
	/** set for sided spots only */
	side?: PainSide;
	score: number;
	types?: PainType[];
}

export type PainArea =
	| 'head-jaw'
	| 'upper-arm'
	| 'thigh'
	| 'calf-shin'
	| 'wrist-hand'
	| 'thumb'
	| 'fingers'
	| 'forearm-elbow'
	| 'neck'
	| 'shoulder'
	| 'chest'
	| 'upper-back'
	| 'lower-back'
	| 'hip'
	| 'knee'
	| 'ankle-foot';

/**
 * Patient-Specific Functional Scale check-in: up to three activities the user finds hard,
 * each rated 0 (can't do it) to 10 (as well as before the problem).
 */
export interface FunctionCheck {
	/** 'YYYY-MM-DD' */
	date: string;
	at: number;
	items: { activity: string; score: number }[];
	/** answered yes to the red-flag question (new or spreading numbness, weakness, dropping things) */
	flag?: boolean;
}

/** A user-defined measure (e.g. sit and reach) logged over time, one entry per day. */
export interface ProgressCheck {
	id: string;
	name: string;
	unit: string;
	better: 'higher' | 'lower';
	/** 'YYYY-MM-DD' */
	created: string;
	archived?: boolean;
	/** oldest first */
	entries: { date: string; at: number; value: number }[];
}

/** Next-morning check after a session (pain-monitoring model): how it compares with before. */
export interface MorningCheck {
	/** 'YYYY-MM-DD' of the morning */
	date: string;
	verdict: 'better' | 'same' | 'worse';
	at: number;
}

export type Theme = 'light' | 'dark' | 'system';

export interface Settings {
	/** custom pain-journal causes, remembered as chips */
	customCauses?: string[];
	/** custom pain-journal "what helped" values, remembered as chips */
	customHelped?: string[];
	/** library stretch ids starred in the picker */
	favouriteStretches?: string[];
	/** library stretch ids most recently added from the picker, newest first */
	recentStretches?: string[];
	theme: Theme;
	/** Volume for timer sounds and spoken cues, from 0 (muted) to 100. */
	audioVolume: number;
	beepStart: boolean;
	beepSideSwitch: boolean;
	beepCountdown: boolean;
	/** rep beeps: a high click as each rep's up phase starts and a lower click as the down phase starts */
	beepReps: boolean;
	/** legacy rep metronome toggle; up/down clicks are now part of beepReps */
	metronome: boolean;
	beepFinish: boolean;
	/** spoken cues (move name, switch sides, rest, every fifth rep); off by default */
	voiceCues: boolean;
	/** short vibration as each move, side or rest starts; off by default */
	vibrate: boolean;
	breaksEnabled: boolean;
	breakSeconds: number;
	/** which side two-sided moves start on; left when unset */
	firstSide?: 'left' | 'right';
	testingMode: boolean;
	playbackSpeed: number;
	/** after a workout, offer a one-tap backup when the last one is over a week old */
	autoBackupOnFinish: boolean;
	/** daily Android reminder via Periodic Background Sync */
	reminderEnabled: boolean;
	/** earliest hour of the day (0-23) to remind */
	reminderHour: number;
	/** legacy one-routine-per-weekday plan (Sunday first); moved into routine schedules on load */
	weekPlan?: (string | null)[];
	/** Monday of the week whose review card was dismissed */
	reviewDismissed?: string;
	/** Monday of the week whose rising-pain card was dismissed */
	trendDismissed?: string;
	/** 'YYYY-MM-DD' the "worth getting checked" card was dismissed; it stays quiet for four weeks */
	notImprovingDismissed?: string;
	/** 'YYYY-MM-DD' the task check-in card was put off ("Later"); it comes back the next day */
	functionSnoozed?: string;
	/** the Home "start a rehab plan" nudge was closed */
	rehabNudgeDismissed?: boolean;
	/** first-run setup finished or skipped */
	onboarded?: boolean;
	/** equipment ticked in the routine builder, remembered for next time (Equipment ids) */
	wizardEquipment?: string[];
	/** 'YYYY-MM-DD' the fresh-start card was closed (see freshStart in habits.ts) */
	freshStartDismissed?: string;
	/** Monday of the week whose tip card was dismissed */
	tipDismissed?: string;
	/* Optional features, all on by default; each can be switched off in Settings. */
	/** 0-10 pain score after routines, pain zones, and the pain chart on Stats */
	painTracking: boolean;
	/** Better / Same / Worse question the morning after a routine */
	morningCheck: boolean;
	/** card when pain rises week on week */
	painAlerts: boolean;
	/** "Ready to progress?" prompt in the routine editor and after a session */
	progressPrompts: boolean;
	/** days played at the same dose, with little pain, before a step up is suggested (default 6) */
	progressAfter?: number;
	/** last week's summary card on Home */
	weeklyReview: boolean;
	/** fortnightly "how are everyday tasks?" check-in (PSFS) on Home */
	functionChecks: boolean;
	/** main reason for using the app, picked in onboarding; undefined = recovery (the original behaviour) */
	goal?: AppGoal;
	/** workday micro-break nudges while the app is open */
	breakNudges?: boolean;
	/** minutes between nudges */
	breakNudgeMinutes?: number;
	/** work hours 'HH:MM' */
	breakNudgeStart?: string;
	breakNudgeEnd?: string;
	/** weekdays nudges run on, 0 = Sunday */
	breakNudgeDays?: number[];
	/** current flare-up, if any */
	flare?: Flare;
	/** 'YYYY-MM-DD' of a day marked as a bad day: gentle versions for the rest of it */
	badDay?: string;
	/** finished flare-ups, newest last */
	flares?: Flare[];
}

export type AppGoal = 'recovery' | 'prevention' | 'flexibility' | 'strength';

/** better = answered Better at a check-in; ended = closed by hand */
export type FlareOutcome = 'better' | 'ended';

export interface Flare {
	/** YYYY-MM-DD it started */
	start: string;
	/** ms timestamp it started (for the 48h check-in) */
	at: number;
	/** YYYY-MM-DD it ended */
	end?: string;
	outcome?: FlareOutcome;
	/** ms timestamp the next "how is it?" check-in is due */
	checkAt: number;
	/** routine ids eased one step while flaring */
	eased?: string[];
}

/** One played session, kept for the history on Stats. */
export interface SessionEntry {
	/** YYYY-MM-DD */
	date: string;
	/** ms timestamp */
	at: number;
	routineId: string;
	name: string;
	/** seconds actually played */
	seconds: number;
	gentle?: boolean;
	partial?: boolean;
	/** names of the moves played (reached, when ended early) */
	moves?: string[];
	/** muscle groups those moves work (muscles.ts keys) */
	muscles?: string[];
	/** moves with a load set (dumbbell, band…) and the load used, for the load history on Stats */
	loads?: { name: string; load: string }[];
	/** seconds of work each muscle group got (muscles.ts keys), for the journal's muscle totals */
	work?: Record<string, number>;
	/** how the session felt, answered on the finish screen */
	feel?: SessionFeel;
}

export type SessionFeel = 'easy' | 'right' | 'hard';

export interface StorageSnapshot {
	id: string;
	timestamp: number;
	routineCount: number;
	streakDays: number;
	routines: Routine[];
	streak: StreakState;
}

export interface StreakState {
	/** Days that count toward the streak, including repairs, as 'YYYY-MM-DD', sorted ascending. */
	completedDates: string[];
	/** Dates filled in with a reserve day, sorted ascending. */
	repairedDates: string[];
	/** streak fixers already spent on repairs */
	fixersUsed: number;
}

export type SegmentKind = 'stretch' | 'break';

export interface Segment {
	kind: SegmentKind;
	stretch: Stretch | null;
	side: Side | null;
	/** the second side of a two-sided move */
	switched?: boolean;
	seconds: number;
	label: string;
	/** reps segments: total reps */
	reps?: number;
	/** reps segments: seconds per rep */
	repSeconds?: number;
	/** reps segments: seconds of each rep's up phase (the rest is the down phase) */
	upSeconds?: number;
	/** 1-based round of the repeat block this move is in */
	round?: number;
	rounds?: number;
	/** 1-based set of this move when the move has its own sets */
	moveSet?: number;
	moveSets?: number;
	/** 1-based set number when the routine repeats */
	set?: number;
	totalSets?: number;
	/** the get-ready rest before the first stretch */
	intro?: boolean;
}
