<script lang="ts">
	import {
		rehab, rehabRoutine, startRehab, rebuildRehabRoutine, setAreaStage, setAreaSide, addRehabArea, removeRehabArea,
		stepUpArea, easeArea, endRehab, painLog, morningChecks, sessions, functionChecks, settings
	} from '$lib/stores.svelte';
	import { STAGES, stageName, REHAB_AREAS, areaLabel, planReadiness } from '$lib/rehab';
	import { buildTimeline, timelineTotal, stretchDurationLabel } from '$lib/timeline';
	import { formatSeconds } from '$lib/time';
	import { showToast } from '$lib/toast.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import StretchIllustration from '$lib/components/StretchIllustration.svelte';
	import type { RehabArea, RehabAreaState, RehabStage } from '$lib/types';

	type Side = NonNullable<RehabAreaState['side']>;
	const SIDES: { id: Side; label: string }[] = [
		{ id: 'left', label: 'Left' },
		{ id: 'right', label: 'Right' },
		{ id: 'both', label: 'Both' }
	];

	const routine = $derived(rehabRoutine());
	const readiness = $derived(
		rehab.plan
			? planReadiness({ plan: rehab.plan, routine, painLog, morningChecks, sessions, functionChecks, flare: !!settings.flare })
			: []
	);
	const sessionSeconds = $derived(routine ? timelineTotal(buildTimeline(routine, settings)) : 0);
	const spare = $derived(REHAB_AREAS.filter((a) => !rehab.plan?.areas.some((s) => s.area === a.id)));

	// setup
	let chosen = $state<RehabArea[]>([]);
	let sides = $state<Partial<Record<RehabArea, Side>>>({});

	function toggleChosen(id: RehabArea): void {
		chosen = chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id];
	}
	function pickSetupSide(id: RehabArea, side: Side): void {
		const next = { ...sides };
		if (next[id] === side) delete next[id];
		else next[id] = side;
		sides = next;
	}
	function start(): void {
		if (!chosen.length) return;
		startRehab(chosen.map((area) => ({ area, side: sides[area] })));
		showToast('Plan started');
	}

	// plan
	let openHistory = $state<Partial<Record<RehabArea, boolean>>>({});
	let confirm = $state<{ title: string; lines: string[]; label: string; danger?: boolean; run: () => void } | null>(null);

	function toggleSide(a: RehabAreaState, side: Side): void {
		setAreaSide(a.area, a.side === side ? undefined : side);
	}

	function moveUp(a: RehabAreaState, verdict: string | undefined, unmet: string[]): void {
		const to = (a.stage + 1) as RehabStage;
		const go = (reason: string) => {
			setAreaStage(a.area, to, reason);
			showToast(`${areaLabel(a.area)} → ${stageName(to)}`);
		};
		if (verdict === 'up') return go('All criteria met');
		confirm = {
			title: `Move ${areaLabel(a.area)} up anyway?`,
			lines: unmet.length ? ['Not met yet:', ...unmet] : ['Not every check is met yet.'],
			label: `Move to ${stageName(to)}`,
			run: () => go('Moved up by you')
		};
	}

	function stepBack(a: RehabAreaState, reason?: string): void {
		const to = (a.stage - 1) as RehabStage;
		setAreaStage(a.area, to, reason ?? 'Stepped back by you');
		showToast(`${areaLabel(a.area)} → ${stageName(to)}`);
	}

	function dose(area: RehabArea, up: boolean): void {
		const res = up ? stepUpArea(area) : easeArea(area);
		const n = res?.changes.length ?? 0;
		showToast(n ? `${n} move${n === 1 ? '' : 's'} changed` : 'Nothing to change');
	}

	function askRemove(area: RehabArea): void {
		confirm = {
			title: `Remove ${areaLabel(area)}?`,
			lines: ['Its moves leave the routine.'],
			label: 'Remove area',
			danger: true,
			run: () => removeRehabArea(area)
		};
	}

	function askEnd(): void {
		confirm = {
			title: 'End the plan?',
			lines: ['The routine stays as an ordinary routine.'],
			label: 'End plan',
			danger: true,
			run: () => endRehab()
		};
	}

	function rebuild(): void {
		rebuildRehabRoutine();
		showToast('Routine rebuilt');
	}
</script>

<svelte:head><title>Rehab plan · Stretch & Recovery</title></svelte:head>

<div class="page">
	<a class="link back" href="/">{'‹ Home'}</a>
	<div class="head"><h1>Rehab plan</h1></div>

	{#if !rehab.plan}
		<section class="card col">
			<h2>Where does it hurt?</h2>
			<p class="muted small">Pick the areas to work on. Each moves through its own stages.</p>
			<div class="chips">
				{#each REHAB_AREAS as a (a.id)}
					<button type="button" class="chip" class:on={chosen.includes(a.id)} aria-pressed={chosen.includes(a.id)} onclick={() => toggleChosen(a.id)}>
						{a.label}
					</button>
				{/each}
			</div>
			{#each chosen as id (id)}
				{@const info = REHAB_AREAS.find((x) => x.id === id)}
				<div class="sub">
					<span class="name">{areaLabel(id)}</span>
					{#if info}<span class="muted small">{info.hint}</span>{/if}
					<div class="chips">
						{#each SIDES as s (s.id)}
							<button type="button" class="chip" class:on={sides[id] === s.id} aria-pressed={sides[id] === s.id} onclick={() => pickSetupSide(id, s.id)}>{s.label}</button>
						{/each}
					</div>
				</div>
			{/each}
		</section>

		<section class="card col">
			<h2>The four stages</h2>
			{#each STAGES as s (s.n)}
				<div class="stage-info">
					<span class="pill">{`${s.n} · ${s.name}`}</span>
					<p class="small">{s.aim}</p>
					<p class="muted small">{s.cadence}</p>
				</div>
			{/each}
		</section>

		<button class="btn primary" type="button" disabled={!chosen.length} onclick={start}>Start plan</button>
	{:else}
		{#if !routine}
			<section class="card col">
				<p class="small">The plan’s routine was deleted.</p>
				<button class="btn" type="button" onclick={rebuild}>Rebuild routine</button>
			</section>
		{:else}
			<section class="card col">
				<div class="row">
					<span>{`About ${formatSeconds(sessionSeconds)} per session`}</span>
					<a class="btn primary play" href={`/player/${routine.id}`}>{'▶ Play'}</a>
				</div>
				{#if rehab.plan.areas.length >= 5}
					<p class="muted small">That’s a long session; you could drop an area while others settle.</p>
				{/if}
			</section>
		{/if}

		{#each rehab.plan.areas as a (a.area)}
			{@const r = readiness.find((x) => x.area === a.area)}
			{@const info = STAGES[a.stage - 1]}
			{@const moves = routine?.stretches.filter((s) => s.rehabArea === a.area) ?? []}
			<section class="card col">
				<div class="row">
					<h2>{areaLabel(a.area)}</h2>
					<div class="chips">
						{#each SIDES as s (s.id)}
							<button type="button" class="chip small-chip" class:on={a.side === s.id} aria-pressed={a.side === s.id} onclick={() => toggleSide(a, s.id)}>{s.label}</button>
						{/each}
					</div>
				</div>

				<ol class="stepper" aria-label="Stage">
					{#each STAGES as s (s.n)}
						<li class="step" class:cur={s.n === a.stage} class:done={s.n < a.stage}>
							<span class="dot">{s.n < a.stage ? '✓' : s.n}</span>
							<span class="small">{s.name}</span>
						</li>
					{/each}
				</ol>

				<div>
					<p class="small"><strong>{stageName(a.stage)}</strong>{` · ${info.cadence}`}</p>
					<p class="muted small">{info.aim}</p>
					<p class="muted small">{`Day ${(r?.daysInStage ?? 0) + 1} in this stage`}</p>
				</div>

				{#if moves.length}
					<ul class="moves">
						{#each moves as m (m.id)}
							<li class="small">
								<StretchIllustration iconKey={m.iconKey} name={m.name} size={36} rounded={7} animated={false} />
								<span class="move-name">{m.name}</span><span class="muted">{stretchDurationLabel(m)}</span>
							</li>
						{/each}
					</ul>
				{/if}

				{#if r && r.met.length}
					<ul class="crit">
						{#each r.met as c (c.label)}
							<li class="small" class:muted={!c.ok}><span class="tick" class:ok={c.ok} aria-hidden="true">{c.ok ? '✓' : '○'}</span>{c.label}<span class="sr-only">{c.ok ? ' (met)' : ' (not yet)'}</span></li>
						{/each}
					</ul>
				{/if}

				{#if r?.verdict === 'up' && a.stage < 4}
					<p class="small verdict">{r.snoozed ? 'Ready — you said not yet' : `Ready for ${stageName(a.stage + 1)}`}</p>
				{:else if r?.verdict === 'back' && a.stage > 1}
					<p class="small verdict">{r.backReason ?? 'Pain has been up.'}</p>
				{/if}

				<div class="actions">
					{#if a.stage < 4}
						<button class="btn small" class:primary={r?.verdict === 'up'} type="button" onclick={() => moveUp(a, r?.verdict, (r?.met ?? []).filter((c) => !c.ok).map((c) => c.label))}>Move up</button>
					{/if}
					{#if a.stage > 1}
						<button class="btn small" type="button" onclick={() => stepBack(a, r?.backReason)}>Step back</button>
					{/if}
					<button class="btn small ghost" type="button" onclick={() => dose(a.area, true)}>Step up dose</button>
					<button class="btn small ghost" type="button" onclick={() => dose(a.area, false)}>Ease this area</button>
				</div>

				{#if a.history.length}
					<button class="linkbtn small" type="button" aria-expanded={!!openHistory[a.area]} onclick={() => (openHistory[a.area] = !openHistory[a.area])}>
						{openHistory[a.area] ? 'Hide history' : 'Stage history'}
					</button>
					{#if openHistory[a.area]}
						<ul class="crit">
							{#each [...a.history].reverse() as h, i (i)}
								<li class="small">{`${h.date} · ${stageName(h.from)} → ${stageName(h.to)}`}<span class="muted">{` · ${h.reason}`}</span></li>
							{/each}
						</ul>
					{/if}
				{/if}

				<button class="linkbtn small danger-text" type="button" onclick={() => askRemove(a.area)}>Remove area</button>
			</section>
		{/each}

		{#if spare.length}
			<section class="card col">
				<h2>Add area</h2>
				<div class="chips">
					{#each spare as a (a.id)}
						<button type="button" class="chip" onclick={() => addRehabArea(a.id)}>{`+ ${a.label}`}</button>
					{/each}
				</div>
			</section>
		{/if}

		<section class="card col">
			<h2>Why stages?</h2>
			<p class="small">You move on when the criteria are met, not when the calendar says so. Each area moves separately. Rising pain or a flare means stepping back a stage, which is normal.</p>
			<a class="link small" href="/learn">{'Read more in Learn ›'}</a>
		</section>

		<button class="btn danger" type="button" onclick={askEnd}>End plan</button>
	{/if}
</div>

{#if confirm}
	{@const c = confirm}
	<Modal title={c.title} onclose={() => (confirm = null)}>
		<div class="col">
			{#each c.lines as l (l)}
				<p class="small">{l}</p>
			{/each}
			<div class="actions">
				<button class="btn ghost" type="button" onclick={() => (confirm = null)}>Cancel</button>
				<button
					class="btn"
					class:danger={c.danger}
					class:primary={!c.danger}
					type="button"
					onclick={() => {
						// Take the action before closing: `c` follows `confirm` and is gone once it's null.
						const run = c.run;
						confirm = null;
						run();
					}}
				>{c.label}</button>
			</div>
		</div>
	</Modal>
{/if}

<style>
	.page { display: flex; flex-direction: column; gap: 0.75rem; min-width: 0; }
	.head h1 { margin: 0; font-size: 1.4rem; }
	.link { color: var(--accent); text-decoration: none; }
	.back { align-self: flex-start; }
	h2 { margin: 0; font-size: 1rem; }
	p { margin: 0; }
	.col { display: flex; flex-direction: column; gap: 0.5rem; min-width: 0; }
	.row { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; flex-wrap: wrap; }
	.chips { display: flex; flex-wrap: wrap; gap: 0.4rem; }
	.chip {
		border: 1px solid var(--border); background: var(--surface); color: var(--text);
		border-radius: 999px; padding: 0.25rem 0.7rem; font: inherit; font-size: 0.85rem; cursor: pointer;
	}
	.chip.on { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
	.small-chip { padding: 0.15rem 0.55rem; font-size: 0.78rem; }
	.sub { display: flex; flex-direction: column; gap: 0.3rem; padding-top: 0.5rem; border-top: 1px solid var(--border); }
	.name { font-weight: 600; }
	.stage-info { display: flex; flex-direction: column; gap: 0.15rem; }
	.pill {
		align-self: flex-start; font-size: 0.78rem; padding: 0.1rem 0.55rem; border-radius: 999px;
		background: color-mix(in srgb, var(--accent) 15%, var(--surface-2)); color: var(--accent);
	}
	.play { text-decoration: none; }
	.stepper { list-style: none; margin: 0; padding: 0; display: flex; gap: 0.25rem; }
	.step { position: relative; flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 0.15rem; color: var(--muted, inherit); opacity: 0.7; }
	.step span:last-child { overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
	.step.cur { opacity: 1; color: var(--accent); font-weight: 600; }
	.step.done { opacity: 1; }
	.dot {
		width: 1.6rem; height: 1.6rem; border-radius: 50%; display: grid; place-items: center; font-size: 0.8rem;
		border: 1px solid var(--border); background: var(--surface-2);
	}
	/* connector from the previous stage's dot to this one */
	.step + .step::before {
		content: ''; position: absolute; top: calc(0.8rem - 1px); height: 2px; border-radius: 1px;
		left: calc(-50% + 0.8rem + 0.1rem); right: calc(50% + 0.8rem + 0.35rem); background: var(--border);
	}
	.step.done + .step::before { background: var(--accent); }
	.dot { position: relative; }
	.step.cur .dot { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
	.step.done .dot { border-color: var(--accent); color: var(--accent); }
	.moves, .crit { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.2rem; }
	.moves { gap: 0.4rem; }
	.moves li { display: flex; align-items: center; gap: 0.6rem; min-width: 0; }
	.move-name { flex: 1; min-width: 0; overflow-wrap: anywhere; }
	.moves li span:last-child { flex: none; }
	.crit li { display: flex; gap: 0.4rem; }
	.tick { flex: none; width: 1em; text-align: center; }
	.tick.ok { color: var(--ok); font-weight: 700; }
	.verdict { font-weight: 600; }
	.actions { display: flex; flex-wrap: wrap; gap: 0.4rem; }
	.linkbtn { align-self: flex-start; background: none; border: 0; padding: 0.2rem 0; color: var(--accent); font: inherit; cursor: pointer; }
	.danger-text { color: var(--danger, #c0392b); }
</style>
