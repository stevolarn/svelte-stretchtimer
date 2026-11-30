<script lang="ts">
	import { goto } from '$app/navigation';
	import { answerNudge, busyFor, doneForToday, nudge, snoozeNudge, takeNudge } from '$lib/breakNudge.svelte';
	import { microBreak, shuffleMicroBreak, MICRO_BREAK_ID } from '$lib/stores.svelte';

	let laterOpen = $state(false);

	const moves = $derived(microBreak.routine?.stretches.map((s) => s.name) ?? []);

	function start(): void {
		takeNudge();
		goto(`/player/${MICRO_BREAK_ID}`);
	}

	function later(fn: () => void): void {
		laterOpen = false;
		fn();
	}
</script>

{#if nudge.due}
	<div class="nudge-region">
		<div class="card nudge" role="alertdialog" aria-labelledby="nudge-title" aria-describedby="nudge-text">
			<div class="nudge-copy">
				<strong id="nudge-title">Time for a micro-break</strong>
				<span id="nudge-text" class="muted small">
					{#if moves.length}
						{moves.join(' · ')}
					{:else}
						Two minutes to move your neck, shoulders and wrists.
					{/if}
				</span>
			</div>
			{#if laterOpen}
				<div class="nudge-later" role="group" aria-label="Put the break off">
					<button class="btn small" onclick={() => later(() => snoozeNudge(5))}>5 min</button>
					<button class="btn small" onclick={() => later(() => snoozeNudge(10))}>10 min</button>
					<button class="btn small" onclick={() => later(() => snoozeNudge(20))}>20 min</button>
					<button class="btn small" onclick={() => later(() => busyFor(60))}>Busy 1 h</button>
					<button class="btn small" onclick={() => later(doneForToday)}>Done for today</button>
					<button class="btn ghost small" onclick={() => (laterOpen = false)}>Back</button>
				</div>
			{:else}
				<div class="nudge-actions">
					<button class="btn primary small" onclick={start}>Start</button>
					<button class="btn small" onclick={() => shuffleMicroBreak()} aria-label="Shuffle the moves" title="Different moves">Shuffle</button>
					<button class="btn small" onclick={() => (laterOpen = true)} aria-expanded="false">Later ▾</button>
					<button class="btn ghost small" onclick={answerNudge}>Skip</button>
				</div>
			{/if}
		</div>
	</div>
{:else if nudge.soon}
	<div class="nudge-region">
		<div class="soon" role="status">
			<span>Micro-break in 1 min</span>
			<button class="btn ghost small" onclick={() => snoozeNudge(10)}>Later</button>
		</div>
	</div>
{/if}

<style>
	.nudge-region {
		position: fixed;
		left: 0;
		right: 0;
		bottom: calc(4.6rem + env(safe-area-inset-bottom));
		z-index: 70;
		display: flex;
		justify-content: center;
		padding: 0 0.75rem;
		pointer-events: none;
	}
	.nudge-region > * {
		pointer-events: auto;
	}
	@media (min-width: 601px) {
		.nudge-region {
			bottom: calc(1.5rem + env(safe-area-inset-bottom));
		}
	}
	.nudge {
		width: 100%;
		max-width: 30rem;
		display: grid;
		gap: 0.6rem;
		border-left: 4px solid var(--accent);
		box-shadow: 0 8px 28px rgb(0 0 0 / 0.18);
	}
	.nudge-copy {
		display: grid;
		gap: 0.15rem;
	}
	.nudge-actions {
		display: flex;
		gap: 0.45rem;
	}
	.nudge-actions .primary {
		flex: 1;
	}
	.nudge-later {
		display: flex;
		flex-wrap: wrap;
		gap: 0.45rem;
	}
	.soon {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.3rem 0.4rem 0.3rem 0.9rem;
		border-radius: 999px;
		background: var(--surface);
		border: 1px solid var(--border);
		box-shadow: 0 4px 16px rgb(0 0 0 / 0.12);
		font-size: 0.85rem;
	}
</style>
