/**
 * Easier and harder versions of library moves. Pure, no Svelte.
 *
 * Each ladder is one movement pattern, easiest first. A move sits in at most one ladder;
 * moves with no sensible variant aren't listed. Used by the routine editor's Easier / Harder
 * buttons and by the progress and ease prompts once a move hits its dose cap or floor.
 */
import type { StockStretch, Stretch } from './types.ts';
import { stockStretches } from './stockStretches.ts';
import { stockFor } from './muscles.ts';
import { clampReps, clampRepSeconds } from './timeline.ts';

export const LADDERS: string[][] = [
	// push-up
	['iso-wall-push-up-hold', 'cali-push-ups', 'iso-push-up-hold', 'iso-narrow-push-up', 'iso-spiderman-push-up'],
	// forearm plank
	['iso-wall-plank', 'iso-plank', 'iso-elbow-plank-leg-lift'],
	// straight-arm plank
	['iso-high-plank', 'iso-hand-plank-leg-lift', 'iso-single-arm-plank'],
	// forearm side plank
	['iso-side-plank', 'iso-elbow-side-plank-leg-lift'],
	// straight-arm side plank
	['iso-hand-side-plank', 'iso-hand-side-plank-leg-lift'],
	// reverse plank
	['iso-reverse-table-top', 'iso-reverse-plank', 'iso-reverse-plank-leg-lift'],
	// bridge hold
	['iso-pelvic-tilt', 'iso-glute-bridge-hold', 'iso-single-leg-bridge'],
	// bridge reps
	['dynamic-glute-bridge-pulses', 'loop-band-glute-bridge'],
	// squat hold
	['iso-wall-sit', 'iso-squat-hold'],
	// squat reps
	['cali-air-squats', 'loop-band-narrow-squat', 'loop-band-wide-squat'],
	// split squat to lunge
	['iso-split-squat-hold', 'cali-reverse-lunges'],
	// front core
	['iso-crunch', 'iso-dead-bug', 'iso-hollow', 'iso-v-sit'],
	// prone back extension
	['iso-prone-cobra', 'iso-superman-hold', 'iso-aquaman'],
	// bird dog
	['iso-bird-dog-hold', 'iso-bird-dog-plank'],
	// pike to handstand
	['iso-wall-pike', 'iso-pike', 'iso-wall-handstand'],
	// side leg raise, then banded
	['iso-side-leg-raise', 'loop-band-lateral-leg-raise'],
	// front leg raise, then banded
	['iso-front-leg-raise', 'loop-band-front-leg-raise'],
	// back leg raise, then banded
	['iso-back-leg-raise', 'loop-band-glute-kickback'],
	// banded hip abduction
	['loop-band-supine-abduction', 'loop-band-straight-leg-abduction'],
	// deep neck flexors
	['mob-chin-tucks', 'iso-chin-retraction', 'iso-deep-neck-flexor'],
	// shoulder external rotation
	['iso-doorframe-external-rotation', 'iso-band-external-rotation', 'loop-band-external-rotation'],
	// shoulder abduction: wall press, band hold, band reps
	['iso-wall-shoulder-abduction', 'iso-band-lateral-raise', 'dynamic-band-lateral-raise'],
	// shoulder flexion: wall press, band hold
	['iso-wall-shoulder-flexion', 'iso-band-front-raise'],
	// shoulder extension / row
	['iso-wall-shoulder-extension', 'iso-band-row-hold', 'dynamic-band-row'],
	// shoulder-blade squeeze
	['iso-scapular-squeeze', 'iso-band-pull-apart', 'dynamic-band-reverse-fly'],
	// shoulder-blade protraction
	['iso-band-serratus-wall-press', 'dynamic-quadruped-scapular-protraction', 'dynamic-plank-scapular-protraction'],
	// prone shoulder blades
	['dynamic-prone-scapular-retraction', 'dynamic-prone-ytw'],
	// chest press
	['iso-palm-press', 'iso-doorway-pec-press', 'iso-band-chest-press'],
	// biceps
	['iso-self-curl-hold', 'iso-band-bicep-hold', 'loop-band-bicep-curl'],
	// triceps
	['iso-band-tricep-lockout', 'loop-band-tricep-pushdown'],
	// wrist extensors (tennis elbow)
	['iso-hand-wrist-extension', 'iso-db-wrist-extension-hold', 'ecc-tennis-elbow', 'dynamic-db-wrist-extension'],
	// wrist flexors (golfer's elbow)
	['iso-hand-wrist-flexion', 'iso-db-wrist-flexion-hold', 'ecc-golfers-elbow', 'dynamic-db-wrist-flexion'],
	// forearm pronation
	['iso-db-pronation-hold', 'dynamic-db-pronation'],
	// forearm supination
	['iso-db-supination-hold', 'dynamic-db-supination'],
	// ulnar deviation
	['iso-db-ulnar-deviation-hold', 'dynamic-db-ulnar-deviation'],
	// radial deviation
	['iso-db-radial-deviation-hold', 'dynamic-db-radial-deviation'],
	// finger band opening
	['iso-finger-band-half-hold', 'iso-finger-band-open-hold', 'ecc-finger-band-slow-close'],
	// finger band lifts
	['dynamic-finger-band-extensions', 'dynamic-finger-band-single-lifts'],
	// thumb band
	['iso-thumb-band-hold', 'ecc-thumb-band-slow-return'],
	// grip
	['dynamic-ball-squeeze', 'dynamic-ball-finger-squeeze', 'dynamic-ball-fingertip-squeeze'],
	// overhead triceps stretch: chair, then standing
	['static-chair-overhead-triceps', 'static-overhead-triceps'],
	// cross-body shoulder stretch: chair, then standing
	['static-chair-shoulder-cross', 'static-cross-body-shoulder'],
	// forward fold: seated, then standing
	['static-seated-forward-fold', 'static-forward-fold'],
	// outer hip: figure four, then pigeon
	['static-reclined-figure-four', 'static-pigeon-pose'],
	// hip flexor: low lunge, then couch stretch
	['static-low-lunge', 'static-couch-stretch'],
	// back extension: sphinx, then cobra
	['static-sphinx', 'static-cobra-stretch'],
	// side lunge: hold, reps, cossack
	['static-side-lunge', 'dynamic-side-lunges', 'mob-cossack-shifts']
];

const HOLD_CAP = 60;
const REPS_CAP = 15;
const HARDER_REPS = 10;

const byId = new Map(stockStretches.map((s) => [s.id, s]));
/** stock id -> [ladder, position] */
const position = new Map<string, [string[], number]>();
for (const ladder of LADDERS) ladder.forEach((id, i) => position.set(id, [ladder, i]));

function step(stockId: string, by: -1 | 1): StockStretch | undefined {
	const at = position.get(stockId);
	if (!at) return undefined;
	const next = at[0][at[1] + by];
	return next ? byId.get(next) : undefined;
}

export function easierOf(stockId: string): StockStretch | undefined {
	return step(stockId, -1);
}

export function harderOf(stockId: string): StockStretch | undefined {
	return step(stockId, 1);
}

/** The easier or harder library move for a routine move, if it has one. */
export function variantOf(s: Pick<Stretch, 'name' | 'iconKey'>, dir: 'easier' | 'harder'): StockStretch | undefined {
	const stock = stockFor(s);
	if (!stock) return undefined;
	return dir === 'easier' ? easierOf(stock.id) : harderOf(stock.id);
}

/**
 * Replace a routine move with another library move, keeping its place, sets, load and rehab
 * area. Going harder starts the new move at its library dose (at most 10 reps); going easier keeps the current
 * hold or rep count (within the usual caps) when the kind of move stays the same.
 */
export function swapToVariant(s: Stretch, target: StockStretch, dir: 'easier' | 'harder'): Stretch {
	const base = {
		id: s.id,
		name: target.name,
		description: target.description,
		sides: target.sides,
		iconKey: target.iconKey,
		photoId: null,
		...(s.sets !== undefined && { sets: s.sets }),
		...(s.load !== undefined && { load: s.load }),
		...(s.rehabArea !== undefined && { rehabArea: s.rehabArea })
	};
	if (target.defaultReps !== undefined) {
		const repSeconds = clampRepSeconds(target.repSeconds);
		const keep = dir === 'easier' && s.mode === 'reps';
		// A harder move starts back at 10 reps at most, like a heavier load does.
		const reps = keep ? Math.min(REPS_CAP, clampReps(s.reps)) : Math.min(HARDER_REPS, clampReps(target.defaultReps));
		return { ...base, mode: 'reps', reps, repSeconds, durationSeconds: reps * repSeconds };
	}
	const keep = dir === 'easier' && s.mode !== 'reps';
	return { ...base, durationSeconds: keep ? Math.min(HOLD_CAP, s.durationSeconds) : target.defaultSeconds };
}
