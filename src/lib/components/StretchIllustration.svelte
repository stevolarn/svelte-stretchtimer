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
	viewBox="0 0 100 80"
	style="width: {typeof size === 'number' ? `${size}px` : size}; height: auto; aspect-ratio: 5/4; border-radius: {typeof rounded === 'number' ? `${rounded}px` : rounded}; overflow: hidden;"
	aria-hidden="true"
>
	<defs>
		<radialGradient id="{uid}-ill-glow">
			<stop offset="0%" stop-color="var(--ill-target)" stop-opacity="0.72" />
			<stop offset="70%" stop-color="var(--ill-target)" stop-opacity="0.55" />
			<stop offset="100%" stop-color="var(--ill-target)" stop-opacity="0.18" />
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
						<path d={at(layer.d)} fill="none" stroke="var(--ill-arrow-outline)" stroke-width={(layer.width ?? 1) + 1.2} stroke-linecap="round" stroke-linejoin="round" stroke-dasharray={layer.dash}>
							{#if d}<animate attributeName="d" values={d} dur="{plan.duration}s" repeatCount={plan.repeat ? 'indefinite' : 1} fill="freeze" calcMode="spline" keyTimes={plan.keyTimes} {keySplines} />{/if}
						</path>
					{/if}
					<path
						id={layer.silhouette ? `${uid}-s${i}` : undefined}
						clip-path={layer.clip ? `url(#${uid}-body)` : undefined}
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
		background: linear-gradient(135deg, var(--ill-bg-a), var(--ill-bg-b));
		--ill-bg-a: #f5f8f8;
		--ill-bg-b: #e5edef;
		--ill-shirt: #648ca0;
		--ill-shirt-far: #4b7086;
		--ill-body: #48576a;
		--ill-body-far: #354659;
		--ill-skin: #e9b795;
		--ill-skin-far: #ce987a;
		--ill-hair: #49372d;
		--ill-shoe: #28343d;
		--ill-line: #344452;
		--ill-sole: #f2f4f2;
		--ill-accent: #205c82;
		--ill-gold: #a45108;
		--ill-arrow-outline: #fafcfc;
		--ill-mat: #9fbebf;
		--ill-mat-edge: #789b9d;
		--ill-wall: rgba(52, 74, 82, 0.14);
		--ill-prop: #899da3;
		--ill-band: #b64f70;
		--ill-weight: #596575;
		--ill-strap: #ad8963;
		--ill-bar: #488573;
		--ill-ball: #d99a39;
		--ill-shadow: rgba(35, 52, 58, 0.10);
		--ill-target: #e7794c;
	}
	:global(html.dark) .stretch-illustration {
		--ill-bg-a: #25323a;
		--ill-bg-b: #35464d;
		--ill-shirt: #8bb4bc;
		--ill-shirt-far: #68949f;
		--ill-body: #aab9ca;
		--ill-body-far: #899caf;
		--ill-skin: #f0c3a3;
		--ill-skin-far: #d6a587;
		--ill-hair: #a58066;
		--ill-shoe: #18232b;
		--ill-line: #19242c;
		--ill-sole: #e2e8e9;
		--ill-accent: #a3d8e9;
		--ill-gold: #ffd166;
		--ill-arrow-outline: #19242c;
		--ill-mat: #567b7d;
		--ill-mat-edge: #3c6064;
		--ill-wall: rgba(190, 214, 217, 0.13);
		--ill-prop: #748d94;
		--ill-band: #e68ca9;
		--ill-weight: #b9c7cf;
		--ill-strap: #d0ad82;
		--ill-bar: #8ac5ad;
		--ill-ball: #e8b65e;
		--ill-shadow: rgba(0, 0, 0, 0.24);
		--ill-target: #ff8d65;
	}
</style>
