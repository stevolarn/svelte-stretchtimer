<script lang="ts">
	import { getPhotoData } from '$lib/storage';
	import StretchIllustration from '$lib/components/StretchIllustration.svelte';
	import type { IllustrationTempo } from '$lib/illustrations/animation';

	let {
		photoId = null,
		iconKey,
		name,
		size = 44,
		rounded = 8,
		animated = false,
		tempo
	}: {
		photoId?: string | null;
		iconKey?: string;
		name?: string;
		size?: number;
		rounded?: number;
		animated?: boolean;
		tempo?: IllustrationTempo;
	} = $props();

	let url = $state<string | null>(null);

	$effect(() => {
		let cancelled = false;
		url = null;
		if (photoId) {
			getPhotoData(photoId)
				.then((d) => {
					if (!cancelled && d) url = d;
				})
				.catch(() => {});
		}
		return () => {
			cancelled = true;
		};
	});
</script>

{#if url}
	<img
		class="thumb-sm"
		src={url}
		alt={name || 'Stretch photo'}
		style="width: {size}px; height: {Math.round(size * 0.8)}px; border-radius: {rounded}px; object-fit: cover;"
	/>
{:else}
	<StretchIllustration {iconKey} {name} {size} {rounded} {animated} {tempo} />
{/if}
