<script lang="ts">
	import { goto } from '$app/navigation';
	import {
		applyFixer,
		continueFlare,
		dismissEase,
		easeAllForFlare,
		endFlare,
		flareCheckDue,
		startFlare,
		setBadDay,
		MICRO_BREAK_ID,
		easeOffRoutine,
		functionChecks,
		logFunctionCheck,
		logMorningCheck,
		morningChecks,
		painLog,
		sessions,
		routines,
		saveAll,
		shuffleMicroBreak,
		updateSettings,
		settings,
		streak
	} from '$lib/stores.svelte';
	import { buildTimeline, timelineTotal } from '$lib/timeline';
	import { onMount } from 'svelte';
	import { pendingResume, resumeSegments } from '$lib/player.svelte';
	import { clearResume } from '$lib/storage';
	import PainNow from '$lib/components/PainNow.svelte';
	import { dueToday, formatTime, goalProgress, playsOn, reviewLastWeek, scheduledOn } from '$lib/frequency';
	import { scheduleIcs } from '$lib/calendar';
	import { currentStreak, fixersAvailable, repairGap } from '$lib/streak';
	import {
		MEANINGFUL_CHANGE,
		daysPractised,
		easeRoutine,
		functionChange,
		functionCheckDue,
		morningVerdict,
		needsEasing,
		needsMorningCheck,
		notImproving,
		painTrend
	} from '$lib/recovery';
	import { freshStart, missedYesterday } from '$lib/habits';
	import { lessonOfWeek } from '$lib/lessons';
	import WarningSigns from '$lib/components/WarningSigns.svelte';
	import { addDays, todayKey } from '$lib/time';
	import { type Routine } from '$lib/types';
	import Modal from '$lib/components/Modal.svelte';
	import Onboarding from '$lib/components/Onboarding.svelte';
	import RehabCard from '$lib/components/RehabCard.svelte';
	import { showToast } from '$lib/toast.svelte';

	// First run only, decided once so the last step stays open after its routines are added.
	let showOnboarding = $state(!settings.onboarded && routines.length === 0 && streak.completedDates.length === 0);

	function play(r: Routine, gentle = false): void {
		goto(`/player/${r.id}${gentle && r.id !== MICRO_BREAK_ID ? '?gentle=1' : ''}`);
	}

	/** '18 min', for lines that also show clock times. */
	function routineLength(r: Routine): string {
		return `${Math.max(1, Math.round(timelineTotal(buildTimeline(r, settings)) / 60))} min`;
	}

	const streakNow = $derived(currentStreak(streak));
	const doneToday = $derived(streak.completedDates.includes(todayKey()));
	const fixers = $derived(fixersAvailable(streak));
	const gap = $derived(repairGap(streak));
	const canRepair = $derived(gap.length > 0 && fixers >= gap.length);
	/* ------------------------- weekly plan ------------------------- */

	/** Plan rows run Monday to Sunday; values index Date.getDay(). */
	const planDays = [1, 2, 3, 4, 5, 6, 0];
	const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
	const weeklyGoals = $derived(routines.filter((r) => r.frequency?.per === 'week'));
	const hasSchedule = $derived(routines.some((r) => (r.schedule?.days.length ?? 0) > 0 || r.frequency?.per === 'week'));
	/** Ticks each minute so timed slots move from "At 2:00 pm" to "Due 2:00 pm". */
	let now = $state(new Date());
	const todayIndex = $derived(now.getDay());
	onMount(() => {
		const timer = setInterval(() => (now = new Date()), 60_000);
		return () => clearInterval(timer);
	});
	const due = $derived(dueToday(routines, now));
	const upNext = $derived(due[0] ?? null);
	const scheduled = $derived(scheduledOn(routines, todayKey(now)));
	const completedToday = $derived([
		...scheduled.filter((item) => item.done >= item.target).map((item) => ({
			routine: item.routine,
			why: [item.times.map(formatTime).join(', '), item.target > 1 ? `${item.target}/${item.target} today` : 'Completed today'].filter(Boolean).join(' · ')
		})),
		...routines.filter((r) => !scheduled.some((item) => item.routine.id === r.id) && !due.some((item) => item.routine.id === r.id) && playsOn(r, todayKey(now)) > 0).map((r) => ({
			routine: r,
			why: 'Completed today'
		}))
	]);
	let showPlanModal = $state(false);
	let showWeekModal = $state(false);

	/** This week, Monday first: what's scheduled each day and how much of it got done. */
	const weekDays = $derived.by(() => {
		const today = todayKey(now);
		const monday = addDays(today, -((todayIndex + 6) % 7));
		return planDays.map((day, i) => {
			const key = addDays(monday, i);
			const items = scheduledOn(routines, key);
			const [y, m, d] = key.split('-').map(Number);
			return {
				key,
				letter: dayNames[day][0],
				name: dayNames[day],
				date: new Date(y, m - 1, d).toLocaleDateString([], { day: 'numeric', month: 'short' }),
				items,
				allDone: items.length > 0 && items.every((it) => it.done >= it.target),
				done: streak.completedDates.includes(key),
				isToday: key === today,
				past: key < today
			};
		});
	});

	/** Tick a routine on or off for a weekday from the schedule grid. */
	function toggleScheduled(r: Routine, day: number): void {
		const days = r.schedule?.days ?? [];
		const next = days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort();
		if (next.length === 0 && (r.schedule?.times.length ?? 0) === 0) r.schedule = undefined;
		else r.schedule = { days: next, times: r.schedule?.times ?? [], since: next.length > days.length ? todayKey() : r.schedule?.since };
		if (r.schedule) r.frequency = undefined;
		saveAll();
	}

	/** Hand every scheduled time to the calendar app: share sheet where supported, else a download. */
	async function exportCalendar(): Promise<void> {
		const { ics, events } = scheduleIcs(routines, settings, location.origin);
		if (events === 0) {
			showToast('Give a routine a time of day first');
			return;
		}
		const file = new File([ics], 'stretch-schedule.ics', { type: 'text/calendar' });
		if (navigator.canShare?.({ files: [file] })) {
			try {
				await navigator.share({ files: [file], title: 'Stretch schedule' });
				return;
			} catch (err) {
				if ((err as DOMException).name === 'AbortError') return;
			}
		}
		const url = URL.createObjectURL(file);
		const a = Object.assign(document.createElement('a'), { href: url, download: file.name });
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	}

	/* ------------------------- weekly review ------------------------- */

	const thisMonday = $derived(addDays(todayKey(now), -((now.getDay() + 6) % 7)));
	const review = $derived(reviewLastWeek(routines, streak.completedDates, now));
	/** Pain average for the 7 days starting at `from`, or null without entries. */
	function painAverage(from: string): number | null {
		const to = addDays(from, 6);
		const scores = painLog.filter((p) => p.date >= from && p.date <= to).map((p) => p.score);
		return scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
	}
	const painLast = $derived(settings.painTracking ? painAverage(review.from) : null);
	const painBefore = $derived(painAverage(addDays(review.from, -7)));
	const showReview = $derived(
		settings.weeklyReview &&
			settings.reviewDismissed !== thisMonday && (review.scheduled > 0 || review.activeDays > 0 || painLast !== null)
	);

	function dismissReview(): void {
		updateSettings({ reviewDismissed: thisMonday });
	}

	const practised = $derived(daysPractised(streak.completedDates, 30, todayKey(now)));

	/* ----------------------- recovery check-ins ----------------------- */

	const askMorning = $derived(settings.morningCheck && needsMorningCheck(routines, streak.completedDates, morningChecks, todayKey(now)));
	/** A worse morning after yesterday's session: today's routine is suggested in its gentle version. */
	const easeOff = $derived(settings.morningCheck && morningVerdict(morningChecks, todayKey(now)) === 'worse');
	/* ----------------------- flare-up plan ----------------------- */
	const flare = $derived(settings.flare);
	/** Gentle versions are suggested on a worse morning or during a flare-up. */
	const badDay = $derived(settings.badDay === todayKey(now));
	const gentleToday = $derived(easeOff || !!flare || badDay);
	const flareDay = $derived(
		flare ? Math.round((new Date(todayKey(now)).getTime() - new Date(flare.start).getTime()) / 86_400_000) + 1 : 0
	);
	const flareCheck = $derived(flareCheckDue(flare, now.getTime()));
	const flareCanEase = $derived(
		!!flare && routines.some((r) => r.stretches.length > 0 && !(flare.eased ?? []).includes(r.id) && easeRoutine(r).changes.length > 0)
	);
	let flareWorse = $state(false);

	function toggleBadDay(): void {
		const on = !badDay;
		setBadDay(on);
		showToast(on ? 'Gentle versions for the rest of today' : 'Back to the full versions today');
	}

	function beginFlare(): void {
		startFlare();
		flareWorse = false;
		showToast('Flare-up plan on: gentle versions for now');
	}

	function easeForFlare(): void {
		const n = easeAllForFlare();
		showToast(n ? `Eased ${n} routine${n === 1 ? '' : 's'} one step` : 'Nothing left to ease');
	}

	function answerFlare(answer: 'better' | 'same' | 'worse'): void {
		if (answer === 'better') {
			endFlare('better');
			showToast('Glad it’s settling. Build back up over a week or two.');
			return;
		}
		continueFlare();
		flareWorse = answer === 'worse';
		if (flareWorse) showSigns = true;
		else showToast('Keep it gentle. I’ll ask again in two days.');
	}
	const trend = $derived(
		painTrend(settings.painTracking ? painLog : [], settings.morningCheck ? morningChecks : [], todayKey(now))
	);
	const showTrend = $derived(settings.painAlerts && trend.rising && settings.trendDismissed !== thisMonday);
	let showSigns = $state(false);

	/** Six weeks or more without a meaningful gain in pain or function: suggest getting it checked. */
	const stuck = $derived(
		settings.painAlerts &&
			(!settings.notImprovingDismissed || settings.notImprovingDismissed <= addDays(todayKey(now), -28))
			? notImproving(settings.painTracking ? painLog : [], functionChecks, todayKey(now))
			: null
	);

	/* ------------------------ task check-in (PSFS) ------------------------ */

	const showFunction = $derived(
		settings.functionChecks &&
			routines.length > 0 &&
			functionCheckDue(functionChecks, todayKey(now)) &&
			settings.functionSnoozed !== todayKey(now)
	);
	const firstFunction = $derived(functionChecks.length === 0);
	const fnExamples = ['Typing', 'Opening jars', 'Carrying shopping'];
	const scaleSteps = Array.from({ length: 11 }, (_, n) => n);
	const lastFunction = functionChecks.at(-1);
	let fnNames = $state<string[]>([0, 1, 2].map((i) => lastFunction?.items[i]?.activity ?? ''));
	let fnScores = $state<(number | null)[]>([null, null, null]);
	/** Answer to the red-flag question; null until answered. */
	let fnFlag = $state<boolean | null>(null);

	const fnItems = $derived(
		fnNames.flatMap((name, i) => {
			const activity = name.trim();
			const score = fnScores[i];
			return activity && score !== null ? [{ activity, score }] : [];
		})
	);
	/** a row with a name but no score (or the reverse) would be dropped silently, so block saving */
	const fnHalfFilled = $derived(fnNames.some((name, i) => (name.trim() !== '') !== (fnScores[i] !== null)));
	const canSaveFunction = $derived(fnItems.length > 0 && fnFlag !== null && !fnHalfFilled);

	function saveFunction(): void {
		if (!canSaveFunction) return;
		const flag = fnFlag === true;
		logFunctionCheck(fnItems, flag);
		if (flag) showSigns = true;
		const change = functionChange(functionChecks);
		showToast(
			change && change.change >= MEANINGFUL_CHANGE
				? `Saved. Up ${change.change.toFixed(1)} since your first check-in, a real improvement.`
				: 'Saved. Next check-in in two weeks.'
		);
	}

	/** The first routine whose recent pain says do a bit less, with what easing it would change. */
	const easing = $derived.by(() => {
		if (!settings.painAlerts && !settings.progressPrompts) return null;
		const log = settings.painAlerts && settings.painTracking ? painLog : [];
		const checks = settings.painAlerts && settings.morningCheck ? morningChecks : [];
		const rated = settings.progressPrompts ? sessions : [];
		const today = todayKey(now);
		for (const r of routines) {
			// The rehab plan is dosed per area on its own page.
			if (r.managed === 'rehab') continue;
			const why = needsEasing(r, log, checks, today, rated);
			if (why) return { routine: r, reason: why.reason, plan: easeRoutine(r) };
		}
		return null;
	});

	function applyEase(r: Routine): void {
		const result = easeOffRoutine(r.id);
		if (result?.changes.length) showToast(`Eased off: ${result.changes.length} change${result.changes.length === 1 ? '' : 's'}`);
	}

	function answerMorning(verdict: 'better' | 'same' | 'worse'): void {
		logMorningCheck(verdict);
		if (verdict === 'better') showToast('Good sign — carry on as planned');
		else if (verdict === 'same') showToast('Steady — keep the plan as it is');
	}

	function dayName(key: string): string {
		const [y, m, d] = key.split('-').map(Number);
		return new Date(y, m - 1, d).toLocaleDateString([], { weekday: 'long' });
	}

	function openPlan(): void {
		showWeekModal = false;
		showPlanModal = true;
	}

	function startMicroBreak(): void {
		const r = shuffleMicroBreak();
		goto(`/player/${r.id}`);
	}

	/* ------------------------- habit nudges ------------------------- */

	const todayStr = $derived(todayKey(now));
	const habitRoutine = $derived(upNext?.routine ?? routines[0]);
	let missCardClosed = $state(false);
	const showMissCard = $derived(!missCardClosed && routines.length > 0 && missedYesterday(streak, routines, todayStr));
	const fresh = $derived(routines.length > 0 && !showMissCard ? freshStart(streak, todayStr, settings.freshStartDismissed) : null);
	const lesson = $derived(lessonOfWeek(todayStr));
	/** The RSI tips suit recovery and desk-strain prevention, not general flexibility or strength goals. */
	const rsiGoal = $derived(!settings.goal || settings.goal === 'recovery' || settings.goal === 'prevention');

	function handleRepairStreak(): void {
		if (gap.length === 0 || fixers < gap.length) return;
		const [y, m, d] = gap[0].split('-').map(Number);
		const first = new Date(y, m - 1, d).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
		const dateDesc = gap.length === 1 ? first : `${gap.length} missed days`;
		const fixerDesc = gap.length === 1 ? '1 reserve day' : `${gap.length} reserve days`;
		if (confirm(`Use ${fixerDesc} to fill in ${dateDesc} and restore your streak?`)) {
			applyFixer();
		}
	}

	let resumeState = $state(pendingResume());
	const resumeInfo = $derived.by(() => {
		const r = resumeState;
		if (!r) return null;
		const segs = resumeSegments(r, settings);
		const seg = segs[r.index];
		const list = r.routine.stretches;
		let n = seg?.stretch ? list.findIndex((x) => x.id === seg.stretch?.id) : -1;
		if (n < 0) {
			const next = segs
				.slice(r.index)
				.find((x) => x.kind === 'stretch' && x.stretch);
			n = next?.stretch ? list.findIndex((x) => x.id === next.stretch?.id) : 0;
		}
		const mins = Math.max(0, Math.round((Date.now() - r.savedAt) / 60000));
		return { name: r.routine.name || 'routine', n: Math.max(0, n) + 1, m: list.length, mins };
	});
</script>

<svelte:head>
	<title>Stretch & Recovery</title>
</svelte:head>

{#if resumeState && resumeInfo}
	<section class="card nudge-card" aria-labelledby="resume-title">
		<h2 id="resume-title">Resume {resumeInfo.name}</h2>
		<p class="small">Move {resumeInfo.n} of {resumeInfo.m} · paused {resumeInfo.mins < 1 ? 'just now' : resumeInfo.mins < 60 ? `${resumeInfo.mins} min ago` : `${Math.round(resumeInfo.mins / 60)} h ago`}</p>
		<div class="nudge-actions">
			<button class="btn small primary" onclick={() => goto('/player/' + resumeState?.routineId)}>Resume</button>
			<button
				class="link-btn"
				onclick={() => {
					clearResume();
					resumeState = null;
				}}>Discard</button
			>
		</div>
	</section>
{/if}

<section class="card home-today" aria-labelledby="today-title">
	<div class="today-heading">
		<h1 id="today-title">Today</h1>
		<span class="muted small">{now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' })}</span>
	</div>
	{#if due.length > 0}
		<ul class="today-routines" aria-label="Today's outstanding routines">
			{#each due as item, i (item.routine.id)}
				<li class="daily-routine" class:next={i === 0}>
					<a class="daily-link" href={`/routine/${item.routine.id}`} aria-label={`View or edit ${item.routine.name || 'routine'}`}>
						{#if i === 0}
							<span class="next-label">{item.state === 'due' ? 'Due now' : 'Up next'}</span>
						{/if}
						<strong>{item.routine.name || 'Untitled routine'}</strong>
						<span class="muted small">{item.why}{item.time && item.target > 1 ? ` · ${item.done + 1} of ${item.target} today` : ''} · {routineLength(item.routine)}</span>
						{#if i === 0 && item.routine.cue}
							<span class="muted small">After I {item.routine.cue}</span>
						{/if}
					</a>
					<button
						class="daily-play"
						class:primary={i === 0}
						onclick={() => play(item.routine, gentleToday)}
						disabled={item.routine.stretches.length === 0}
						aria-label={`Play ${item.routine.name || 'routine'}`}
					>
						<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" /></svg>
					</button>
				</li>
			{/each}
		</ul>
	{:else if completedToday.length > 0}
		<p class="today-empty"><strong>All done for today ✓</strong></p>
	{:else if hasSchedule}
		<p class="today-empty"><strong>Rest day</strong><span class="muted small">Nothing scheduled. A micro-break still counts.</span></p>
	{:else if routines.length === 0}
		<p class="today-empty"><strong>Make your first routine</strong><span class="muted small">Pick a ready-made flow or build your own.</span></p>
	{:else}
		<p class="today-empty"><strong>Plan your week</strong><span class="muted small">Give routines days and times to see what's next.</span></p>
	{/if}
	{#if completedToday.length > 0}
		<h2 class="completed-heading">Completed</h2>
		<ul class="today-routines completed" aria-label="Today's completed routines">
			{#each completedToday as item (item.routine.id)}
				<li class="daily-routine">
					<a class="daily-link" href={`/routine/${item.routine.id}`} aria-label={`View or edit ${item.routine.name || 'routine'}`}>
						<strong>{item.routine.name || 'Untitled routine'}</strong>
						<span class="muted small">{item.why} · {routineLength(item.routine)}</span>
					</a>
					<span class="daily-done" aria-label="Completed">✓</span>
					<button class="daily-play" onclick={() => play(item.routine, gentleToday)} disabled={item.routine.stretches.length === 0} aria-label={`Play ${item.routine.name || 'routine'} again`}>
						<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" /></svg>
					</button>
				</li>
			{/each}
		</ul>
	{/if}
	{#if flare || easeOff}
		<p class="muted small gentle-note">{flare ? 'Flare-up' : 'Worse this morning'} · gentle versions today</p>
	{/if}
	{#if !flare && !easeOff}
		<button type="button" class="bad-day-btn small" class:on={badDay} aria-pressed={badDay} onclick={() => toggleBadDay()}>
			{badDay ? 'Gentle today · undo' : 'Bad day? Go gentle today'}
		</button>
	{/if}
	{#if hasSchedule}
		<button class="week-strip" aria-label="Open this week’s schedule" onclick={() => (showWeekModal = true)}>
			{#each weekDays as d (d.key)}
				<span
					class="week-day"
					class:done={d.allDone || (d.items.length === 0 && d.done)}
					class:today={d.isToday}
					class:missed={d.past && d.items.length > 0 && !d.allDone}
					class:rest={d.items.length === 0}
					aria-hidden="true">{d.letter}</span
				>
			{/each}
		</button>
	{/if}
	<div class="today-actions">
		{#if routines.length === 0}
			<a class="btn small primary" href="/routines">＋ Add a routine</a>
		{/if}
		<button class="btn small" onclick={startMicroBreak}>2-min micro-break</button>
		{#if routines.length > 0}
			{#if hasSchedule}
				<button class="btn small ghost" onclick={() => (showWeekModal = true)}>This week</button>
			{:else}
				<button class="btn small ghost" onclick={openPlan}>Schedule routines</button>
			{/if}
		{/if}
	</div>
</section>

<div class="home-streak">
	<a class="home-streak-link" href="/stats">
		<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" /></svg>
		<strong>{streakNow > 0 ? `${streakNow} day streak` : 'No streak yet'}</strong>
		<span class="muted small">{doneToday ? '✓ Done today' : `${practised}/30 days active`}</span>
	</a>
	{#if canRepair}
		<button class="btn small" onclick={handleRepairStreak}>Fix streak</button>
	{/if}
</div>

<RehabCard />
{#if flare}
	<section class="card flare-card" aria-labelledby="flare-title">
		<div class="spread">
			<h2 id="flare-title">🔥 Flare-up · day {flareDay}</h2>
			<button class="btn ghost small" onclick={() => endFlare('ended')}>End</button>
		</div>
		{#if flareCheck}
			<p class="small"><strong>How is it compared with when it flared?</strong></p>
			<div class="morning-choices">
				<button class="btn small" onclick={() => answerFlare('better')}>Better</button>
				<button class="btn small" onclick={() => answerFlare('same')}>Same</button>
				<button class="btn small" onclick={() => answerFlare('worse')}>Worse</button>
			</div>
		{/if}
		{#if flareWorse}
			<p class="small flare-warn">
				Getting worse after a few days of easing off is worth a check with a GP or physio, sooner if numbness,
				weakness or night pain is growing.
			</p>
		{/if}
		<ul class="flare-tips small">
			<li>Keep moving gently: gentle versions and micro-breaks, not full rest.</li>
			<li>Cut back the task that set it off, and break it up every 20–30 minutes.</li>
			<li>Heat or cold, whichever feels better, for 10–15 minutes.</li>
			<li>Most flare-ups settle within a few days to two weeks.</li>
		</ul>
		<div class="flare-actions">
			{#if flareCanEase}
				<button class="btn small" onclick={easeForFlare}>Ease all routines one step</button>
			{:else if flare.eased?.length}
				<span class="muted small">Eased {flare.eased.length} routine{flare.eased.length === 1 ? '' : 's'}. Step back up once it settles.</span>
			{/if}
			<button class="btn ghost small" onclick={() => (showSigns = true)}>When to get it checked</button>
		</div>
	</section>
{/if}

{#if settings.painTracking || askMorning || showFunction}
	<section class="card home-recovery" aria-labelledby="recovery-title">
		<h2 id="recovery-title">Recovery check-ins</h2>
		{#if settings.painTracking}
			<details class="recovery-check">
				<summary>How’s the pain?</summary>
				<div class="recovery-content">
					<PainNow />
					{#if !flare}
						<button class="btn ghost small flare-btn" onclick={beginFlare}>I’m having a flare-up</button>
					{/if}
				</div>
			</details>
		{/if}
		{#if askMorning}
			<details class="recovery-check">
				<summary>Morning check <span class="muted small">· Due today</span></summary>
				<div class="recovery-content">
					<p class="muted small">Compared with before yesterday’s session, how does it feel now?</p>
					<div class="morning-choices">
						<button class="btn" onclick={() => answerMorning('better')}>Better</button>
						<button class="btn" onclick={() => answerMorning('same')}>Same</button>
						<button class="btn" onclick={() => answerMorning('worse')}>Worse</button>
					</div>
				</div>
			</details>
		{/if}
		{#if showFunction}
			<details class="recovery-check">
				<summary>{firstFunction ? 'How are everyday tasks?' : 'Two-week check-in'} <span class="muted small">· Due today</span></summary>
				<div class="recovery-content">
					<p class="muted small">
						Pick up to three everyday things your pain makes hard, like typing, opening jars or carrying shopping. Rate
						each from 0 (can’t do it) to 10 (as well as before it started).
					</p>
					{#each [0, 1, 2] as i}
						<div class="fn-row">
							<input
								type="text"
								maxlength="80"
								placeholder="e.g. {fnExamples[i]}"
								aria-label="Everyday task {i + 1}"
								bind:value={fnNames[i]}
							/>
							<div class="fn-scale" role="group" aria-label="Rating for task {i + 1}">
								{#each scaleSteps as n}
									<button
										type="button"
										class="fn-chip"
										class:on={fnScores[i] === n}
										aria-pressed={fnScores[i] === n}
										aria-label="Rating {n} out of 10"
										onclick={() => (fnScores[i] = n)}>{n}</button>
								{/each}
							</div>
						</div>
					{/each}
					<div class="fn-flag" role="group" aria-labelledby="fn-flag-q">
						<p class="small" id="fn-flag-q">
							Since you started, any new or spreading numbness or tingling, weakness, dropping things or clumsy hands?
						</p>
						<div class="fn-yn">
							<button type="button" class="btn small" class:on={fnFlag === true} aria-pressed={fnFlag === true} onclick={() => (fnFlag = true)}>Yes</button>
							<button type="button" class="btn small" class:on={fnFlag === false} aria-pressed={fnFlag === false} onclick={() => (fnFlag = false)}>No</button>
						</div>
					</div>
					<div class="dose-choices">
						<button class="btn small primary" disabled={!canSaveFunction} onclick={saveFunction}>Save check-in</button>
						{#if fnHalfFilled}<span class="muted small">Give each task a name and a score.</span>{/if}
						<button class="btn small ghost" onclick={() => updateSettings({ functionSnoozed: todayKey(now) })}>Later</button>
					</div>
				</div>
			</details>
		{/if}
	</section>
{/if}
{#if showMissCard && habitRoutine}
	{@const r = habitRoutine}
	<section class="card nudge-card" aria-labelledby="miss-title">
		<div class="spread">
			<h2 id="miss-title">Don’t miss twice</h2>
			<button class="icon-btn" aria-label="Dismiss" onclick={() => (missCardClosed = true)}>✕</button>
		</div>
		<p class="small">Yesterday slipped by. That’s fine; one missed day doesn’t undo your progress. Something small today keeps the habit going.</p>
		{#if r.cue}
			<p class="today-cue small">↪ After I {r.cue}</p>
		{/if}
		<div class="nudge-actions">
			{#if r.fallback === 'gentle'}
				<button class="btn small primary" onclick={() => play(r, true)}>Gentle {r.name || 'routine'}</button>
			{:else}
				<button class="btn small primary" onclick={startMicroBreak}>2-minute micro-break</button>
			{/if}
			<button class="link-btn" onclick={() => play(r)}>Full routine</button>
		</div>
	</section>
{:else if fresh && habitRoutine}
	{@const r = habitRoutine}
	<section class="card nudge-card" aria-labelledby="fresh-title">
		<div class="spread">
			<h2 id="fresh-title">{fresh.kind === 'comeback' ? 'Welcome back' : 'New month, fresh start'}</h2>
			<button class="icon-btn" aria-label="Dismiss" onclick={() => updateSettings({ freshStartDismissed: todayStr })}>✕</button>
		</div>
		<p class="small">
			{#if fresh.kind === 'comeback'}
				It’s been {fresh.daysAway} days. No need to catch up; a fresh start works best with one short session.
			{:else}
				A good moment to check your plan still fits: when you’ll do it, and what it follows.
			{/if}
		</p>
		<div class="nudge-actions">
			<button class="btn small primary" onclick={startMicroBreak}>Start small</button>
			<button class="btn small" onclick={() => goto('/routine/' + r.id)}>Review my plan</button>
		</div>
	</section>
{/if}

{#if showTrend}
	<section class="card trend-card" aria-labelledby="trend-title">
		<div class="spread">
			<h2 id="trend-title">Pain is trending up</h2>
			<button class="icon-btn" aria-label="Dismiss for this week" onclick={() => updateSettings({ trendDismissed: thisMonday })}>✕</button>
		</div>
		<p class="small">{trend.reason}</p>
		<p class="muted small">
			Use gentle versions and micro-breaks for a few days, and cut back anything that flares it. If it keeps
			climbing, get it looked at.
		</p>
		<button class="btn small" onclick={() => (showSigns = true)}>When to get it checked</button>
	</section>
{/if}

{#if stuck}
	<section class="card stuck-card" aria-labelledby="stuck-title">
		<div class="spread">
			<h2 id="stuck-title">Worth getting checked</h2>
			<button class="icon-btn" aria-label="Dismiss for four weeks" onclick={() => updateSettings({ notImprovingDismissed: todayKey(now) })}>✕</button>
		</div>
		<p class="small">{stuck.reason}</p>
		<p class="muted small">
			Steady practice usually shows some change by now. It doesn’t mean anything is wrong, but a physio or GP can
			check the diagnosis and the plan.
		</p>
		<div class="dose-choices">
			<button class="btn small" onclick={() => (showSigns = true)}>When to get it checked</button>
			<a class="btn small" href="/report">Summary for your clinician</a>
		</div>
	</section>
{/if}

{#if easing}
	<section class="card ease-card" aria-labelledby="ease-title">
		<h2 id="ease-title">Ease off {easing.routine.name || 'this routine'}?</h2>
		<p class="small">{easing.reason} Doing a bit less for a week usually helps more than stopping. <a href="/learn#pain-rule">Why</a></p>
		{#if easing.plan.changes.length > 0}
			<ul class="dose-list">
				{#each easing.plan.changes.slice(0, 3) as line}
					<li>{line}</li>
				{/each}
				{#if easing.plan.changes.length > 3}<li class="muted">and {easing.plan.changes.length - 3} more</li>{/if}
			</ul>
			<div class="dose-choices">
				<button class="btn small" onclick={() => applyEase(easing.routine)}>Ease off</button>
				<button class="btn small ghost" onclick={() => dismissEase(easing.routine.id)}>Not now</button>
				<a class="small" href="/routine/{easing.routine.id}">Edit routine</a>
			</div>
		{:else}
			<p class="muted small">
				This routine is already at its lightest. Try the gentle version or a micro-break for a few days.
			</p>
			<div class="dose-choices">
				<button class="btn small" onclick={() => dismissEase(easing.routine.id)}>OK</button>
				<a class="small" href="/routine/{easing.routine.id}">Edit routine</a>
			</div>
		{/if}
	</section>
{/if}



{#if showReview}
	<section class="card review-card" aria-labelledby="review-title">
		<div class="spread">
			<h2 id="review-title">Last week</h2>
			<button class="icon-btn" aria-label="Dismiss last week’s review" onclick={dismissReview}>✕</button>
		</div>
		<div class="review-stats">
			{#if review.scheduled > 0}
				<div>
					<strong>{Math.round((review.completed / review.scheduled) * 100)}%</strong>
					<span class="muted small">of scheduled plays ({review.completed}/{review.scheduled})</span>
				</div>
			{/if}
			<div>
				<strong>{review.activeDays}/7</strong>
				<span class="muted small">days you stretched</span>
			</div>
			{#if painLast !== null}
				<div>
					<strong>{painLast.toFixed(1)}</strong>
					<span class="muted small">
						average pain{painBefore !== null
							? painLast < painBefore - 0.2
								? `, down from ${painBefore.toFixed(1)} ↓`
								: painLast > painBefore + 0.2
									? `, up from ${painBefore.toFixed(1)}`
									: ', about the same'
							: ''}
					</span>
				</div>
			{/if}
		</div>
		{#if review.bestDay}
			<p class="muted small" style="margin: 0.5rem 0 0">Best day: {dayName(review.bestDay)}.</p>
		{/if}
	</section>
{/if}


{#if rsiGoal && settings.tipDismissed !== thisMonday}
	<section class="card tip-card" aria-label="Tip of the week">
		<div class="spread">
			<span class="today-label">Tip of the week</span>
			<button class="icon-btn" aria-label="Hide until next week" onclick={() => updateSettings({ tipDismissed: thisMonday })}>✕</button>
		</div>
		<strong>{lesson.title}</strong>
		<p class="muted small">{lesson.summary}</p>
		<a class="tip-link small" href={`/learn#${lesson.id}`}>Read more</a>
	</section>
{/if}

<p class="learn-link small"><a href={`/learn#plan-${settings.goal ?? 'recovery'}`}>Your plan: what to do and how to progress ›</a></p>

{#if showOnboarding}
	<Onboarding onclose={() => (showOnboarding = false)} />
{/if}

{#if showSigns}
	<WarningSigns onclose={() => (showSigns = false)} />
{/if}

{#if showWeekModal}
	<Modal title="This week" subtitle="Planned days and routine goals" onclose={() => (showWeekModal = false)}>
		<ol class="week-list">
			{#each weekDays as d (d.key)}
				<li class="week-list-day" class:today={d.isToday} class:past={d.past}>
					<div class="week-list-head">
						<strong>{d.isToday ? 'Today' : d.name}</strong>
						<span class="muted small">{d.date}</span>
					</div>
					{#if d.items.length === 0}
						<span class="muted small">Rest day{d.done ? ' · stretched anyway ✓' : ''}</span>
					{:else}
						{#each d.items as it (it.routine.id)}
							{@const met = it.done >= it.target}
							<div class="week-item" class:met class:missed={d.past && !met}>
								<span class="week-check" aria-hidden="true">{met ? '✓' : d.past ? '✕' : '○'}</span>
								<span class="week-item-name"
									>{it.routine.name || 'Untitled routine'}<small class="muted"
										>{it.times.length ? it.times.map(formatTime).join(', ') : 'Any time'}</small
									></span
								>
								{#if it.target > 1}<span class="muted small">{Math.min(it.done, it.target)}/{it.target}</span>{/if}
								{#if d.isToday && !met}
									<button class="btn small primary" onclick={() => play(it.routine)} disabled={it.routine.stretches.length === 0}>Play</button>
								{/if}
							</div>
						{/each}
					{/if}
				</li>
			{/each}
		</ol>
		{#if weeklyGoals.length > 0}
			<div class="section-label">Weekly goals</div>
			{#each weeklyGoals as r (r.id)}
				{@const progress = goalProgress(r, now)}
				{#if progress}
					<div class="week-item" class:met={progress.done >= progress.target}>
						<span class="week-check" aria-hidden="true">{progress.done >= progress.target ? '✓' : '○'}</span>
						<span class="week-item-name">{r.name || 'Untitled routine'}</span>
						<span class="muted small">{Math.min(progress.done, progress.target)}/{progress.target} this week</span>
					</div>
				{/if}
			{/each}
		{/if}
		<div class="week-actions">
			<button class="btn" onclick={openPlan}>Edit schedule</button>
			<button class="btn" onclick={exportCalendar}>📅 Add to calendar</button>
		</div>
		<p class="muted small" style="margin: 0.6rem 0 0">Set times of day on a routine from its edit screen.</p>
	</Modal>
{/if}

{#if showPlanModal}
	<Modal title="Schedule" subtitle="Tick the days each routine is for" onclose={() => (showPlanModal = false)}>
		{#if routines.length === 0}
			<p class="muted">Make a routine first.</p>
		{:else}
			<div class="plan-grid">
				<div class="plan-grid-row plan-grid-head">
					<span></span>
					{#each planDays as day (day)}
						<span class:today={day === todayIndex}>{dayNames[day][0]}</span>
					{/each}
				</div>
				{#each routines as r (r.id)}
					<div class="plan-grid-row">
						<span class="plan-grid-name">
							{r.name || 'Untitled routine'}
							{#if r.schedule?.times.length}<small class="muted">{r.schedule.times.map(formatTime).join(', ')}</small>{/if}
						</span>
						{#each planDays as day (day)}
							{@const on = !!r.schedule?.days.includes(day)}
							<button
								class="plan-cell"
								class:on
								aria-pressed={on}
								aria-label="{r.name || 'Untitled routine'} on {dayNames[day]}"
								onclick={() => toggleScheduled(r, day)}>{on ? '✓' : ''}</button
							>
						{/each}
					</div>
				{/each}
			</div>
		{/if}
		<button class="btn primary" style="width: 100%; margin-top: 1rem" onclick={() => (showPlanModal = false)}>Done</button>
	</Modal>
{/if}

<style>
	.home-today {
		margin-bottom: 0.5rem;
		padding: 1rem;
	}
	.today-heading {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 0.5rem;
		margin-bottom: 0.65rem;
	}
	.today-heading h1 {
		font-size: 1.45rem;
	}
	.today-routines {
		padding: 0;
		margin: 0;
		list-style: none;
	}
	.daily-routine {
		display: flex;
		align-items: center;
		gap: 0.65rem;
		min-height: 66px;
		padding: 0.5rem 0;
		border-bottom: 1px solid var(--border);
	}
	.daily-routine.next {
		background: color-mix(in srgb, var(--accent) 8%, var(--surface));
		border: 0;
		border-radius: 12px;
		padding: 0.65rem;
	}
	.daily-routine:last-child {
		border-bottom: 0;
	}
	.daily-link {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		color: var(--text);
		text-decoration: none;
		overflow-wrap: anywhere;
	}
	.daily-link strong {
		font-weight: 600;
	}
	.next-label {
		font-size: 0.75rem;
		font-weight: 600;
		color: var(--accent-strong);
	}
	.daily-play {
		width: 44px;
		height: 44px;
		flex-shrink: 0;
		display: grid;
		place-items: center;
		border: 1px solid var(--border);
		background: var(--surface);
		color: var(--text);
		border-radius: 50%;
		cursor: pointer;
	}
	.daily-play.primary {
		background: var(--accent);
		border-color: var(--accent);
		color: var(--on-accent);
	}
	.daily-play:disabled { opacity: 0.45; cursor: default; }
	.daily-done {
		color: var(--ok);
		font-size: 1.1rem;
	}
	.completed-heading {
		margin-top: 0.75rem;
		color: var(--muted);
		font-size: 0.85rem;
		font-weight: 600;
	}
	.completed .daily-link strong {
		font-weight: 500;
	}
	.today-empty {
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
		margin: 0 0 0.5rem;
	}
	.gentle-note {
		margin: 0.75rem 0 0;
	}
	.home-today .bad-day-btn {
		min-height: 44px;
		font-weight: 500;
	}
	.home-today .today-actions .btn {
		min-height: 44px;
		font-weight: 500;
	}
	.home-today .week-strip {
		min-height: 44px;
		align-items: center;
	}
	.home-today .week-strip :global(.week-day.done) {
		background: color-mix(in srgb, var(--ok) 15%, var(--surface));
		color: var(--text);
	}
	.home-streak {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin: 0 0 0.75rem;
		padding: 0 0.25rem;
	}
	.home-streak-link {
		display: flex;
		align-items: center;
		flex: 1;
		flex-wrap: wrap;
		gap: 0.45rem;
		min-height: 44px;
		text-decoration: none;
		color: var(--text);
	}
	.home-streak-link strong {
		font-size: 0.875rem;
		font-weight: 600;
	}
	.home-streak .btn { min-height: 44px; }
	.home-recovery {
		padding: 0.85rem 1rem;
		margin-top: 0.75rem;
	}
	.home-recovery h2 { margin-bottom: 0.35rem; }
	.recovery-check + .recovery-check { border-top: 1px solid var(--border); }
	.recovery-check summary {
		padding: 0.75rem 0;
		min-height: 44px;
		cursor: pointer;
		font-weight: 500;
	}
	.recovery-content {
		padding: 0.25rem 0 0.75rem;
	}
	.home-recovery :global(.fn-scale) {
		grid-template-columns: repeat(6, minmax(0, 1fr));
	}
	.home-recovery :global(.fn-chip) {
		aspect-ratio: auto;
		min-height: 44px;
	}
</style>
