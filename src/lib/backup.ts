import { exportBackup } from './stores.svelte.ts';
import { showToast } from './toast.svelte.ts';

const LAST_BACKUP_KEY = 'stretchTimer.lastBackup';
const HANDLE_DB = 'stretch-timer-backup';
const HANDLE_STORE = 'handles';
const HANDLE_KEY = 'auto';

type PermissionHandle = FileSystemFileHandle & {
	queryPermission?: (d: { mode: 'readwrite' }) => Promise<PermissionState>;
	requestPermission?: (d: { mode: 'readwrite' }) => Promise<PermissionState>;
	createWritable: () => Promise<FileSystemWritableFileStream>;
};

/** the linked file, while writes to it are allowed */
let fileHandle: PermissionHandle | null = null;
/** a linked file that needs a tap to allow writes again (after a reload, or a failed write) */
let pausedHandle: PermissionHandle | null = null;
/** set once the user links, resumes or unlinks, so a slow restore of the old link can't undo it */
let touched = false;

/** When a backup was last saved anywhere (share, download or linked file), as ms; 0 if never. */
export function lastBackupAt(): number {
	try {
		return Number(localStorage.getItem(LAST_BACKUP_KEY)) || 0;
	} catch {
		return 0;
	}
}

function markBackedUp(): void {
	try {
		localStorage.setItem(LAST_BACKUP_KEY, String(Date.now()));
	} catch {
		/* storage full or blocked: the reminder just shows again */
	}
}

export function backupFilename(): string {
	return `stretch-recovery-backup-${new Date().toISOString().slice(0, 10)}.json`;
}

/**
 * 1-Tap Save to Google Drive / Cloud Storage.
 * On mobile browsers (especially Android Chrome), navigator.share with files
 * triggers the system share sheet containing "Save to Drive", Files, etc.
 * Falls back to standard direct file download if Web Share API is unavailable.
 */
export async function shareToCloudOrDrive(): Promise<{ method: 'share' | 'download'; success: boolean }> {
	const jsonContent = await exportBackup();
	const filename = backupFilename();
	const blob = new Blob([jsonContent], { type: 'application/json' });
	const file = new File([blob], filename, { type: 'application/json' });

	if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
		try {
			await navigator.share({
				title: 'Stretch & Recovery Backup',
				text: 'Offline backup of Stretch & Recovery routines, history and streak.',
				files: [file]
			});
			markBackedUp();
			return { method: 'share', success: true };
		} catch (err) {
			// If user cancelled share sheet, return gracefully without triggering redundant download
			if ((err as Error).name === 'AbortError') {
				return { method: 'share', success: false };
			}
		}
	}

	// Fallback: direct download
	const url = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = url;
	link.download = filename;
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
	markBackedUp();
	return { method: 'download', success: true };
}

/** Share a text file (the share sheet on phones), or download it where sharing files isn't supported. */
export async function shareTextFile(filename: string, text: string, type = 'text/markdown'): Promise<boolean> {
	const file = new File([text], filename, { type });
	if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
		try {
			await navigator.share({ title: filename, files: [file] });
			return true;
		} catch (err) {
			if ((err as Error).name === 'AbortError') return false;
		}
	}
	const url = URL.createObjectURL(file);
	const link = document.createElement('a');
	link.href = url;
	link.download = filename;
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
	return true;
}

/** A filesystem-friendly name: "Wrist rehab" → "wrist-rehab". */
export function slugify(name: string): string {
	return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'routine';
}

/* ------------------------ linked file (desktop Chrome) ------------------------ */

/**
 * File System Access API: link a local backup file on disk / cloud-synced folder
 * that is saved silently whenever data changes.
 */
export function hasFileSystemAccessSupport(): boolean {
	return typeof window !== 'undefined' && 'showSaveFilePicker' in window;
}

export function isFileAutoBackupConnected(): boolean {
	return fileHandle !== null;
}

/** 'on' = saving, 'paused' = linked but needs a tap to resume, 'off' = no file linked. */
export function fileAutoBackupState(): 'on' | 'paused' | 'off' {
	return fileHandle ? 'on' : pausedHandle ? 'paused' : 'off';
}

/** The linked file's name, for display. */
export function linkedFileName(): string | null {
	return (fileHandle ?? pausedHandle)?.name ?? null;
}

function handleDb(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const req = indexedDB.open(HANDLE_DB, 1);
		req.onupgradeneeded = () => req.result.createObjectStore(HANDLE_STORE);
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
}

/** Keep (or forget, with null) the linked file across reloads; handles can be stored in IndexedDB. */
async function storeHandle(handle: FileSystemFileHandle | null): Promise<void> {
	const db = await handleDb();
	await new Promise<void>((resolve, reject) => {
		const tx = db.transaction(HANDLE_STORE, 'readwrite');
		if (handle) tx.objectStore(HANDLE_STORE).put(handle, HANDLE_KEY);
		else tx.objectStore(HANDLE_STORE).delete(HANDLE_KEY);
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
	});
	db.close();
}

async function loadHandle(): Promise<PermissionHandle | null> {
	const db = await handleDb();
	const handle = await new Promise<PermissionHandle | null>((resolve, reject) => {
		const req = db.transaction(HANDLE_STORE).objectStore(HANDLE_STORE).get(HANDLE_KEY);
		req.onsuccess = () => resolve((req.result as PermissionHandle | undefined) ?? null);
		req.onerror = () => reject(req.error);
	});
	db.close();
	return handle;
}

/** Re-link the file chosen in an earlier visit; writes resume at once if the browser still allows them. */
export const fileAutoBackupReady: Promise<void> =
	hasFileSystemAccessSupport() && typeof indexedDB !== 'undefined'
		? loadHandle()
				.then(async (handle) => {
					if (!handle || touched) return;
					const state = await handle.queryPermission?.({ mode: 'readwrite' }).catch(() => 'prompt' as const);
					if (state === 'granted') fileHandle = handle;
					else pausedHandle = handle;
				})
				.catch(() => {})
		: Promise.resolve();

export async function connectFileAutoBackup(): Promise<boolean> {
	if (!hasFileSystemAccessSupport()) return false;
	let handle: PermissionHandle;
	try {
		handle = await (window as unknown as {
			showSaveFilePicker: (options: {
				suggestedName: string;
				types: Array<{ description: string; accept: Record<string, string[]> }>;
			}) => Promise<PermissionHandle>;
		}).showSaveFilePicker({
			suggestedName: `stretch-recovery-autobackup.json`,
			types: [
				{
					description: 'JSON Backup File',
					accept: { 'application/json': ['.json'] }
				}
			]
		});
	} catch {
		return false;
	}
	touched = true;
	fileHandle = handle;
	pausedHandle = null;
	await storeHandle(handle).catch(() => {});
	return autoSaveToFileHandle();
}

/** Allow writes to the linked file again (needs a tap: browsers ask for permission after a reload). */
export async function resumeFileAutoBackup(): Promise<boolean> {
	const handle = pausedHandle ?? fileHandle;
	if (!handle) return false;
	const state = await handle.requestPermission?.({ mode: 'readwrite' }).catch(() => 'denied' as const);
	if (state && state !== 'granted') return false;
	touched = true;
	fileHandle = handle;
	pausedHandle = null;
	return autoSaveToFileHandle();
}

export function disconnectFileAutoBackup(): void {
	touched = true;
	fileHandle = null;
	pausedHandle = null;
	void storeHandle(null).catch(() => {});
}

let writing: Promise<boolean> | null = null;
let again = false;

async function writeOnce(): Promise<boolean> {
	const handle = fileHandle;
	if (!handle) return false;
	try {
		const json = await exportBackup();
		const writable = await handle.createWritable();
		await writable.write(json);
		await writable.close();
		markBackedUp();
		return true;
	} catch {
		// Keep the link but stop writing until it's resumed, and say so rather than failing silently.
		if (fileHandle === handle) {
			fileHandle = null;
			pausedHandle = handle;
			showToast('Backup file couldn’t be saved. Auto-backup is paused; resume it in Settings.');
		}
		return false;
	}
}

/**
 * Save the latest data to the linked file. Calls that arrive while a save is running are
 * folded into one more save afterwards, so writes never overlap and the file ends up current.
 */
export function autoSaveToFileHandle(): Promise<boolean> {
	if (!fileHandle) return Promise.resolve(false);
	if (writing) {
		again = true;
		return writing;
	}
	writing = (async () => {
		let ok = await writeOnce();
		while (again && fileHandle) {
			again = false;
			ok = await writeOnce();
		}
		again = false;
		writing = null;
		return ok;
	})();
	return writing;
}

/* ----------------------------- backup reminder ----------------------------- */

const REMIND_AFTER_MS = 7 * 86_400_000;

/** After a workout: offer a one-tap backup when the last one is over a week old and no file is linked. */
export function maybeRemindBackup(): void {
	if (fileHandle) return;
	if (Date.now() - lastBackupAt() < REMIND_AFTER_MS) return;
	showToast(lastBackupAt() ? 'No backup this week.' : 'Your data is only on this device.', {
		action: 'Back up',
		onAction: () => void shareToCloudOrDrive().catch(() => showToast('Backup couldn’t be saved. Try again from Settings.')),
		duration: 8000
	});
}
