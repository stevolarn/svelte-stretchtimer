<script lang="ts">
	export interface SegmentedOption {
		value: string;
		label: string;
	}

	let {
		value = $bindable(''),
		options,
		label,
		onchange
	}: {
		value?: string;
		options: SegmentedOption[];
		label?: string;
		onchange?: (value: string) => void;
	} = $props();
</script>

<div class="segmented" role="radiogroup" aria-label={label}>
	{#each options as opt (opt.value)}
		<button
			type="button"
			role="radio"
			aria-checked={value === opt.value}
			class:active={value === opt.value}
			onclick={() => {
				value = opt.value;
				onchange?.(opt.value);
			}}
		>
			{opt.label}
		</button>
	{/each}
</div>

<style>
	.segmented {
		display: inline-flex;
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: 10px;
		padding: 0.2rem;
		gap: 0.2rem;
	}
	.segmented button {
		/* when a layout stretches the control to full width, the options share it instead of leaving a gap */
		flex: 1 0 auto;
		border: none;
		background: transparent;
		color: var(--muted);
		padding: 0.4rem 0.9rem;
		border-radius: 8px;
		font-weight: 600;
		cursor: pointer;
		transition: background-color 0.15s, color 0.15s, box-shadow 0.15s;
	}
	.segmented button:not(.active):hover {
		color: var(--text);
	}
	.segmented button.active {
		background: var(--surface);
		color: var(--text);
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.18);
	}
</style>
