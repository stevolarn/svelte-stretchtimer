<script lang="ts">
	let {
		value = $bindable(30),
		min = 5,
		max = 3600,
		step = 5,
		suffix = 's',
		label,
		format,
		onchange
	}: {
		value?: number;
		min?: number;
		max?: number;
		step?: number;
		suffix?: string;
		/** Accessible name, e.g. "Break length". */
		label?: string;
		/** Custom display for the value; defaults to `${value}${suffix}`. */
		format?: (value: number) => string;
		onchange?: () => void;
	} = $props();

	// Count in whole steps so fractional steps (0.1) don't drift with float remainders.
	const clean = (x: number) => Math.round(x * 1e6) / 1e6;
	function dec(): void {
		const n = clean(value / step);
		const next = clean((Number.isInteger(n) ? n - 1 : Math.floor(n)) * step);
		value = Math.max(min, next);
		onchange?.();
	}
	function inc(): void {
		const n = clean(value / step);
		const next = clean((Number.isInteger(n) ? n + 1 : Math.ceil(n)) * step);
		value = Math.min(max, next);
		onchange?.();
	}
</script>

<div class="stepper" role="group" aria-label={label}>
	<button type="button" onclick={dec} disabled={value <= min} aria-label={label ? `Decrease ${label.toLowerCase()}` : 'Decrease'}>−</button>
	<span class="value" aria-live="polite">{format ? format(value) : `${value}${suffix}`}</span>
	<button type="button" onclick={inc} disabled={value >= max} aria-label={label ? `Increase ${label.toLowerCase()}` : 'Increase'}>+</button>
</div>

<style>
	.stepper {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 0.25rem 0.4rem;
	}
	.stepper button {
		width: 2.4rem;
		height: 2.4rem;
		border-radius: 9px;
		border: none;
		background: var(--surface-2);
		color: var(--text);
		font-size: 1.2rem;
		font-weight: 700;
		cursor: pointer;
		line-height: 1;
		display: grid;
		place-items: center;
		touch-action: manipulation;
		transition: background 0.12s, transform 0.06s;
	}
	.stepper button:hover:not(:disabled) {
		background: var(--accent);
		color: var(--on-accent);
	}
	.stepper button:active:not(:disabled) {
		transform: scale(0.95);
	}
	.stepper button:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}
	.stepper .value {
		min-width: 3.4rem;
		text-align: center;
		font-variant-numeric: tabular-nums;
		font-weight: 700;
		font-size: 1.05rem;
	}
</style>
