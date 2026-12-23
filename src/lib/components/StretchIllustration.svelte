<script lang="ts">
	import { onMount } from 'svelte';
	import { illustrationExercise, resolveIconKey } from '$lib/stockStretches';
	import { renderPose, type Layer } from '$lib/illustrations/figure';
	import { poses } from '$lib/illustrations/poses';
	import { detailFor, renderDetail } from '$lib/illustrations/details';
	import { bodyDetails } from '$lib/illustrations/bodyDetails';
	import { scapularDetails } from '$lib/illustrations/scapularDetails';
	import { animationPlan, mirrorForSide, type IllustrationTempo } from '$lib/illustrations/animation';
	import type { Segment, Side } from '$lib/types';

	let {
		iconKey,
		name,
		size = 64,
		rounded = 12,
		animated = true,
		side,
		tempo,
		segment,
		elapsed = 0
	}: {
		iconKey?: string;
		name?: string;
		size?: number | string;
		rounded?: number | string;
		animated?: boolean;
		side?: Side | null;
		tempo?: IllustrationTempo;
		segment?: Segment;
		elapsed?: number;
	} = $props();

	// SVG ids are document-global, so prefix them per instance; otherwise every
	// illustration on the page resolves to the first one's (possibly hidden) defs.
	const uid = $props.id();
	/** Corner radius in viewBox units (100 wide); string sizes rely on the CSS clip instead. */
	const rx = $derived(typeof rounded === 'number' && typeof size === 'number' ? (rounded * 100) / size : 0);
	const ref = (v: string | undefined) => v?.replace('url(#', `url(#${uid}-`);

	let reducedMotion = $state(typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
	let visible = $state(true);
	let svgEl: SVGSVGElement | undefined = $state();
	onMount(() => {
		const query = window.matchMedia('(prefers-reduced-motion: reduce)');
		reducedMotion = query.matches;
		const update = () => (reducedMotion = query.matches);
		query.addEventListener('change', update);
		// Long lists hold many animated figures; only run the ones on screen.
		const io =
			svgEl && 'IntersectionObserver' in window
				? new IntersectionObserver(([entry]) => {
						visible = entry.isIntersecting;
					})
				: undefined;
		if (svgEl) io?.observe(svgEl);
		return () => {
			query.removeEventListener('change', update);
			io?.disconnect();
		};
	});

	const key = $derived(resolveIconKey(iconKey, name));
	/** Stretches with no matching drawing show the app's logo mark instead of a pose. */
	const detail = $derived(bodyDetails[key] ?? scapularDetails[key] ?? detailFor(key, name));
	const isLogo = $derived((!detail && !poses[key]) || key === 'stretch');
	const figure = $derived(poses[key] ?? poses.stretch);
	const def = $derived(detail ?? figure);
	const pose = $derived(detail ? renderDetail(detail) : renderPose(figure));
	const stock = $derived(illustrationExercise(name, key));
	const plan = $derived(animationPlan(def, pose, stock, segment?.reps ? segment : tempo, segment?.seconds));
	const clocked = $derived(segment?.kind === 'stretch');
	const moving = $derived(!reducedMotion && (animated || clocked) && plan.order.length > 1);
	const transform = $derived(mirrorForSide(def, segment?.side ?? side)
		? `translate(100 0) scale(-1 1) ${pose.transform}`
		: pose.transform);

	// The player's elapsed clock includes pauses, segment jumps, and testing
	// speed. Drive SMIL directly so the two phase indicators stay in sync.
	$effect(() => {
		if (!svgEl) return;
		if (clocked || !visible) svgEl.pauseAnimations();
		else svgEl.unpauseAnimations();
		if (clocked && moving) svgEl.setCurrentTime(elapsed);
	});

	// Restart an independent preview whenever its exercise or animation changes.
	$effect(() => {
		void key;
		void plan;
		void moving;
		if (svgEl && !clocked) svgEl.setCurrentTime(0);
	});

	const keySplines = $derived(plan.order.slice(1).map(() => '0.45 0 0.55 1').join(';'));

	/** Animated values for a per-frame attribute, or null when it never changes. */
	function series<T>(values: T[]): string | null {
		if (!moving || values.length < 2 || values.every((v) => v === values[0])) return null;
		return plan.order.map((i) => values[i]).join(';');
	}

	function at<T>(values: T[]): T {
		return values[Math.min(moving ? plan.order[0] : plan.still, values.length - 1)];
	}

	function pathValues(layer: Extract<Layer, { tag: 'path' }>) {
		return series(layer.d);
	}

	/** Body outline layers, referenced by the clip path that keeps muscle highlights on the figure. */
	const silhouettes = $derived(pose.layers.flatMap((l, i) => (l.tag === 'path' && l.silhouette ? [i] : [])));
</script>

<svg
	bind:this={svgEl}
	class="stretch-illustration"
	class:animated={moving && animated && plan.repeat}
	viewBox="0 0 100 80"
	style="width: {typeof size === 'number' ? `${size}px` : size}; height: auto; aspect-ratio: 5/4; border-radius: {typeof rounded === 'number' ? `${rounded}px` : rounded}; overflow: hidden;"
	aria-hidden="true"
>
	<defs>
		<linearGradient id="{uid}-ill-bg" x1="0" y1="0" x2="1" y2="1">
			<stop offset="0%" stop-color="var(--ill-bg-a)" />
			<stop offset="100%" stop-color="var(--ill-bg-b)" />
		</linearGradient>
		<radialGradient id="{uid}-ill-glow">
			<stop offset="0%" stop-color="var(--ill-target)" stop-opacity="0.85" />
			<stop offset="60%" stop-color="var(--ill-target)" stop-opacity="0.42" />
			<stop offset="100%" stop-color="var(--ill-target)" stop-opacity="0" />
		</radialGradient>
		<clipPath id="{uid}-body">
			{#each silhouettes as i (i)}<use href="#{uid}-s{i}" />{/each}
		</clipPath>
		<marker id="{uid}-motion-arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse" overflow="visible">
			<path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="var(--ill-accent)" stroke="var(--ill-arrow-outline)" stroke-width="1.2" stroke-linejoin="round" paint-order="stroke fill" />
		</marker>
		<marker id="{uid}-motion-gold-arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse" overflow="visible">
			<path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="var(--ill-gold)" stroke="var(--ill-arrow-outline)" stroke-width="1.2" stroke-linejoin="round" paint-order="stroke fill" />
		</marker>
	</defs>

	<rect width="100" height="80" {rx} fill="url(#{uid}-ill-bg)" />

	{#if isLogo}
		<!-- App logo mark (stopwatch with a reaching figure), drawn in the icon's 512-unit space. -->
		<g transform="translate(50 40.5) scale(0.125) translate(-256 -250)" fill="none" stroke="var(--accent)" stroke-linecap="round" stroke-linejoin="round">
			<rect x="226" y="56" width="60" height="34" rx="14" fill="var(--accent)" stroke="none" />
			<circle cx="256" cy="276" r="164" stroke-width="28" stroke-opacity="0.25" />
			<path d="M256 112 A164 164 0 1 1 92 276" stroke-width="28" />
			<g stroke="var(--ill-body)" stroke-width="30">
				<path d="M228 392 L 266 326 L 304 392" />
				<path d="M266 326 C 268 276, 258 236, 236 204 C 226 188, 216 176, 206 166" />
			</g>
			<circle cx="276" cy="214" r="26" fill="var(--ill-skin)" stroke="none" />
		</g>
	{:else}
		<g transform={transform}>
			{#each pose.layers as layer, i (i)}
				{#if layer.tag === 'rect'}
					<rect x={layer.x} y={layer.y} width={layer.w} height={layer.h} rx={layer.rx} fill={layer.fill} opacity={layer.opacity} />
				{:else if layer.tag === 'circle'}
					{@const cx = series(layer.cx)}
					{@const cy = series(layer.cy)}
					<g clip-path={layer.clip ? `url(#${uid}-body)` : undefined}>
						<circle class={layer.cls} cx={at(layer.cx)} cy={at(layer.cy)} r={layer.r} fill={ref(layer.fill)} opacity={layer.opacity}>
							{#if cx}<animate attributeName="cx" values={cx} dur="{plan.duration}s" repeatCount={plan.repeat ? 'indefinite' : 1} fill="freeze" calcMode="spline" keyTimes={plan.keyTimes} {keySplines} />{/if}
							{#if cy}<animate attributeName="cy" values={cy} dur="{plan.duration}s" repeatCount={plan.repeat ? 'indefinite' : 1} fill="freeze" calcMode="spline" keyTimes={plan.keyTimes} {keySplines} />{/if}
						</circle>
					</g>
				{:else}
					{@const d = pathValues(layer)}
					{#if layer.marker}
						<path d={at(layer.d)} class={layer.cls} fill="none" stroke="var(--ill-arrow-outline)" stroke-width={(layer.width ?? 1) + 1.2} stroke-linecap="round" stroke-linejoin="round" stroke-dasharray={layer.dash} />
					{/if}
					<path
						id={layer.silhouette ? `${uid}-s${i}` : undefined}
						class={layer.cls}
						d={at(layer.d)}
						fill={ref(layer.fill) ?? 'none'}
						stroke={layer.stroke}
						stroke-width={layer.width}
						stroke-linecap="round"
						stroke-linejoin="round"
						stroke-dasharray={layer.dash}
						opacity={layer.opacity}
						marker-end={ref(layer.marker)}
					>
						{#if d}<animate attributeName="d" values={d} dur="{plan.duration}s" repeatCount={plan.repeat ? 'indefinite' : 1} fill="freeze" calcMode="spline" keyTimes={plan.keyTimes} {keySplines} />{/if}
					</path>
				{/if}
			{/each}
		</g>
	{/if}
</svg>

<style>
	.stretch-illustration {
		display: inline-block;
		vertical-align: middle;
		flex-shrink: 0;
		--ill-bg-a: #eef5fd;
		--ill-bg-b: #cfe3f8;
		--ill-shirt: #2f6fe0;
		--ill-shirt-far: #1d4fae;
		--ill-body: #2b3a55;
		--ill-body-far: #18233a;
		--ill-skin: #f4bf98;
		--ill-hair: #3b2a20;
		--ill-shoe: #0f172a;
		--ill-accent: #174db2;
		--ill-arrow-outline: #f7faff;
		--ill-mat: #8db8ea;
		--ill-wall: rgba(48, 65, 93, 0.16);
		--ill-band: #e2487a;
		--ill-weight: #475569;
		--ill-gold: #a45108;
		--ill-shadow: rgba(15, 23, 42, 0.12);
		--ill-skin-far: #dda27f;
		--ill-line: #1b2740;
		--ill-sole: #f1f5f9;
		--ill-prop: #9fb3cc;
		--ill-mat-edge: #6f9bd3;
		--ill-target: #ff5b3a;
	}
	:global(html.dark) .stretch-illustration {
		--ill-bg-a: #1e293b;
		--ill-bg-b: #334155;
		--ill-shirt: #60a5fa;
		--ill-shirt-far: #3b7bd6;
		--ill-body: #e2e8f0;
		--ill-body-far: #a3b1c6;
		--ill-skin: #fed7aa;
		--ill-hair: #9a6b4b;
		--ill-shoe: #0b1220;
		--ill-accent: #93c5fd;
		--ill-arrow-outline: #172033;
		--ill-mat: #4a6a95;
		--ill-wall: rgba(226, 232, 240, 0.12);
		--ill-band: #fb7aa4;
		--ill-weight: #cbd5e1;
		--ill-gold: #fde047;
		--ill-shadow: rgba(0, 0, 0, 0.28);
		--ill-skin-far: #e6b58c;
		--ill-line: #0b1220;
		--ill-sole: #e2e8f0;
		--ill-prop: #64748b;
		--ill-mat-edge: #3a5880;
		--ill-target: #ff7a59;
	}

	.animated .anim-dash-flow {
		animation: dashFlow 2s linear infinite;
	}
	@keyframes dashFlow {
		to {
			stroke-dashoffset: -20;
		}
	}

	.animated .glow-pulse {
		animation: glowPulse 2.4s ease-in-out infinite alternate;
	}
	@keyframes glowPulse {
		from {
			opacity: 0.45;
		}
		to {
			opacity: 1;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.stretch-illustration * {
			animation: none !important;
		}
	}
</style>
