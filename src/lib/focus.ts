/** Short sessions that target one body region, with moves picked to suit the goal. */
import type { AppGoal, StockStretch } from './types.ts';
import { stockStretches } from './stockStretches.ts';
import { stockMuscles } from './stockMuscles.ts';
import { equipmentOf, type Equipment } from './stockTags.ts';
import { BODY_REGIONS } from './activity.ts';

type MoveType = StockStretch['type'];

/** Move types per goal, best fit first; anything not listed is a last resort, `avoid` never. */
const PLAN: Record<AppGoal, { prefer: MoveType[]; avoid: MoveType[] }> = {
	recovery: { prefer: ['mobility', 'dynamic', 'static', 'isometrics'], avoid: ['calisthenics', 'eccentrics', 'cardio'] },
	prevention: { prefer: ['mobility', 'dynamic', 'static', 'isometrics'], avoid: ['cardio'] },
	flexibility: { prefer: ['static', 'yoga', 'dynamic', 'mobility'], avoid: ['cardio'] },
	strength: { prefer: ['isometrics', 'eccentrics', 'calisthenics'], avoid: ['cardio'] }
};

/** Kit everyone has; the rest only when one of your routines already uses it. */
export const BASIC_EQUIPMENT: Equipment[] = ['none', 'wall', 'chair'];

export const FOCUS_BLURB: Record<AppGoal, string> = {
	recovery: 'Gentle moves that keep the area moving without loading it.',
	prevention: 'Easy mobility to keep the area from stiffening up.',
	flexibility: 'Stretches and holds for this area.',
	strength: 'Loaded holds and slow reps for this area.'
};

/**
 * Up to `count` library moves for a body region, favouring the goal's move types, moves that mainly
 * work the region, and covering different muscles. `rand` adds variety so Shuffle gives a new set.
 */
export function focusMoves(
	regionId: string,
	goal: AppGoal | undefined,
	equipment: Iterable<Equipment> = BASIC_EQUIPMENT,
	count = 4,
	rand: () => number = Math.random
): StockStretch[] {
	const region = BODY_REGIONS.find((r) => r.id === regionId);
	if (!region) return [];
	const inRegion = new Set<string>(region.muscles);
	const plan = PLAN[goal ?? 'recovery'];
	const kit = new Set(equipment);
	const scored = stockStretches
		.filter((s) => !plan.avoid.includes(s.type))
		.filter((s) => equipmentOf(s).every((e) => kit.has(e)))
		.map((s) => {
			const muscles = stockMuscles[s.id] ?? [];
			const hits = muscles.filter((m) => inRegion.has(m));
			if (!hits.length) return null;
			const tier = plan.prefer.indexOf(s.type);
			const score = (tier < 0 ? plan.prefer.length + 1 : tier) + (inRegion.has(muscles[0]) ? 0 : 1.5) + rand() * 1.6;
			return { s, hits, score };
		})
		.filter((x) => x !== null)
		.sort((a, b) => a.score - b.score);

	const picked: typeof scored = [];
	const covered = new Set<string>();
	// First pass: each pick should add a muscle not yet covered; then fill with the best of the rest.
	for (const c of scored) {
		if (picked.length >= count) break;
		if (c.hits.some((m) => !covered.has(m))) {
			picked.push(c);
			c.hits.forEach((m) => covered.add(m));
		}
	}
	for (const c of scored) {
		if (picked.length >= count) break;
		if (!picked.includes(c)) picked.push(c);
	}
	return picked.map((c) => c.s);
}
