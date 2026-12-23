<script lang="ts">
	import Modal from './Modal.svelte';
	import { pickerFilters, remembered } from '$lib/filters.svelte';
	import { stockIconMatches, stockStretches } from '$lib/stockStretches';
	import type { MovementPosition, MovementType, StockStretch, Stretch } from '$lib/types';
	import StretchIllustration from './StretchIllustration.svelte';
	import MuscleChips from './MuscleChips.svelte';
	import { muscleLabels, muscleList, musclesFor, type Muscle } from '$lib/muscles';
	import { noteRecentStretch, recentPainAreas, settings, toggleFavouriteStretch } from '$lib/stores.svelte';
	import {
		equipmentLabels,
		equipmentOf,
		focusLabels,
		focusOf,
		painAreaFocus,
		searchText,
		type Equipment,
		type Focus
	} from '$lib/stockTags';

	let {
		onselect,
		oncustom,
		onclose,
		existing = []
	}: {
		onselect: (stock: StockStretch) => void;
		oncustom: () => void;
		onclose: () => void;
		/** stretches already in the routine, marked in the list */
		existing?: Stretch[];
	} = $props();

	const stockNames = new Set(stockStretches.map((s) => s.name.toLowerCase()));
	const existingNames = $derived(new Set(existing.map((s) => s.name.trim().toLowerCase())));
	/** Pictures of routine stretches renamed from the library (starters use their own names). */
	const existingPoses = $derived(
		new Set(existing.filter((s) => s.iconKey && !stockNames.has(s.name.trim().toLowerCase())).map((s) => s.iconKey))
	);
	const inRoutine = (stock: StockStretch) => existingNames.has(stock.name.toLowerCase()) || [...existingPoses].some((key) => key && stockIconMatches(stock, key));

	const favourites = $derived(new Set(settings.favouriteStretches ?? []));
	/** Focus areas covering where you've logged pain in the last two weeks. */
	const soreFocus = $derived(new Set(recentPainAreas().map((a) => painAreaFocus[a])));

	/** how many times each stock stretch was added while the picker has been open */
	let addedCounts = $state<Record<string, number>>({});

	function add(stock: StockStretch): void {
		addedCounts[stock.id] = (addedCounts[stock.id] ?? 0) + 1;
		noteRecentStretch(stock.id);
		onselect(stock);
	}

	let selectedType = $state<MovementType>(remembered(pickerFilters, 'selectedType', 'all'));
	let selectedPosition = $state<MovementPosition>(remembered(pickerFilters, 'selectedPosition', 'all'));
	/** A shortlist to pick from, alongside the focus. */
	let selectedList = $state<'all' | 'favourites' | 'recent' | 'sore'>(remembered(pickerFilters, 'selectedList', 'all'));
	let selectedFocus = $state<Focus | 'all'>(remembered(pickerFilters, 'selectedFocus', 'all'));
	let selectedMuscle = $state<Muscle | 'all'>(remembered(pickerFilters, 'selectedMuscle', 'all'));
	let selectedMode = $state<'all' | 'hold' | 'reps'>(remembered(pickerFilters, 'selectedMode', 'all'));
	let selectedEquipment = $state<Equipment | 'all'>(remembered(pickerFilters, 'selectedEquipment', 'all'));
	let sortBy = $state<'library' | 'name' | 'shortest'>(remembered(pickerFilters, 'sortBy', 'library'));
	let showMoreFilters = $state(remembered(pickerFilters, 'showMoreFilters', false));
	let searchQuery = $state(remembered(pickerFilters, 'searchQuery', ''));
	$effect(() => {
		Object.assign(pickerFilters, { selectedType, selectedPosition, selectedList, selectedFocus, selectedMuscle, selectedMode, selectedEquipment, sortBy, showMoreFilters, searchQuery });
	});

	let previewStock = $state<StockStretch | null>(null);

	const typeFilters: Array<{ id: MovementType; label: string }> = [
		{ id: 'all', label: 'All Types' },
		{ id: 'static', label: 'Static' },
		{ id: 'dynamic', label: 'Dynamic' },
		{ id: 'mobility', label: 'Mobility' },
		{ id: 'yoga', label: 'Yoga' },
		{ id: 'isometrics', label: 'Isometrics' },
		{ id: 'eccentrics', label: 'Eccentrics' },
		{ id: 'calisthenics', label: 'Calisthenics' },
		{ id: 'cardio', label: 'Cardio' }
	];

	const positionFilters: Array<{ id: MovementPosition; label: string }> = [
		{ id: 'all', label: 'All Positions' },
		{ id: 'standing', label: 'Standing' },
		{ id: 'seated', label: 'Seated' },
		{ id: 'floor', label: 'Floor' }
	];

	const muscleFilters: Array<{ id: Muscle | 'all'; label: string }> = [
		{ id: 'all', label: 'Any' },
		...muscleList.map((id) => ({ id, label: muscleLabels[id] }))
	];

	const modeFilters: Array<{ id: 'all' | 'hold' | 'reps'; label: string }> = [
		{ id: 'all', label: 'Both' },
		{ id: 'hold', label: 'Holds' },
		{ id: 'reps', label: 'Reps' }
	];

	const listFilters = $derived(
		[
			{ id: 'favourites' as const, label: `★ Favourites${favourites.size ? ` (${favourites.size})` : ''}`, show: true },
			{ id: 'recent' as const, label: 'Recent', show: (settings.recentStretches ?? []).length > 0 },
			{ id: 'sore' as const, label: 'My sore spots', show: soreFocus.size > 0 }
		].filter((f) => f.show)
	);

	const focusFilters: Array<{ id: Focus | 'all'; label: string }> = [
		{ id: 'all', label: 'Everything' },
		...(Object.entries(focusLabels) as Array<[Focus, string]>).map(([id, label]) => ({ id, label }))
	];

	const equipmentFilters: Array<{ id: Equipment | 'all'; label: string }> = [
		{ id: 'all', label: 'Any' },
		...(Object.entries(equipmentLabels) as Array<[Equipment, string]>).map(([id, label]) => ({ id, label }))
	];

	/** Filters tucked behind "More filters"; counted on its button so hidden ones aren't forgotten. */
	const hiddenFilterCount = $derived(
		[selectedType, selectedPosition, selectedMuscle, selectedMode, selectedEquipment].filter((v) => v !== 'all').length
	);

	const hasActiveFilters = $derived(
		hiddenFilterCount > 0 || selectedFocus !== 'all' || selectedList !== 'all' || searchQuery.trim().length > 0
	);

	function resetFilters() {
		selectedType = 'all';
		selectedPosition = 'all';
		selectedList = 'all';
		selectedFocus = 'all';
		selectedMuscle = 'all';
		selectedMode = 'all';
		selectedEquipment = 'all';
		searchQuery = '';
	}

	const filteredStretches = $derived.by(() => {
		// Every word must appear somewhere, so "wrist band hold" narrows instead of widening.
		const words = searchQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
		const recent = settings.recentStretches ?? [];
		const pool =
			selectedList === 'recent'
				? recent.flatMap((id) => stockStretches.find((s) => s.id === id) ?? [])
				: stockStretches;
		const hits = pool.filter((s) => {
			if (selectedList === 'favourites' && !favourites.has(s.id)) return false;
			if (selectedList === 'sore' && !focusOf(s).some((f) => soreFocus.has(f))) return false;
			if (selectedMuscle !== 'all' && !musclesFor(s).includes(selectedMuscle)) return false;
			if (selectedMode !== 'all' && (selectedMode === 'reps') !== !!s.defaultReps) return false;
			if (selectedType !== 'all' && s.type !== selectedType) return false;
			if (selectedPosition !== 'all' && s.position !== selectedPosition) return false;
			if (selectedFocus !== 'all' && !focusOf(s).includes(selectedFocus)) return false;
			if (selectedEquipment !== 'all' && !equipmentOf(s).includes(selectedEquipment)) return false;
			if (!words.length) return true;
			const haystack = searchText(s);
			return words.every((w) => haystack.includes(w));
		});

		if (sortBy === 'name') return [...hits].sort((a, b) => a.name.localeCompare(b.name));
		if (sortBy === 'shortest') return [...hits].sort((a, b) => a.defaultSeconds - b.defaultSeconds);
		if (!words.length) return hits;
		// Rank words found in the name above ones that only turn up in the cues.
		const score = (s: StockStretch) => {
			const name = s.name.toLowerCase();
			const tags = [...focusOf(s).map((f) => focusLabels[f]), ...equipmentOf(s).map((e) => equipmentLabels[e]), s.type]
				.join(' ')
				.toLowerCase();
			return words.reduce((n, w) => n + (name.includes(w) ? 3 : tags.includes(w) ? 2 : 0), 0);
		};
		const scores = new Map(hits.map((s) => [s.id, score(s)]));
		return [...hits].sort((a, b) => scores.get(b.id)! - scores.get(a.id)!);
	});

	/* Draw the list in pages: each card is a full SVG figure, and all of them at once took seconds to open on phones. */
	const PAGE = 20;
	let shown = $state(PAGE);
	const visibleStretches = $derived(filteredStretches.slice(0, shown));
	// Back to the first page whenever the filters or search change the list.
	$effect.pre(() => {
		void filteredStretches;
		shown = PAGE;
	});
	/** Grow the list as its end scrolls into view. */
	function loadMore(node: HTMLElement) {
		const io = new IntersectionObserver(
			(entries) => {
				if (entries.some((e) => e.isIntersecting)) shown += PAGE;
			},
			{ rootMargin: '600px 0px' }
		);
		io.observe(node);
		return { destroy: () => io.disconnect() };
	}

	/** Duration for holds, rep count for rep-based moves. */
	function amountLabel(s: StockStretch): string {
		return s.defaultReps ? `${s.defaultReps} reps` : `${s.defaultSeconds}s`;
	}

	function formatLabel(val: string): string {
		switch (val) {
			case 'upper-body':
				return 'Upper Body';
			case 'spine':
				return 'Spine & Core';
			case 'hips':
				return 'Hips & Glutes';
			case 'legs':
				return 'Legs & Calves';
			case 'full-body':
				return 'Full Body';
			case 'isometrics':
				return 'Isometric';
			case 'eccentrics':
				return 'Eccentric';
			case 'calisthenics':
				return 'Calisthenic';
			default:
				return val.charAt(0).toUpperCase() + val.slice(1);
		}
	}
</script>

<Modal title="Add a stretch" subtitle="Pick from the library or create your own" class="stock-picker-sheet" {onclose}>
		<div class="stock-picker-top">
			<button class="btn custom-blank-btn" onclick={oncustom}>
				＋ Create custom blank stretch
			</button>

			<input
				type="text"
				bind:value={searchQuery}
				placeholder="Search e.g. wrist, band, neck, hold..."
				class="stock-search-input"
				aria-label="Search movements"
			/>

			<div class="filter-section">
				<div class="filter-selects">
					<label>Focus
						<select bind:value={selectedFocus}>
							{#each focusFilters as f (f.id)}<option value={f.id}>{f.label}</option>{/each}
						</select>
					</label>
					<label>List
						<select bind:value={selectedList}>
							<option value="all">All movements</option>
							{#each listFilters as lf (lf.id)}<option value={lf.id}>{lf.label}</option>{/each}
						</select>
					</label>
				</div>
				{#if showMoreFilters}
					<div class="filter-selects">
						<label>Type
							<select bind:value={selectedType}>
								{#each typeFilters as f (f.id)}<option value={f.id}>{f.label}</option>{/each}
							</select>
						</label>
						<label>Position
							<select bind:value={selectedPosition}>
								{#each positionFilters as f (f.id)}<option value={f.id}>{f.label}</option>{/each}
							</select>
						</label>
						<label>Muscle
							<select bind:value={selectedMuscle}>
								{#each muscleFilters as f (f.id)}<option value={f.id}>{f.label}</option>{/each}
							</select>
						</label>
						<label>Style
							<select bind:value={selectedMode}>
								{#each modeFilters as f (f.id)}<option value={f.id}>{f.label}</option>{/each}
							</select>
						</label>
						<label>Equipment
							<select bind:value={selectedEquipment}>
								{#each equipmentFilters as f (f.id)}<option value={f.id}>{f.label}</option>{/each}
							</select>
						</label>
						<label>Sort
							<select bind:value={sortBy}>
								<option value="library">Suggested</option>
								<option value="name">A–Z</option>
								<option value="shortest">Shortest first</option>
							</select>
						</label>
					</div>
				{/if}
				<button class="more-filters-btn" onclick={() => (showMoreFilters = !showMoreFilters)} aria-expanded={showMoreFilters}>
					{showMoreFilters ? 'Fewer filters' : 'More filters'}{hiddenFilterCount ? ` (${hiddenFilterCount})` : ''} {showMoreFilters ? '⌃' : '⌄'}
				</button>
			</div>

			<!-- Filter Results Bar -->
			<div class="filter-status-bar">
				<span class="muted small">
					Showing {filteredStretches.length} movement{filteredStretches.length === 1 ? '' : 's'}
				</span>
				{#if hasActiveFilters}
					<button class="reset-filter-btn" onclick={resetFilters}>
						✕ Reset filters
					</button>
				{/if}
			</div>
		</div>

		<div class="stock-stretches-list">
			{#if filteredStretches.length === 0}
				<div class="no-results-box">
					<p class="muted small" style="margin-bottom: 0.5rem">
						No movements match your current filter combination.
					</p>
					<button class="btn small ghost" onclick={resetFilters}>
						Clear all filters
					</button>
				</div>
			{:else}
				{#each visibleStretches as stock (stock.id)}
					<div class="stock-stretch-card">
						<button class="stock-preview-btn" onclick={() => (previewStock = stock)} aria-label={`${stock.name} — show details`}>
							<StretchIllustration iconKey={stock.iconKey} name={stock.name} size={56} rounded={10} animated={false} />
							<span class="stock-stretch-info">
								<span class="stock-stretch-name">{stock.name}</span>
								<span class="stock-meta">{amountLabel(stock)}{stock.sides === 'two' ? ' · Both sides' : ''}{inRoutine(stock) ? ' · In routine' : ''}</span>
							</span>
						</button>
						<button
							class="fav-btn"
							class:on={favourites.has(stock.id)}
							onclick={() => toggleFavouriteStretch(stock.id)}
							aria-pressed={favourites.has(stock.id)}
							aria-label={favourites.has(stock.id) ? `Unstar ${stock.name}` : `Star ${stock.name}`}
						>{favourites.has(stock.id) ? '★' : '☆'}</button>
						<button
							class="btn small stock-add-btn"
							onclick={() => add(stock)}
							class:added={addedCounts[stock.id]}
							aria-label={addedCounts[stock.id] ? `Add ${stock.name} again (added ${addedCounts[stock.id]})` : `Add ${stock.name}`}
						>
							{#if addedCounts[stock.id]}✓{addedCounts[stock.id] > 1 ? ` ×${addedCounts[stock.id]}` : ''}{:else}＋ Add{/if}
						</button>
					</div>
				{/each}
				{#if shown < filteredStretches.length}
					{#key shown}
						<button class="btn small ghost load-more" use:loadMore onclick={() => (shown += PAGE)}>
							Show more ({filteredStretches.length - shown} left)
						</button>
					{/key}
				{/if}
			{/if}
		</div>
</Modal>

{#if previewStock}
	<Modal class="preview-modal-sheet" onclose={() => (previewStock = null)}>
		{#snippet header()}
			<div class="row" style="gap: 0.35rem; margin-bottom: 0.3rem">
				<span class="badge" style="background: var(--accent); color: var(--on-accent); font-weight: 700">
					{formatLabel(previewStock!.type)}
				</span>
				<span class="badge">{formatLabel(previewStock!.position)}</span>
				<span class="badge">{formatLabel(previewStock!.area)}</span>
			</div>
			<h2 style="font-size: 1.3rem; margin: 0">{previewStock!.name}</h2>
		{/snippet}
			<div class="preview-content">
				<div class="preview-illustration-box">
					<StretchIllustration iconKey={previewStock.iconKey} name={previewStock.name} size="min(100%, 19rem)" rounded={16} />
				</div>

				<div class="preview-meta-row">
					<span class="badge">
						⏱ {amountLabel(previewStock)} {previewStock.sides === 'two' ? 'per side' : previewStock.defaultReps ? '' : 'duration'}
					</span>
					<span class="badge">
						{previewStock.sides === 'two' ? 'Two sides (Left → Right)' : 'Single side'}
					</span>
				</div>

				{#if equipmentOf(previewStock).some((e) => e !== 'none')}
					<p class="muted small" style="margin: 0">Equipment · {equipmentOf(previewStock).filter((e) => e !== 'none').map((e) => equipmentLabels[e]).join(', ')}</p>
				{/if}

				<div class="preview-section">
					<span class="preview-section-title">Posture & Guidance</span>
					<p class="preview-desc">{previewStock.description}</p>
				</div>

				{#if musclesFor(previewStock).length > 0}
					<div class="preview-section">
						<span class="preview-section-title">Muscles worked</span>
						<MuscleChips muscles={musclesFor(previewStock)} />
					</div>
				{/if}
			</div>

			<div class="preview-footer-actions">
				<button
					class="btn primary preview-add-btn"
					onclick={() => {
						if (previewStock) {
							add(previewStock);
							previewStock = null;
						}
					}}
				>
					＋ Add to Routine
				</button>
				<button class="btn ghost small" onclick={() => (previewStock = null)}>
					← Back to list
				</button>
			</div>
	</Modal>
{/if}

<style>
	/* Fixed full-height sheet so changing filters doesn't resize it; only the list scrolls. */
	:global(.modal-sheet.stock-picker-sheet) {
		height: 100dvh;
		max-height: 100dvh;
		max-width: none;
		border-radius: 0;
		border: none;
		padding-top: max(1.1rem, env(safe-area-inset-top));
		overflow: hidden;
		display: flex;
		flex-direction: column;
	}

	@media (min-width: 600px) {
		:global(.modal-sheet.stock-picker-sheet) {
			height: 85vh;
			max-height: 85vh;
			max-width: 540px;
			border-radius: 20px;
			border: 1px solid var(--border);
		}
	}

	.stock-picker-top {
		display: flex;
		flex-direction: column;
		gap: 0.45rem;
		margin-bottom: 0.55rem;
		flex-shrink: 0;
	}

	.custom-blank-btn {
		width: 100%;
		font-weight: 700;
	}

	.stock-search-input {
		width: 100%;
		padding: 0.55rem 0.8rem;
		font-size: 0.88rem;
	}

	.filter-section {
		display: grid;
		gap: 0.45rem;
	}
	.filter-selects {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.45rem;
	}
	.filter-selects label {
		display: grid;
		gap: 0.2rem;
		font-size: 0.8rem;
		color: var(--muted);
	}
	.filter-selects select {
		min-width: 0;
		width: 100%;
		min-height: 44px;
		font: inherit;
		font-size: 0.9rem;
		color: var(--text);
		border: 1px solid var(--border);
		border-radius: 9px;
		background: var(--surface);
		padding: 0.4rem;
	}
	.more-filters-btn {
		background: none;
		border: none;
		min-height: 44px;
		text-align: left;
		padding: 0;
		font: inherit;
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--accent-strong);
		cursor: pointer;
	}
	.filter-status-bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0 0.2rem;
	}

	.reset-filter-btn {
		background: none;
		border: none;
		color: var(--accent);
		font-size: 0.76rem;
		font-weight: 600;
		cursor: pointer;
		padding: 0;
		text-decoration: underline;
	}

	.stock-stretches-list {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 0;
		padding-right: 2px;
	}

	.stock-stretch-card {
		display: flex;
		align-items: center;
		gap: 0.2rem;
		border-bottom: 1px solid var(--border);
		padding: 0.45rem 0;
	}
	.stock-preview-btn {
		display: flex;
		flex: 1;
		min-width: 0;
		align-items: center;
		gap: 0.6rem;
		background: none;
		border: none;
		padding: 0;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.stock-stretch-info {
		display: grid;
		flex: 1;
		min-width: 0;
		gap: 0.15rem;
	}
	.stock-stretch-name {
		font-weight: 600;
		font-size: 0.95rem;
		line-height: 1.3;
		overflow-wrap: anywhere;
	}
	.stock-meta {
		color: var(--muted);
		font-size: 0.8rem;
	}
	.fav-btn {
		flex: 0 0 44px;
		width: 44px;
		height: 44px;
		border: 0;
		background: none;
		color: var(--muted);
		font-size: 1.35rem;
		cursor: pointer;
		touch-action: manipulation;
	}
	.fav-btn.on {
		color: #b7791f;
	}
	.stock-add-btn {
		min-width: 44px;
		min-height: 44px;
		font-weight: 600;
		padding-inline: 0.5rem;
		flex-shrink: 0;
	}

	.stock-add-btn.added {
		color: var(--accent);
		border-color: var(--accent);
	}

	.no-results-box {
		text-align: center;
		padding: 2rem 1rem;
		background: var(--surface-2);
		border-radius: 12px;
		border: 1px dashed var(--border);
	}

	/* ------------------ Detail Preview Modal ------------------ */
	:global(.preview-modal-sheet) {
		max-width: 440px;
		max-height: 90dvh;
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.preview-content {
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.85rem;
		padding: 0.25rem 0;
	}

	.preview-illustration-box {
		width: 100%;
		display: flex;
		justify-content: center;
		align-items: center;
		padding: 0.5rem 0;
	}

	.preview-meta-row {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.5rem;
	}

	.preview-section {
		width: 100%;
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 0.75rem 0.9rem;
	}

	.preview-section-title {
		display: block;
		font-size: 0.78rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		color: var(--muted);
		margin-bottom: 0.35rem;
	}

	.preview-desc {
		margin: 0;
		font-size: 0.88rem;
		line-height: 1.45;
		color: var(--text);
	}

	.preview-footer-actions {
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
		flex-shrink: 0;
		margin-top: 0.25rem;
	}

	.preview-add-btn {
		width: 100%;
		font-weight: 700;
		padding: 0.75rem;
		font-size: 1rem;
	}
	.load-more {
		display: block;
		margin: 0.5rem auto 1rem;
	}
</style>
