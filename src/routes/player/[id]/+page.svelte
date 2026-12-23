<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { beforeNavigate, goto } from '$app/navigation';
	import {
		back,
		extend,
		finishEarly,
		instantComplete,
		jumpTo,
		jumpToCountdown,
		player,
		restart,
		resumeFor,
		resumeSegments,
		resumePlayer,
		setPlaybackSpeed,
		skip,
		startPlayer,
		stopPlayer,
		togglePause
	} from '$lib/player.svelte';
	import {
		adjustDose,
		gentleVersion,
		getRoutine,
		morningChecks,
		sessions,
		skipProgress,
		logPain,
		setSessionFeel,
		painLog,
		MICRO_BREAK_ID,
		FOCUS_ID,
		microBreak,
		setLastPainAreas,
		settings,
		shuffleMicroBreak,
		streak,
		undoLastPain
	} from '$lib/stores.svelte';
	import { buildTimeline, clampRest, durationText, repPosition, routineBlocks, stretchDurationLabel, timelineTotal } from '$lib/timeline';
	import { formatSeconds, todayKey } from '$lib/time';
	import { currentStreak } from '$lib/streak';
	import { painZone, progressRoutine, readyToProgress, zoneAdvice, PROGRESS_AFTER_DEFAULT } from '$lib/recovery';
	import { clearResume, getPhotoData, type ResumeState } from '$lib/storage';
	import ProgressRing from '$lib/components/ProgressRing.svelte';
	import StretchIllustration from '$lib/components/StretchIllustration.svelte';
	import PhotoThumb from '$lib/components/PhotoThumb.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import MuscleChips from '$lib/components/MuscleChips.svelte';
	import StretchDetailModal from '$lib/components/StretchDetailModal.svelte';
	import { musclesFor } from '$lib/muscles';
	import PainAreaChips from '$lib/components/PainAreaChips.svelte';
	import PainEntryEditor from '$lib/components/PainEntryEditor.svelte';
	import type { PainArea, PainEntry, SessionFeel, Stretch } from '$lib/types';

	const isMicro = $derived(page.params.id === MICRO_BREAK_ID);
	/** A one-off focus session from the journal: no editor to go back to, nothing to rate. */
	const isFocus = $derived(page.params.id === FOCUS_ID);
	// Opened directly (reload or shortcut): shuffle one up rather than showing a missing routine.
	if (page.params.id === MICRO_BREAK_ID && !microBreak.routine) shuffleMicroBreak();
	const saved = $derived(getRoutine(page.params.id ?? ''));
	/** Bad-day mode: the same routine (same id, so it still counts) minus loading and extra sets. */
	let gentle = $state(false);
	$effect(() => {
		void page.params.id; // a different routine starts in its normal version, unless Up next asked for gentle
		gentle = page.url.searchParams.get('gentle') === '1' || ((!!settings.flare || settings.badDay === todayKey()) && page.params.id !== MICRO_BREAK_ID);
	});
	const routine = $derived(saved && gentle ? gentleVersion(saved) : saved);
	const blocks = $derived(routine ? routineBlocks(routine) : []);
	const automaticBreak = $derived(settings.breaksEnabled ? Math.max(0, Math.round(routine?.breakSeconds ?? settings.breakSeconds)) : 0);
	const total = $derived(routine ? timelineTotal(buildTimeline(routine, settings)) : 0);
	const fullTotal = $derived(saved ? timelineTotal(buildTimeline(saved, settings)) : 0);

	/** Pain check-in on the finish screen: the score logged this time, if any. */
	let painScore = $state<number | null>(null);
	/** Where it hurts, picked after the score; kept so re-scoring doesn't lose it. */
	let painAreas = $state<PainArea[]>([]);
	function checkIn(score: number): void {
		if (painScore !== null) undoLastPain();
		logPain(score, player.routineId, gentle, score > 0 ? painAreas : []);
		painScore = score;
	}
	/** The finish-screen entry opened in the full journal editor; after that it's managed there. */
	let painDetail = $state<PainEntry | null>(null);
	let painDetailed = $state(false);
	function openPainDetail(): void {
		const last = painLog.at(-1);
		if (last && last.routineId === player.routineId) painDetail = last;
	}
	function undoCheckIn(): void {
		undoLastPain();
		painScore = null;
		painAreas = [];
	}

	/** "Ready to step up?" on the finish screen, once this dose has been calm for long enough. */
	let stepAnswered = $state(false);
	$effect(() => {
		if (player.status !== 'finished') stepAnswered = false;
	});
	const stepOffer = $derived.by(() => {
		if (player.status !== 'finished' || stepAnswered || !settings.progressPrompts) return null;
		if (isMicro || isFocus || player.partial || gentle || player.loggedAt === null) return null;
		if (!saved || saved.managed === 'rehab' || feel === 'hard') return null;
		const ready = readyToProgress(
			saved,
			settings.painTracking ? painLog : [],
			settings.morningCheck ? morningChecks : [],
			todayKey(),
			sessions,
			settings.progressAfter ?? PROGRESS_AFTER_DEFAULT
		);
		if (!ready) return null;
		const plan = progressRoutine(saved);
		if (plan.changes.length === 0) return null;
		const preview = plan.changes.slice(0, 2).join('; ') + (plan.changes.length > 2 ? ` (+${plan.changes.length - 2} more)` : '');
		const why = ready.byFeel
			? 'It’s been feeling easy lately.'
			: `${ready.plays} days ${ready.atDose ? 'at this dose' : 'in the last two weeks'}${settings.painTracking ? `, pain no higher than ${ready.worst}/10` : ''}.`;
		return { why, preview };
	});
	function stepUp(): void {
		stepAnswered = true;
		if (player.routineId) adjustDose(player.routineId, 'up', () => (stepAnswered = false));
	}
	function notYet(): void {
		stepAnswered = true;
		if (player.routineId) skipProgress(player.routineId);
	}

	/** "How did that feel?" on the finish screen; feeds the step-up and ease-off suggestions. */
	let feel = $state<SessionFeel | null>(null);
	const feelOptions: { value: SessionFeel; label: string }[] = [
		{ value: 'easy', label: 'Easy' },
		{ value: 'right', label: 'About right' },
		{ value: 'hard', label: 'Hard' }
	];
	function rateFeel(value: SessionFeel): void {
		if (!player.routineId || player.loggedAt === null) return;
		feel = feel === value ? null : value;
		setSessionFeel(player.routineId, player.loggedAt, feel);
	}
	$effect(() => {
		if (player.status !== 'finished') feel = null;
	});

	const segment = $derived(player.segments[player.index] ?? null);
	const nextSegment = $derived(player.segments[player.index + 1] ?? null);
	/** The move the description and details sheet are about: during a rest, the one coming up. */
	const cueSeg = $derived(segment?.kind === 'break' ? nextSegment : segment);
	/** Reps: the rep and up/down phase in progress, so the ring times each phase. */
	const repPos = $derived(segment ? repPosition(segment, player.elapsed) : null);
	const fraction = $derived(
		// Reps: the ring fills on the way up and empties on the way down.
		repPos && repPos.phaseSeconds > 0
			? repPos.phase === 'up'
				? 1 - repPos.phaseRemaining / repPos.phaseSeconds
				: repPos.phaseRemaining / repPos.phaseSeconds
			: segment && segment.seconds > 0
				? player.remaining / segment.seconds
				: 0
	);
	/** Equipment/load for the stretch on screen (or the one coming up, during a rest). */
	const loadLabel = $derived.by(() => {
		const s = segment?.kind === 'break' ? nextSegment?.stretch : segment?.stretch;
		return (s?.load ?? '').trim();
	});
	/** The segment whose per-move set to show (during a rest, the one coming up). */
	const moveSetSeg = $derived(segment?.kind === 'break' ? nextSegment : segment);
	const streakNow = $derived(currentStreak(streak));
	/** A stretch "starts" on its first side; the right side continues the same stretch. */
	const isStart = (s: (typeof player.segments)[number]) => s.kind === 'stretch' && !s.switched && (s.moveSet ?? 1) === 1;
	/** Stretches per set, so the count matches the routine rather than growing with each repeat. */
	const stretchCount = $derived(player.segments.filter((s) => isStart(s) && (s.set ?? 1) === 1).length);
	const totalSets = $derived(player.segments[0]?.totalSets ?? 1);
	/** Set the current position belongs to (a rest belongs to what follows it). */
	const currentSet = $derived((segment?.kind === 'break' ? nextSegment?.set : segment?.set) ?? segment?.set ?? 1);
	/** 1-based stretch position within the current set. */
	const stretchNumber = $derived(
		Math.min(
			stretchCount,
			Math.max(
				1,
				player.segments.slice(0, player.index + 1).filter((s) => isStart(s) && (s.set ?? 1) === currentSet).length +
					(segment?.kind === 'break' && nextSegment && isStart(nextSegment) ? 1 : 0)
			)
		)
	);
	const routineElapsed = $derived(
		player.segments.slice(0, player.index).reduce((sum, item) => sum + item.seconds, 0) + player.elapsed
	);
	/** Planned length as playing, including any +15s. */
	const liveTotal = $derived(player.segments.reduce((sum, item) => sum + item.seconds, 0) || total);
	const routineProgress = $derived(liveTotal > 0 ? Math.min(1, routineElapsed / liveTotal) : 0);
	const remainingTotal = $derived(Math.max(0, liveTotal - routineElapsed));
	const secondsLeft = $derived(Math.ceil(player.remaining));
	const sideLabel = (side: 'left' | 'right' | null | undefined) => (side === 'left' ? 'Left' : side === 'right' ? 'Right' : '');

	let photoUrl = $state<string | null>(null);
	let showZoomModal = $state(false);
	/** Stretch opened from the list before starting. */
	let previewStretch = $state<Stretch | null>(null);

	$effect(() => {
		let cancelled = false;
		photoUrl = null;
		const photoId = segment?.stretch?.photoId ?? null;
		if (photoId) {
			getPhotoData(photoId)
				.then((d) => {
					if (!cancelled && d) photoUrl = d;
				})
				.catch(() => {});
		}
		return () => {
			cancelled = true;
		};
	});

	/* -------------------------- wake lock -------------------------- */
	let wakeLock: WakeLockSentinel | null = null;
	async function requestWake(): Promise<void> {
		try {
			wakeLock = await navigator.wakeLock.request('screen');
		} catch {
			wakeLock = null;
		}
	}
	function releaseWake(): void {
		if (wakeLock) {
			wakeLock.release().catch(() => {});
			wakeLock = null;
		}
	}

	$effect(() => {
		if (player.status === 'running') {
			void requestWake();
			return () => releaseWake();
		}
		releaseWake();
	});

	onMount(() => {
		const onVis = () => {
			if (document.visibilityState === 'visible' && player.status === 'running') void requestWake();
		};
		document.addEventListener('visibilitychange', onVis);
		return () => {
			document.removeEventListener('visibilitychange', onVis);
			stopPlayer();
		};
	});

	/* --------------------------- resume ---------------------------- */
	let resume = $state<ResumeState | null>(null);
	$effect(() => {
		void player.status;
		resume = player.status === 'idle' ? resumeFor(page.params.id ?? '') : null;
	});
	const resumeLabel = $derived.by(() => {
		if (!resume) return '';
		const seg = resumeSegments(resume, settings)[resume.index];
		return `Resume at ${seg?.stretch?.name || seg?.label || 'where you left off'} · ${formatSeconds(Math.max(0, Math.round(resume.remaining)))} left`;
	});
	function doResume(): void {
		if (!resume) return;
		gentle = resume.gentle; // the pain check-in and finish screen follow the run as played
		resumePlayer(resume, settings);
	}

	/* --------------------------- controls -------------------------- */
	function begin(): void {
		clearResume();
		painScore = null;
		painAreas = [];
		if (routine) startPlayer(routine, settings, gentle);
	}

	function done(): void {
		clearResume();
		stopPlayer();
		goto('/');
	}

	/* ------------------------ ending early ------------------------ */
	/** Below this much played, leaving needs no confirmation. */
	const CONFIRM_AFTER = 15;
	let showEndSheet = $state(false);
	let resumeOnKeep = false;
	/** Where the user was heading when the sheet interrupted them. */
	let pendingUrl: URL | null = null;
	/** For a cancelled back/forward gesture, how far to move once ended. */
	let pendingDelta = 0;
	const inProgress = () => (player.status === 'running' || player.status === 'paused') && player.played >= CONFIRM_AFTER;

	function askEnd(url: URL | null = null, delta = 0): void {
		pendingUrl = url;
		pendingDelta = delta;
		resumeOnKeep = player.status === 'running';
		if (player.status === 'running') togglePause();
		showEndSheet = true;
	}

	function requestEnd(): void {
		if (inProgress()) askEnd();
		else done();
	}

	function keepGoing(): void {
		showEndSheet = false;
		if (resumeOnKeep && player.status === 'paused') togglePause();
	}

	function endWorkout(): void {
		showEndSheet = false;
		const url = pendingUrl;
		clearResume();
		stopPlayer();
		if (pendingDelta) history.go(pendingDelta);
		else goto(url ? url.pathname + url.search + url.hash : '/');
	}

	function endAndCount(): void {
		showEndSheet = false;
		finishEarly();
	}

	beforeNavigate((nav) => {
		if (!inProgress() || showEndSheet) return;
		nav.cancel();
		// Closing the tab gets the browser's own prompt; everything else gets the sheet.
		if (nav.type !== 'leave') askEnd(nav.to?.url ?? null, nav.type === 'popstate' ? (nav.delta ?? 0) : 0);
	});

	function confirmRestart(): void {
		if (!inProgress() || confirm('Restart from the beginning?')) restart();
	}

	/* ------------------------ jump to a stretch ------------------------ */
	let showJumpSheet = $state(false);
	/** One row per stretch in the current set, at its first side and first per-move set. */
	const jumpRows = $derived(
		player.segments.flatMap((s, index) => (isStart(s) && (s.set ?? 1) === currentSet ? [{ s, index }] : []))
	);

	function jump(index: number): void {
		jumpTo(index);
		showJumpSheet = false;
	}

	/* ---------------------- clamped description ---------------------- */
	let cueEl = $state<HTMLElement>();
	let cueClamped = $state(false);
	$effect(() => {
		void cueSeg?.stretch?.description;
		const el = cueEl;
		if (!el) return;
		const measure = () => (cueClamped = el.scrollHeight > el.clientHeight + 1);
		measure();
		const ro = new ResizeObserver(measure);
		ro.observe(el);
		return () => ro.disconnect();
	});

	function onKey(e: KeyboardEvent): void {
		if (player.status === 'idle' || player.status === 'finished' || showZoomModal || showEndSheet || showJumpSheet) return;
		if ((e.target as HTMLElement | null)?.closest('button, input, textarea, select') && e.key === ' ') return;
		if (e.key === ' ') {
			e.preventDefault();
			togglePause();
		} else if (e.key === 'ArrowLeft') {
			e.preventDefault();
			back();
		} else if (e.key === 'ArrowRight') {
			e.preventDefault();
			skip();
		} else if (e.key === 'Escape' && player.status === 'running') {
			// Pause rather than quit, so a stray Escape never throws away a workout.
			e.preventDefault();
			togglePause();
		}
	}

	$effect(() => {
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	});
</script>

<svelte:head>
	<title>{routine ? `${routine.name || 'Routine'} · Stretch & Recovery` : 'Player · Stretch & Recovery'}</title>
</svelte:head>

{#if player.status === 'idle'}
	{#if isFocus && !routine}
		<div class="card" style="margin: 1.5rem 1rem; max-width: 480px">
			<p class="muted" style="margin: 0">Pick an area under Body balance in the journal to start a focus session.</p>
			<a class="btn small" href="/journal" style="margin-top: 0.6rem">← Journal</a>
		</div>
	{:else if !routine && resume}
		<div class="card" style="margin: 1.5rem 1rem; max-width: 480px">
			<h1 style="margin: 0 0 0.6rem; font-size: 1.2rem">{resume.routine.name || 'Routine'}</h1>
			<button class="btn primary" onclick={doResume}>{resumeLabel}</button>
			<a class="btn small" href="/" style="margin-top: 0.6rem">← Home</a>
		</div>
	{:else if !routine || routine.stretches.length === 0}
		<div class="card" style="margin: 1.5rem 1rem; max-width: 480px">
			<p class="muted" style="margin: 0">{routine ? 'This routine has no stretches yet.' : 'This routine doesn’t exist any more.'}</p>
			<a class="btn small" href={routine ? `/routine/${routine.id}` : '/'} style="margin-top: 0.6rem">
				{routine ? 'Add stretches' : '← Back to routines'}
			</a>
		</div>
	{:else}
		<div class="pl pl-idle">
			<div class="pl-top">
				{#if isMicro}
					<button class="pl-back" onclick={shuffleMicroBreak}>↻ Shuffle</button>
				{:else if isFocus}
					<a class="pl-back" href="/journal">‹ Journal</a>
				{:else}
					<a class="pl-back" href={`/routine/${routine.id}`}>‹ Edit</a>
				{/if}
				<a class="icon-btn pl-icon" href="/" aria-label="Close">✕</a>
			</div>

			<div class="idle-head">
				<h1>{routine.name || 'Untitled routine'}</h1>
				<p class="muted">
					<strong>{formatSeconds(total)}</strong> · {routine.stretches.length} stretch{routine.stretches.length === 1 ? '' : 'es'}{(routine.sets ?? 1) > 1
						? ` · ${routine.sets} sets`
						: ''}{(routine.breakSeconds ?? settings.breakSeconds) > 0 && settings.breaksEnabled
						? ` · ${routine.breakSeconds ?? settings.breakSeconds}s rest`
						: ''}
				</p>
				<div class="idle-muscles"><MuscleChips {routine} limit={6} /></div>
			</div>

			<ol class="idle-list">
				{#each blocks as block (block.stretches[0].id)}
					{#if block.rounds > 1}
						<li class="idle-repeat">
							<svg class="idle-block-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m17 3 4 4-4 4M3 11V9a2 2 0 0 1 2-2h16M7 21l-4-4 4-4M21 13v2a2 2 0 0 1-2 2H3" /></svg>
							<strong>Repeat ×{block.rounds}</strong>
							<span class="muted">{#if block.restBetween || automaticBreak}{durationText(block.restBetween || automaticBreak)} between rounds{:else}No rest between rounds{/if}</span>
						</li>
					{/if}
					{#each block.stretches as s, j (s.id)}
						{@const i = routine.stretches.indexOf(s)}
						{@const last = i === routine.stretches.length - 1}
						{@const rest = clampRest(s.restAfter)}
						<li class:idle-in-repeat={block.rounds > 1}>
							<button class="idle-row" onclick={() => (previewStretch = s)} aria-label={`Show ${s.name || 'stretch'}`}>
								<span class="idle-num">{i + 1}</span>
								<PhotoThumb photoId={s.photoId} iconKey={s.iconKey} name={s.name} size={48} rounded={9} />
								<span class="idle-text">
									<span class="idle-name">{s.name || 'Untitled stretch'}</span>
									<span class="idle-dur muted small">{stretchDurationLabel(s)}{#if s.load?.trim()} · {s.load.trim()}{/if}</span>
								</span>
								<span class="idle-chev" aria-hidden="true">›</span>
							</button>
						</li>
						{#if rest > 0 && (!last || (routine.sets ?? 1) > 1)}
							<li class="idle-rest" class:idle-in-repeat={block.rounds > 1 && j < block.stretches.length - 1}>
								<svg class="idle-block-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M10 8v8M14 8v8" /></svg>
								<span>Rest{last ? ' between sets' : block.rounds > 1 && j === block.stretches.length - 1 ? ' after repeat' : ''}</span>
								<strong>{durationText(rest)}</strong>
							</li>
						{/if}
					{/each}
				{/each}
			</ol>
			{#if previewStretch}
				<StretchDetailModal stretch={previewStretch} onclose={() => (previewStretch = null)} />
			{/if}

			<div class="idle-foot">
				{#if !isMicro}
					<label class="gentle-toggle" class:on={gentle}>
						<input type="checkbox" bind:checked={gentle} />
						<span>
							<strong>Bad day? Gentle version</strong>
							<small class="muted"
								>{gentle
									? `Shorter holds, half the reps, half effort, one set · ${formatSeconds(total)} instead of ${formatSeconds(fullTotal)}. Still counts.`
									: 'Same moves, shorter holds, half the reps, half effort. Still counts.'}</small
							>
						</span>
					</label>
				{/if}
				{#if resume}
					<button class="btn primary pl-start" onclick={doResume}>{resumeLabel}</button>
				{/if}
				<button class="btn pl-start" class:primary={!resume} onclick={begin}>
					<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" /></svg>
					{resume ? 'Start over' : 'Start'}
				</button>
				<p class="muted small">Your screen stays awake while you stretch.</p>
			</div>
		</div>
	{/if}
{:else}
	<div class="pl pl-active" class:paused={player.status === 'paused'} class:on-break={segment?.kind === 'break'}>
		<div class="pl-top">
			<button class="icon-btn pl-icon" onclick={requestEnd} aria-label="End workout" title="End workout">✕</button>
			<button class="pl-title" onclick={() => (showJumpSheet = true)} aria-label="Show all stretches" title="Jump to a stretch">
				<span class="pl-routine">{player.routineName}</span>
				<span class="muted small">
					Stretch {stretchNumber} of {stretchCount} · {formatSeconds(remainingTotal)} left <span aria-hidden="true">▾</span>
				</span>
			</button>
			<button class="icon-btn pl-icon" onclick={confirmRestart} title="Restart from the beginning" aria-label="Restart">
				<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
					<path d="M3 3v5h5" />
				</svg>
			</button>
		</div>
		<div
			class="pl-progress"
			role="progressbar"
			aria-label="Routine progress"
			aria-valuemin={0}
			aria-valuemax={100}
			aria-valuenow={Math.round(routineProgress * 100)}
		>
			<div class="pl-progress-fill" style={`width: ${routineProgress * 100}%`}></div>
		</div>

		{#if settings.testingMode}
			<div class="player-test-hud">
				<div class="test-hud-label">⚡ DEV TEST</div>
				<div class="test-hud-actions">
					<div class="speed-selector">
						{#each [1, 5, 10, 30] as s (s)}
							<button class="speed-btn" class:active={player.speed === s} onclick={() => setPlaybackSpeed(s)}>
								{s}x
							</button>
						{/each}
					</div>
					<button class="btn small test-btn" onclick={() => jumpToCountdown(3)}>⏱ 3s tick</button>
					<button class="btn small test-btn" onclick={instantComplete}>⚡ Finish</button>
				</div>
			</div>
		{/if}

		{#if segment}
			<div class="stage">
				<div class="stage-badges">
					{#if segment.kind === 'break'}
						<span class="pill pill-break">{segment.intro ? 'Get ready' : 'Rest'}</span>
					{:else if segment.side}
						<span class="pill pill-side">{sideLabel(segment.side)} side</span>
					{/if}
					{#if moveSetSeg?.rounds}
						<span class="pill">Round {moveSetSeg.round} of {moveSetSeg.rounds}</span>
					{/if}
					{#if moveSetSeg?.moveSets}
						<span class="pill">Set {moveSetSeg.moveSet} of {moveSetSeg.moveSets}</span>
					{/if}
					{#if segment.totalSets && segment.totalSets > 1}
						<span class="pill">Set {segment.set} of {segment.totalSets}</span>
					{/if}
					{#if loadLabel}
						<span class="pill pill-load" title={loadLabel}>{loadLabel}</span>
					{/if}
				</div>

				<h2 class="stage-title">
					{#if segment.kind === 'break' && nextSegment}
						Up next: {nextSegment.label}
					{:else}
						{segment.label}
					{/if}
				</h2>

				{#if segment.kind === 'break' && nextSegment?.stretch}
					<div class="stage-visual is-preview">
						<StretchIllustration iconKey={nextSegment.stretch.iconKey} name={nextSegment.stretch.name} side={nextSegment.side} size="100%" rounded={18} animated={false} />
					</div>
				{:else if segment.kind === 'break'}
					<div class="stage-visual stage-rest">☕</div>
				{:else}
					<button class="stage-visual" onclick={() => (showZoomModal = true)} aria-label="Show stretch details">
						{#if photoUrl}
							<img src={photoUrl} alt={segment.label} />
						{:else if segment.stretch}
							<StretchIllustration iconKey={segment.stretch.iconKey} name={segment.stretch.name} {segment} elapsed={player.elapsed} size="100%" rounded={18} animated={player.status === 'running'} />
						{/if}
					</button>
				{/if}

				<div class="stage-timer" aria-live="off">
					<ProgressRing progress={fraction} size={188} stroke={11} reverse={!!(segment.reps && repPos)}>
						<div class="ring-center">
							{#if segment.reps && repPos}
								<span class="ring-kicker">{player.status === 'paused' ? 'Rep · Paused' : 'Rep'}</span>
								<span class="rep-count" aria-label={`Rep ${repPos.rep} of ${segment.reps}`}>
									<span class="ring-num">{repPos.rep}</span><span class="rep-total">/{segment.reps}</span>
								</span>
								<span class="ring-phase" class:is-down={repPos.phase === 'down'}>{repPos.phase === 'up' ? '▲ Up' : '▼ Down'} · {Math.max(1, Math.ceil(repPos.phaseRemaining - 1e-6))}s</span>
							{:else}
								<span class="ring-num" class:long-time={secondsLeft >= 600}>{secondsLeft >= 60 ? formatSeconds(secondsLeft) : secondsLeft}</span>
								<span class="ring-unit">{player.status === 'paused' ? 'Paused' : secondsLeft >= 60 ? 'min' : 'sec'}</span>
							{/if}
						</div>
					</ProgressRing>
					{#if !segment.reps}
						<button class="extend-btn" onclick={() => extend(15)} aria-label="Add 15 seconds">+15s</button>
					{/if}
				</div>

				<div class="cue-slot">
					{#if segment.kind === 'break' && !nextSegment?.stretch?.description}
						{#if nextSegment?.side && nextSegment.switched}
							<p class="stage-cue">Switch sides — {nextSegment.side} side next</p>
						{:else if nextSegment?.side}
							<p class="stage-cue">Get ready — {nextSegment.side} side first</p>
						{:else}
							<p class="stage-cue">Breathe and get ready</p>
						{/if}
					{:else if cueSeg?.stretch?.description}
						<button class="stage-cue-btn" onclick={() => (showZoomModal = true)} aria-label="Show full instructions">
							<span class="stage-cue" bind:this={cueEl}>{#if segment.kind === 'break' && cueSeg.side}<strong>{cueSeg.switched ? `Switch sides: ${cueSeg.side} next.` : `${sideLabel(cueSeg.side)} side first.`}</strong>{' '}{/if}{cueSeg.stretch.description}</span>
							{#if cueClamped}<span class="cue-more">More ›</span>{/if}
						</button>
					{/if}
				</div>
			</div>
		{/if}

		<div class="pl-bottom">
			{#if nextSegment && segment?.kind !== 'break'}
				<p class="next-line muted small">
					Next: <strong>{nextSegment.kind === 'break' ? `Rest ${durationText(nextSegment.seconds)}` : `${nextSegment.label}${nextSegment.side ? ` · ${sideLabel(nextSegment.side)}` : ''}`}</strong>
				</p>
			{:else if !nextSegment}
				<p class="next-line muted small">Last one — nearly there!</p>
			{:else}
				<p class="next-line muted small">&nbsp;</p>
			{/if}
			<div class="controls">
				<button class="ctrl" onclick={back} title="Previous" aria-label="Previous">
					<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 6h2v12H6zm3.5 6l8.5 6V6z" /></svg>
				</button>
				<button
					class="ctrl ctrl-main"
					onclick={togglePause}
					aria-label={player.status === 'paused' ? 'Resume' : 'Pause'}
					title={player.status === 'paused' ? 'Resume (Space)' : 'Pause (Space)'}
				>
					{#if player.status === 'paused'}
						<svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" style="margin-left: 3px" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
					{:else}
						<svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" /></svg>
					{/if}
				</button>
				<button class="ctrl" onclick={skip} title="Skip" aria-label="Skip">
					<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" /></svg>
				</button>
			</div>
		</div>
	</div>

	{#if showZoomModal && cueSeg?.stretch}
		<Modal onclose={() => (showZoomModal = false)} class="zoom-sheet">
			{#snippet header()}
				<h2 style="font-size: 1.2rem">{segment?.kind === 'break' ? 'Up next: ' : ''}{cueSeg.label}</h2>
				{#if cueSeg.side}<span class="muted small">{sideLabel(cueSeg.side)} side</span>{/if}
			{/snippet}
			<div class="zoom-visual">
				{#if photoUrl && segment?.kind !== 'break'}
					<img src={photoUrl} alt={cueSeg.label} />
				{:else}
					<StretchIllustration iconKey={cueSeg.stretch.iconKey} name={cueSeg.stretch.name} side={cueSeg.side} segment={cueSeg.kind === 'stretch' && segment?.kind === 'stretch' ? cueSeg : undefined} elapsed={player.elapsed} animated={segment?.kind === 'stretch' && player.status === 'running'} size="100%" rounded={18} />
				{/if}
			</div>
			{#if cueSeg.stretch.description}
				<p class="zoom-desc">{cueSeg.stretch.description}</p>
			{/if}
			{#if musclesFor(cueSeg.stretch).length > 0}
				<div class="zoom-muscles"><MuscleChips muscles={musclesFor(cueSeg.stretch)} /></div>
			{/if}
			<button class="btn primary" style="width: 100%; font-weight: 700" onclick={() => (showZoomModal = false)}>Back to timer</button>
		</Modal>
	{/if}

	{#if showEndSheet}
		<Modal title="End workout?" subtitle={`${formatSeconds(Math.round(player.played))} done · ${formatSeconds(remainingTotal)} to go`} onclose={keepGoing}>
			<div class="end-actions">
				<button class="btn primary" onclick={keepGoing}>Keep going</button>
				{#if liveTotal > 0 && player.played / liveTotal >= 0.5}
					<button class="btn" onclick={endAndCount}>End and count it</button>
				{/if}
				<button class="btn ghost danger" onclick={endWorkout}>End without saving</button>
			</div>
		</Modal>
	{/if}

	{#if showJumpSheet}
		<Modal title="Jump to" subtitle={totalSets > 1 ? `Set ${currentSet} of ${totalSets}` : undefined} onclose={() => (showJumpSheet = false)}>
			<ol class="jump-list">
				{#each jumpRows as row, i (row.index)}
					<li>
						<button class="jump-row" class:current={i + 1 === stretchNumber} onclick={() => jump(row.index)}>
							<span class="idle-num">{i + 1}</span>
							<PhotoThumb photoId={row.s.stretch?.photoId} iconKey={row.s.stretch?.iconKey} name={row.s.stretch?.name ?? row.s.label} size={40} rounded={8} />
							<span class="idle-name">{row.s.stretch?.name || row.s.label}</span>
							{#if row.s.stretch}<span class="idle-dur muted small">{stretchDurationLabel(row.s.stretch)}</span>{/if}
						</button>
					</li>
				{/each}
			</ol>
		</Modal>
	{/if}

	{#if player.status === 'finished'}
		<div class="finish" role="dialog" aria-modal="true" aria-labelledby="finish-title">
			<div class="finish-burst" aria-hidden="true">🎉</div>
			<h2 id="finish-title">{player.partial ? 'Counted as done' : 'Routine complete'}</h2>
			<p class="finish-stats muted">
				{#if player.partial}
					{formatSeconds(Math.round(player.played))} of {formatSeconds(liveTotal)} · stretch {stretchNumber} of {stretchCount}
				{:else}
					{formatSeconds(total)} · {stretchCount} stretch{stretchCount === 1 ? '' : 'es'}{totalSets > 1 ? ` × ${totalSets} sets` : ''}
				{/if}
			</p>
			<div class="finish-streak">
				<span class="finish-flame" aria-hidden="true">🔥</span>
				<span>
					{#if streakNow > 1}
						<strong>{streakNow}-day streak</strong> — keep it going!
					{:else}
						<strong>Streak started</strong> — come back tomorrow
					{/if}
				</span>
			</div>
			{#if !isMicro && !isFocus && !player.partial && !gentle && player.loggedAt !== null}
				<div class="feel-check" role="group" aria-labelledby="feel-q">
					<span id="feel-q" class="small">How did that feel? <span class="muted">(optional)</span></span>
					<div class="feel-chips">
						{#each feelOptions as o (o.value)}
							<button class="feel-chip" class:on={feel === o.value} aria-pressed={feel === o.value} onclick={() => rateFeel(o.value)}>{o.label}</button>
						{/each}
					</div>
					{#if feel}
						<span class="small muted feel-note">
							{!settings.progressPrompts
								? 'Noted.'
								: feel === 'easy'
									? 'Noted. A few easy plays in a row and the app will suggest a step up.'
									: feel === 'hard'
										? 'Noted. Two hard plays in a row and it will suggest easing off.'
										: 'Noted. That’s the sweet spot.'}
						</span>
					{/if}
				</div>
			{/if}
			{#if settings.painTracking}
				<div class="pain-check" role="group" aria-labelledby="pain-q">
					{#if painScore === null}
						<span id="pain-q" class="small">How’s the pain right now? <span class="muted">(optional)</span></span>
						<div class="pain-chips">
							{#each Array.from({ length: 11 }, (_, i) => i) as n (n)}
								<button class="pain-chip" style="--pain: {n}" aria-label="Pain {n} out of 10" onclick={() => checkIn(n)}>{n}</button>
							{/each}
						</div>
						<span class="pain-scale muted small"><span>0 none</span><span>10 worst</span></span>
					{:else}
						<span id="pain-q" class="small pain-logged">
							<span class="zone-dot zone-{painZone(painScore)}" aria-hidden="true"></span>
							<span><strong>{painScore}/10.</strong> {zoneAdvice[painZone(painScore)]}</span>
						</span>
						{#if painDetailed}
							<a class="small journal-link" href="/journal">Saved to your pain journal ›</a>
						{:else}
							<button class="btn small ghost" onclick={undoCheckIn}>Undo</button>
							{#if painScore > 0}
								<span class="small muted">Where? (optional)</span>
								<PainAreaChips bind:selected={painAreas} label="Where does it hurt?" onchange={setLastPainAreas} />
								<button class="btn small ghost" onclick={openPainDetail}>Add details (exact spot, cause…) ›</button>
							{/if}
						{/if}
					{/if}
				</div>
			{/if}
			{#if stepOffer}
				<div class="step-offer" role="group" aria-labelledby="step-q">
					<span id="step-q" class="small"><strong>Ready to step up?</strong> <span class="muted">{stepOffer.why}</span></span>
					<span class="small muted">Next time: {stepOffer.preview}</span>
					<div class="step-actions">
						<button class="btn small primary" onclick={stepUp}>Step up</button>
						<button class="btn small ghost" onclick={notYet}>Not yet</button>
					</div>
				</div>
			{/if}
			{#if painDetail}
				<PainEntryEditor
					entry={painDetail}
					onclose={() => (painDetail = null)}
					ondone={(at) => {
						painDetailed = at !== null;
						if (at === null) {
							painScore = null;
							painAreas = [];
						}
					}}
				/>
			{/if}
			<div class="finish-actions">
				<button class="btn primary" onclick={done}>Done</button>
				<button class="btn" onclick={restart}>Play again</button>
			</div>
		</div>
	{/if}
{/if}

<style>
	.pl {
		height: 100dvh;
		display: flex;
		flex-direction: column;
		padding: max(0.6rem, env(safe-area-inset-top)) 1rem max(0.9rem, env(safe-area-inset-bottom));
		max-width: 560px;
		margin: 0 auto;
	}

	.pl-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		flex-shrink: 0;
		min-height: 2.6rem;
	}
	.pl-icon {
		width: 2.5rem;
		height: 2.5rem;
		display: grid;
		place-items: center;
		font-size: 1.1rem;
		text-decoration: none;
		color: var(--text);
	}
	.pl-back {
		color: var(--accent);
		font-weight: 600;
		text-decoration: none;
		padding: 0.4rem 0;
	}
	button.pl-back {
		background: none;
		border: 0;
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	/* ---------- idle ---------- */
	.gentle-toggle {
		display: flex;
		align-items: flex-start;
		gap: 0.6rem;
		width: 100%;
		padding: 0.6rem 0.75rem;
		margin-bottom: 0.6rem;
		border: 1px solid var(--border);
		border-radius: 12px;
		cursor: pointer;
		text-align: left;
	}
	.gentle-toggle.on {
		border-color: var(--accent);
		background: color-mix(in srgb, var(--accent) 10%, transparent);
	}
	.gentle-toggle input {
		margin-top: 0.2rem;
		accent-color: var(--accent);
	}
	.gentle-toggle span {
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
	}

	/* ---------- how did it feel ---------- */
	.feel-check {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.45rem;
		width: min(100%, 360px);
		margin: 0.25rem 0 0.5rem;
	}
	.feel-chips {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.4rem;
		width: 100%;
	}
	.feel-chip {
		min-height: 44px;
		border-radius: 999px;
		border: 1px solid var(--border);
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-size: 0.9rem;
		font-weight: 600;
		cursor: pointer;
	}
	.feel-chip.on {
		background: var(--accent);
		border-color: var(--accent);
		color: var(--on-accent);
	}
	.feel-note {
		text-align: center;
	}

	/* ---------- pain check-in ---------- */
	.step-offer {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.35rem;
		width: min(100%, 360px);
		margin: 0 0 0.75rem;
		text-align: center;
	}
	.step-actions {
		display: flex;
		gap: 0.5rem;
	}
	.pain-check {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.45rem;
		width: min(100%, 360px);
		margin: 0.25rem 0 0.75rem;
	}
	.pain-chips {
		display: grid;
		grid-template-columns: repeat(6, 1fr);
		gap: 0.35rem;
		width: 100%;
	}
	.pain-chip {
		min-height: 44px;
		min-width: 0;
		border-radius: 8px;
		border: 1px solid var(--border);
		background: color-mix(in srgb, #e0533d calc(var(--pain) * 8%), var(--surface));
		color: var(--text);
		font: inherit;
		font-size: 0.85rem;
		font-weight: 700;
		cursor: pointer;
		padding: 0;
	}
	.pain-logged {
		display: flex;
		align-items: baseline;
		gap: 0.45rem;
		text-align: left;
	}
	.zone-dot {
		flex: none;
		width: 0.7rem;
		height: 0.7rem;
		border-radius: 50%;
	}
	.zone-green {
		background: #2fa86b;
	}
	.zone-amber {
		background: #e3a21a;
	}
	.zone-red {
		background: #e0533d;
	}
	.pain-scale {
		display: flex;
		justify-content: space-between;
		width: 100%;
	}
	.idle-head {
		text-align: center;
		margin: 0.6rem 0 1rem;
	}
	.idle-head h1 {
		font-size: 1.7rem;
		font-weight: 800;
	}
	.idle-head p {
		margin: 0.3rem 0 0;
	}
	.idle-head strong {
		color: var(--text);
	}
	.idle-list {
		list-style: none;
		margin: 0;
		padding: 0.3rem;
		flex: 0 1 auto;
		min-height: 0;
		overflow-y: auto;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 16px;
	}
	.idle-row {
		display: flex;
		align-items: center;
		gap: 0.7rem;
		width: 100%;
		padding: 0.45rem 0.55rem;
		border: 0;
		border-radius: 12px;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.idle-row:active {
		background: var(--surface-2);
	}
	.idle-chev {
		color: var(--muted);
		font-size: 1.2rem;
	}
	.idle-muscles {
		display: flex;
		justify-content: center;
		margin-top: 0.5rem;
	}
	.idle-muscles :global(.muscle-chips) {
		justify-content: center;
	}
	.zoom-muscles {
		margin: 0 0 0.9rem;
	}
	.idle-list li + li {
		border-top: 1px solid var(--border);
	}
	.idle-list .idle-repeat, .idle-list .idle-rest {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.25rem 0.5rem;
		padding: 0.55rem 0.65rem;
		font-size: 0.85rem;
		background: var(--surface-2);
		border-radius: 8px;
	}
	.idle-repeat {
		color: var(--accent);
	}
	.idle-block-icon {
		width: 1.1rem;
		height: 1.1rem;
		flex-shrink: 0;
	}
	.idle-rest {
		color: var(--muted);
	}
	.idle-rest strong {
		margin-left: auto;
		color: var(--text);
	}
	.idle-list .idle-in-repeat {
		margin-left: 0.4rem;
		border-left: 2px solid color-mix(in srgb, var(--accent) 65%, var(--border));
	}
	.idle-num {
		width: 1.2rem;
		text-align: center;
		color: var(--muted);
		font-weight: 700;
		font-size: 0.85rem;
		font-variant-numeric: tabular-nums;
	}
	.idle-text {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 0.1rem;
	}
	.idle-name {
		font-weight: 600;
		line-height: 1.25;
	}
	.idle-foot {
		margin-top: auto;
		flex-shrink: 0;
		text-align: center;
		padding-top: 1rem;
	}
	.idle-foot p {
		margin: 0.55rem 0 0;
	}
	.pl-start {
		width: 100%;
		padding: 1rem;
		font-size: 1.2rem;
		font-weight: 800;
		border-radius: 16px;
	}

	/* ---------- active ---------- */
	.pl-title {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		line-height: 1.2;
	}
	button.pl-title {
		background: none;
		border: 0;
		color: inherit;
		font: inherit;
		cursor: pointer;
		padding: 0.15rem 0.3rem;
		border-radius: 8px;
	}
	button.pl-title:hover {
		background: var(--surface-2);
	}
	.pl-routine {
		font-weight: 700;
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.pl-progress {
		height: 4px;
		border-radius: 999px;
		background: var(--surface-2);
		overflow: hidden;
		margin: 0.5rem 0 0;
		flex-shrink: 0;
	}
	.pl-progress-fill {
		height: 100%;
		background: var(--accent);
		border-radius: inherit;
		transition: width 0.3s linear;
	}

	.stage {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: safe center;
		gap: 0.6rem;
		text-align: center;
		padding: 0.5rem 0;
	}
	.stage-badges {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.35rem;
		min-height: 1.6rem;
		align-items: center;
	}
	.pill {
		display: inline-flex;
		align-items: center;
		padding: 0.22rem 0.65rem;
		border-radius: 999px;
		background: var(--surface-2);
		color: var(--muted);
		font-size: 0.75rem;
		font-weight: 800;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}
	.pill-side {
		background: var(--accent);
		color: var(--on-accent);
	}
	.pill-break {
		background: color-mix(in srgb, var(--ok) 16%, var(--surface));
		color: var(--text);
	}
	.pill-load {
		max-width: 8rem;
		display: inline-block;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		background: color-mix(in srgb, var(--accent) 16%, var(--surface-2));
		color: var(--accent-strong);
	}
	.stage-title {
		font-size: 1.45rem;
		font-weight: 800;
		line-height: 1.2;
		min-height: 2.4em;
		align-content: center;
		max-width: 100%;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.stage-visual {
		width: min(100%, 320px, 38dvh * 1.25);
		aspect-ratio: 5 / 4;
		flex-shrink: 1;
		min-height: min(112px, 20dvh);
		padding: 0;
		border: none;
		background: var(--surface-2);
		border-radius: 18px;
		overflow: hidden;
		cursor: pointer;
		display: grid;
		grid-template: minmax(0, 1fr) / minmax(0, 1fr);
		place-items: center;
		box-shadow: 0 10px 30px rgba(0, 0, 0, 0.12);
		transition: transform 0.12s;
	}
	button.stage-visual:active {
		transform: scale(0.98);
	}
	/* The flex layout may allocate less than the preferred 5:4 height.
	   Give the SVG the actual slot size so its viewBox meets the viewport. */
	.stage-visual > :global(.stretch-illustration) {
		height: 100% !important;
		min-width: 0;
		min-height: 0;
	}
	.stage-visual img {
		width: 100%;
		height: 100%;
		/* Show the whole uploaded photo; letterbox rather than crop. */
		object-fit: contain;
		min-width: 0;
		min-height: 0;
		background: var(--surface-2, rgba(127, 127, 127, 0.12));
	}
	.stage-visual.is-preview {
		cursor: default;
		opacity: 0.75;
	}
	.stage-rest {
		cursor: default;
		font-size: 3rem;
	}

	.stage-timer {
		flex-shrink: 0;
		transition: opacity 0.2s;
		position: relative;
	}
	.extend-btn {
		position: absolute;
		right: -3.2rem;
		bottom: 0.4rem;
		min-height: 44px;
		padding: 0.35rem 0.6rem;
		border-radius: 999px;
		border: 1px solid var(--border);
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-size: 0.85rem;
		font-weight: 700;
		cursor: pointer;
	}
	.stage-cue-btn {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.15rem;
		background: none;
		border: 0;
		padding: 0;
		font: inherit;
		color: inherit;
		cursor: pointer;
	}
	.cue-more {
		color: var(--accent);
		font-size: 0.85rem;
		font-weight: 600;
	}
	.end-actions {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	.jump-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}
	.jump-row {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		width: 100%;
		padding: 0.4rem 0.5rem;
		border: 1px solid transparent;
		border-radius: 10px;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.jump-row.current {
		border-color: var(--accent);
		background: color-mix(in srgb, var(--accent) 10%, transparent);
	}
	.paused .stage-timer :global(.ring-fg) {
		opacity: 0.55;
	}
	.on-break .stage-timer :global(.ring-fg) {
		stroke: var(--ok);
	}
	.ring-center {
		display: flex;
		flex-direction: column;
		align-items: center;
		line-height: 1;
	}
	.ring-num {
		font-size: 4rem;
		font-weight: 800;
		letter-spacing: -0.04em;
		font-variant-numeric: tabular-nums;
	}
	.ring-num.long-time {
		font-size: 3rem;
	}
	.ring-kicker {
		margin-bottom: 0.25rem;
		font-size: 0.72rem;
		font-weight: 800;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: var(--muted);
	}
	.rep-count {
		display: flex;
		align-items: baseline;
		justify-content: center;
		gap: 0.2rem;
	}
	.rep-total {
		font-size: 1.6rem;
		font-weight: 650;
		font-variant-numeric: tabular-nums;
		color: var(--muted);
	}
	.ring-phase {
		margin-top: 0.35rem;
		font-size: 1.05rem;
		font-weight: 700;
		white-space: nowrap;
		color: var(--accent);
	}
	.ring-phase.is-down {
		color: var(--text);
	}
	.ring-unit {
		margin-top: 0.2rem;
		font-size: 0.72rem;
		font-weight: 800;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: var(--muted);
	}
	.paused .ring-unit {
		color: var(--accent);
	}

	.cue-slot {
		min-height: 4.9rem;
		flex-shrink: 0;
		display: flex;
		justify-content: center;
	}
	.stage-cue {
		margin: 0;
		max-width: 26rem;
		color: var(--text);
		font-size: 0.95rem;
		line-height: 1.4;
		display: -webkit-box;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.pl-bottom {
		flex-shrink: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.6rem;
	}
	.next-line {
		margin: 0;
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.next-line strong {
		color: var(--text);
	}
	.controls {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 1.6rem;
	}
	.ctrl {
		width: 3.4rem;
		height: 3.4rem;
		border-radius: 50%;
		border: 1px solid var(--border);
		background: var(--surface);
		color: var(--text);
		display: grid;
		place-items: center;
		cursor: pointer;
		transition: transform 0.08s, background 0.15s;
		touch-action: manipulation;
	}
	.ctrl:active {
		transform: scale(0.93);
	}
	.ctrl-main {
		width: 4.6rem;
		height: 4.6rem;
		border: none;
		background: var(--accent);
		color: var(--on-accent);
	}
	.ctrl-main:hover {
		background: var(--accent-strong);
	}

	@media (max-width: 350px) {
		.extend-btn {
			right: -2.6rem;
		}
	}
	@media (max-height: 760px) {
		.stage {
			gap: 0.4rem;
			padding: 0.35rem 0;
		}
		.stage-badges {
			min-height: 0;
		}
		.stage-badges:empty {
			display: none;
		}
		.stage-title {
			min-height: 1.2em;
		}
		.stage-cue {
			-webkit-line-clamp: 2;
			line-clamp: 2;
		}
		.cue-slot {
			min-height: 3.4rem;
		}
		.stage :global(.ring-wrap) {
			transform: scale(0.84);
			margin: -0.9rem 0;
		}
		.pl-bottom {
			gap: 0.4rem;
		}
	}
	@media (max-height: 640px) {
		.stage :global(.ring-wrap) {
			transform: scale(0.75);
			margin: -1.4rem 0;
		}
		.ctrl-main {
			width: 4.2rem;
			height: 4.2rem;
		}
	}

	/* ---------- zoom sheet ---------- */
	:global(.zoom-sheet) {
		max-width: 460px;
	}
	.zoom-visual {
		display: flex;
		justify-content: center;
		margin-bottom: 0.8rem;
	}
	.zoom-visual > :global(*) {
		width: min(100%, 340px) !important;
	}
	.zoom-visual img {
		aspect-ratio: 5 / 4;
		object-fit: contain;
		background: var(--surface-2, rgba(127, 127, 127, 0.12));
		border-radius: 18px;
	}
	.zoom-desc {
		margin: 0 0 1rem;
		line-height: 1.5;
	}

	/* ---------- finish ---------- */
	.finish {
		position: fixed;
		inset: 0;
		z-index: 50;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		justify-content: safe center;
		overflow-y: auto;
		gap: 0.6rem;
		padding: 2rem 1.5rem;
		text-align: center;
		background: color-mix(in srgb, var(--bg) 96%, transparent);
		backdrop-filter: blur(8px);
		-webkit-backdrop-filter: blur(8px);
		animation: finishIn 0.35s cubic-bezier(0.16, 1, 0.3, 1);
	}
	.finish-burst {
		font-size: 4.5rem;
		animation: pop 0.6s cubic-bezier(0.34, 1.56, 0.64, 1);
	}
	.finish h2 {
		font-size: 2rem;
		font-weight: 800;
	}
	.finish-stats {
		margin: 0;
		font-size: 1.05rem;
	}
	.finish-streak {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		margin-top: 0.6rem;
		padding: 0.75rem 1rem;
		border-radius: 14px;
		background: var(--surface);
		border: 1px solid var(--border);
		max-width: 22rem;
		text-align: left;
	}
	.finish-flame {
		font-size: 1.6rem;
	}
	.finish-actions {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		width: min(100%, 18rem);
		margin-top: 1.2rem;
	}
	.finish-actions .btn {
		padding: 0.8rem;
		font-weight: 700;
	}
	/* short phones (375x667): tighten the finish screen so the pain check, area chips and buttons all fit */
	@media (max-height: 760px) {
		.finish {
			gap: 0.4rem;
			padding-top: 1rem;
			padding-bottom: 1rem;
		}
		.finish-burst {
			font-size: 3rem;
		}
		.finish h2 {
			font-size: 1.7rem;
		}
		.finish-actions {
			margin-top: 0.6rem;
		}
		.pain-check {
			margin-bottom: 0.4rem;
		}
	}
	@keyframes finishIn {
		from {
			opacity: 0;
		}
	}
	@keyframes pop {
		from {
			transform: scale(0.3);
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.finish,
		.finish-burst {
			animation: none;
		}
	}
	.journal-link {
		color: var(--accent);
		font-weight: 600;
		text-decoration: none;
	}
</style>
