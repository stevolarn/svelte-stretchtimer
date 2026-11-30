<script lang="ts">
	import { rehab, rehabRoutine, rebuildRehabRoutine, setAreaStage, snoozeArea, keepGoingArea, updateSettings, settings, painLog, morningChecks, sessions, functionChecks } from '$lib/stores.svelte';
	import { areaLabel, planReadiness, stageName } from '$lib/rehab';
	import { showToast } from '$lib/toast.svelte';
	import type { RehabStage } from '$lib/types';

	const routine = $derived(rehabRoutine());
	const readiness = $derived(
		rehab.plan
			? planReadiness({ plan: rehab.plan, routine, painLog, morningChecks, sessions, functionChecks, flare: !!settings.flare })
			: []
	);
	const recoveryGoal = $derived(!settings.goal || settings.goal === 'recovery');
	const showNudge = $derived(!rehab.plan && recoveryGoal && !!settings.onboarded && !settings.rehabNudgeDismissed);

	function moveUp(area: Parameters<typeof areaLabel>[0], stage: number): void {
		const to = Math.min(4, stage + 1) as RehabStage;
		setAreaStage(area, to, 'All criteria met');
		showToast(`${areaLabel(area)} → ${stageName(to)}: new moves added`);
	}

	function stepBack(area: Parameters<typeof areaLabel>[0], stage: number, reason: string): void {
		const to = Math.max(1, stage - 1) as RehabStage;
		setAreaStage(area, to, reason);
		showToast(`${areaLabel(area)} → ${stageName(to)}: moves eased`);
	}

	function rebuild(): void {
		rebuildRehabRoutine();
		showToast('Routine rebuilt');
	}
</script>

{#if rehab.plan}
	<section class="card rehab-card" aria-labelledby="rehab-title">
		<div class="rh-head">
			<h2 id="rehab-title">Rehab plan</h2>
			<a class="small rh-link" href="/plan">{'Open plan ›'}</a>
		</div>
		{#if !routine}
			<p class="small">The plan’s routine was deleted.</p>
			<button class="btn small" type="button" onclick={rebuild}>Rebuild routine</button>
		{/if}
		{#each rehab.plan.areas as a (a.area)}
			{@const r = readiness.find((x) => x.area === a.area)}
			<div class="rh-area">
				<div class="rh-row">
					<span class="rh-name">{areaLabel(a.area)}</span>
					<span class="rh-pill">{`${a.stage} · ${stageName(a.stage)}`}</span>
					<span class="muted small rh-day">{`day ${(r?.daysInStage ?? 0) + 1}`}</span>
				</div>
				{#if r?.verdict === 'up' && a.stage < 4}
					<p class="small rh-msg">{`Ready for ${stageName(a.stage + 1)}`}</p>
					<div class="rh-actions">
						<button class="btn small primary" type="button" onclick={() => moveUp(a.area, a.stage)}>Move up</button>
						<button class="btn small ghost" type="button" onclick={() => snoozeArea(a.area)}>Not yet</button>
					</div>
				{:else if r?.verdict === 'back' && a.stage > 1}
					<p class="small rh-msg">{r.backReason ?? 'Pain has been up.'}</p>
					<div class="rh-actions">
						<button class="btn small" type="button" onclick={() => stepBack(a.area, a.stage, r.backReason ?? 'Pain rose')}>{`Step back to ${stageName(a.stage - 1)}`}</button>
						<button class="btn small ghost" type="button" onclick={() => keepGoingArea(a.area)}>Keep going</button>
					</div>
				{/if}
			</div>
		{/each}
		{#if routine}
			<a class="btn primary small rh-play" href={`/player/${routine.id}`}>Play</a>
		{/if}
	</section>
{:else if showNudge}
	<section class="card rehab-card nudge" aria-labelledby="rehab-nudge-title">
		<div class="rh-head">
			<h2 id="rehab-nudge-title">Follow a rehab plan</h2>
			<button class="btn ghost small" type="button" aria-label="Dismiss" onclick={() => updateSettings({ rehabNudgeDismissed: true })}>✕</button>
		</div>
		<p class="small">Staged moves for each sore area, moving up when pain allows.</p>
		<a class="btn small" href="/plan">Set up</a>
	</section>
{/if}

<style>
	.rehab-card { display: flex; flex-direction: column; gap: 0.5rem; min-width: 0; }
	.rehab-card h2 { margin: 0; }
	.rehab-card p { margin: 0; }
	.rh-head { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
	.rh-link { color: var(--accent); text-decoration: none; }
	.rh-area { display: flex; flex-direction: column; gap: 0.3rem; padding-top: 0.4rem; border-top: 1px solid var(--border); }
	.rh-row { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
	.rh-name { font-weight: 600; }
	.rh-pill {
		font-size: 0.78rem; padding: 0.1rem 0.55rem; border-radius: 999px;
		background: color-mix(in srgb, var(--accent) 15%, var(--surface-2)); color: var(--accent);
	}
	.rh-day { margin-left: auto; }
	.rh-actions { display: flex; flex-wrap: wrap; gap: 0.4rem; }
	.rh-play { align-self: flex-start; text-decoration: none; }
	.nudge .btn { align-self: flex-start; text-decoration: none; }
</style>
