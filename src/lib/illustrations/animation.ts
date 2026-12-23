import type { PoseDef, Rendered } from './figure.ts';
import type { Side, StockStretch } from '../types.ts';
import { repPhaseSeconds } from '../timeline.ts';

type AnimationDefinition = Pick<PoseDef, 'still' | 'loop' | 'repStartAtEnd' | 'view' | 'facing' | 'contractRelax'> & {
	frames: readonly unknown[];
	illustratedSide?: Side;
	repCycles?: number[][];
	/** Fraction of the up phase spent maintaining the peak position. */
	peakHold?: number;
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
	const hold = (type === 'isometrics' && !def.contractRelax) || stock?.name === 'Bear Crawl Static Hold';
	const enter = (type === 'static' || type === 'yoga') && stock?.iconKey !== 'belly-breathing' && stock?.iconKey !== 'downward-dog';
	const repeat = !hold && !enter;
	const still = def.still ?? (hold || def.loop ? 0 : Math.min(1, last));
	let order = hold ? [still] : enter ? Array.from({ length: still + 1 }, (_, i) => i) : pose.order;

	let duration = enter ? Math.min(pose.dur / 2, 1.6, (segmentSeconds ?? Infinity) / 2) : pose.dur;
	let upFraction = 0.5;
	let customTimes: number[] | undefined;
	if (def.contractRelax && order.length === 3) {
		order = [order[0], order[1], order[1], order[2]];
		customTimes = [0, 0.1, 0.7, 1];
	}
	if (repeat) {
		const repSeconds = tempo ? tempo.repSeconds ?? 3 : stock?.repSeconds;
		if (repSeconds !== undefined || type === 'eccentrics' || def.repCycles?.length) {
			if (def.repStartAtEnd) {
				const peak = order.indexOf(last);
				// Rotate the ping-pong cycle so the lifting phase starts from the lowered pose.
				order = [...order.slice(peak, -1), ...order.slice(0, peak + 1)];
			}
			const phases = repPhaseSeconds({
				name: stock?.name,
				iconKey: stock?.iconKey,
				repSeconds: repSeconds ?? (type === 'eccentrics' ? 5 : pose.dur),
				upSeconds: tempo?.upSeconds
			});
			duration = phases.up + phases.down;
			upFraction = phases.up / duration;
			if (def.repCycles?.length) {
				const cycles = def.repCycles;
				order = cycles.flat();
				customTimes = cycles.flatMap((cycle, index) => cycle.map((_, step) => {
					const fraction = step / (cycle.length - 1);
					const time = fraction <= 0.5
						? fraction * 2 * upFraction
						: upFraction + (fraction - 0.5) * 2 * (1 - upFraction);
					return (index + time) / cycles.length;
				}));
				duration *= cycles.length;
			} else if (def.contractRelax && order.length === 4) {
				customTimes = [0, upFraction / 7, upFraction, 1];
			} else if (def.peakHold && order.length === 3) {
				order = [order[0], order[1], order[1], order[2]];
				customTimes = [0, upFraction * (1 - def.peakHold), upFraction, 1];
			}
		}
	}
	const times = customTimes ?? order.map((_, i) => {
		const progress = i / (order.length - 1 || 1);
		const time = progress <= 0.5
			? progress * 2 * upFraction
			: upFraction + (progress - 0.5) * 2 * (1 - upFraction);
		return time;
	});
	const keyTimes = times.map((time) => time.toFixed(6)).join(';');
	return { order, still, duration, repeat, keyTimes };
}

/** Front-facing figures show the near limb on the viewer's right (the
 * figure's left); side-facing figures looking right show their right side. */
export function mirrorForSide(def: AnimationDefinition, side?: Side | null): boolean {
	if (!side) return false;
	const illustratedSide = def.illustratedSide ?? (def.view === 'front' || def.view === 'three-quarter' || def.facing === -1 ? 'left' : 'right');
	return side !== illustratedSide;
}
