<script lang="ts">
	import { recentPainAreas, routines, settings, starterRoutine } from '$lib/stores.svelte';
	import { starterActivityLabels, starterOptions, type StarterActivity, type StarterOption } from '$lib/starterCatalog';
	import { buildTimeline, timelineTotal } from '$lib/timeline';
	import {
		equipmentLabels,
		focusLabels,
		painAreaFocus,
		routineEquipment,
		routineFocus,
		type Equipment,
		type Focus
	} from '$lib/stockTags';
	import { musclesFor, muscleLabels } from '$lib/muscles';
	import StarterArt from './StarterArt.svelte';

	/** Ready-made routines with search and filters; picking one hands it back for preview. */
	let { onpick }: { onpick: (option: StarterOption) => void } = $props();

	const info = $derived(
		starterOptions.map((option) => {
			const r = starterRoutine(option.kind);
			const focus = routineFocus(r);
			const equipment = routineEquipment(r);
			const text = [
				option.title,
				option.description,
				starterActivityLabels[option.activity],
				...r.stretches.map((s) => s.name),
				...focus.map((f) => focusLabels[f]),
				...equipment.map((e) => equipmentLabels[e]),
				...r.stretches.flatMap((s) => musclesFor(s).map((m) => muscleLabels[m]))
			]
				.join(' ')
				.toLowerCase();
			return {
				option,
				seconds: timelineTotal(buildTimeline(r, settings)),
				focus,
				equipment,
				added: routines.some((x) => x.name.trim().toLowerCase() === r.name.trim().toLowerCase()),
				text
			};
		})
	);

	let query = $state('');
	let activity = $state<StarterActivity | 'all'>('all');
	let chosenFocus = $state<Focus | 'all' | 'sore'>('all');
	let length = $state<'any' | 'short' | 'medium' | 'long'>('any');
	let kit = $state<Equipment | 'any'>('any');
	let sort = $state<'default' | 'shortest' | 'longest'>('default');
	let showFilters = $state(false);

	const soreFocus = $derived(new Set(recentPainAreas().map((a) => painAreaFocus[a])));
	/** Sore spots can age out of the 14-day window while selected; fall back to All. */
	const focus = $derived(chosenFocus === 'sore' && soreFocus.size === 0 ? 'all' : chosenFocus);
	const focusOptions = $derived((Object.keys(focusLabels) as Focus[]).filter((f) => info.some((i) => i.focus.includes(f))));
	const kitOptions = $derived((Object.keys(equipmentLabels) as Equipment[]).filter((e) => e !== 'none' && info.some((i) => i.equipment.includes(e))));
	const activityOptions = Object.entries(starterActivityLabels).sort(([, a], [, b]) => a.localeCompare(b));
	const lengths = [
		{ id: 'any', label: 'Any length' },
		{ id: 'short', label: '≤ 5 min' },
		{ id: 'medium', label: '5–10 min' },
		{ id: 'long', label: '> 10 min' }
	] as const;

	const visible = $derived(
		info
			.filter((i) => {
				const q = query.trim().toLowerCase();
				if (q && !q.split(/\s+/).every((w) => i.text.includes(w))) return false;
				if (activity !== 'all' && i.option.activity !== activity) return false;
				if (focus === 'sore' && !i.focus.some((f) => soreFocus.has(f))) return false;
				if (focus !== 'all' && focus !== 'sore' && !i.focus.includes(focus)) return false;
				if (length === 'short' && i.seconds > 300) return false;
				if (length === 'medium' && (i.seconds <= 300 || i.seconds > 600)) return false;
				if (length === 'long' && i.seconds <= 600) return false;
				if (kit === 'none' && i.equipment.length > 0) return false;
				if (kit !== 'any' && kit !== 'none' && !i.equipment.includes(kit)) return false;
				return true;
			})
			.toSorted((a, b) => (sort === 'shortest' ? a.seconds - b.seconds : sort === 'longest' ? b.seconds - a.seconds : 0))
	);
	const filtered = $derived(query.trim() !== '' || activity !== 'all' || focus !== 'all' || length !== 'any' || kit !== 'any');

	function clear(): void {
		query = '';
		activity = 'all';
		chosenFocus = 'all';
		length = 'any';
		kit = 'any';
	}

	const minutes = (seconds: number) => `${Math.max(1, Math.round(seconds / 60))} min`;
</script>

<div class="starter-tools">
	<div class="starter-search">
		<input type="search" bind:value={query} placeholder="Search starters" aria-label="Search starter routines" />
		<button class="btn" aria-expanded={showFilters} onclick={() => (showFilters = !showFilters)}>Filters{filtered ? ' •' : ''}</button>
	</div>
	{#if showFilters}
		<div class="starter-selects">
			<label>Activity
				<select bind:value={activity}>
					<option value="all">All activities</option>
					{#each activityOptions as [id, label] (id)}<option value={id}>{label}</option>{/each}
				</select>
			</label>
			<label>Focus
				<select bind:value={chosenFocus}>
					<option value="all">All areas</option>
					{#if soreFocus.size > 0}<option value="sore">My sore spots</option>{/if}
					{#each focusOptions as f (f)}<option value={f}>{focusLabels[f]}</option>{/each}
				</select>
			</label>
			<label>Length
				<select bind:value={length}>
					{#each lengths as l (l.id)}<option value={l.id}>{l.label}</option>{/each}
				</select>
			</label>
			<label>Equipment
				<select bind:value={kit}>
					<option value="any">Any equipment</option>
					<option value="none">No equipment</option>
					{#each kitOptions as e (e)}<option value={e}>{equipmentLabels[e]}</option>{/each}
				</select>
			</label>
			<label>Sort
				<select bind:value={sort}>
					<option value="default">Suggested order</option>
					<option value="shortest">Shortest first</option>
					<option value="longest">Longest first</option>
				</select>
			</label>
		</div>
	{/if}
	<div class="starter-count muted small">
		{visible.length} of {info.length} starters
		{#if filtered}<button class="link-btn" onclick={clear}>Clear filters</button>{/if}
	</div>
</div>

{#if visible.length === 0}
	<p class="muted small" style="margin: 0.5rem 0">No starters match. Try fewer filters.</p>
{:else}
	<div class="starter-grid">
		{#each visible as i (i.option.kind)}
			<button class="starter-option" onclick={() => onpick(i.option)}>
				<span class="starter-cover"><StarterArt kind={i.option.kind} /></span>
				<span class="starter-option-copy">
					<strong>{i.option.title}</strong>
					<span class="muted small">{i.option.description}</span>
					<span class="starter-meta">
						<span class="starter-duration">{minutes(i.seconds)}</span>
						{#if i.added}<span class="added">✓ Added</span>{/if}
					</span>
				</span>
			</button>
		{/each}
	</div>
{/if}

<style>
	.starter-tools {
		display: grid;
		gap: 0.45rem;
		margin-bottom: 0.7rem;
	}
	.starter-search {
		display: flex;
		gap: 0.5rem;
	}
	.starter-search input {
		min-width: 0;
		flex: 1;
	}
	.starter-selects {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.5rem;
	}
	.starter-selects label {
		display: grid;
		gap: 0.25rem;
		font-size: 0.85rem;
		color: var(--muted);
	}
	.starter-selects select {
		width: 100%;
		min-width: 0;
		min-height: 44px;
		background: var(--surface);
		color: var(--text);
		border: 1px solid var(--border);
		border-radius: 10px;
		padding: 0.4rem;
		font: inherit;
	}

	.starter-count {
		display: flex;
		gap: 0.6rem;
		align-items: center;
	}
	.starter-count .link-btn {
		padding: 0;
	}
	.starter-grid {
		grid-template-columns: minmax(0, 1fr);
		gap: 0;
	}
	.starter-option {
		flex-direction: row;
		align-items: center;
		gap: 0.7rem;
		border: none;
		border-radius: 0;
		border-bottom: 1px solid var(--border);
		padding: 0.7rem 0.25rem;
	}
	.starter-cover {
		flex: 0 0 72px;
	}
	.starter-option-copy {
		flex: 1;
		padding: 0;
	}
	.starter-option-copy strong {
		font-size: 0.95rem;
		white-space: normal;
	}
	.starter-meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}
	.added {
		font-size: 0.8rem;
		color: var(--ok);
	}
</style>
