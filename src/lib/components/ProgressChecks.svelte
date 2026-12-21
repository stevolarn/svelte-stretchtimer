<script lang="ts">
	import Modal from './Modal.svelte';
	import {
		progressChecks,
		functionChecks,
		settings,
		addProgressCheck,
		logProgress,
		deleteProgressEntry,
		archiveProgressCheck,
		deleteProgressCheck
	} from '$lib/stores.svelte';
	import { SUGGESTED_CHECKS, checkSummary } from '$lib/progressChecks';
	import { todayKey } from '$lib/time';
	import { MEANINGFUL_CHANGE, nextFunctionCheck, taskHistories, type TaskHistory } from '$lib/recovery';
	import type { ProgressCheck } from '$lib/types';

	const goal = $derived(settings.goal ?? 'recovery');
	const active = $derived(progressChecks.filter((c) => !c.archived));
	const archived = $derived(progressChecks.filter((c) => c.archived));
	const allSuggestions = Object.values(SUGGESTED_CHECKS).flat();
	const suggestions = $derived(SUGGESTED_CHECKS[goal].filter((s) => !progressChecks.some((c) => c.name === s.name)));

	/** Everyday tasks rated in the check-ins on Home (PSFS, 0 = can't do it, 10 = as before). */
	const tasks = $derived(taskHistories(functionChecks));
	const nextCheck = $derived(nextFunctionCheck(functionChecks));
	let task = $state<TaskHistory | null>(null);
	function taskSpark(t: TaskHistory): string {
		const vals = t.points.slice(-10).map((p) => p.score);
		if (vals.length < 2) return '';
		return vals.map((v, i) => `${i ? 'L' : 'M'}${((i / (vals.length - 1)) * 60).toFixed(1)} ${(18 - (v / 10) * 16).toFixed(1)}`).join(' ');
	}

	let adding = $state(false);
	let name = $state('');
	let unit = $state('');
	let better = $state<'higher' | 'lower'>('higher');

	let logging = $state<ProgressCheck | null>(null);
	let value = $state<number | null>(null);
	let date = $state(todayKey());
	let confirmDelete = $state(false);

	function howFor(c: ProgressCheck): string | undefined {
		return allSuggestions.find((s) => s.name === c.name)?.how;
	}
	function fmt(v: number | undefined, u: string): string {
		if (v === undefined) return '–';
		const n = Number.isInteger(v) ? String(v) : v.toFixed(1);
		return u === '/10' ? `${n}/10` : u ? `${n} ${u}` : n;
	}
	function dayLabel(key: string): string {
		const [y, m, d] = key.split('-').map(Number);
		return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
	}
	function spark(c: ProgressCheck): string {
		const vals = c.entries.slice(-10).map((e) => e.value);
		if (vals.length < 2) return '';
		const lo = Math.min(...vals);
		const hi = Math.max(...vals);
		const span = hi - lo || 1;
		return vals.map((v, i) => `${i ? 'L' : 'M'}${((i / (vals.length - 1)) * 60).toFixed(1)} ${(18 - ((v - lo) / span) * 16).toFixed(1)}`).join(' ');
	}

	function openAdd(): void {
		name = '';
		unit = '';
		better = 'higher';
		adding = true;
	}
	function addSuggested(s: { name: string; unit: string; better: 'higher' | 'lower' }): void {
		const c = addProgressCheck(s.name, s.unit, s.better);
		adding = false;
		openLog(c);
	}
	function addCustom(): void {
		if (!name.trim()) return;
		const c = addProgressCheck(name, unit, better);
		adding = false;
		openLog(c);
	}
	function openLog(c: ProgressCheck): void {
		logging = c;
		value = null;
		date = todayKey();
		confirmDelete = false;
	}
	function save(): void {
		if (!logging || value === null || !Number.isFinite(value)) return;
		logProgress(logging.id, value, date || todayKey());
		value = null;
	}
	const current = $derived(logging ? (progressChecks.find((c) => c.id === logging!.id) ?? null) : null);
</script>

<section class="card">
	<div class="spread">
		<h2>Progress checks</h2>
		{#if active.length}<button class="btn ghost small" type="button" onclick={openAdd}>+ Add</button>{/if}
	</div>
	{#if active.length === 0}
		<p class="small muted lead">
			A quick test you repeat every week or two, done the same way each time, shows whether the work is paying off.
			{goal === 'flexibility' ? 'Range usually improves within 4 to 8 weeks.' : goal === 'strength' ? 'Most people see changes within a few weeks.' : ''}
		</p>
		<div class="suggest">
			{#each suggestions as s (s.name)}
				<button class="chip" type="button" onclick={() => addSuggested(s)}>+ {s.name}</button>
			{/each}
			<button class="chip" type="button" onclick={openAdd}>+ Your own</button>
		</div>
	{:else}
		<ul class="checks">
			{#each active as c (c.id)}
				{@const sum = checkSummary(c)}
				{@const last = c.entries[c.entries.length - 1]}
				<li>
					<button class="check" type="button" onclick={() => openLog(c)}>
						<span class="info">
							<strong>{c.name}</strong>
							<span class="small muted">
								{#if last}
									{fmt(sum.latest, c.unit)} · {dayLabel(last.date)}
								{:else}
									Not logged yet
								{/if}
							</span>
							{#if sum.change !== undefined}
								<span class="small delta" class:good={sum.improved === true} class:bad={sum.improved === false}>
									{sum.change > 0 ? '+' : ''}{fmt(sum.change, c.unit === '/10' ? '' : c.unit)} since {dayLabel(c.entries[0].date)}
								</span>
							{/if}
						</span>
						{#if spark(c)}
							<svg class="spark" viewBox="-2 0 64 20" aria-hidden="true"><path d={spark(c)} /></svg>
						{/if}
						<span class="log-btn small">Log</span>
					</button>
				</li>
			{/each}
		</ul>
	{/if}
	{#if tasks.length}
		<p class="section-label tasks-label">Everyday tasks</p>
		<p class="small muted tasks-note">From your task check-ins on Home, scored 0 (can't do it) to 10 (as easy as before).</p>
		<ul class="checks">
			{#each tasks.slice(0, 6) as t (t.activity)}
				{@const last = t.points[t.points.length - 1]}
				<li>
					<button class="check" type="button" onclick={() => (task = t)}>
						<span class="info">
							<strong>{t.activity}</strong>
							<span class="small muted">{last.score}/10 · {dayLabel(last.date)}</span>
							{#if t.change !== undefined}
								<span class="small delta" class:good={t.change >= MEANINGFUL_CHANGE} class:bad={t.change <= -MEANINGFUL_CHANGE}>
									{t.change > 0 ? '+' : ''}{t.change} since {dayLabel(t.points[0].date)}
								</span>
							{/if}
						</span>
						{#if taskSpark(t)}
							<svg class="spark" viewBox="-2 0 64 20" aria-hidden="true"><path d={taskSpark(t)} /></svg>
						{/if}
					</button>
				</li>
			{/each}
		</ul>
	{/if}
	{#if archived.length}
		<p class="small muted archived">
			Archived: {#each archived as c, i (c.id)}<button class="linkish" type="button" onclick={() => archiveProgressCheck(c.id, false)}>{c.name}</button>{i < archived.length - 1 ? ', ' : ''}{/each}
			(tap to bring back)
		</p>
	{/if}
</section>

{#if adding}
	<Modal title="Add a progress check" onclose={() => (adding = false)}>
		{#if suggestions.length}
			<p class="section-label">Suggested for your goal</p>
			<ul class="sugg-list">
				{#each suggestions as s (s.name)}
					<li>
						<button class="sugg" type="button" onclick={() => addSuggested(s)}>
							<strong>{s.name}</strong>
							<span class="small muted">{s.how}</span>
						</button>
					</li>
				{/each}
			</ul>
		{/if}
		<p class="section-label">Your own</p>
		<form class="custom" onsubmit={(e) => (e.preventDefault(), addCustom())}>
			<label class="field">
				<span class="small">Name</span>
				<input class="input" bind:value={name} maxlength="60" placeholder="e.g. Toe touch" />
			</label>
			<label class="field">
				<span class="small">Unit</span>
				<input class="input" bind:value={unit} maxlength="20" placeholder="cm, s, reps, kg…" />
			</label>
			<div class="field">
				<span class="small">Better is</span>
				<div class="seg">
					<button type="button" class="chip" class:on={better === 'higher'} onclick={() => (better = 'higher')}>Higher</button>
					<button type="button" class="chip" class:on={better === 'lower'} onclick={() => (better = 'lower')}>Lower</button>
				</div>
			</div>
			<button class="btn primary" type="submit" disabled={!name.trim()}>Add check</button>
		</form>
	</Modal>
{/if}

{#if task}
	<Modal title={task.activity} subtitle="Task check-in scores, 0 to 10" onclose={() => (task = null)}>
		<ul class="history">
			{#each [...task.points].reverse() as p (p.date)}
				<li class="spread"><span>{dayLabel(p.date)}</span><strong>{p.score}/10</strong></li>
			{/each}
		</ul>
		{#if task.change !== undefined}
			<p class="small muted">
				{task.change >= MEANINGFUL_CHANGE
					? `Up ${task.change} points: a real improvement.`
					: task.change <= -MEANINGFUL_CHANGE
						? `Down ${-task.change} points. Worth mentioning if you see a clinician.`
						: `A change of ${MEANINGFUL_CHANGE} points or more is what usually counts as real progress.`}
			</p>
		{/if}
		<p class="small muted">
			{#if !settings.functionChecks}
				Task check-ins are off. Turn them on in Settings to keep rating this.
			{:else if nextCheck <= todayKey()}
				A check-in is due now. You'll find it on <a class="link" href="/" onclick={() => (task = null)}>Home</a>.
			{:else}
				Next check-in on Home around {dayLabel(nextCheck)}.
			{/if}
		</p>
	</Modal>
{/if}

{#if current}
	<Modal title={current.name} subtitle={howFor(current)} onclose={() => (logging = null)}>
		<form class="custom" onsubmit={(e) => (e.preventDefault(), save())}>
			<div class="row">
				<label class="field grow">
					<span class="small">Result{current.unit ? ` (${current.unit})` : ''}</span>
					<input class="input" type="number" inputmode="decimal" step="any" bind:value />
				</label>
				<label class="field">
					<span class="small">Date</span>
					<input class="input" type="date" bind:value={date} max={todayKey()} />
				</label>
			</div>
			<button class="btn primary" type="submit" disabled={value === null || !Number.isFinite(value)}>Save result</button>
		</form>
		<p class="small muted">{current.better === 'higher' ? 'Higher is better.' : 'Lower is better.'} One result per day; saving again replaces it.</p>
		{#if current.entries.length}
			<p class="section-label">History</p>
			<ul class="history">
				{#each [...current.entries].reverse() as e (e.date)}
					<li class="spread">
						<span>{dayLabel(e.date)}</span>
						<span><strong>{fmt(e.value, current.unit)}</strong>
							<button class="icon-btn" type="button" aria-label={`Delete result from ${dayLabel(e.date)}`} onclick={() => deleteProgressEntry(current.id, e.date)}>✕</button></span>
					</li>
				{/each}
			</ul>
		{/if}
		<div class="manage">
			<button class="btn ghost small" type="button" onclick={() => (archiveProgressCheck(current.id, true), (logging = null))}>Archive</button>
			{#if confirmDelete}
				<button class="btn danger small" type="button" onclick={() => (deleteProgressCheck(current.id), (logging = null))}>Delete check and history</button>
			{:else}
				<button class="btn ghost small" type="button" onclick={() => (confirmDelete = true)}>Delete…</button>
			{/if}
		</div>
	</Modal>
{/if}

<style>
	h2 { margin: 0; font-size: 1rem; }
	.lead { margin: 0.5rem 0 0.6rem; }
	.suggest, .seg { display: flex; flex-wrap: wrap; gap: 0.4rem; }
	.chip {
		border: 1px solid var(--border); background: var(--surface); color: var(--text);
		border-radius: 999px; padding: 0.35rem 0.75rem; font: inherit; font-size: 0.85rem; cursor: pointer; min-height: 36px;
	}
	.chip.on { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
	.checks { list-style: none; margin: 0.5rem 0 0; padding: 0; display: flex; flex-direction: column; gap: 0.4rem; }
	.check {
		width: 100%; display: flex; align-items: center; gap: 0.6rem; text-align: left; font: inherit; color: var(--text);
		background: var(--surface-2); border: 0; border-radius: 12px; padding: 0.6rem 0.75rem; cursor: pointer; min-height: 44px;
	}
	.info { display: flex; flex-direction: column; gap: 0.1rem; flex: 1; min-width: 0; }
	.delta { color: var(--muted); }
	.delta.good { color: var(--ok); }
	.delta.bad { color: var(--danger); }
	.spark { width: 60px; height: 20px; flex: none; }
	.spark path { fill: none; stroke: var(--accent); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
	.log-btn { flex: none; color: var(--accent); font-weight: 700; }
	.archived { margin: 0.6rem 0 0; }
	.tasks-label { margin: 0.9rem 0 0.1rem; }
	.tasks-note { margin: 0 0 0.2rem; }
	.linkish { background: none; border: 0; padding: 0; font: inherit; color: var(--accent); cursor: pointer; }
	.sugg-list { list-style: none; margin: 0 0 0.75rem; padding: 0; display: flex; flex-direction: column; gap: 0.4rem; }
	.sugg {
		width: 100%; text-align: left; display: flex; flex-direction: column; gap: 0.15rem; font: inherit; color: var(--text);
		background: var(--surface-2); border: 1px solid var(--border); border-radius: 12px; padding: 0.6rem 0.75rem; cursor: pointer;
	}
	.custom { display: flex; flex-direction: column; gap: 0.6rem; margin-bottom: 0.5rem; }
	.field { display: flex; flex-direction: column; gap: 0.25rem; min-width: 0; }
	.row { display: flex; gap: 0.5rem; }
	.grow { flex: 1; }
	.input {
		font: inherit; padding: 0.55rem 0.65rem; border-radius: 10px; border: 1px solid var(--border);
		background: var(--surface); color: var(--text); min-height: 44px; min-width: 0;
	}
	.history { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.2rem; }
	.history li { gap: 0.5rem; align-items: center; }
	.manage { display: flex; gap: 0.5rem; margin-top: 1rem; flex-wrap: wrap; }
</style>
