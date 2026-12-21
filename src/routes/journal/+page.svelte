<script lang="ts">
	import { tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { painLog, routines, sessions, settings, deleteSession, deletePainEntryWithUndo, startFocus, addMovesToRoutine, stretchFromStock, newRoutine, FOCUS_ID } from '$lib/stores.svelte';
	import { focusMoves, BASIC_EQUIPMENT, FOCUS_BLURB } from '$lib/focus';
	import { routineEquipment } from '$lib/stockTags';
	import { buildTimeline, timelineTotal, stretchDurationLabel } from '$lib/timeline';
	import { formatSeconds } from '$lib/time';
	import { showToast } from '$lib/toast.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import PhotoThumb from '$lib/components/PhotoThumb.svelte';
	import type { StockStretch } from '$lib/types';
	import { todayKey, addDays } from '$lib/time';
	import {
		rangeStart,
		filterEntries,
		dailyMax,
		bucketed,
		bucketSize,
		areaTrends,
		spotTotals,
		topTags,
		type JournalRange,
		type AreaFilter
	} from '$lib/painJournal';
	import { PAIN_AREAS, PAIN_TYPES, painSpot, spotLabel, painAreaLabel, entryAreas, tagLabel } from '$lib/painSpots';
	import BodyMap, { painColor } from '$lib/components/BodyMap.svelte';
	import Segmented from '$lib/components/Segmented.svelte';
	import PainEntryEditor from '$lib/components/PainEntryEditor.svelte';
	import { nerveSummary, nerveRising, loadHistories, loadTrend, type LoadTrend } from '$lib/insights';
	import { activityItems, muscleTotals, practiceWeeks, regionCoverage, weeklyTarget, type ActivityItem } from '$lib/activity';
	import { muscleLabels } from '$lib/muscles';
	import { formatDuration } from '$lib/sessions';
	import MuscleChips from '$lib/components/MuscleChips.svelte';
	import ProgressChecks from '$lib/components/ProgressChecks.svelte';
	import type { PainEntry } from '$lib/types';

	/** Recovery (or anyone tracking pain) gets the pain-first journal; other goals lead with practice. */
	const painFirst = $derived(!settings.goal || settings.goal === 'recovery' || settings.painTracking === true);
	const goalName = $derived({ recovery: 'recovery', prevention: 'prevention', flexibility: 'flexibility', strength: 'strength' }[settings.goal ?? 'recovery']);

	let editing = $state<PainEntry | null | undefined>(undefined);
	let journalView = $state<'overview' | 'history'>('overview');
	let range = $state<JournalRange>('30d');
	let show = $state<'all' | 'pain' | 'sessions'>('all');
	let heatChoice = $state<'pain' | 'practice' | null>(null);
	let areaChoice = $state<AreaFilter>('all');
	let dayFilter = $state<string | null>(null);
	let shown = $state(20);
	let view = $state<'front' | 'back'>('front');
	let heatEl = $state<HTMLDivElement>();

	const rangeOptions = [
		{ value: '30d', label: '30 days' },
		{ value: '3m', label: '3 months' },
		{ value: '1y', label: '1 year' },
		{ value: 'all', label: 'All' }
	];

	const today = $derived(todayKey());
	const allActivity = $derived(activityItems(sessions, routines, '0000-00-00', todayKey()));
	const from = $derived.by(() => {
		const start = rangeStart(range, today, painLog);
		const oldest = allActivity[allActivity.length - 1]?.date;
		return range === 'all' && oldest && oldest < start ? oldest : start;
	});
	const activity = $derived(allActivity.filter((a) => a.date >= from && a.date <= today));
	const practisedDays = $derived(new Set(activity.map((a) => a.date)));
	const muscles = $derived(muscleTotals(activity));
	const muscleMax = $derived(Math.max(0, ...muscles.map((m) => m.seconds)));
	const inRange = $derived(filterEntries(painLog, from, today, 'all'));
	const presentAreas = $derived(PAIN_AREAS.filter((a) => inRange.some((e) => entryAreas(e).includes(a.id))));
	const area = $derived<AreaFilter>(
		areaChoice === 'all' || presentAreas.some((a) => a.id === areaChoice) ? areaChoice : 'all'
	);
	const entries = $derived(filterEntries(painLog, from, today, area));
	const daily = $derived(dailyMax(entries, from, today, area));
	const bucket = $derived(bucketSize(daily.length));
	const points = $derived(bucketed(daily, bucket));
	const hasData = $derived(points.some((p) => p.max !== null));
	const trends = $derived(areaTrends(entries));
	/** Worst score per spot in range; with an area filter, only that area's spots. */
	const marks = $derived(
		Object.fromEntries(
			Object.entries(spotTotals(entries))
				.filter(([k]) => area === 'all' || painSpot(k.split(':')[0])?.area === area)
				.map(([k, v]) => [k, v.max])
		)
	);
	/** Open the body map on whichever side has more marked spots, until the user flips it. */
	let viewTouched = false;
	$effect(() => {
		if (viewTouched) return;
		let front = 0;
		let back = 0;
		for (const k of Object.keys(marks)) {
			if (painSpot(k.split(':')[0])?.map?.view === 'back') back++;
			else front++;
		}
		view = back > front ? 'back' : 'front';
	});
	const nerve = $derived(nerveSummary(painLog));
	/** Pain-only controls are hidden for other goals until there is some pain logged. */
	const showPainBits = $derived(painFirst || painLog.length > 0);
	/** Calendar colour: pain when there's pain to show (and pain comes first), else minutes practised. Either can be picked. */
	const canHeatPain = $derived(inRange.length > 0);
	// The Everything / Pain / Sessions choice decides the calendar too; only Everything offers its own toggle.
	const heatPain = $derived(
		show === 'sessions' ? false : canHeatPain && (show === 'pain' || (heatChoice ?? (painFirst ? 'pain' : 'practice')) === 'pain')
	);

	/* ------------------------- practice (all goals) ------------------------- */
	const target = $derived(weeklyTarget(settings.goal));
	const weeks = $derived(practiceWeeks(allActivity, today, 8));
	const thisWeek = $derived(weeks[weeks.length - 1]);
	const metRecent = $derived(weeks.slice(-5, -1).filter((w) => w.days >= target.days).length);
	const weekMax = $derived(Math.max(7, ...weeks.map((w) => w.days)));
	const coverage = $derived(regionCoverage(allActivity, today));
	const coverageNote = $derived(
		settings.goal === 'strength'
			? 'Train each area 2 to 3 times a week. Areas left for a week or more are worth adding back.'
			: settings.goal === 'flexibility'
				? 'Regular stretching keeps gains. Areas left for a week or more start to tighten up again.'
				: painFirst
					? 'Keeping the areas around a sore spot moving, not just the spot itself, supports recovery. Areas left for a week or more are worth adding back gently.'
					: 'A balanced routine works the whole body over a week.'
	);
	/* ------------------- focus session from a Body balance tile ------------------- */
	let focus = $state<{ id: string; label: string; daysSince: number | null } | null>(null);
	let focusList = $state<StockStretch[]>([]);
	let focusAdding = $state(false);
	/** Basic kit plus whatever your routines already use (bands, dumbbells…). */
	const kit = $derived(new Set([...BASIC_EQUIPMENT, ...routines.flatMap((r) => routineEquipment(r))]));
	const focusSeconds = $derived.by(() => {
		if (!focusList.length) return 0;
		const r = newRoutine('', 5);
		r.stretches = focusList.map(stretchFromStock);
		return timelineTotal(buildTimeline(r, settings));
	});
	const focusStretches = $derived(focusList.map(stretchFromStock));
	function openFocus(r: { id: string; label: string; daysSince: number | null }): void {
		focus = r;
		focusAdding = false;
		focusList = focusMoves(r.id, settings.goal, kit);
	}
	function shuffleFocus(): void {
		if (!focus) return;
		const before = new Set(focusList.map((m) => m.id));
		let next = focusMoves(focus.id, settings.goal, kit);
		// A few tries for a set that isn't identical to the one showing.
		for (let i = 0; i < 4 && next.every((m) => before.has(m.id)); i++) next = focusMoves(focus.id, settings.goal, kit);
		focusList = next;
	}
	function playFocus(): void {
		if (!focus || !focusList.length) return;
		startFocus(focus.label, focusList);
		focus = null;
		goto(`/player/${FOCUS_ID}`);
	}
	function addFocusTo(id: string, name: string): void {
		const n = addMovesToRoutine(id, focusList);
		focus = null;
		showToast(n ? `Added ${n} ${n === 1 ? 'move' : 'moves'} to ${name || 'your routine'}` : `${name || 'That routine'} already has these moves`, {
			action: 'Open',
			onAction: () => goto(`/routine/${id}`)
		});
	}
	function sinceLabel(d: number | null): string {
		if (d === null) return 'Not yet';
		if (d === 0) return 'Today';
		if (d === 1) return 'Yesterday';
		return `${d} days ago`;
	}
	function shortDate(key: string): string {
		return parseKey(key).toLocaleDateString(undefined, { day: 'numeric', month: 'numeric' });
	}
	function minutesLabel(sec: number): string {
		return sec >= 3600 ? `${(sec / 3600).toFixed(1)} h` : `${Math.round(sec / 60)} min`;
	}
	/** Short work time for the muscle bars: seconds under a minute, else minutes or hours. */
	function workLabel(sec: number): string {
		if (sec < 60) return `${Math.round(sec)} s`;
		return sec >= 3600 ? `${(sec / 3600).toFixed(1)} h` : `${Math.round(sec / 60)} min`;
	}
	/** Weights and bands per move, most recently used first; a step chart when every load is a number in one unit. */
	const loads = $derived(
		loadHistories(sessions, painLog, today)
			.slice(0, 6)
			.map((h) => ({ ...h, trend: loadTrend(h) }))
	);
	const SPARK_W = 120;
	const SPARK_H = 34;
	/** Step line from the first load to today, scaled to the move's own range. */
	function loadPath(t: LoadTrend): string {
		const t0 = parseKey(t.points[0].date).getTime();
		const t1 = Math.max(parseKey(today).getTime(), t0 + 1);
		const vals = t.points.map((p) => p.value);
		const lo = Math.min(...vals);
		const hi = Math.max(...vals);
		const x = (d: string) => ((parseKey(d).getTime() - t0) / (t1 - t0)) * (SPARK_W - 4) + 2;
		const y = (v: number) => (hi === lo ? SPARK_H / 2 : SPARK_H - 3 - ((v - lo) / (hi - lo)) * (SPARK_H - 6));
		let d = `M${x(t.points[0].date).toFixed(1)},${y(vals[0]).toFixed(1)}`;
		for (let i = 1; i < t.points.length; i++) {
			const px = x(t.points[i].date).toFixed(1);
			d += ` H${px} V${y(vals[i]).toFixed(1)}`;
		}
		return d + ` H${SPARK_W - 2}`;
	}
	function signed(n: number, unit: string): string {
		const v = Math.round(n * 10) / 10;
		return `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v)}${unit ? ` ${unit}` : ''}`;
	}
	/** Dose steps the app made (or you accepted) on your routines in this range, newest first. */
	const steps = $derived(
		routines
			.flatMap((r) => (r.history ?? []).map((h) => ({ ...h, routine: r.name || 'Routine', id: r.id })))
			.filter((h) => h.date >= from && h.date <= today)
			.sort((a, b) => b.date.localeCompare(a.date))
	);
	/** Minutes practised per day, for colouring the calendar when it isn't about pain. */
	const minutesByDay = $derived.by(() => {
		const m = new Map<string, number>();
		for (const a of activity) m.set(a.date, (m.get(a.date) ?? 0) + (a.seconds ?? 300));
		return m;
	});
	function practiceColor(key: string): string {
		const sec = minutesByDay.get(key);
		if (!sec) return 'var(--surface-2)';
		const pct = Math.min(85, 30 + Math.round(sec / 60) * 6);
		return `color-mix(in srgb, var(--accent) ${pct}%, var(--surface-2))`;
	}
	const causes = $derived(topTags(entries, 'causes', 6));
	const helped = $derived(topTags(entries, 'helped', 6));

	type Row = { kind: 'pain'; date: string; at: number; e: PainEntry } | { kind: 'session'; date: string; at: number; a: ActivityItem };
	const visible = $derived.by(() => {
		const rows: Row[] = [];
		if (show !== 'sessions') for (const e of entries) rows.push({ kind: 'pain', date: e.date, at: e.at, e });
		if (show !== 'pain') for (const a of activity) rows.push({ kind: 'session', date: a.date, at: a.at, a });
		return (dayFilter ? rows.filter((r) => r.date === dayFilter) : rows).sort((x, y) => y.date.localeCompare(x.date) || y.at - x.at);
	});
	const groups = $derived.by(() => {
		const out: { date: string; items: Row[] }[] = [];
		for (const r of visible.slice(0, shown)) {
			const last = out[out.length - 1];
			if (last && last.date === r.date) last.items.push(r);
			else out.push({ date: r.date, items: [r] });
		}
		return out;
	});

	// Heatmap cells: leading blanks so the first day lands on its Mon-first weekday row.
	const cells = $derived.by(() => {
		const lead = (parseKey(from).getDay() + 6) % 7;
		return [...Array.from({ length: lead }, () => null), ...daily];
	});
	/** weeks shown; a month reads best as a calendar, a quarter fills the card, longer ranges scroll */
	const heatCols = $derived(Math.ceil(cells.length / 7));
	const heatLayout = $derived(heatCols <= 6 ? 'cal' : heatCols <= 18 ? 'fit' : 'scroll');

	function parseKey(key: string): Date {
		const [y, m, d] = key.split('-').map(Number);
		return new Date(y, m - 1, d);
	}
	function dayLabel(key: string): string {
		return parseKey(key).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
	}
	function timeLabel(at: number): string {
		return new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
	}
	function routineName(id: string | null): string | null {
		if (id === FOCUS_ID) return 'Focus session';
		return id ? (routines.find((r) => r.id === id)?.name ?? null) : null;
	}
	function spotsText(e: PainEntry): string {
		if (e.spots?.length) return e.spots.map((s) => `${spotLabel(s.spot, s.side)} ${s.score}`).join(' · ');
		return entryAreas(e).map(painAreaLabel).join(' · ');
	}
	function typesText(e: PainEntry): string {
		const ids = new Set(e.spots?.flatMap((s) => s.types ?? []) ?? []);
		return PAIN_TYPES.filter((t) => ids.has(t.id)).map((t) => t.label).join(', ');
	}
	function pickDay(key: string, max: number | null) {
		if (max === null && !practisedDays.has(key)) return;
		dayFilter = key;
		journalView = 'history';
		shown = 20;
		window.scrollTo({ top: 0, behavior: 'smooth' });
	}

	$effect(() => {
		void range;
		void cells;
		tick().then(() => {
			if (heatEl) heatEl.scrollLeft = heatEl.scrollWidth;
		});
	});

	// Trend chart geometry
	const W = 320;
	const H = 120;
	const PAD_L = 18;
	const PAD_R = 6;
	const PAD_T = 8;
	const PAD_B = 8;
	const xAt = (i: number) =>
		points.length <= 1 ? (PAD_L + W - PAD_R) / 2 : PAD_L + (i * (W - PAD_L - PAD_R)) / (points.length - 1);
	const yAt = (v: number) => PAD_T + (1 - v / 10) * (H - PAD_T - PAD_B);
	const dots = $derived(
		points.flatMap((p, i) => (p.max === null ? [] : [{ x: xAt(i), y: yAt(p.max), max: p.max }]))
	);
	const path = $derived(dots.map((d, i) => `${i ? 'L' : 'M'}${d.x.toFixed(1)} ${d.y.toFixed(1)}`).join(' '));
</script>

<svelte:head><title>Journal · Stretch &amp; Recovery</title></svelte:head>

<div class="page">
	<header class="spread head">
		<h1>Journal</h1>
		{#if !painFirst}
			<button class="btn ghost small" type="button" onclick={() => (editing = null)}>+ Log pain</button>
		{:else if painLog.length > 0 || allActivity.length > 0}
			<!-- an empty journal shows this button in its welcome card instead -->
			<button class="btn primary" type="button" onclick={() => (editing = null)}>+ New entry</button>
		{/if}
	</header>
	<a class="small link" href="/stats">Streak &amp; stats ›</a>

	{#if painLog.length === 0 && allActivity.length === 0}
		<div class="card empty">
			{#if painFirst}
				<p>Log how sore you are, where it hurts, what caused it and what helped. Over time the journal shows patterns and whether things are getting better.</p>
				<button class="btn primary" type="button" onclick={() => (editing = null)}>+ New entry</button>
			{:else}
				<p>Your sessions land here automatically: how often you practise against your {goalName} plan, which areas you’ve worked, and each step up your routines take.</p>
				<a class="btn primary" href="/routines">Play a routine</a>
			{/if}
		</div>
		<ProgressChecks />
	{:else}
		<Segmented bind:value={journalView as string} label="Journal view" options={[
			{ value: 'overview', label: 'Overview' },
			{ value: 'history', label: 'History' }
		]} onchange={() => { dayFilter = null; shown = 20; }} />
		<Segmented
			bind:value={range as string}
			options={rangeOptions}
			label="Range"
			onchange={() => {
				dayFilter = null;
				shown = 20;
			}}
		/>

		{#if showPainBits}
		<Segmented
			bind:value={show as string}
			options={[
				{ value: 'all', label: 'Everything' },
				{ value: 'pain', label: 'Pain' },
				{ value: 'sessions', label: 'Sessions' }
			]}
			label="Show"
			onchange={() => (shown = 20)}
		/>

		{#if presentAreas.length}
			<div class="chips" role="group" aria-label="Area">
				<button type="button" class="chip" class:on={area === 'all'} onclick={() => (areaChoice = 'all')}>All</button>
				{#each presentAreas as a (a.id)}
					<button type="button" class="chip" class:on={area === a.id} onclick={() => (areaChoice = a.id)}>{a.label}</button>
				{/each}
			</div>
		{/if}
		{/if}

		{#snippet practiceCard()}
			<section class="card">
				<h2>Practice</h2>
				<p class="small muted aim">{target.label}.</p>
				<div class="weeks" role="img" aria-label="Days practised per week, last 8 weeks">
					{#each weeks as w, i (w.start)}
						<div class="wk">
							<span class="wk-n small" class:met={w.days >= target.days}>{w.days || ''}</span>
							<span class="wk-track">
								<span class="wk-target" style:bottom="{(target.days / weekMax) * 100}%"></span>
								<span class="wk-fill" class:met={w.days >= target.days} style:height="{(w.days / weekMax) * 100}%"></span>
							</span>
							<span class="wk-label small muted">{i === weeks.length - 1 ? 'Now' : shortDate(w.start)}</span>
						</div>
					{/each}
				</div>
				<p class="small week-sum">
					<strong>This week:</strong>
					{thisWeek.days} of {target.days} days · {thisWeek.sessions} {thisWeek.sessions === 1 ? 'session' : 'sessions'}{thisWeek.seconds ? ` · ${minutesLabel(thisWeek.seconds)}` : ''}
				</p>
				<p class="small muted">On target {metRecent} of the last 4 weeks. Steady weeks matter more than big ones.</p>
				<a class="small link" href={`/learn#plan-${settings.goal ?? 'recovery'}`}>Your plan ›</a>
			</section>
		{/snippet}

		{#if journalView === 'overview'}
		{#if !painFirst && show !== 'pain'}
			{@render practiceCard()}
		{/if}

		<section class="card">
			<div class="spread heat-head">
				<h2>{heatPain ? 'Pain by day' : 'Days practised'}</h2>
				{#if show === 'all' && canHeatPain && activity.length}
					<div class="chips" role="group" aria-label="Colour calendar by">
						<button type="button" class="chip" class:on={heatPain} aria-pressed={heatPain} onclick={() => (heatChoice = 'pain')}>Pain</button>
						<button type="button" class="chip" class:on={!heatPain} aria-pressed={!heatPain} onclick={() => (heatChoice = 'practice')}>Practice</button>
					</div>
				{/if}
			</div>
			<div class="heat" bind:this={heatEl}>
				<div class="grid {heatLayout}" style:--cols={heatCols}>
					{#if heatLayout === 'cal'}
						{#each ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as d, i (i)}<span class="dow" aria-hidden="true">{d}</span>{/each}
					{/if}
					{#each cells as c, i (i)}
						{#if c}
							<button
								type="button"
								class="cell"
								class:sel={dayFilter === c.key}
								class:did={practisedDays.has(c.key)}
								class:practice={!heatPain}
								style:background={heatPain ? (c.max === null ? 'var(--surface-2)' : painColor(c.max)) : practiceColor(c.key)}
								aria-label="{dayLabel(c.key)}: {heatPain ? (c.max === null ? 'no pain logged' : `pain ${c.max}`) : ''}{practisedDays.has(c.key) ? (heatPain ? ', practised' : `practised, ${Math.round((minutesByDay.get(c.key) ?? 0) / 60)} min`) : heatPain ? '' : 'rest day'}"
								onclick={() => pickDay(c.key, c.max)}
							></button>
						{:else}
							<span class="cell blank"></span>
						{/if}
					{/each}
				</div>
			</div>
			{#if heatPain}
				<div class="heat-key small muted" aria-label="Pain colour legend">
					<span><i style:background={painColor(1)}></i>1 Low</span>
					<span><i style:background={painColor(5)}></i>5 Moderate</span>
					<span><i style:background={painColor(10)}></i>10 High</span>
				</div>
			{/if}
			<p class="small muted heat-help">Tap a day to view its entries.</p>
		</section>

		{#if hasData && show !== 'sessions'}
			<section class="card">
				<h2>Trend{bucket > 1 ? (bucket === 7 ? ' (weekly peak)' : ' (monthly peak)') : ''}</h2>
				<svg viewBox="0 0 {W} {H + 14}" class="chart" role="img" aria-label="Pain over time">
					{#each [0, 5, 10] as g (g)}
						<line x1={PAD_L} x2={W - PAD_R} y1={yAt(g)} y2={yAt(g)} stroke="var(--border)" stroke-width="1" />
						<text x="0" y={yAt(g) + 3} font-size="9" fill="var(--muted)">{g}</text>
					{/each}
					<path d={path} fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round" />
					{#each dots as d, i (i)}
						<circle cx={d.x} cy={d.y} r="3" fill={painColor(d.max)} stroke="var(--text)" stroke-width="0.5" />
					{/each}
					<text x={PAD_L} y={H + 10} font-size="9" fill="var(--muted)">{dayLabel(points[0].key)}</text>
					<text x={W - PAD_R} y={H + 10} font-size="9" fill="var(--muted)" text-anchor="end">{dayLabel(points[points.length - 1].key)}</text>
				</svg>
			</section>
		{/if}

		{#if painFirst && allActivity.length && show !== 'pain'}
			{@render practiceCard()}
		{/if}

		{#if allActivity.length && show !== 'pain'}
			<details class="card detail-chart">
				<summary>Body balance</summary>
				<p class="small muted aim">{coverageNote}</p>
				<ul class="regions">
					{#each coverage as r (r.id)}
						<li>
							<button class="region" class:stale={r.daysSince === null || r.daysSince >= 7} type="button" onclick={() => openFocus(r)}>
								<span>{r.label}</span>
								<span class="small">{sinceLabel(r.daysSince)}</span>
								<span class="region-go small" aria-hidden="true">Moves ›</span>
							</button>
						</li>
					{/each}
				</ul>
			</details>
		{/if}

		<ProgressChecks />

		{#if steps.length && show !== 'pain'}
			<details class="card detail-chart">
				<summary>Progression</summary>
				<p class="small muted aim">Each step your routines have taken in this period.</p>
				<ul class="steps">
					{#each steps.slice(0, 12) as h, i (i)}
						<li>
							<span class="step-icon {h.kind}" aria-hidden="true">{h.kind === 'ease' ? '↓' : h.kind === 'set' ? '+' : h.kind === 'stage' ? '⇧' : '↑'}</span>
							<span class="body">
								<span class="small muted">{dayLabel(h.date)} · <a class="link" href={`/routine/${h.id}`}>{h.routine}</a></span>
								<span class="small">{h.note}</span>
							</span>
						</li>
					{/each}
				</ul>
			</details>
		{/if}

		{#if loads.length && show !== 'pain'}
			<details class="card detail-chart">
				<summary>Weights &amp; bands</summary>
				<p class="small muted aim">The load you used on each move, every session it changed. Set loads in the routine editor.</p>
				<ul class="loads">
					{#each loads as h (h.name)}
						{@const cur = h.steps[h.steps.length - 1]}
						<li>
							<span class="body">
								<strong>{h.name}</strong>
								{#if h.trend}
									<span class="small">
										<span class="load-now">{cur.load}</span>
										<span class="muted">{` · ${signed(h.trend.change, h.trend.unit)} since ${shortDate(h.steps[0].from)}`}</span>
									</span>
								{:else}
									<span class="small load-steps">
										{#each h.steps.slice(-4) as st, i (i)}{#if i > 0}<span class="muted">{' → '}</span>{/if}<span class:load-now={st === cur}>{st.load}</span>{/each}
									</span>
								{/if}
								<span class="small muted">{cur.sessions} {cur.sessions === 1 ? 'session' : 'sessions'} at this load since {shortDate(cur.from)}</span>
							</span>
							{#if h.trend}
								<svg class="spark" viewBox="0 0 {SPARK_W} {SPARK_H}" width={SPARK_W} height={SPARK_H} role="img" aria-label="{h.name}: {h.trend.points.map((p) => p.value).join(' → ')} {h.trend.unit}">
									<path d={loadPath(h.trend)} fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round" />
								</svg>
							{/if}
						</li>
					{/each}
				</ul>
			</details>
		{/if}

		{#if entries.length && show !== 'sessions'}
			<details class="card detail-chart">
				<summary>Where it hurts</summary>
				<BodyMap bind:view={() => view, (v) => ((view = v), (viewTouched = true))} {marks} showToggle />
				<ul class="trends">
					{#each trends as t (t.area)}
						<li class="spread">
							<span>
								<strong>{t.label}</strong>
								<span class="small muted">{t.count} {t.count === 1 ? 'entry' : 'entries'} · avg {t.average.toFixed(1)}</span>
							</span>
							<span class="small trend {t.trend}">
								{t.trend === 'better' ? '↓ better' : t.trend === 'worse' ? '↑ worse' : '→ steady'}
							</span>
						</li>
					{/each}
				</ul>
			</details>
		{/if}

		{#if muscles.length && show !== 'pain'}
			<details class="card detail-chart">
				<summary>Muscles worked</summary>
				<p class="small muted aim">Time each group spent working across {activity.length} {activity.length === 1 ? 'session' : 'sessions'} in this period (holds and reps, both sides).</p>
				{#each muscles.slice(0, 12) as m (m.muscle)}
					<div class="bar">
						<span class="small bl">{muscleLabels[m.muscle]}</span>
						<span class="track"><span class="fill" style:width="{muscleMax ? (m.seconds / muscleMax) * 100 : 0}%"></span></span>
						<span class="small muted n" title="{m.count} {m.count === 1 ? 'session' : 'sessions'}">{workLabel(m.seconds)}<span class="times">{` · ${m.count}×`}</span></span>
					</div>
				{/each}
			</details>
		{/if}

		{#if nerve.length && show !== 'sessions'}
			<details class="card detail-chart">
				<summary>Nerve &amp; night symptoms</summary>
				<p class="small muted">Days with each, last 4 weeks vs the 4 before. Log them as spot types (pins &amp; needles, numb, weak) or “Woke me in the night”.</p>
				<ul class="trends">
					{#each nerve as c (c.key)}
						<li class="spread">
							<strong>{c.label}</strong>
							<span class="small">
								{c.recent} {c.recent === 1 ? 'day' : 'days'}
								<span class="muted">(was {c.prior})</span>
								<span class="trend {c.recent < c.prior ? 'better' : c.recent > c.prior ? 'worse' : 'steady'}">{c.recent < c.prior ? '↓' : c.recent > c.prior ? '↑' : '→'}</span>
							</span>
						</li>
					{/each}
				</ul>
				{#if nerveRising(nerve)}
					<p class="small nerve-warn">Numbness or weakness is turning up more often. Worth mentioning to a GP or physio, especially if it’s spreading or you’re dropping things.</p>
				{/if}
			</details>
		{/if}

		{#each [{ title: 'Most common causes', rows: causes }, { title: 'What helped', rows: helped }] as block (block.title)}
			{#if block.rows.length && show !== 'sessions'}
				<details class="card detail-chart">
					<summary>{block.title}</summary>
					{#each block.rows as r (r.value)}
						<div class="bar">
							<span class="small bl">{r.label}</span>
							<span class="track"><span class="fill" style:width="{(r.count / block.rows[0].count) * 100}%"></span></span>
							<span class="small muted n">{r.count}</span>
						</div>
					{/each}
				</details>
			{/if}
		{/each}

		{:else}
		<section>
			{#if dayFilter}
				<button class="pill" type="button" onclick={() => (dayFilter = null)}>Showing {dayLabel(dayFilter)} ✕</button>
			{/if}
			{#if groups.length === 0}
				<p class="muted small">No entries for this selection.</p>
			{/if}
			{#each groups as g (g.date)}
				<h3 class="day">{dayLabel(g.date)}</h3>
				{#each g.items as r, i (i)}
					{#if r.kind === 'pain'}
						{@const e = r.e}
						{@const after = routineName(e.routineId)}
						<div class="entry card">
						<button type="button" class="open" aria-label={`Edit pain ${e.score} entry`} onclick={() => (editing = e)}>
							<span class="badge" style:background={painColor(e.score)}>{e.score}</span>
							<span class="body">
								<span class="small muted">{timeLabel(e.at)}{after ? ` · after ${after}` : ''}</span>
								<span class="spots">{spotsText(e)}</span>
								{#if typesText(e)}<span class="small muted">{typesText(e)}</span>{/if}
								{#if e.causes?.length}<span class="small muted">{e.causes.map(tagLabel).join(', ')}</span>{/if}
								{#if e.night}<span class="small muted">Woke in the night</span>{/if}
								{#if e.note}<span class="small note">{e.note}</span>{/if}
							</span>
						</button>
						<button
							type="button"
							class="btn ghost small del"
							aria-label={`Delete pain ${e.score} entry`}
							title="Delete entry"
							onclick={() => deletePainEntryWithUndo(e.at)}>✕</button
						>
						</div>
					{:else}
						{@const a = r.a}
						<div class="entry card session">
							<span class="badge done" aria-hidden="true">✓</span>
							<span class="body">
								<span class="small muted"
									>{a.older ? 'Practised' : timeLabel(a.at)}{a.seconds ? ` · ${formatDuration(a.seconds)}` : ''}{a.gentle ? ' · gentle' : ''}{a.partial ? ' · ended early' : ''}</span
								>
								<span class="spots">{a.name}</span>
								{#if a.moves.length}<span class="small muted moves">{a.moves.join(', ')}</span>{/if}
								{#if a.loads.length}<span class="small muted">{a.loads.map((l) => `${l.name} ${l.load}`).join(' · ')}</span>{/if}
								<MuscleChips muscles={a.muscles} limit={5} />
								{#if a.estimated}<span class="small muted est">Moves as the routine is now</span>{/if}
							</span>
							<button
								type="button"
								class="btn ghost small del"
								aria-label={`Delete ${a.name} session`}
								title="Delete session"
								onclick={() => deleteSession(a)}>✕</button
							>
						</div>
					{/if}
				{/each}
			{/each}
			{#if visible.length > shown}
				<button class="btn ghost" type="button" onclick={() => (shown += 20)}>Show more</button>
			{/if}
		</section>
		{/if}
	{/if}
</div>

{#if editing !== undefined}
	<PainEntryEditor entry={editing} onclose={() => (editing = undefined)} />
{/if}

{#if focus}
	<Modal title={focus.label} subtitle={`${FOCUS_BLURB[settings.goal ?? 'recovery']} Last worked: ${sinceLabel(focus.daysSince).toLowerCase()}.`} onclose={() => (focus = null)}>
		{#if focusList.length === 0}
			<p class="small muted">No library moves fit this area with the kit your routines use.</p>
		{:else if focusAdding}
			<p class="section-label">Add these {focusList.length} moves to…</p>
			{#if routines.length === 0}
				<p class="small muted">You don't have any routines yet. <a class="link" href="/routines">Make one</a>.</p>
			{:else}
				<ul class="pick-routine">
					{#each routines as r (r.id)}
						<li>
							<button class="pick" type="button" onclick={() => addFocusTo(r.id, r.name)}>
								<strong>{r.name || 'Untitled routine'}</strong>
								<span class="small muted">{r.stretches.length} {r.stretches.length === 1 ? 'move' : 'moves'}</span>
							</button>
						</li>
					{/each}
				</ul>
			{/if}
			<button class="btn ghost small" type="button" onclick={() => (focusAdding = false)}>‹ Back</button>
		{:else}
			<ol class="focus-list">
				{#each focusStretches as st, i (focusList[i].id)}
					<li>
						<PhotoThumb photoId={null} iconKey={st.iconKey} name={st.name} size={44} rounded={9} />
						<span class="body">
							<strong class="small">{st.name}</strong>
							<span class="small muted">{stretchDurationLabel(st)}</span>
						</span>
					</li>
				{/each}
			</ol>
			<div class="focus-actions">
				<button class="btn primary" type="button" onclick={playFocus}>▶ Play now · {formatSeconds(focusSeconds)}</button>
				<div class="focus-row">
					<button class="btn ghost small" type="button" onclick={shuffleFocus}>↻ Shuffle</button>
					<button class="btn ghost small" type="button" onclick={() => (focusAdding = true)}>+ Add to a routine</button>
				</div>
			</div>
		{/if}
	</Modal>
{/if}

<style>
	.detail-chart summary { cursor: pointer; font-weight: 600; min-height: 28px; }
	.detail-chart[open] summary { margin-bottom: 0.65rem; }

	.heat-key { display: flex; flex-wrap: wrap; gap: 0.8rem; margin-top: 0.65rem; }
	.heat-key span { display: inline-flex; align-items: center; gap: 0.3rem; }
	.heat-key i { width: 0.85rem; height: 0.85rem; border-radius: 3px; }
	.heat-help { margin: 0.4rem 0 0; }

	.page { display: flex; flex-direction: column; gap: 0.75rem; min-width: 0; }
	.head h1 { margin: 0; font-size: 1.4rem; }
	.link { color: var(--accent); text-decoration: none; }
	h2 { margin: 0 0 0.5rem; font-size: 1rem; }
	.empty { display: flex; flex-direction: column; gap: 0.75rem; align-items: flex-start; }
	.empty p { margin: 0; }
	.chips { display: flex; flex-wrap: wrap; gap: 0.4rem; }
	.chip {
		border: 1px solid var(--border); background: var(--surface); color: var(--text);
		border-radius: 999px; padding: 0.25rem 0.7rem; font: inherit; font-size: 0.85rem; cursor: pointer;
	}
	.chip.on { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
	.heat-head { align-items: center; gap: 0.5rem; margin-bottom: 0.5rem; }
	.heat-head h2 { margin: 0; }
	.heat { overflow-x: auto; padding-bottom: 0.25rem; }
	.grid {
		display: grid; grid-auto-flow: column; grid-template-rows: repeat(7, 13px);
		grid-auto-columns: 13px; gap: 3px; width: max-content;
	}
	.cell { width: 13px; height: 13px; border-radius: 3px; border: 0; padding: 0; cursor: pointer; }
	.cell.blank { visibility: hidden; }
	.grid.cal, .grid.fit { width: 100%; grid-auto-columns: auto; }
	.grid.cal { grid-auto-flow: row; grid-template-columns: repeat(7, 1fr); grid-template-rows: none; gap: 6px; max-width: 20rem; }
	.grid.fit { grid-template-columns: repeat(var(--cols), 1fr); grid-template-rows: repeat(7, auto); gap: 4px; max-width: calc(var(--cols) * 28px); }
	.grid.cal .cell, .grid.fit .cell { width: 100%; height: auto; aspect-ratio: 1; }
	.grid.cal .cell { border-radius: 7px; }
	.grid.fit .cell { border-radius: 4px; }
	.dow { text-align: center; font-size: 0.7rem; font-weight: 700; color: var(--muted); }
	.cell.sel { outline: 2px solid var(--text); outline-offset: 1px; }
	.pill {
		margin-top: 0.5rem; border: 1px solid var(--border); background: var(--surface-2); color: var(--text);
		border-radius: 999px; padding: 0.2rem 0.7rem; font: inherit; font-size: 0.85rem; cursor: pointer;
	}
	.chart { width: 100%; height: auto; display: block; }
	.trends { list-style: none; margin: 0.75rem 0 0; padding: 0; display: flex; flex-direction: column; gap: 0.4rem; }
	.trends li { gap: 0.5rem; }
	.trends li > span:first-child { display: flex; flex-direction: column; min-width: 0; }
	.trend.better { color: var(--ok); }
	.trend.worse { color: var(--danger); }
	.trend.steady { color: var(--muted); }
	.bar { display: grid; grid-template-columns: 36% 1fr auto; gap: 0.5rem; align-items: center; margin: 0.3rem 0; }
	.bl { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.track { height: 8px; background: var(--surface-2); border-radius: 4px; overflow: hidden; }
	.fill { display: block; height: 100%; background: var(--accent); border-radius: 4px; }
	.n { text-align: right; white-space: nowrap; min-width: 4.5rem; }
	.times { opacity: 0.75; }
	.day { margin: 0.5rem 0 0.35rem; font-size: 0.9rem; color: var(--muted); }
	.entry {
		display: flex; gap: 0.75rem; width: 100%; text-align: left; font: inherit; color: var(--text);
		cursor: pointer; margin-bottom: 0.5rem; align-items: flex-start;
	}
	.badge {
		flex: none; width: 2rem; height: 2rem; border-radius: 8px; display: grid; place-items: center;
		font-weight: 700; color: #1a1a1a;
	}
	.body { display: flex; flex-direction: column; gap: 0.1rem; min-width: 0; flex: 1; }
	.spots { overflow-wrap: anywhere; }
	.nerve-warn { margin: 0.6rem 0 0; color: var(--danger); }
	.session .badge.done { background: color-mix(in srgb, var(--accent) 18%, var(--surface-2)); color: var(--accent); }
	.moves { display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
	.est { font-style: italic; }
	.session { cursor: default; }
	.entry:has(.open) { cursor: default; }
	.open {
		display: flex; gap: 0.75rem; flex: 1; min-width: 0; align-items: flex-start; text-align: left;
		font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer;
	}
	.del { flex: none; align-self: flex-start; margin: -0.25rem -0.4rem 0 0; color: var(--muted); }
	.cell.did { box-shadow: inset 0 0 0 2px var(--accent); }
	.note { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.cell.practice.did { box-shadow: none; }
	.aim { margin: -0.25rem 0 0.6rem; }
	.weeks { display: grid; grid-template-columns: repeat(8, 1fr); gap: 0.35rem; align-items: end; }
	.wk { display: flex; flex-direction: column; align-items: center; gap: 0.2rem; min-width: 0; }
	.wk-n { color: var(--muted); min-height: 1.1em; }
	.wk-n.met { color: var(--accent); font-weight: 700; }
	.wk-track { position: relative; width: 100%; max-width: 26px; height: 70px; background: var(--surface-2); border-radius: 6px; overflow: hidden; }
	.wk-fill { position: absolute; left: 0; right: 0; bottom: 0; background: color-mix(in srgb, var(--accent) 45%, var(--surface-2)); }
	.wk-fill.met { background: var(--accent); }
	.wk-target { position: absolute; left: 0; right: 0; border-top: 2px dashed var(--muted); z-index: 1; }
	.wk-label { font-size: 0.68rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
	.week-sum { margin: 0.75rem 0 0.2rem; }
	.regions { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 0.4rem; }
	.region {
		width: 100%; height: 100%; display: flex; flex-direction: column; gap: 0.1rem; padding: 0.5rem 0.6rem; border-radius: 10px;
		text-align: left; font: inherit; color: var(--text); cursor: pointer; min-height: 44px;
		border: 1px solid color-mix(in srgb, var(--accent) 30%, transparent);
		background: color-mix(in srgb, var(--accent) 12%, var(--surface-2));
	}
	.region.stale { background: var(--surface-2); color: var(--muted); border-color: var(--border); }
	.region-go { color: var(--accent); font-weight: 600; margin-top: 0.15rem; }
	.focus-list { list-style: none; margin: 0 0 1rem; padding: 0; display: flex; flex-direction: column; gap: 0.5rem; }
	.focus-list li { display: flex; gap: 0.65rem; align-items: center; }
	.focus-actions { display: flex; flex-direction: column; gap: 0.5rem; }
	.focus-row { display: flex; gap: 0.5rem; justify-content: space-between; flex-wrap: wrap; }
	.pick-routine { list-style: none; margin: 0 0 0.75rem; padding: 0; display: flex; flex-direction: column; gap: 0.4rem; }
	.pick {
		width: 100%; text-align: left; display: flex; justify-content: space-between; align-items: center; gap: 0.5rem;
		font: inherit; color: var(--text); background: var(--surface-2); border: 1px solid var(--border);
		border-radius: 12px; padding: 0.6rem 0.75rem; cursor: pointer; min-height: 44px;
	}
	.loads { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.7rem; }
	.loads li { display: flex; gap: 0.75rem; align-items: center; justify-content: space-between; }
	.load-now { font-weight: 700; color: var(--accent); }
	.load-steps { overflow-wrap: anywhere; }
	.spark { flex: none; max-width: 40%; height: auto; }
	.steps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.5rem; }
	.steps li { display: flex; gap: 0.6rem; align-items: flex-start; }
	.step-icon {
		flex: none; width: 1.6rem; height: 1.6rem; border-radius: 6px; display: grid; place-items: center; font-weight: 700;
		background: color-mix(in srgb, var(--ok) 20%, var(--surface-2)); color: var(--ok);
	}
	.step-icon.ease { background: var(--surface-2); color: var(--muted); }
	.step-icon.stage { background: color-mix(in srgb, var(--accent) 18%, var(--surface-2)); color: var(--accent-strong); }
</style>
