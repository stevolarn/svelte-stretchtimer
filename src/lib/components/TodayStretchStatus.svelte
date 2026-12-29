<script lang="ts">
	let { complete, showToday = true }: { complete: boolean; showToday?: boolean } = $props();
</script>

<p class="today-status" class:complete role="status">
	<span aria-hidden="true">{complete ? '✓' : '○'}</span>
	{showToday ? 'Today · ' : ''}{complete ? 'Stretch complete' : 'No stretch logged yet'}
</p>

<style>
	.today-status {
		--status-color: var(--pending);
		display: inline-block;
		margin: 0;
		padding: 0.3rem 0.75rem;
		border-radius: 999px;
		background: color-mix(in srgb, var(--status-color) 12%, transparent);
		color: var(--status-color);
		font-weight: 700;
	}
	.today-status.complete {
		--status-color: var(--accent);
	}
</style>
