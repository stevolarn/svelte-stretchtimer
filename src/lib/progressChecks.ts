import type { ProgressCheck } from './types.ts';

type Suggestion = { name: string; unit: string; better: 'higher' | 'lower'; how: string };

export const SUGGESTED_CHECKS: Record<'recovery' | 'prevention' | 'flexibility' | 'strength', Suggestion[]> = {
	recovery: [
		{ name: 'Everyday task comfort', unit: '/10', better: 'higher', how: 'Pick one task you find hard, do it at the same time of day, and rate how comfortable it felt.' },
		{ name: 'Grip comfort', unit: '/10', better: 'higher', how: 'Squeeze the same object for 5 seconds and rate how comfortable it felt (10 = no discomfort).' },
		{ name: 'Morning stiffness', unit: '/10', better: 'lower', how: 'Rate it within ten minutes of getting up, before any stretching.' }
	],
	prevention: [
		{ name: 'End-of-day neck/shoulder stiffness', unit: '/10', better: 'lower', how: 'Rate it at the same time each evening, before you stretch.' },
		{ name: 'Plank hold', unit: 's', better: 'higher', how: 'Hold a forearm plank with the same form and stop when your hips sag.' }
	],
	flexibility: [
		{ name: 'Sit and reach', unit: 'cm', better: 'higher', how: 'Sit with legs straight, reach slowly forward, and measure past your toes (negative if short) without bouncing.' },
		{ name: 'Back-scratch gap', unit: 'cm', better: 'lower', how: 'Reach one hand over and one behind your back and measure the gap between fingertips, same side each time.' },
		{ name: 'Knee-to-wall distance', unit: 'cm', better: 'higher', how: 'Toes to the wall, lunge your knee forward to touch it, and measure the furthest toe distance with heel down.' }
	],
	strength: [
		{ name: 'Push-ups in a row', unit: 'reps', better: 'higher', how: 'Do full push-ups with the same depth and stop at the first form break.' },
		{ name: 'Plank hold', unit: 's', better: 'higher', how: 'Hold a forearm plank with the same form and stop when your hips sag.' },
		{ name: 'Wall sit', unit: 's', better: 'higher', how: 'Back flat on a wall with thighs level, and time until you have to stand up.' }
	]
};

export function checkSummary(c: ProgressCheck): { first?: number; latest?: number; best?: number; change?: number; improved: boolean | null } {
	const vals = c.entries.map((e) => e.value);
	if (vals.length === 0) return { improved: null };
	const first = vals[0];
	const latest = vals[vals.length - 1];
	const best = c.better === 'lower' ? Math.min(...vals) : Math.max(...vals);
	if (vals.length < 2) return { first, latest, best, improved: null };
	const change = latest - first;
	const improved = change === 0 ? null : c.better === 'lower' ? change < 0 : change > 0;
	return { first, latest, best, change, improved };
}
