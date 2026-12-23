import type { DetailDef } from './details.ts';
import { OUTLINE, type Layer, type Pt } from './figure.ts';

const skin = 'var(--ill-skin)';
const shirt = 'var(--ill-shirt)';
const pants = 'var(--ill-body)';
const line = 'var(--ill-line)';
const shoe = 'var(--ill-shoe)';
const hair = 'var(--ill-hair)';
const gold = 'var(--ill-gold)';

type Path = Extract<Layer, { tag: 'path' }>;
const point = ([x, y]: Pt) => `${x} ${y}`;
const path = (d: string, style: Omit<Path, 'tag' | 'd'>): Path => ({ tag: 'path', d: [d], ...style });
const stroke = (points: Pt[], color: string, width: number): Path =>
	path(points.map((p, i) => (i ? 'L' : 'M') + point(p)).join(''), { stroke: color, width });

function outlined(points: Pt[], color: string, width: number): Path[] {
	return [stroke(points, line, width + OUTLINE), stroke(points, color, width)];
}

/**
 * The hands, elbow joints, knees/toes and pelvis keep the same coordinates.
 * Only the rib cage between the shoulder blades moves: retract to let the
 * chest sink, then protract to push the thorax away from the floor.
 */
function scapularPush(plank: boolean, protracted: boolean): Layer[] {
	const pelvis: Pt = plank ? [33, 41] : [34, 34];
	const shoulder: Pt = [69, 33];
	const wrist: Pt = [69, 67];
	const farWrist: Pt = [64, 67];
	const farShoulder: Pt = [64, 33];
	const knee: Pt = plank ? [22, 53] : [34, 65];
	const foot: Pt = plank ? [10, 66] : [14, 65];
	const toe: Pt = plank ? [7, 69] : [9, 66];
	const upperBack = protracted ? 23 : 27;
	const chest = protracted ? 40 : 46;

	return [
		{ tag: 'rect', x: 4, y: 70, w: 89, h: 3, rx: 1.5, fill: 'var(--ill-mat)' },
		...outlined([[pelvis[0] - 4, pelvis[1]], [knee[0] - 3, knee[1]], [foot[0] - 2, foot[1]]], 'var(--ill-body-far)', 6.5),
		...outlined([[foot[0] - 2, foot[1]], [toe[0] - 1, toe[1]]], shoe, 4.3),
		...outlined([farShoulder, farWrist], 'var(--ill-skin-far)', 5.2),
		...outlined([farWrist, [68, 69]], 'var(--ill-skin-far)', 3.5),
		...outlined([pelvis, knee], pants, 9),
		...outlined([knee, foot], pants, 6.6),
		...outlined([foot, toe], shoe, 5),
		path(`M${point([pelvis[0] - 3, pelvis[1] - 5])}Q51 ${upperBack} 66 ${upperBack}Q74 ${upperBack + 4} 75 33Q71 ${chest} 64 ${chest}Q49 ${pelvis[1] + 7} ${point([pelvis[0] - 3, pelvis[1] + 5])}Z`,
			{ fill: shirt, stroke: line, width: 1.2 }),
		path(`M53 ${upperBack + 3}Q62 ${upperBack - 1} 69 ${upperBack + 5}Q65 ${upperBack + 10} 57 ${upperBack + 9}Z`,
			{ fill: 'var(--ill-target)', opacity: 0.48 }),
		...outlined([[72, 31], [77, 29]], skin, 5),
		path('M78 21Q86 19 89 27Q91 33 86 36Q78 38 76 32Q74 26 78 21Z', { fill: skin, stroke: line, width: 1 }),
		path('M76 29Q73 21 81 20Q89 20 89 25Q83 22 78 28Z', { fill: hair }),
		stroke([[86, 30], [87, 30]], line, 0.75),
		...outlined([shoulder, wrist], skin, 5.9),
		stroke([shoulder, [69, 42]], shirt, 6.8),
		...outlined([wrist, [75, 69]], skin, 3.8),
		path('M60 16v-8', { stroke: gold, width: 1.5, marker: 'url(#motion-gold-arrow)' })
	];
}

function protraction(plank: boolean): DetailDef {
	return {
		frames: [scapularPush(plank, false), scapularPush(plank, true)],
		still: 1,
		dur: 5,
		peakHold: 0.75
	};
}

export const scapularDetails: Record<string, DetailDef> = {
	'plank-scapular-protraction': protraction(true),
	'quadruped-scapular-protraction': protraction(false)
};
