<script lang="ts">
	import { onMount } from 'svelte';
	import { playCue, speak, vibrate } from '$lib/audio';
	import {
		addTestFixer,
		applyFixer,
		clearStreakHistory,
		exportBackup,
		importBackup,
		restoreFromSnapshot,
		routines,
		saveAll,
		seedTestRoutines,
		setGoal,
		settings,
		simulateBrokenStreak,
		simulateStreak,
		streak,
		updateSettings
	} from '$lib/stores.svelte';
	import {
		currentStreak,
		fixersAvailable,
		repairGap,
		canRepairStreak
	} from '$lib/streak';
	import {
		checkStoragePersistence,
		clearSnapshots,
		loadSnapshots,
		requestPersistentStorage
	} from '$lib/storage';
	import {
		connectFileAutoBackup,
		disconnectFileAutoBackup,
		resumeFileAutoBackup,
		fileAutoBackupState,
		fileAutoBackupReady,
		linkedFileName,
		lastBackupAt,
		hasFileSystemAccessSupport,
		shareTextFile,
		shareToCloudOrDrive
	} from '$lib/backup';
	import { routinesToMarkdown } from '$lib/markdown';
	import { type AppGoal, type StorageSnapshot, type Theme } from '$lib/types';
	import { NUDGE_DEFAULTS } from '$lib/breakNudges';
	import { allowNudgeNotifications } from '$lib/breakNudge.svelte';
	import { pwa } from '$lib/pwa.svelte';
	import Segmented from '$lib/components/Segmented.svelte';
	import Stepper from '$lib/components/Stepper.svelte';
	import { PROGRESS_AFTER_DEFAULT } from '$lib/recovery';
	import Toggle from '$lib/components/Toggle.svelte';
	import { showToast } from '$lib/toast.svelte';
	import { disableReminder, enableReminder, reminderSupport } from '$lib/reminders';

	let isPersistent = $state(false);
	let fileBackup = $state<'on' | 'paused' | 'off'>('off');
	let linkedName = $state<string | null>(null);
	let lastBackup = $state(0);

	function refreshBackupState(): void {
		fileBackup = fileAutoBackupState();
		linkedName = linkedFileName();
		lastBackup = lastBackupAt();
	}
	let snapshots = $state<StorageSnapshot[]>([]);

	const currentStreakNum = $derived(currentStreak(streak));
	const fixersAvailableNum = $derived(fixersAvailable(streak));
	const activeGap = $derived(repairGap(streak));
	const canRepair = $derived(canRepairStreak(streak));

	onMount(async () => {
		isPersistent = await checkStoragePersistence();
		refreshBackupState();
		await fileAutoBackupReady;
		refreshBackupState();
		refreshSnapshots();
	});

	const reminderAvailability = reminderSupport();

	const goalChoices: { value: AppGoal; label: string }[] = [
		{ value: 'recovery', label: 'Recover from pain or RSI' },
		{ value: 'prevention', label: 'Prevent desk strain' },
		{ value: 'flexibility', label: 'Flexibility & mobility' },
		{ value: 'strength', label: 'Strength & stability' }
	];
	let goalValue = $state<AppGoal>(settings.goal ?? 'recovery');

	function changeGoal(): void {
		const wasRecovery = (settings.goal ?? 'recovery') === 'recovery';
		setGoal(goalValue);
		if (wasRecovery !== (goalValue === 'recovery'))
			showToast(goalValue === 'recovery' ? 'Pain tracking and check-ins are on' : 'Pain tracking and check-ins are off. Switch any back on below.');
	}

	const weekdayLetters = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
	const weekdayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
	/** Monday first */
	const weekdayOrder = [1, 2, 3, 4, 5, 6, 0];
	const nudgeDays = $derived(settings.breakNudgeDays ?? NUDGE_DEFAULTS.days);
	let notifyState = $state<NotificationPermission | 'unsupported'>(
		typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
	);

	function toggleNudgeDay(day: number): void {
		const next = nudgeDays.includes(day) ? nudgeDays.filter((d) => d !== day) : [...nudgeDays, day].sort();
		updateSettings({ breakNudgeDays: next });
	}

	function setNudgeTime(key: 'breakNudgeStart' | 'breakNudgeEnd', value: string): void {
		if (/^\d{2}:\d{2}$/.test(value)) updateSettings({ [key]: value });
	}

	async function allowNotifications(): Promise<void> {
		notifyState = await allowNudgeNotifications();
		if (notifyState === 'denied') notify('Notifications are blocked. Allow them in your browser’s site settings.');
	}

	function hourLabel(h: number): string {
		if (h === 0) return '12 am';
		if (h === 12) return '12 pm';
		return h < 12 ? `${h} am` : `${h - 12} pm`;
	}

	async function toggleReminder(): Promise<void> {
		if (settings.reminderEnabled) {
			const problem = await enableReminder();
			if (problem) {
				settings.reminderEnabled = false;
				notify(problem);
			}
		} else {
			await disableReminder();
		}
		saveAll();
	}

	function notify(message: string): void {
		showToast(message);
	}

	function refreshSnapshots(): void {
		snapshots = loadSnapshots();
	}

	async function togglePersistence(): Promise<void> {
		if (isPersistent) return;
		isPersistent = await requestPersistentStorage();
		notify(isPersistent ? 'Your data is now protected from automatic clean-up.' : 'Your browser declined — try again after installing the app.');
	}

	async function handleCloudShare(): Promise<void> {
		const res = await shareToCloudOrDrive();
		if (res.success) {
			notify(res.method === 'share' ? 'Backup shared.' : 'Backup downloaded.');
		}
		refreshBackupState();
	}

	async function handleToggleFileAutoBackup(): Promise<void> {
		if (fileBackup !== 'off') {
			disconnectFileAutoBackup();
			notify('Backup file unlinked.');
		} else {
			const ok = await connectFileAutoBackup();
			if (ok) notify('Backup file linked — changes now save to it automatically.');
			else if (fileAutoBackupState() === 'off') notify('Could not link a backup file.');
		}
		refreshBackupState();
	}

	async function handleResumeFileAutoBackup(): Promise<void> {
		const ok = await resumeFileAutoBackup();
		notify(ok ? 'Auto-backup resumed.' : 'Could not write to the backup file. Unlink it and link a new one.');
		refreshBackupState();
	}

	function handleRestoreSnapshot(snap: StorageSnapshot): void {
		if (confirm(`Restore your data from ${formatWhen(snap.timestamp)}? (${snap.routineCount} routine${snap.routineCount === 1 ? '' : 's'}, ${snap.streakDays} streak day${snap.streakDays === 1 ? '' : 's'}). Your current routines will be replaced.`)) {
			restoreFromSnapshot(snap);
			refreshSnapshots();
			notify('Restored.');
		}
	}

	function handleClearAllSnapshots(): void {
		if (confirm('Delete all restore points?')) {
			clearSnapshots();
			refreshSnapshots();
			notify('Restore points deleted.');
		}
	}

	async function exportAllMarkdown(): Promise<void> {
		await shareTextFile(`routines-${new Date().toISOString().slice(0, 10)}.md`, routinesToMarkdown(routines.filter((r) => r.stretches.length > 0)));
	}

	async function restoreBackup(event: Event): Promise<void> {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		try {
			const result = await importBackup(await file.text());
			const extras = [
				result.pain && `${result.pain} pain score${result.pain === 1 ? '' : 's'}`,
				result.morning && `${result.morning} morning check${result.morning === 1 ? '' : 's'}`,
				result.function && `${result.function} task check-in${result.function === 1 ? '' : 's'}`,
				result.progress && `${result.progress} progress check result${result.progress === 1 ? '' : 's'}`
			].filter(Boolean);
			const parts = [
				result.added && `${result.added} routine${result.added === 1 ? '' : 's'}`,
				result.streakDays && `${result.streakDays} streak day${result.streakDays === 1 ? '' : 's'}`,
				...extras
			].filter(Boolean);
			const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0];
			const already = result.matched ? ` ${result.matched} routine${result.matched === 1 ? ' was' : 's were'} already here.` : '';
			notify(list ? `Restored ${list}.${already}` : `Nothing new to restore.${already}`);
			refreshSnapshots();
		} catch (error) {
			notify(error instanceof Error ? error.message : 'Could not restore backup.');
		} finally {
			input.value = '';
		}
	}

	function formatWhen(ts: number): string {
		return new Date(ts).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
	}

	/** Features some people won't want; switching one off hides it everywhere and keeps its data. */
	const optionalFeatures: Array<{
		key: 'painTracking' | 'morningCheck' | 'painAlerts' | 'progressPrompts' | 'weeklyReview' | 'functionChecks';
		label: string;
		hint: string;
	}> = [
		{ key: 'painTracking', label: 'Pain scores', hint: 'Ask for a 0–10 score after routines, and chart it on Streak' },
		{ key: 'morningCheck', label: 'Morning check', hint: 'Better, same or worse, the day after a routine' },
		{ key: 'painAlerts', label: 'Rising-pain alerts', hint: 'A card on Home when pain climbs week on week' },
		{ key: 'progressPrompts', label: 'Ready to progress?', hint: 'Suggest a step up after a run of low-pain days at the same holds and reps' },
		{ key: 'weeklyReview', label: 'Weekly review', hint: 'Last week’s summary on Home each Monday' },
		{ key: 'functionChecks', label: 'Task check-ins', hint: 'Every two weeks, rate a few everyday tasks your pain makes hard' }
	];

	const cues = [
		{ key: 'beepStart', cue: 'start', label: 'Stretch starts', hint: 'A beep as each stretch begins' },
		{ key: 'beepSideSwitch', cue: 'side', label: 'Switch sides', hint: 'A double beep when it’s time to swap' },
		{ key: 'beepCountdown', cue: 'tick', label: 'Countdown', hint: 'Ticks in the last 3 seconds' },
		{ key: 'beepReps', cue: 'rep', label: 'Reps up and down', hint: 'A high click as each rep goes up and a lower click as it comes down' },
		{ key: 'beepFinish', cue: 'finish', label: 'Routine complete', hint: 'A short fanfare at the end' }
	] as const;

	let volume = $state(settings.audioVolume);

	function setTheme(v: string): void {
		settings.theme = v as Theme;
		saveAll();
	}

	function handleClearStreak(): void {
		if (confirm('Clear your streak history? Your streak, completed days and reserve days will be reset. This can’t be undone.')) {
			clearStreakHistory();
			refreshSnapshots();
		}
	}

	function handleSimulateStreak(days: number): void {
		simulateStreak(days);
		notify(`Simulated ${days}-day streak.`);
	}

	function handleSimulateBreak(): void {
		simulateBrokenStreak();
		notify('Simulated broken streak (missed yesterday).');
	}

	function handleAddFixer(): void {
		addTestFixer();
		notify('+1 reserve day added.');
	}

	function handleSeedTestRoutines(): void {
		seedTestRoutines();
		notify('Added 5-second test routines.');
	}
</script>

<svelte:head>
	<title>Settings · Stretch & Recovery</title>
</svelte:head>

<h1 class="page-title">Settings</h1>

<details class="set-section" open>
	<summary class="section-label">Appearance</summary>
	<div class="card set-card">
		<div class="set-row">
			<span class="set-label">Theme</span>
			<Segmented
				label="Theme"
				value={settings.theme}
				onchange={setTheme}
				options={[
					{ value: 'light', label: 'Light' },
					{ value: 'dark', label: 'Dark' },
					{ value: 'system', label: 'Auto' }
				]}
			/>
		</div>
	</div>
</details>

<details class="set-section">
	<summary class="section-label">Sounds</summary>
	<div class="card set-card">
		<div class="set-row">
			<label class="set-label" for="cue-volume">Volume</label>
			<input
				id="cue-volume"
				class="volume-slider"
				type="range"
				min="0"
				max="100"
				bind:value={volume}
				aria-valuetext={volume === 0 ? 'Muted' : `${volume}%`}
				onchange={(event) => updateSettings({ audioVolume: event.currentTarget.valueAsNumber })}
			/>
			<span class="muted small volume-value" aria-hidden="true">{volume}%</span>
		</div>
		{#each cues as c (c.key)}
			<div class="set-row cue-row">
				<button class="icon-btn cue-play" onclick={() => playCue(c.cue, volume)} aria-label={`Play the ${c.label.toLowerCase()} sound`} title="Preview">
					<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" /></svg>
				</button>
				<div class="cue-toggle">
					<Toggle bind:checked={settings[c.key]} onchange={saveAll} label={c.label} hint={c.hint} />
				</div>
			</div>
		{/each}
		<div class="set-row cue-row">
			<div class="cue-toggle">
				<Toggle
					bind:checked={settings.voiceCues}
					onchange={() => updateSettings({ voiceCues: settings.voiceCues })}
					label="Spoken cues"
					hint="Says each move, ‘switch sides’, ‘rest’ and counts every fifth rep"
				/>
			</div>
			<button class="btn small cue-test" onclick={() => speak('Switch sides', volume)} aria-label="Test spoken cues">Test</button>
		</div>
		<div class="set-row cue-row">
			<div class="cue-toggle">
				<Toggle
					bind:checked={settings.vibrate}
					onchange={() => updateSettings({ vibrate: settings.vibrate })}
					label="Vibrate"
					hint="A short buzz as each move or rest starts (Android; iPhones ignore it)"
				/>
			</div>
			<button class="btn small cue-test" onclick={() => vibrate([80, 60, 80])} aria-label="Test vibration">Test</button>
		</div>
	</div>
</details>

<details class="set-section">
	<summary class="section-label">Workouts</summary>
	<div class="card set-card">
		<div class="set-row">
			<Toggle
				bind:checked={settings.breaksEnabled}
				onchange={saveAll}
				label="Rest between stretches"
				hint="Turn off to skip every rest, in all routines"
			/>
		</div>
		<div class="set-row">
			<div class="set-text">
				<span class="set-label">Start on</span>
				<span class="muted small">Which side two-sided moves begin with</span>
			</div>
			<Segmented
				label="Start on"
				value={settings.firstSide ?? 'left'}
				onchange={(v) => {
					settings.firstSide = v as 'left' | 'right';
					saveAll();
				}}
				options={[
					{ value: 'left', label: 'Left' },
					{ value: 'right', label: 'Right' }
				]}
			/>
		</div>
		{#if settings.breaksEnabled}
			<div class="set-row">
				<div class="set-text">
					<span class="set-label">Default rest</span>
					<span class="muted small">For new routines — each routine can change it</span>
				</div>
				<Stepper
					bind:value={settings.breakSeconds}
					min={0}
					max={120}
					step={5}
					label="Default rest"
					format={(v) => (v === 0 ? 'Off' : `${v}s`)}
					onchange={saveAll}
				/>
			</div>
		{/if}
	</div>
</details>

<details class="set-section">
	<summary class="section-label">Tracking &amp; prompts</summary>
	<div class="card set-card">
		<div class="set-row set-stack">
			<div class="set-text">
				<span class="set-label">Main goal</span>
				<span class="muted small">Changing it switches the pain features on or off to suit</span>
			</div>
			<select class="goal-select" bind:value={goalValue} onchange={changeGoal} aria-label="Main goal">
				{#each goalChoices as g (g.value)}
					<option value={g.value}>{g.label}</option>
				{/each}
			</select>
		</div>
		{#each optionalFeatures as f (f.key)}
			<div class="set-row">
				<Toggle bind:checked={settings[f.key]} onchange={saveAll} label={f.label} hint={f.hint} />
			</div>
			{#if f.key === 'progressPrompts' && settings.progressPrompts}
				<div class="set-row">
					<span class="set-label">Suggest after</span>
					<Stepper
						bind:value={() => settings.progressAfter ?? PROGRESS_AFTER_DEFAULT, (v) => (settings.progressAfter = v)}
						min={3}
						max={14}
						step={1}
						label="Days at the same dose before suggesting a step up"
						format={(v) => `${v} days`}
						onchange={saveAll}
					/>
				</div>
			{/if}
		{/each}
	</div>
</details>

<details class="set-section">
	<summary class="section-label">Reminders</summary>
	<div class="card set-card">
		<div class="set-row">
			<Toggle
				bind:checked={() => settings.breakNudges ?? false, (v) => (settings.breakNudges = v)}
				onchange={saveAll}
				label="Workday break reminders"
				hint="A micro-break prompt at set intervals, while the app or its tab is open"
			/>
		</div>
		{#if settings.breakNudges}
			<div class="set-row">
				<span class="set-label">Every</span>
				<Stepper
					bind:value={() => settings.breakNudgeMinutes ?? NUDGE_DEFAULTS.minutes, (v) => (settings.breakNudgeMinutes = v)}
					min={15}
					max={120}
					step={5}
					label="Minutes between breaks"
					format={(v) => `${v} min`}
					onchange={saveAll}
				/>
			</div>
			<div class="set-row">
				<span class="set-label">Between</span>
				<span class="nudge-times">
					<input
						type="time"
						value={settings.breakNudgeStart ?? NUDGE_DEFAULTS.start}
						onchange={(e) => setNudgeTime('breakNudgeStart', e.currentTarget.value)}
						aria-label="Start of work hours"
					/>
					<span class="muted small">and</span>
					<input
						type="time"
						value={settings.breakNudgeEnd ?? NUDGE_DEFAULTS.end}
						onchange={(e) => setNudgeTime('breakNudgeEnd', e.currentTarget.value)}
						aria-label="End of work hours"
					/>
				</span>
			</div>
			<div class="set-row">
				<span class="set-label">On</span>
				<span class="nudge-days" role="group" aria-label="Days">
					{#each weekdayOrder as d (d)}
						<button
							type="button"
							class="day-chip"
							class:on={nudgeDays.includes(d)}
							aria-pressed={nudgeDays.includes(d)}
							aria-label={weekdayNames[d]}
							onclick={() => toggleNudgeDay(d)}>{weekdayLetters[d]}</button
						>
					{/each}
				</span>
			</div>
			<div class="set-row">
				<div class="set-text">
					<span class="set-label">Notify when in the background</span>
					<span class="muted small">
						{#if notifyState === 'granted'}
							On. Shown when the app is open in another tab or behind other windows. Phones may pause it once the app is closed.
						{:else if notifyState === 'unsupported'}
							Not available here. You’ll see the prompt when you return to the app.
						{:else if notifyState === 'denied'}
							Blocked in browser settings. You’ll see the prompt when you return to the app.
						{:else}
							Otherwise the prompt shows when you return to the app.
						{/if}
					</span>
				</div>
				{#if notifyState === 'default'}
					<button class="btn small" onclick={allowNotifications}>Allow</button>
				{/if}
			</div>
		{/if}
		{#if reminderAvailability === 'unsupported'}
			<div class="set-row">
				<div class="set-text">
					<span class="set-label">Daily reminder</span>
					<span class="muted small">Needs Chrome on Android with the app installed to your home screen.</span>
				</div>
			</div>
		{:else}
			<div class="set-row">
				<Toggle
					bind:checked={settings.reminderEnabled}
					onchange={toggleReminder}
					label="Daily reminder"
					hint={reminderAvailability === 'needs-install'
						? 'Install the app to your home screen to turn this on'
						: 'A nudge if you haven’t stretched yet that day'}
				/>
			</div>
			{#if settings.reminderEnabled}
				<div class="set-row">
					<div class="set-text">
						<span class="set-label">Remind me after</span>
						<span class="muted small">Android picks the exact moment, so it may come a little later</span>
					</div>
					<Stepper
						bind:value={settings.reminderHour}
						min={5}
						max={22}
						step={1}
						label="Remind me after"
						format={hourLabel}
						onchange={saveAll}
					/>
				</div>
			{/if}
		{/if}
	</div>
</details>

<details class="set-section">
	<summary class="section-label">Backup &amp; data</summary>
	<div class="card set-card">
		<div class="set-row set-stack">
			<div class="set-text">
				<span class="set-label">Back up your routines</span>
				<span class="muted small">Saves routines, photos, history and your streak to one file — keep it in Drive, iCloud or your files. Restoring adds what’s missing and skips routines already here.</span>
				<span class="muted small">{lastBackup ? `Last backup ${formatWhen(lastBackup)}` : 'No backup yet on this device'}</span>
			</div>
			<div class="set-actions">
				<button class="btn primary small" onclick={handleCloudShare}>Save backup…</button>
				<label class="btn small">
					Restore from file
					<input class="sr-only" type="file" accept="application/json,.json" onchange={restoreBackup} />
				</label>
			</div>
		</div>

		<div class="set-row set-stack">
			<div class="set-text">
				<span class="set-label">Routines as Markdown</span>
				<span class="muted small">A readable text file of every routine, to read, edit or share. Import it from Routines → New routine. Photos and history aren’t included.</span>
			</div>
			<div class="set-actions">
				<button class="btn small" onclick={exportAllMarkdown} disabled={!routines.some((r) => r.stretches.length > 0)}>Export as Markdown…</button>
			</div>
		</div>

		{#if hasFileSystemAccessSupport()}
			<div class="set-row">
				<div class="set-text">
					<span class="set-label">Linked backup file</span>
					<span class="muted small">
						{fileBackup === 'on'
							? `${linkedName ?? 'Linked'} — every change is saved to it`
							: fileBackup === 'paused'
								? `${linkedName ?? 'Linked file'} — paused until you allow saving again`
								: 'Keep a file on disk always up to date'}
					</span>
				</div>
				<div class="set-actions">
					{#if fileBackup === 'paused'}
						<button class="btn small primary" onclick={handleResumeFileAutoBackup}>Resume</button>
					{/if}
					<button class="btn small" class:danger={fileBackup !== 'off'} onclick={handleToggleFileAutoBackup}>
						{fileBackup !== 'off' ? 'Unlink' : 'Link file'}
					</button>
				</div>
			</div>
		{/if}

		<div class="set-row">
			<Toggle
				bind:checked={settings.autoBackupOnFinish}
				onchange={saveAll}
				label="Backup reminder"
				hint="After a workout, offer a one-tap backup if it’s been over a week"
			/>
		</div>

		<div class="set-row">
			<div class="set-text">
				<span class="set-label">
					Protect from clean-up
					{#if isPersistent}<span class="ok-badge">On</span>{/if}
				</span>
				<span class="muted small">
					{isPersistent ? 'Your browser won’t clear this app’s data when space is low.' : 'Ask your browser not to clear this app’s data when space is low.'}
				</span>
			</div>
			{#if !isPersistent}
				<button class="btn small" onclick={togglePersistence}>Turn on</button>
			{/if}
		</div>

		<details class="set-row restore-points">
			<summary>
				<span class="set-text">
					<span class="set-label">Restore points</span>
					<span class="muted small">
						{snapshots.length === 0 ? 'Saved automatically as you make changes' : `${snapshots.length} saved · latest ${formatWhen(snapshots[0].timestamp)}`}
					</span>
				</span>
				<span class="chevron" aria-hidden="true">›</span>
			</summary>
			{#if snapshots.length === 0}
				<p class="muted small" style="margin: 0.4rem 0 0">Nothing yet.</p>
			{:else}
				<ul class="snapshot-list">
					{#each snapshots as snap (snap.id)}
						<li>
							<span class="set-text">
								<span class="snap-when">{formatWhen(snap.timestamp)}</span>
								<span class="muted small">
									{snap.routineCount} routine{snap.routineCount === 1 ? '' : 's'} · {snap.streakDays} streak day{snap.streakDays === 1 ? '' : 's'}
								</span>
							</span>
							<button class="btn small" onclick={() => handleRestoreSnapshot(snap)}>Restore</button>
						</li>
					{/each}
				</ul>
				<button class="btn ghost small danger-text" onclick={handleClearAllSnapshots}>Delete all restore points</button>
			{/if}
		</details>

		<div class="set-row">
			<div class="set-text">
				<span class="set-label">Streak history</span>
				<span class="muted small">
					{streak.completedDates.length} day{streak.completedDates.length === 1 ? '' : 's'} recorded
				</span>
			</div>
			<button
				class="btn small danger"
				onclick={handleClearStreak}
				disabled={streak.completedDates.length === 0 && streak.fixersUsed === 0}
			>
				Clear
			</button>
		</div>
	</div>
	<p class="muted small set-foot">🔒 Everything stays on this device. Nothing is uploaded unless you save a backup somewhere yourself.</p>
</details>

<details class="set-section">
	<summary class="section-label">App</summary>
	<div class="card set-card">
		<a class="set-row set-link" href="/learn">
			<div class="set-text">
				<span class="set-label">Learn: what helps RSI and why</span>
				<span class="muted small">Short, plain-English notes on the thinking behind the routines</span>
			</div>
			<span class="muted" aria-hidden="true">›</span>
		</a>
		<div class="set-row">
			<div class="set-text">
				<span class="set-label">
					Install
					{#if pwa.isStandalone || pwa.isInstalled}<span class="ok-badge">Installed</span>{/if}
				</span>
				<span class="muted small">
					{#if pwa.isStandalone || pwa.isInstalled}
						Works offline from your home screen.
					{:else if pwa.deferredPrompt}
						Add it to your home screen — it works fully offline.
					{:else}
						Use your browser’s “Add to Home screen” or “Install app” option.
					{/if}
				</span>
			</div>
			{#if !pwa.isStandalone && !pwa.isInstalled && pwa.deferredPrompt}
				<button class="btn primary small" onclick={() => pwa.install()}>Install</button>
			{/if}
		</div>
		<div class="set-row">
			<Toggle
				bind:checked={settings.testingMode}
				onchange={saveAll}
				label="Developer tools"
				hint="Speed up timers and simulate streaks"
			/>
		</div>

		{#if settings.testingMode}
			<div class="set-row">
				<span class="set-label">Playback speed</span>
				<Segmented
					label="Playback speed"
					value={String(settings.playbackSpeed || 1)}
					onchange={(v) => {
						settings.playbackSpeed = Number(v);
						saveAll();
					}}
					options={[
						{ value: '1', label: '1×' },
						{ value: '5', label: '5×' },
						{ value: '10', label: '10×' },
						{ value: '30', label: '30×' }
					]}
				/>
			</div>
			<div class="set-row set-stack">
				<div class="set-text">
					<span class="set-label">Streak simulator</span>
					<span class="muted small">
						🔥 {currentStreakNum} day{currentStreakNum === 1 ? '' : 's'} · 🩹 {fixersAvailableNum} reserve day{fixersAvailableNum === 1 ? '' : 's'} ·
						{#if activeGap.length > 0}
							{activeGap.length} missed day{activeGap.length === 1 ? '' : 's'}{canRepair ? '' : ` (needs ${activeGap.length} reserve days)`}
						{:else}
							unbroken
						{/if}
					</span>
				</div>
				<div class="set-actions">
					<button class="btn small" onclick={() => handleSimulateStreak(7)}>7-day streak</button>
					<button class="btn small" onclick={handleSimulateBreak}>Miss a day</button>
					<button class="btn small" onclick={handleAddFixer}>+1 reserve day</button>
					{#if canRepair}
						<button
							class="btn small primary"
							onclick={() => {
								applyFixer();
								notify(`Streak repaired with ${activeGap.length} reserve day${activeGap.length === 1 ? '' : 's'}.`);
							}}
						>
							Repair
						</button>
					{/if}
					<button class="btn small" onclick={handleSeedTestRoutines}>Add test routines</button>
				</div>
			</div>
		{/if}
	</div>
	<p class="muted small set-foot">Stretch & Recovery · v{__APP_VERSION__}</p>
</details>

<style>
	.page-title {
		font-size: 1.45rem;
		font-weight: 800;
		margin: 0.2rem 0 0.4rem;
	}
	.set-section {
		margin-top: 1.1rem;
	}
	.set-section .section-label {
		cursor: pointer;
		padding: 0.8rem 0.9rem;
		border-bottom: 1px solid var(--border);
		font-size: 1rem;
		letter-spacing: 0;
		text-transform: none;
		color: var(--text);
		margin: 0;
	}
	.set-section[open] .section-label { margin-bottom: 0.4rem; }

	.set-card {
		padding: 0 1rem;
	}
	.goal-select {
		background: var(--surface);
		color: var(--text);
		border: 1px solid var(--border);
		border-radius: 11px;
		padding: 0.6rem 0.75rem;
		font: inherit;
		font-size: 0.95rem;
	}
	.nudge-times {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
	}
	.nudge-times input {
		width: auto;
	}
	.nudge-days {
		display: inline-flex;
		gap: 0.25rem;
	}
	.day-chip {
		width: 2rem;
		height: 2rem;
		border-radius: 999px;
		border: 1px solid var(--border);
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-size: 0.8rem;
		font-weight: 700;
		cursor: pointer;
		padding: 0;
	}
	.day-chip.on {
		background: var(--accent);
		border-color: var(--accent);
		color: var(--on-accent);
	}
	.set-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.9rem;
		min-height: 3.4rem;
		padding: 0.55rem 0;
	}
	.set-row + .set-row {
		border-top: 1px solid var(--border);
	}
	.set-row > :global(.toggle-row) {
		flex: 1;
		padding: 0.2rem 0;
	}
	.set-stack {
		flex-direction: column;
		align-items: stretch;
		gap: 0.6rem;
		padding: 0.8rem 0;
	}
	.set-text {
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
		min-width: 0;
	}
	.set-label {
		font-weight: 600;
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
	}
	.volume-slider {
		flex: 1;
		min-width: 0;
		min-height: 2rem;
		margin: 0;
		accent-color: var(--accent);
	}
	.volume-value {
		min-width: 4ch;
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	.set-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.45rem;
	}
	.set-foot {
		margin: 0.5rem 0.2rem 0;
		line-height: 1.45;
	}
	.ok-badge {
		font-size: 0.7rem;
		font-weight: 800;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		padding: 0.1rem 0.45rem;
		border-radius: 999px;
		background: color-mix(in srgb, var(--ok) 18%, transparent);
		color: var(--ok);
	}

	.cue-row {
		gap: 0.6rem;
	}
	.cue-play {
		flex-shrink: 0;
		width: 2.2rem;
		height: 2.2rem;
		display: grid;
		place-items: center;
		border-radius: 50%;
		background: var(--surface-2);
		color: var(--accent);
	}
	.cue-test {
		flex-shrink: 0;
	}
	.set-link {
		text-decoration: none;
		color: inherit;
	}
	.cue-toggle {
		flex: 1;
		min-width: 0;
	}
	.cue-toggle :global(.toggle-row) {
		padding: 0.2rem 0;
	}

	.restore-points {
		display: block;
	}
	.restore-points summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.9rem;
		cursor: pointer;
		list-style: none;
		min-height: 2.3rem;
	}
	.restore-points summary::-webkit-details-marker {
		display: none;
	}
	.restore-points .chevron {
		transition: transform 0.15s;
	}
	.restore-points[open] .chevron {
		transform: rotate(90deg);
	}
	.snapshot-list {
		list-style: none;
		margin: 0.5rem 0 0.4rem;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
	}
	.snapshot-list li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.6rem;
		padding: 0.45rem 0.65rem;
		border-radius: 10px;
		background: var(--surface-2);
	}
	.snap-when {
		font-weight: 600;
		font-size: 0.9rem;
	}
	.danger-text {
		color: var(--danger);
		padding-left: 0;
	}
</style>
