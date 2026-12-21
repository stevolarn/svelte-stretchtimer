<script lang="ts">
	import { goto } from '$app/navigation';
	import { remembered, routineFilters } from '$lib/filters.svelte';
	import {
		addDraftRoutine,
		addRoutine,
		deleteRoutineWithUndo,
		duplicateRoutine,
		importRoutinesMarkdown,
		newRoutine,
		recentPainAreas,
		rehab,
		routines,
		sessions,
		settings,
		starterRoutine,
		type StarterRoutineKind
	} from '$lib/stores.svelte';
	import { buildTimeline, timelineTotal } from '$lib/timeline';
	import { onMount } from 'svelte';
	import { frequencyLabel, goalProgress, nextDueIn, scheduleLabel } from '$lib/frequency';
	import MuscleChips from '$lib/components/MuscleChips.svelte';
	import { muscleLabels, muscleList, routineMuscles, type Muscle } from '$lib/muscles';
	import StretchDetailModal from '$lib/components/StretchDetailModal.svelte';
	import { stretchDurationLabel } from '$lib/timeline';
	import { formatSeconds } from '$lib/time';
	import { lastPlayedAt } from '$lib/sessions';
	import { type Routine, type Stretch } from '$lib/types';
	import StarterList from '$lib/components/StarterList.svelte';
	import RoutineWizard from '$lib/components/RoutineWizard.svelte';
	import { painAreaFocus, routineFocus } from '$lib/stockTags';
	import Modal from '$lib/components/Modal.svelte';
	import StretchIllustration from '$lib/components/StretchIllustration.svelte';
	import PhotoThumb from '$lib/components/PhotoThumb.svelte';
	import { showToast } from '$lib/toast.svelte';
	import { routineToMarkdown } from '$lib/markdown';
	import { shareTextFile, slugify } from '$lib/backup';

	const starterOptions: Array<{ kind: StarterRoutineKind; title: string; description: string }> = [
		{ kind: 'desk-reset', title: 'Desk reset', description: 'Neck, shoulders and wrists' },
		{ kind: 'typing-break', title: 'Typing break', description: 'A quick reset between keyboard sessions' },
		{ kind: 'rsi-upper-body', title: 'RSI circuit', description: 'Neck to fingertips in one go' },
		{ kind: 'elbow-relief', title: 'Elbow relief', description: 'Tennis and golfer’s elbow rehab' },
		{ kind: 'tennis-elbow-loading', title: 'Tennis elbow loading', description: 'A wrist hold, then 3 × 15 Tyler twists. Loading is the core treatment' },
		{ kind: 'golfers-elbow-loading', title: 'Golfer’s elbow loading', description: 'A wrist hold, then 3 × 15 reverse Tyler twists. Loading is the core treatment' },
		{ kind: 'neck-shoulder-wrist-stretch', title: 'Neck, shoulders & wrists', description: '24 short stretches, 15 seconds each: neck, shoulders, chest and wrists, standing or on a chair' },
		{ kind: 'loop-band-full-body', title: 'Loop band full body', description: '15 beginner moves with a loop band: arms, legs, glutes and core, 10 reps each' },
		{ kind: 'physio-wrist-shoulder', title: 'Physio programme', description: '16 moves for wrist, forearm and shoulder blades, 2–3 sets each' },
		{ kind: 'shoulder-rehab', title: 'Shoulder & upper back', description: 'Rotator cuff and posture work' },
		{ kind: 'neck-shoulder-strength', title: 'Neck & shoulder strength', description: 'About 3 minutes with a light band, most days. The kind of dose that helped office neck pain in trials' },
		{ kind: 'wrist-relief', title: 'Wrist & forearm', description: 'For RSI-prone hands and forearms' },
		{ kind: 'thoracic-outlet', title: 'Thoracic outlet', description: 'Open the neck, chest and collarbone' },
		{ kind: 'finger-band', title: 'Finger band', description: 'Extensor band: reps, holds and slow lowers' },
		{ kind: 'wrist-dumbbells', title: 'Wrist dumbbells', description: 'Six wrist movements, three rounds' },
		{ kind: 'wrist-forearm-strength', title: 'Wrist & forearm strength', description: 'Light dumbbell reps for extension, flexion and rotation, one round' },
		{ kind: 'wrist-dumbbell-holds', title: 'Dumbbell holds', description: 'Isometric holds for all six directions' },
		{ kind: 'nerve-glides', title: 'Nerve glides', description: 'Gentle arm nerve flossing, two rounds' },
		{ kind: 'neck-shoulder-release', title: 'Neck & shoulders', description: 'Ease tension from desk work' },
		{ kind: 'morning-mobility', title: 'Morning mobility', description: 'Wake up your whole body' },
		{ kind: 'bedtime-wind-down', title: 'Bedtime wind-down', description: 'Slow, gentle evening movement' },
		{ kind: 'lower-body-reset', title: 'Lower-body reset', description: 'Hips, legs and calves' },
		{ kind: 'runner-recovery', title: 'Runner’s recovery', description: 'Easy post-run release' },
		{ kind: 'full-body-mobility', title: 'Full-body mobility', description: 'A balanced daily flow' },
		{ kind: 'posture-fix', title: 'Posture fix', description: 'Upper back, chest and neck' },
		{ kind: 'lower-back-relief', title: 'Lower-back relief', description: 'Gentle floor release for the spine' },
		{ kind: 'hip-opener', title: 'Hip opener', description: 'Deep work for tight hips' },
		{ kind: 'pre-workout-warmup', title: 'Pre-workout warm-up', description: 'Raise heart rate and loosen up' },
		{ kind: 'core-isometrics', title: 'Core isometrics', description: 'Two rounds of core holds' },
		{ kind: 'band-isometrics', title: 'Mini-band isometrics', description: 'Arms and shoulders with a loop band' },
		{ kind: 'isometric-flexibility', title: 'Isometric flexibility', description: 'Contract-relax to gain range' }
	];

	/** Rounded minutes for a starter, computed from its actual timeline. */
	function starterDuration(kind: StarterRoutineKind): string {
		const seconds = timelineTotal(buildTimeline(starterRoutine(kind), settings));
		return `${Math.max(1, Math.round(seconds / 60))} min`;
	}

	let showNewModal = $state(false);
	let showWizard = $state(false);

	function openWizard(): void {
		showNewModal = false;
		showWizard = true;
	}

	function wizardSaved(r: Routine): void {
		showWizard = false;
		goto(`/routine/${r.id}`);
	}

	function createRoutine(): void {
		const r = newRoutine('New routine', settings.breakSeconds);
		addDraftRoutine(r);
		showNewModal = false;
		goto(`/routine/${r.id}`);
	}

	function play(r: Routine, gentle = false): void {
		goto(`/player/${r.id}${gentle ? '?gentle=1' : ''}`);
	}

	function edit(r: Routine): void {
		goto(`/routine/${r.id}`);
	}

	let query = $state(remembered(routineFilters, 'query', ''));
	let sort = $state<'played' | 'schedule' | 'recent' | 'name' | 'duration'>(remembered(routineFilters, 'sort', 'played'));
	let menuFor = $state<string | null>(null);
	let showFilterSheet = $state(false);
	let show = $state<'all' | 'sore' | 'scheduled' | 'unscheduled' | 'short' | 'long'>(remembered(routineFilters, 'show', 'all'));
	let muscle = $state<Muscle | 'all'>(remembered(routineFilters, 'muscle', 'all'));
	$effect(() => {
		Object.assign(routineFilters, { query, sort, show, muscle });
	});
	const SHORT = 5 * 60;
	const soreFocus = $derived(new Set(recentPainAreas().map((a) => painAreaFocus[a])));
	const showFilters = $derived([
		{ id: 'all', label: 'All' } as const,
		...(soreFocus.size > 0 ? [{ id: 'sore', label: 'My sore spots' } as const] : []),
		{ id: 'scheduled', label: 'Scheduled' } as const,
		{ id: 'unscheduled', label: 'Unscheduled' } as const,
		{ id: 'short', label: '≤ 5 min' } as const,
		{ id: 'long', label: '> 5 min' } as const
	]);
	/** Only muscles some routine actually works. */
	const muscleOptions = $derived(muscleList.filter((m) => routines.some((r) => routineMuscles(r).some((x) => x.muscle === m))));

	function matchesShow(r: Routine): boolean {
		if (show === 'all') return true;
		if (show === 'sore') return soreFocus.size === 0 || routineFocus(r).some((f) => soreFocus.has(f));
		const planned = !!r.schedule || r.frequency?.per === 'week';
		if (show === 'scheduled') return planned;
		if (show === 'unscheduled') return !planned;
		const short = timelineTotal(buildTimeline(r, settings)) <= SHORT;
		return show === 'short' ? short : !short;
	}

	const visibleRoutines = $derived(
		routines
			.filter((r) => r.name.toLowerCase().includes(query.trim().toLowerCase()))
			.filter(matchesShow)
			.filter((r) => muscle === 'all' || routineMuscles(r).some((x) => x.muscle === muscle))
			.toSorted((a, b) => {
				if (sort === 'name') return a.name.localeCompare(b.name);
				if (sort === 'duration') return timelineTotal(buildTimeline(b, settings)) - timelineTotal(buildTimeline(a, settings));
				if (sort === 'schedule') {
					const da = nextDueIn(a, now);
					const db = nextDueIn(b, now);
					if (da !== db) return da - db;
				}
				if (sort === 'played') {
					const pa = lastPlayedAt(a, sessions);
					const pb = lastPlayedAt(b, sessions);
					if (pa !== pb) return pb - pa;
				}
				return b.createdAt - a.createdAt;
			})
	);

	/** Starter being looked at before adding; built once so its stretches keep stable ids. */
	let preview = $state<{ option: (typeof starterOptions)[number]; routine: Routine } | null>(null);
	let previewStretch = $state<Stretch | null>(null);

	function previewTemplate(option: (typeof starterOptions)[number]): void {
		preview = { option, routine: starterRoutine(option.kind) };
	}

	function addTemplate(): void {
		if (!preview) return;
		const routine = preview.routine;
		addRoutine(routine);
		preview = null;
		showNewModal = false;
		goto(`/routine/${routine.id}`);
	}

	function remove(r: Routine): void {
		menuFor = null;
		deleteRoutineWithUndo(r.id);
	}

	async function duplicate(r: Routine): Promise<void> {
		menuFor = null;
		const copy = await duplicateRoutine(r.id);
		showToast(`Created “${copy.name}”`);
	}

	async function exportMarkdown(r: Routine): Promise<void> {
		menuFor = null;
		await shareTextFile(`${slugify(r.name)}.md`, routineToMarkdown(r));
	}

	/* Import routines written as Markdown: pasted, or from a .md file. */
	let showImport = $state(false);
	let importText = $state('');
	let importError = $state('');
	function openImport(): void {
		showNewModal = false;
		importError = '';
		showImport = true;
	}
	async function importFile(event: Event): Promise<void> {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (file) importText = await file.text();
	}
	async function runImport(): Promise<void> {
		importError = '';
		try {
			const result = await importRoutinesMarkdown(importText);
			if (result.added === 0) {
				importError = result.matched ? 'Those routines are already here.' : 'No routines could be read.';
				return;
			}
			showImport = false;
			importText = '';
			const already = result.matched ? ` (${result.matched} already here)` : '';
			showToast(result.added === 1 ? `Imported “${result.names[0]}”${already}` : `Imported ${result.added} routines${already}`);
		} catch (error) {
			importError = (error as Error).message;
		}
	}

	function routineMinutes(r: Routine): string {
		return formatSeconds(timelineTotal(buildTimeline(r, settings)));
	}

	/** Ticks each minute so goal pills roll over at midnight. */
	let now = $state(new Date());
	onMount(() => {
		const timer = setInterval(() => (now = new Date()), 60_000);
		return () => clearInterval(timer);
	});
</script>

<svelte:head>
	<title>Routines · Stretch & Recovery</title>
</svelte:head>

<svelte:window onclick={() => (menuFor = null)} />

<div class="spread routine-heading">
	<h1>Routines</h1>
	{#if routines.length > 0}
		<button class="btn primary" onclick={() => (showNewModal = true)}>＋ New</button>
	{/if}
</div>

<a class="card rehab-link" href="/plan">
	<span class="rehab-link-copy">
		<strong>Rehab plan</strong>
		<span class="muted small">{rehab.plan ? 'Your stages, criteria and moves for each sore area' : 'Staged moves for each sore area, moving up as pain settles'}</span>
	</span>
	<span class="rehab-link-go" aria-hidden="true">›</span>
</a>

{#if routines.length > 0}
	<div class="routine-tools">
		<input type="search" bind:value={query} placeholder="Search routines" aria-label="Search routines" />
		<button class="btn" class:filters-active={show !== 'all' || muscle !== 'all' || sort !== 'played'} onclick={() => (showFilterSheet = true)}>
			<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M7 12h10M10 17h4" /></svg>
			Filters
		</button>
	</div>
{/if}

{#if showFilterSheet}
	<Modal title="Filter and sort routines" onclose={() => (showFilterSheet = false)}>
		<div class="routine-filter-fields">
			<label>
				Show
				<select bind:value={show}>
					{#each showFilters as f (f.id)}
						<option value={f.id}>{f.label}</option>
					{/each}
				</select>
			</label>
			<label>
				Muscle
				<select bind:value={muscle}>
					<option value="all">Any muscle</option>
					{#each muscleOptions as m (m)}
						<option value={m}>{muscleLabels[m]}</option>
					{/each}
				</select>
			</label>
			<label>
				Sort
				<select bind:value={sort}>
					<option value="played">Last played</option>
					<option value="schedule">Next scheduled</option>
					<option value="recent">Newest</option>
					<option value="name">A–Z</option>
					<option value="duration">Longest</option>
				</select>
			</label>
		</div>
		<div class="filter-actions">
			<button class="btn" onclick={() => ((show = 'all'), (muscle = 'all'), (sort = 'played'))}>Reset</button>
			<button class="btn primary" onclick={() => (showFilterSheet = false)}>Show {visibleRoutines.length} routines</button>
		</div>
	</Modal>
{/if}

{#if routines.length === 0}
	<section class="card empty-routines-card">
		<div class="empty-state-header">
			<h2>Create your first routine</h2>
			<p class="muted small" style="margin: 0.25rem 0 0">
				Pick a ready-made flow below, or start from scratch.
			</p>
		</div>
		<button class="btn primary new-blank-button" onclick={openWizard}>✨ Build a routine for me</button>
		<button class="btn new-blank-button" onclick={createRoutine}>＋ Blank routine</button>
		<button class="btn ghost new-blank-button" onclick={openImport}>⤓ Import from Markdown</button>
		<div class="section-label">Starter routines</div>
		<StarterList options={starterOptions} onpick={previewTemplate} />
	</section>
{:else if visibleRoutines.length === 0}
	<div class="card">
		<p class="muted" style="margin: 0">No routines match{query.trim() ? ` “${query.trim()}”` : ' these filters'}.</p>
		{#if show !== 'all' || muscle !== 'all' || query}
			<button class="link-btn" style="padding: 0; margin-top: 0.4rem" onclick={() => ((show = 'all'), (muscle = 'all'), (query = ''))}>Clear filters</button>
		{/if}
	</div>
{:else}
	<div class="routine-list">
		{#each visibleRoutines as r (r.id)}
			{@const representative = r.stretches[0]}
			<article class="card routine-card">
				<a class="routine-card-main" href={`/routine/${r.id}`} aria-label={`Edit ${r.name || 'Untitled routine'}`}>
					<span class="routine-cover" aria-hidden="true">
						{#if representative?.photoId}
							<PhotoThumb photoId={representative.photoId} iconKey={representative.iconKey} name={representative.name} size={56} rounded={10} />
						{:else}
							<StretchIllustration iconKey={representative?.iconKey} name={representative?.name} size={56} rounded={10} animated={false} />
						{/if}
					</span>
					<span class="routine-copy">
						<span class="routine-title">{r.name || 'Untitled routine'}</span>
						<span class="routine-meta muted small">
							{#if r.stretches.length}
								{r.stretches.length} stretch{r.stretches.length === 1 ? '' : 'es'} · {routineMinutes(r)}{(r.sets ?? 1) > 1 ? ` · ${r.sets} sets` : ''}
							{:else}
								No stretches yet
							{/if}
						</span>
						{#if r.schedule || r.frequency?.per === 'week'}
							{@const progress = goalProgress(r, now)}
							<span class="routine-schedule small" class:met={!!progress && progress.done >= progress.target}>
								{r.schedule ? scheduleLabel(r.schedule) : frequencyLabel(r.frequency!)}{progress
									? ` · ${progress.done >= progress.target ? '✓ ' : ''}${Math.min(progress.done, progress.target)}/${progress.target} ${progress.period}`
									: ''}
							</span>
						{/if}
					</span>
				</a>
				<div class="routine-card-side">
					<button
						class="play-fab"
						onclick={() => play(r)}
						disabled={r.stretches.length === 0}
						aria-label={`Play ${r.name || 'routine'}`}
						title="Play"
					>
						<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" /></svg>
					</button>
					<div class="menu-wrap">
						<button
							class="icon-btn more-btn"
							aria-label="More actions"
							aria-haspopup="menu"
							aria-expanded={menuFor === r.id}
							onclick={(e) => {
								e.stopPropagation();
								menuFor = menuFor === r.id ? null : r.id;
							}}
						>
							⋯
						</button>
						{#if menuFor === r.id}
							<div class="popover-menu" role="menu">
								<button role="menuitem" onclick={() => edit(r)}>Edit</button>
								<button role="menuitem" onclick={() => duplicate(r)}>Duplicate</button>
								<button role="menuitem" onclick={() => exportMarkdown(r)}>Export as Markdown</button>
								<button role="menuitem" class="danger" onclick={() => remove(r)}>Delete</button>
							</div>
						{/if}
					</div>
				</div>
			</article>
		{/each}
	</div>
{/if}
{#if showImport}
	<Modal title="Import routines" subtitle="Paste Markdown, or open a .md file" onclose={() => (showImport = false)}>
		<textarea
			class="import-md"
			bind:value={importText}
			rows="12"
			spellcheck="false"
			aria-label="Routine Markdown"
			placeholder={'# Wrist rehab\n\n- Rest between moves: 15s\n\n## Wrist flexion curl\n- Reps: 15\n- Tempo: 1.2s up, 1.2s down\n- Load: 1 kg\n- Sides: each side\n\nPalm up, forearm on your thigh.'}
		></textarea>
		<p class="muted small" style="margin: 0.4rem 0 0">
			Each routine starts with <code># Name</code>, each move with <code>## Move</code>, with lines like <code>- Hold: 30s</code> or <code>- Reps: 12</code>. A
			<code>## Repeat 3×</code> heading groups the <code>###</code> moves under it.
		</p>
		{#if importError}<p class="import-error small">{importError}</p>{/if}
		<div class="import-actions">
			<label class="btn small">
				Open file…
				<input class="sr-only" type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" onchange={importFile} />
			</label>
			<button class="btn primary small" onclick={runImport} disabled={!importText.trim()}>Import</button>
		</div>
	</Modal>
{/if}
{#if showWizard}
	<RoutineWizard onclose={() => (showWizard = false)} onsave={wizardSaved} />
{/if}
{#if showNewModal && !preview}
	<Modal title="New routine" subtitle="Start blank or from a ready-made flow" onclose={() => (showNewModal = false)}>
		<button class="btn primary new-blank-button" onclick={openWizard} style="margin-top: 0">✨ Build a routine for me</button>
		<button class="btn new-blank-button" onclick={createRoutine}>＋ Blank routine</button>
		<button class="btn ghost new-blank-button" onclick={openImport}>⤓ Import from Markdown</button>
		<div class="section-label">Starter routines</div>
		<StarterList options={starterOptions} onpick={previewTemplate} />
	</Modal>
{/if}
{#if preview}
	{@const pr = preview.routine}
	<Modal title={preview.option.title} subtitle={`${starterDuration(preview.option.kind)} · ${pr.stretches.length} stretch${pr.stretches.length === 1 ? '' : 'es'}`} onclose={() => (preview = null)}>
		<p class="muted small" style="margin: 0 0 0.75rem">{preview.option.description}</p>
		<div class="starter-muscles">
			<span class="muted small">Muscles worked</span>
			<MuscleChips routine={pr} limit={8} />
		</div>
		<ol class="starter-preview-list">
			{#each pr.stretches as s, i (s.id)}
				<li>
					<button class="starter-preview-row" onclick={() => (previewStretch = s)} aria-label={`Show ${s.name}`}>
						<span class="muted small starter-preview-num">{i + 1}</span>
						<StretchIllustration iconKey={s.iconKey} name={s.name} size={44} rounded={8} animated={false} />
						<span class="starter-preview-name">{s.name}</span>
						<span class="muted small">{stretchDurationLabel(s)}</span>
					</button>
				</li>
			{/each}
		</ol>
		<div class="starter-preview-actions">
			<button class="btn" onclick={() => (preview = null)}>‹ Back</button>
			<button class="btn primary" onclick={addTemplate}>Add routine</button>
		</div>
	</Modal>
{/if}
{#if previewStretch}
	<StretchDetailModal stretch={previewStretch} onclose={() => (previewStretch = null)} />
{/if}

<style>
	.rehab-link {
		display: flex; align-items: center; gap: 0.75rem; text-decoration: none; color: inherit;
		padding-block: 0.7rem; margin-bottom: 0.75rem; min-width: 0;
	}
	.rehab-link-copy { display: flex; flex-direction: column; gap: 0.1rem; flex: 1; min-width: 0; }
	.rehab-link-go { color: var(--accent); font-size: 1.3rem; line-height: 1; }
	.routine-filter-fields {
		display: grid;
		gap: 0.8rem;
	}
	.routine-filter-fields label {
		display: grid;
		gap: 0.3rem;
		font-weight: 600;
	}
	.routine-filter-fields select {
		width: 100%;
		min-height: 44px;
		padding: 0.5rem 0.75rem;
		font: inherit;
		color: var(--text);
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 10px;
	}
	.filters-active {
		color: var(--accent-strong);
		border-color: var(--accent);
	}
	.filter-actions {
		display: flex;
		justify-content: space-between;
		gap: 0.5rem;
		margin-top: 1rem;
	}
	.routine-list {
		gap: 0;
		border: 1px solid var(--border);
		border-radius: 14px;
		background: var(--surface);
	}
	.routine-card {
		box-shadow: none;
		border: none;
		border-radius: 0;
		background: transparent;
		align-items: center;
		gap: 0;
	}
	.routine-card + .routine-card {
		border-top: 1px solid var(--border);
	}
	.routine-card-main {
		flex-direction: row;
		align-items: center;
		padding: 0.75rem;
		gap: 0.6rem;
	}
	.routine-cover {
		flex: 0 0 auto;
	}
	.routine-copy {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
	}
	.routine-title {
		white-space: normal;
		overflow-wrap: anywhere;
		font-size: 1rem;
		line-height: 1.3;
	}
	.routine-schedule {
		color: var(--muted);
	}
	.routine-schedule.met {
		color: var(--ok);
	}
	.routine-card-side {
		flex-direction: row;
		padding: 0 0.35rem 0 0;
		gap: 0;
	}
	.routine-card-side .play-fab {
		width: 44px;
		height: 44px;
		box-shadow: none;
	}
	.routine-card-side .more-btn {
		width: 44px;
		height: 44px;
	}
	.import-md {
		width: 100%;
		box-sizing: border-box;
		font-family: ui-monospace, monospace;
		font-size: 0.85rem;
		resize: vertical;
	}
	.import-error {
		color: var(--danger, #c0392b);
		margin: 0.4rem 0 0;
	}
	.import-actions {
		display: flex;
		justify-content: flex-end;
		gap: 0.5rem;
		margin-top: 0.75rem;
	}
</style>
