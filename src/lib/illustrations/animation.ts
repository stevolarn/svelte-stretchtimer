import type { PoseDef, Rendered } from './figure.ts';
import type { Side, StockStretch } from '../types.ts';
import { repPhaseSeconds } from '../timeline.ts';

type AnimationDefinition = Pick<PoseDef, 'still' | 'loop' | 'repStartAtEnd' | 'view' | 'facing'> & {
	frames: readonly unknown[];
	illustratedSide?: Side;
};

export interface IllustrationTempo {
	repSeconds?: number;
	upSeconds?: number;
}

export interface AnimationPlan {
	order: number[];
	still: number;
	duration: number;
	repeat: boolean;
	keyTimes: string;
}

/**
 * A preview and the player use the same sequence. For player-controlled
 * animations, the SVG clock is driven by elapsed segment time.
 */
export function animationPlan(
	def: AnimationDefinition,
	pose: Rendered,
	stock?: StockStretch,
	tempo?: IllustrationTempo,
	segmentSeconds?: number
): AnimationPlan {
	const last = def.frames.length - 1;
	const type = stock?.type;
	const hold = type === 'isometrics';
	const enter = (type === 'static' || type === 'yoga') && stock?.iconKey !== 'belly-breathing';
	const repeat = !hold && !enter;
	const still = def.still ?? (hold || def.loop ? 0 : Math.min(1, last));
	let order = hold ? [still] : enter ? Array.from({ length: still + 1 }, (_, i) => i) : pose.order;

	let duration = enter ? Math.min(pose.dur / 2, 1.6, (segmentSeconds ?? Infinity) / 2) : pose.dur;
	let upFraction = 0.5;
	if (repeat) {
		const repSeconds = tempo ? tempo.repSeconds ?? 3 : stock?.repSeconds;
		if (repSeconds !== undefined || type === 'eccentrics') {
			if (def.repStartAtEnd) {
				const peak = order.indexOf(last);
				// Rotate the ping-pong cycle so the lifting phase starts from the lowered pose.
				order = [...order.slice(peak, -1), ...order.slice(0, peak + 1)];
			}
			const phases = repPhaseSeconds({
				name: stock?.name,
				iconKey: stock?.iconKey,
				repSeconds: repSeconds ?? 5,
				upSeconds: tempo?.upSeconds
			});
			duration = phases.up + phases.down;
			upFraction = phases.up / duration;
		}
	}
	const keyTimes = order.map((_, i) => {
		const progress = i / (order.length - 1 || 1);
		const time = progress <= 0.5
			? progress * 2 * upFraction
			: upFraction + (progress - 0.5) * 2 * (1 - upFraction);
		return time.toFixed(6);
	}).join(';');
	return { order, still, duration, repeat, keyTimes };
}

/** Front-facing figures show the near limb on the viewer's right (the
 * figure's left); side-facing figures looking right show their right side. */
export function mirrorForSide(def: AnimationDefinition, side?: Side | null): boolean {
	if (!side) return false;
	const illustratedSide = def.illustratedSide ?? (def.view === 'front' || def.view === 'three-quarter' || def.facing === -1 ? 'left' : 'right');
	return side !== illustratedSide;
}
