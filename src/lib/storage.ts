import type { RehabPlan, ProgressCheck, FunctionCheck, MorningCheck, PainEntry, SessionEntry, Routine, Segment, Settings, StreakState, StorageSnapshot } from './types.ts';

const ROUTINES_KEY = 'stretchTimer.routines';
const SETTINGS_KEY = 'stretchTimer.settings';
const STREAK_KEY = 'stretchTimer.streak';
const SNAPSHOTS_KEY = 'stretchTimer.snapshots';
const PAIN_KEY = 'stretchTimer.pain';
const SESSIONS_KEY = 'stretchTimer.sessions';
const MORNING_KEY = 'stretchTimer.morning';
const FUNCTION_KEY = 'stretchTimer.function';
const PROGRESS_KEY = 'stretchTimer.progressChecks';
const REHAB_KEY = 'stretchTimer.rehab';
const RESUME_KEY = 'stretchTimer.resume';
const PHOTO_DB = 'stretch-timer';
const PHOTO_STORE = 'photos';

export const defaultSettings: Settings = {
	theme: 'system',
	audioVolume: 100,
	beepStart: true,
	beepSideSwitch: true,
	beepCountdown: true,
	beepReps: true,
	metronome: false,
	beepFinish: true,
	voiceCues: false,
	vibrate: false,
	breaksEnabled: true,
	breakSeconds: 5,
	testingMode: false,
	playbackSpeed: 1,
	autoBackupOnFinish: false,
	reminderEnabled: false,
	reminderHour: 18,
	painTracking: true,
	morningCheck: true,
	painAlerts: true,
	progressPrompts: true,
	weeklyReview: true,
	functionChecks: true
};

export const defaultStreak: StreakState = { completedDates: [], repairedDates: [], fixersUsed: 0 };

function loadJSON<T>(key: string, fallback: T): T {
	try {
		const raw = localStorage.getItem(key);
		return raw ? (JSON.parse(raw) as T) : fallback;
	} catch {
		return fallback;
	}
}

function saveJSON(key: string, value: unknown): void {
	try {
		localStorage.setItem(key, JSON.stringify(value));
	} catch {
		// storage full or unavailable — keep app running
	}
}

export function loadRoutines(): Routine[] {
	return loadJSON<Routine[]>(ROUTINES_KEY, []);
}
export function saveRoutines(routines: Routine[]): void {
	saveJSON(ROUTINES_KEY, routines);
}

export function loadSettings(): Settings {
	const settings = { ...defaultSettings, ...loadJSON<Partial<Settings>>(SETTINGS_KEY, {}) };
	settings.audioVolume = Number.isFinite(settings.audioVolume)
		? Math.max(0, Math.min(100, Math.round(settings.audioVolume)))
		: defaultSettings.audioVolume;
	return settings;
}
export function saveSettings(settings: Settings): void {
	saveJSON(SETTINGS_KEY, settings);
}

export function loadPain(): PainEntry[] {
	return loadJSON<PainEntry[]>(PAIN_KEY, []);
}
export function savePain(entries: PainEntry[]): void {
	saveJSON(PAIN_KEY, entries);
}

export function loadSessions(): SessionEntry[] {
	return loadJSON<SessionEntry[]>(SESSIONS_KEY, []);
}
/** Keeps only the newest 1000. */
export function saveSessions(entries: SessionEntry[]): void {
	saveJSON(SESSIONS_KEY, entries.slice(-1000));
}

export function loadMorningChecks(): MorningCheck[] {
	return loadJSON<MorningCheck[]>(MORNING_KEY, []);
}
export function saveMorningChecks(checks: MorningCheck[]): void {
	saveJSON(MORNING_KEY, checks);
}

export function loadFunctionChecks(): FunctionCheck[] {
	return loadJSON<FunctionCheck[]>(FUNCTION_KEY, []);
}
export function saveFunctionChecks(checks: FunctionCheck[]): void {
	saveJSON(FUNCTION_KEY, checks);
}

export function loadProgressChecks(): ProgressCheck[] {
	const raw = loadJSON<unknown>(PROGRESS_KEY, []);
	if (!Array.isArray(raw)) return [];
	const out: ProgressCheck[] = [];
	for (const c of raw) {
		if (!c || typeof c !== 'object' || typeof c.id !== 'string' || typeof c.name !== 'string' || !Array.isArray(c.entries)) continue;
		out.push({
			id: c.id,
			name: c.name,
			unit: typeof c.unit === 'string' ? c.unit : '',
			better: c.better === 'lower' ? 'lower' : 'higher',
			created: typeof c.created === 'string' ? c.created : '',
			...(c.archived === true && { archived: true }),
			entries: c.entries.filter(
				(e: unknown): e is ProgressCheck['entries'][number] =>
					!!e && typeof (e as { date?: unknown }).date === 'string' && Number.isFinite((e as { value?: unknown }).value)
			)
		});
	}
	return out;
}
export function saveProgressChecks(checks: ProgressCheck[]): void {
	saveJSON(PROGRESS_KEY, checks);
}

const REHAB_AREA_IDS = ['tennis-elbow', 'golfers-elbow', 'wrist-hand', 'thumb', 'neck', 'shoulder', 'chest-upper-back'];
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isStage = (v: unknown): v is 1 | 2 | 3 | 4 => v === 1 || v === 2 || v === 3 || v === 4;

/** A stored or backed-up rehab plan, if it looks valid (bad areas are dropped). */
export function cleanRehabPlan(raw: unknown): RehabPlan | null {
	if (!raw || typeof raw !== 'object') return null;
	const p = raw as Record<string, unknown>;
	if (!isDay(p.started) || typeof p.routineId !== 'string' || !Array.isArray(p.areas)) return null;
	const areas: RehabPlan['areas'] = [];
	for (const a of p.areas) {
		if (!a || typeof a !== 'object') continue;
		const { area, side, stage, stageStart, stageAt, answered, backAnswered, history } = a as Record<string, unknown>;
		if (typeof area !== 'string' || !REHAB_AREA_IDS.includes(area) || areas.some((x) => x.area === area)) continue;
		if (!isStage(stage) || !isDay(stageStart)) continue;
		areas.push({
			area: area as RehabPlan['areas'][number]['area'],
			stage,
			stageStart,
			...((side === 'left' || side === 'right' || side === 'both') && { side }),
			...(typeof stageAt === 'number' && Number.isFinite(stageAt) && { stageAt }),
			...(isDay(answered) && { answered }),
			...(isDay(backAnswered) && { backAnswered }),
			history: Array.isArray(history)
				? history
						.filter((h) => h && isDay(h.date) && isStage(h.from) && isStage(h.to))
						.map((h) => ({ date: h.date, from: h.from, to: h.to, reason: typeof h.reason === 'string' ? h.reason.slice(0, 200) : '' }))
						.slice(-20)
				: []
		});
	}
	return areas.length ? { started: p.started, routineId: p.routineId, areas } : null;
}

export function loadRehab(): RehabPlan | null {
	return cleanRehabPlan(loadJSON<unknown>(REHAB_KEY, null));
}
export function saveRehab(plan: RehabPlan | null): void {
	if (plan) saveJSON(REHAB_KEY, plan);
	else {
		try {
			localStorage.removeItem(REHAB_KEY);
		} catch {
			// unavailable
		}
	}
}

export function loadStreak(): StreakState {
	const stored = loadJSON<Partial<StreakState>>(STREAK_KEY, {});
	return {
		...defaultStreak,
		...stored,
		completedDates: stored.completedDates ?? [],
		repairedDates: stored.repairedDates ?? []
	};
}
export function saveStreak(streak: StreakState): void {
	saveJSON(STREAK_KEY, streak);
}

/* ------------------------------------------------------------------ */
/* Persistent Storage API                                             */
/* ------------------------------------------------------------------ */

export async function requestPersistentStorage(): Promise<boolean> {
	if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
		try {
			return await navigator.storage.persist();
		} catch {
			return false;
		}
	}
	return false;
}

export async function checkStoragePersistence(): Promise<boolean> {
	if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persisted) {
		try {
			return await navigator.storage.persisted();
		} catch {
			return false;
		}
	}
	return false;
}

/* ------------------------------------------------------------------ */
/* Local Rolling Auto-Snapshots (Protection against accidental loss)  */
/* ------------------------------------------------------------------ */

const MAX_SNAPSHOTS = 5;

export function loadSnapshots(): StorageSnapshot[] {
	return loadJSON<StorageSnapshot[]>(SNAPSHOTS_KEY, []);
}

export function saveSnapshots(snapshots: StorageSnapshot[]): void {
	saveJSON(SNAPSHOTS_KEY, snapshots.slice(0, MAX_SNAPSHOTS));
}

export function recordSnapshot(routines: Routine[], streak: StreakState): void {
	const snapshots = loadSnapshots();
	const newSnapshot: StorageSnapshot = {
		id: `snap-${Date.now()}`,
		timestamp: Date.now(),
		routineCount: routines.length,
		streakDays: streak.completedDates.length,
		routines: JSON.parse(JSON.stringify(routines)),
		streak: JSON.parse(JSON.stringify(streak))
	};
	// Avoid duplicate identical snapshots in succession
	if (snapshots.length > 0) {
		const latest = snapshots[0];
		if (
			latest.routineCount === newSnapshot.routineCount &&
			latest.streakDays === newSnapshot.streakDays &&
			JSON.stringify(latest.routines) === JSON.stringify(newSnapshot.routines) &&
			JSON.stringify(latest.streak) === JSON.stringify(newSnapshot.streak)
		) {
			return;
		}
	}
	snapshots.unshift(newSnapshot);
	saveSnapshots(snapshots);
}

export function clearSnapshots(): void {
	try {
		localStorage.removeItem(SNAPSHOTS_KEY);
	} catch {}
}

/* ------------------------------------------------------------------ */
/* Photo storage (IndexedDB — the web equivalent of app-private files) */
/* ------------------------------------------------------------------ */

let dbPromise: Promise<IDBDatabase> | null = null;

function getPhotoDB(): Promise<IDBDatabase> {
	if (dbPromise) return dbPromise;
	dbPromise = new Promise((resolve, reject) => {
		const req = indexedDB.open(PHOTO_DB, 1);
		req.onupgradeneeded = () => {
			if (!req.result.objectStoreNames.contains(PHOTO_STORE)) {
				req.result.createObjectStore(PHOTO_STORE);
			}
		};
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
	return dbPromise;
}

function idbRequest<T>(req: IDBRequest<T>): Promise<T> {
	return new Promise((resolve, reject) => {
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
}

export async function savePhotoData(id: string, dataUrl: string): Promise<void> {
	const db = await getPhotoDB();
	await new Promise<void>((resolve, reject) => {
		const tx = db.transaction(PHOTO_STORE, 'readwrite');
		tx.objectStore(PHOTO_STORE).put(dataUrl, id);
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
	});
}

export async function getPhotoData(id: string): Promise<string | null> {
	const db = await getPhotoDB();
	const req = idbRequest(db.transaction(PHOTO_STORE, 'readonly').objectStore(PHOTO_STORE).get(id));
	return (await req) as string | null;
}

export async function deletePhotoData(id: string): Promise<void> {
	const db = await getPhotoDB();
	await new Promise<void>((resolve, reject) => {
		const tx = db.transaction(PHOTO_STORE, 'readwrite');
		tx.objectStore(PHOTO_STORE).delete(id);
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
	});
}

/**
 * Read an image file (Photo Picker equivalent) and return a downscaled
 * JPEG data URL so app-private storage stays small.
 */
export function downscaleImage(file: File, maxDim = 1024): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onerror = () => reject(new Error('Could not read file'));
		reader.onload = () => {
			const img = new Image();
			img.onerror = () => reject(new Error('Not a valid image'));
			img.onload = () => {
				const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
				const w = Math.max(1, Math.round(img.width * scale));
				const h = Math.max(1, Math.round(img.height * scale));
				const canvas = document.createElement('canvas');
				canvas.width = w;
				canvas.height = h;
				const ctx = canvas.getContext('2d');
				if (!ctx) {
					reject(new Error('Canvas unavailable'));
					return;
				}
				ctx.drawImage(img, 0, 0, w, h);
				resolve(canvas.toDataURL('image/jpeg', 0.85));
			};
			img.src = String(reader.result);
		};
		reader.readAsDataURL(file);
	});
}

/** An interrupted routine run, so it can be picked up where it left off. */
export interface ResumeState {
	routineId: string;
	/** the routine as played (gentle already applied) */
	routine: Routine;
	gentle: boolean;
	index: number;
	/** seconds left in the segment at `index` */
	remaining: number;
	played: number;
	savedAt: number;
	/** the timeline as played (with any +15s), so a later settings change can't shift `index` */
	segments?: Segment[];
	/** planned segment lengths, for restart */
	base?: number[];
}

export function loadResume(): ResumeState | null {
	try {
		const raw = localStorage.getItem(RESUME_KEY);
		if (!raw) return null;
		const s = JSON.parse(raw) as ResumeState;
		return s && typeof s.routineId === 'string' && s.routine && Array.isArray(s.routine.stretches) ? s : null;
	} catch {
		return null;
	}
}
export function saveResume(state: ResumeState): void {
	try {
		localStorage.setItem(RESUME_KEY, JSON.stringify(state));
	} catch {
		// storage full or unavailable
	}
}
export function clearResume(): void {
	try {
		localStorage.removeItem(RESUME_KEY);
	} catch {
		// ignore
	}
}
