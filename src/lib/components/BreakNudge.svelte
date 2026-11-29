<script lang="ts">
	import { goto } from '$app/navigation';
	import { answerNudge, snoozeNudge } from '$lib/breakNudge.svelte';
	import { shuffleMicroBreak, MICRO_BREAK_ID } from '$lib/stores.svelte';

	function start(): void {
		answerNudge();
		shuffleMicroBreak();
		goto(`/player/${MICRO_BREAK_ID}`);
	}
</script>

<div class="nudge-region">
	<div class="card nudge" role="alertdialog" aria-labelledby="nudge-title" aria-describedby="nudge-text">
		<div class="nudge-copy">
			<strong id="nudge-title">Time for a micro-break</strong>
			<span id="nudge-text" class="muted small">Two minutes to move your neck, shoulders and wrists.</span>
		</div>
		<div class="nudge-actions">
			<button class="btn primary small" onclick={start}>Start</button>
			<button class="btn small" onclick={() => snoozeNudge(10)}>10 min</button>
			<button class="btn ghost small" onclick={answerNudge}>Skip</button>
		</div>
	</div>
</div>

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
</style>
