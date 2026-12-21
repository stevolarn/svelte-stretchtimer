<script lang="ts">
	import type { Routine } from '$lib/types';
	import { sessions } from '$lib/stores.svelte';
	import { playCounts, routineConsistency, routineSessions } from '$lib/consistency';
	import { dailyTarget, mondayOf, weekdayOf } from '$lib/frequency';
	import { addDays, formatSeconds, todayKey } from '$lib/time';

	let { routine }: { routine: Routine } = $props();

	const today = todayKey();
	const c = $derived(routineConsistency(routine, sessions));
	const counts = $derived(playCounts(routine, sessions));
	const log = $derived(routineSessions(routine, sessions));
	let shown = $state(15);

	/** Last four weeks and this one, Monday first, for the day grid. */
	const grid = $derived.by(() => {
		const sched = routine.schedule && routine.schedule.days.length > 0 ? routine.schedule : null;
		const start = addDays(mondayOf(today), -28);
		const rows: { key: string; plays: number; scheduled: boolean; target: number }[][] = [];
		for (let w = 0; w < 5; w++) {
			const row = [];
			for (let d = 0; d < 7; d++) {
				const key = addDays(start, w * 7 + d);
				const scheduled = !!sched && sched.days.includes(weekdayOf(key)) && (!sched.since || key >= sched.since);
				row.push({ key, plays: counts.get(key) ?? 0, scheduled, target: sched ? dailyTarget(sched) : 1 });
			}
			rows.push(row);
		}
		return rows;
	});

	const barMax = $derived(Math.max(1, ...c.weeks.map((w) => Math.max(w.plays, w.target ?? 0))));

	function dayLabel(key: string): string {
		const [y, m, d] = key.split('-').map(Number);
		return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
	}
	function shortDate(key: string): string {
		const [y, m, d] = key.split('-').map(Number);
		return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
	}
	function timeOf(at: number): string {
		return new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
	}
	const lastText = $derived(
		c.daysSince === null ? 'Never' : c.daysSince === 0 ? 'Today' : c.daysSince === 1 ? 'Yesterday' : `${c.daysSince} days ago`
	);
	const streakText = $derived(
		c.streakUnit === 'day'
			? `${c.streak} scheduled day${c.streak === 1 ? '' : 's'} in a row`
			: c.plan === 'week'
				? `${c.streak} week${c.streak === 1 ? '' : 's'} on goal in a row`
				: `${c.streak} week${c.streak === 1 ? '' : 's'} in a row with a play`
	);
	const feelText = { easy: 'Easy', right: 'About right', hard: 'Hard' } as const;
</script>

<details class="card consistency">
	<summary>Consistency</summary>
	<div class="consistency-body">
		{#if c.total === 0 && log.length === 0}
			<p class="muted small" style="margin: 0">No plays yet. Your history and how often you play it will show here.</p>
		{:else}
			<div class="headline">
				{#if c.rate !== null}
					<span class="big" class:good={c.rate >= 0.8}>{Math.round(c.rate * 100)}%</span>
					<span class="muted small">of planned plays in the last 4 weeks ({c.done} of {c.planned})</span>
				{:else}
					<span class="big">{c.perWeek}</span>
					<span class="muted small">
						plays a week on average (last 4 weeks){#if !c.plan} · set a schedule above to track how often you hit it{/if}
					</span>
				{/if}
			</div>
			{#if c.streak > 0}<p class="streak small">🔥 {streakText}</p>{/if}

			<div class="stats">
				<div><strong>{c.last7}</strong><span class="muted small">last 7 days</span></div>
				<div><strong>{c.last30}</strong><span class="muted small">last 30 days</span></div>
				<div><strong>{lastText}</strong><span class="muted small">last played</span></div>
			</div>

			<div class="grid" role="img" aria-label="Plays per day, last five weeks">
				{#each ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as d, i (i)}<span class="grid-head muted">{d}</span>{/each}
				{#each grid as row, w (w)}
					{#each row as day (day.key)}
						<span
							class="cell"
							class:played={day.plays > 0}
							class:met={day.plays >= day.target}
							class:missed={day.scheduled && day.plays < day.target && day.key < today}
							class:planned={day.scheduled && day.key >= today && day.plays < day.target}
							class:future={day.key > today}
							class:today={day.key === today}
							title={`${dayLabel(day.key)}: ${day.plays} play${day.plays === 1 ? '' : 's'}${day.scheduled ? ' (scheduled)' : ''}`}
						>{day.plays > 1 ? day.plays : ''}</span>
					{/each}
				{/each}
			</div>
			<div class="legend muted small">
				<span><i class="cell played met"></i> Played</span>
				{#if routine.schedule}<span><i class="cell missed"></i> Missed</span><span><i class="cell planned"></i> Coming up</span>{/if}
			</div>

			<div class="bars" role="img" aria-label="Plays per week, last eight weeks">
				{#each c.weeks as wk, i (wk.from)}
					<div class="bar-col">
						<div class="bar-track">
							{#if wk.target}<span class="bar-goal" style="bottom: {(wk.target / barMax) * 100}%"></span>{/if}
							<span class="bar" class:met={wk.target !== null && wk.plays >= wk.target} style="height: {(wk.plays / barMax) * 100}%"></span>
						</div>
						<span class="bar-num small">{wk.plays}</span>
						<span class="bar-label muted">{i === c.weeks.length - 1 ? 'Now' : shortDate(wk.from)}</span>
					</div>
				{/each}
			</div>
			<p class="muted small" style="margin: 0.2rem 0 0">Plays a week{c.plan ? ' · line = planned' : ''}</p>

			<details class="history">
				<summary>History ({log.length})</summary>
				<ul>
					{#each log.slice(0, shown) as s (s.at)}
						<li>
							<span class="h-date">{dayLabel(s.date)} <span class="muted">{timeOf(s.at)}</span></span>
							<span class="h-meta muted small">
								{formatSeconds(s.seconds)}
								{#if s.partial} · ended early{/if}
								{#if s.gentle} · gentle{/if}
								{#if s.feel} · {feelText[s.feel]}{/if}
							</span>
						</li>
					{/each}
				</ul>
				{#if log.length > shown}
					<button class="btn small" type="button" onclick={() => (shown += 30)}>Show more ({log.length - shown} left)</button>
				{/if}
				{#if c.total > log.filter((s) => !s.partial).length}
					<p class="muted small">Some older plays were recorded before the detailed log and only count toward the totals.</p>
				{/if}
			</details>
		{/if}
	</div>
</details>

<style>
	.consistency {
		margin-bottom: 0.6rem;
		padding: 0 0.9rem;
	}
	.consistency summary {
		cursor: pointer;
		min-height: 48px;
		padding: 0.7rem 0;
		font-weight: 650;
	}
	.consistency-body {
		padding: 0.4rem 0 0.9rem;
		border-top: 1px solid var(--border);
		display: flex;
		flex-direction: column;
		gap: 0.7rem;
	}
	.headline {
		display: flex;
		align-items: baseline;
		gap: 0.5rem;
		flex-wrap: wrap;
	}
	.big {
		font-size: 2rem;
		font-weight: 800;
		line-height: 1;
	}
	.big.good {
		color: var(--ok);
	}
	.streak {
		margin: -0.3rem 0 0;
		font-weight: 700;
	}
	.stats {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.5rem;
	}
	.stats div {
		display: flex;
		flex-direction: column;
		background: var(--surface-2);
		border-radius: 10px;
		padding: 0.45rem 0.6rem;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		gap: 0.25rem;
		max-width: 15rem;
	}
	.grid-head {
		font-size: 0.7rem;
		text-align: center;
	}
	.cell {
		aspect-ratio: 1;
		border-radius: 6px;
		background: var(--surface-2);
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 0.68rem;
		font-weight: 800;
		color: #fff;
		box-sizing: border-box;
	}
	.cell.played {
		background: color-mix(in srgb, var(--ok) 55%, transparent);
	}
	.cell.played.met {
		background: var(--ok);
	}
	.cell.missed {
		box-shadow: inset 0 0 0 2px var(--muted);
	}
	.cell.planned {
		border: 1px dashed var(--muted);
		background: transparent;
	}
	.cell.future:not(.planned) {
		opacity: 0.35;
	}
	.cell.today {
		outline: 2px solid var(--text);
		outline-offset: 1px;
	}
	.legend {
		display: flex;
		gap: 0.9rem;
		flex-wrap: wrap;
	}
	.legend span {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
	}
	.legend .cell {
		width: 0.8rem;
		height: 0.8rem;
		border-radius: 3px;
	}
	.bars {
		display: grid;
		grid-template-columns: repeat(8, 1fr);
		gap: 0.35rem;
		margin-top: 0.3rem;
	}
	.bar-col {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.15rem;
	}
	.bar-track {
		position: relative;
		width: 100%;
		height: 4.5rem;
		display: flex;
		align-items: flex-end;
		justify-content: center;
	}
	.bar {
		width: 70%;
		min-height: 2px;
		border-radius: 4px 4px 0 0;
		background: var(--muted);
	}
	.bar.met {
		background: var(--ok);
	}
	.bar-goal {
		position: absolute;
		left: 0;
		right: 0;
		border-top: 2px dashed var(--accent);
	}
	.bar-num {
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	.bar-label {
		font-size: 0.62rem;
		white-space: nowrap;
	}
	.history summary {
		cursor: pointer;
		font-weight: 700;
	}
	.history ul {
		list-style: none;
		margin: 0.5rem 0;
		padding: 0;
	}
	.history li {
		display: flex;
		flex-direction: column;
		padding: 0.4rem 0;
		border-bottom: 1px solid var(--border);
	}
	.history li:last-child {
		border-bottom: 0;
	}
</style>
