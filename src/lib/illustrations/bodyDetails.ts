import type { DetailDef } from './details.ts';
import { OUTLINE, type Layer, type Pt } from './figure.ts';

type Path = Extract<Layer, { tag: 'path' }>;

const shirt = 'var(--ill-shirt)';
const pants = 'var(--ill-body)';
const skin = 'var(--ill-skin)';
const hair = 'var(--ill-hair)';
const shoe = 'var(--ill-shoe)';
const sole = 'var(--ill-sole)';
const line = 'var(--ill-line)';
const band = 'var(--ill-band)';
const mat = 'var(--ill-mat)';
const accent = 'var(--ill-accent)';

const point = ([x, y]: Pt) => `${x.toFixed(2)} ${y.toFixed(2)}`;
const between = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const offset = ([x, y]: Pt, dx: number, dy: number): Pt => [x + dx, y + dy];
const mirror = ([x, y]: Pt): Pt => [100 - x, y];
const polyline = (pts: Pt[]) => pts.map((p, i) => (i ? 'L' : 'M') + point(p)).join('');

function path(d: string, style: Omit<Path, 'tag' | 'd'>): Path {
	return { tag: 'path', d: [d], ...style };
}

function stroke(pts: Pt[], color: string, width: number): Path {
	return path(polyline(pts), { stroke: color, width });
}

function outlined(pts: Pt[], color: string, width: number): Path[] {
	return [stroke(pts, line, width + OUTLINE), stroke(pts, color, width)];
}

/** A compact interior highlight, using the same warm target colour as the full figures. */
function focusRegion(from: Pt, to: Pt, width = 3.8): Path {
	return path(polyline([from, to]), { stroke: 'var(--ill-target)', width, opacity: 0.48 });
}

function disk(center: Pt, radius: number, color: string): Path {
	const [x, y] = center;
	return path(`M${point([x - radius, y])}a${radius} ${radius} 0 1 0 ${radius * 2} 0a${radius} ${radius} 0 1 0 ${-radius * 2} 0Z`,
		{ fill: color, stroke: line, width: 0.75 });
}

function body(leftShoulder: Pt, rightShoulder: Pt, leftHip: Pt, rightHip: Pt): Path {
	const collar = between(leftShoulder, rightShoulder, 0.5);
	const hem = between(leftHip, rightHip, 0.5);
	return path(`M${point(leftShoulder)}Q${point(collar)} ${point(rightShoulder)}Q${point(between(rightShoulder, rightHip, 0.5))} ${point(rightHip)}Q${point(hem)} ${point(leftHip)}Q${point(between(leftHip, leftShoulder, 0.5))} ${point(leftShoulder)}Z`,
		{ fill: shirt, stroke: line, width: 1 });
}

function arm(shoulder: Pt, elbow: Pt, hand: Pt): Path[] {
	return [
		...outlined([shoulder, elbow, hand], skin, 5.2),
		stroke([shoulder, between(shoulder, elbow, 0.5)], shirt, 5.9),
		...outlined([hand, between(elbow, hand, 0.88)], skin, 4.2)
	];
}

function leg(hip: Pt, knee: Pt, ankle: Pt, foot: Pt): Path[] {
	return [
		...outlined([hip, knee], pants, 8.6),
		...outlined([knee, ankle], pants, 6.4),
		...outlined([ankle, foot], shoe, 5)
	];
}

/** Oval shoe sole viewed from underneath, with a slight toe bulge. */
function raisedFoot(center: Pt): Path[] {
	const [x, y] = center;
	return [
		path(`M${point([x - 2.7, y + 4.5])}Q${point([x - 4.2, y - 4])} ${point([x, y - 6])}Q${point([x + 4.2, y - 4])} ${point([x + 2.7, y + 4.5])}Q${point([x, y + 6])} ${point([x - 2.7, y + 4.5])}Z`,
			{ fill: sole, stroke: line, width: 1 }),
		stroke([[x - 2, y - 0.5], [x + 2, y - 0.5]], line, 0.45)
	];
}

function face(center: Pt, lookingUp = true, neckEnd: Pt = offset(center, 0, 10)): Path[] {
	const [x, y] = center;
	return [
		...outlined([center, neckEnd], skin, 5.4),
		disk(center, 5.6, lookingUp ? skin : hair),
		path(`M${point([x - 5, y - 1])}Q${point([x, y - 9])} ${point([x + 5, y - 1])}`, { fill: hair }),
		stroke([[x - 2.4, y + 0.2], [x - 1.4, y + 0.2]], lookingUp ? line : hair, 0.6),
		stroke([[x + 1.4, y + 0.2], [x + 2.4, y + 0.2]], lookingUp ? line : hair, 0.6),
		stroke([[x - 1.1, y + 2.7], [x + 1.1, y + 2.7]], lookingUp ? line : hair, 0.6)
	];
}

function backdrop(): Layer[] {
	return [{ tag: 'rect', x: 18, y: 2, w: 64, h: 76, rx: 5, fill: mat }];
}

function motion(from: Pt, to: Pt): Path {
	return path(polyline([from, to]), { stroke: accent, width: 1.25, marker: 'url(#motion-arrow)' });
}

/** Supine view, knees toward the armpits and hands wrapped around the outside of the raised feet. */
function happyBaby(open: boolean): Layer[] {
	const layers = backdrop();
	for (const side of [false, true]) {
		const flip = (p: Pt) => side ? mirror(p) : p;
		const hip = flip([44, 51]);
		const knee = flip(open ? [25, 28] : [31, 34]);
		const ankle = flip(open ? [26, 17] : [32, 23]);
		const hand = offset(ankle, side ? 3 : -3, 1);
		layers.push(...arm(flip([39, 24]), flip([24, 35]), hand));
		layers.push(...outlined([hip, knee], pants, 10), ...outlined([knee, ankle], pants, 7.2), ...raisedFoot(ankle));
		layers.push(focusRegion(between(hip, knee, 0.25), between(hip, knee, 0.72), 4.2));
		// Hands are on top of the soles' outer edges, visibly gripping the foot.
		layers.push(...outlined([offset(hand, side ? -1.2 : 1.2, -1.4), offset(hand, 0, 2.3)], skin, 3.3));
	}
	layers.push(body([40, 23], [60, 23], [44, 51], [56, 51]));
	// Hips and upper back remain grounded; the limbs stack visually above the torso.
	layers.push(...face([50, 13]));
	return layers;
}

/** Top view: knees stay planted while the pelvis travels back between the splayed thighs. */
function frog(open: boolean): Layer[] {
	const layers = backdrop();
	const shouldersY = open ? 30 : 23;
	const hipsY = open ? 49 : 42;
	for (const side of [false, true]) {
		const flip = (p: Pt) => side ? mirror(p) : p;
		const knee = flip(open ? [23, 54] : [35, 49]);
		const ankle = flip(open ? [25, 69] : [36, 67]);
		const hip = flip([44, hipsY]);
		layers.push(...leg(hip, knee, ankle, flip(open ? [16, 71] : [30, 70])));
		layers.push(focusRegion(between(hip, knee, 0.2), between(hip, knee, 0.7), 4.2));
		layers.push(...arm(flip([40, shouldersY]), flip([34, 18]), flip([36, 8])));
	}
	layers.push(body([40, shouldersY], [60, shouldersY], [44, hipsY], [56, hipsY]), ...face([50, shouldersY - 10], false));
	layers.push(motion([50, 53], [50, 64]));
	return layers;
}

/** Oblique seated view. Both 90-degree legs turn through an upright knee position before settling on the opposite side. */
function hipSwitch(side: -1 | 0 | 1): Layer[] {
	const layers = backdrop();
	const leftHip: Pt = [44, 44], rightHip: Pt = [56, 44];
	const frontLeg: [Pt, Pt, Pt] = [[23, 53], [31, 71], [36, 72]];
	const backLeg: [Pt, Pt, Pt] = [[74, 43], [75, 61], [79, 64]];
	const centerLeg: [Pt, Pt, Pt] = [[36, 47], [32, 65], [36, 69]];
	const left = side === 0 ? centerLeg : side === -1 ? frontLeg : backLeg.map(mirror) as [Pt, Pt, Pt];
	const right = side === 0 ? centerLeg.map(mirror) as [Pt, Pt, Pt] : side === -1 ? backLeg : frontLeg.map(mirror) as [Pt, Pt, Pt];
	// Each frame uses the same limb topology for smooth interpolation.
	layers.push(...leg(leftHip, ...left), ...leg(rightHip, ...right));
	for (const [hip, knee] of [[leftHip, left[0]], [rightHip, right[0]]] as [Pt, Pt][]) {
		layers.push(focusRegion(between(hip, knee, 0.2), between(hip, knee, 0.6)));
	}
	layers.push(body([39, 25], [61, 25], leftHip, rightHip), ...face([50, 15]));
	layers.push(...arm([39, 26], [33, 35], [38, 38]), ...arm([61, 26], [67, 35], [62, 38]));
	return layers;
}

/** Oblique overhead view: the moving arm slides under the supporting shoulder and the temple lowers onto the mat. */
function threadNeedle(threaded: boolean): Layer[] {
	const layers = backdrop();
	layers.push(...leg([44, 49], [38, 58], [38, 70], [38, 73]), ...leg([56, 49], [62, 58], [62, 70], [62, 73]));
	const leftShoulder: Pt = threaded ? [41, 27] : [40, 23];
	const rightShoulder: Pt = threaded ? [57, 35] : [60, 23];
	layers.push(...arm(rightShoulder, threaded ? [39, 32] : [64, 16], threaded ? [22, 29] : [64, 7]));
	layers.push(body(leftShoulder, rightShoulder, [44, 49], [56, 49]), ...arm(leftShoulder, [36, 16], [36, 7]));
	layers.push(...face(threaded ? [55, 23] : [50, 13], false));
	layers.push(focusRegion(offset(leftShoulder, 4, 5), offset(rightShoulder, -4, 5), 4.6));
	layers.push(motion([47, 33], [26, 30]));
	return layers;
}

function loopBand(left: Pt, right: Pt, radius: number): Path {
	return path(`M${point(offset(left, -radius, -radius / 2))}Q${point(offset(left, -radius * 1.45, 0))} ${point(offset(left, -radius, radius / 2))}L${point(offset(right, radius, radius / 2))}Q${point(offset(right, radius * 1.45, 0))} ${point(offset(right, radius, -radius / 2))}Z`,
		{ fill: band, stroke: line, width: 0.6 });
}

/** Supine bent-knee opening, with the loop above the knees and feet kept together. */
function bentKneeBand(open: boolean): Layer[] {
	const layers = backdrop();
	const knee: Pt = open ? [25, 59] : [44, 59];
	const ankle: Pt = [44, 70];
	const leftHip: Pt = [43, 43], rightHip: Pt = [57, 43];
	layers.push(...leg(leftHip, knee, ankle, [44, 73]), ...leg(rightHip, mirror(knee), mirror(ankle), [56, 73]));
	for (const [hip, bentKnee] of [[leftHip, knee], [rightHip, mirror(knee)]] as [Pt, Pt][]) {
		layers.push(focusRegion(between(hip, bentKnee, 0.18), between(hip, bentKnee, 0.56), 4));
	}
	const contact = between(leftHip, knee, 0.78);
	layers.push(loopBand(contact, mirror(contact), 4));
	layers.push(body([38, 22], [62, 22], leftHip, rightHip), ...face([50, 12]));
	layers.push(...arm([38, 23], [29, 31], [27, 45]), ...arm([62, 23], [71, 31], [73, 45]));
	return layers;
}

/** Supine three-quarter view, with straight elevated legs and a loop around the ankles. */
function straightLegBand(open: boolean): Layer[] {
	const layers: Layer[] = [
		path('M28 77L9 58L61 22L88 47Z', { fill: mat })
	];
	const leftHip: Pt = [46, 45], rightHip: Pt = [54, 46];
	layers.push(body([27, 55], [41, 66], leftHip, rightHip), ...face([27, 68], true, [34, 60.5]));
	layers.push(...arm([27, 55], [18, 61], [13, 65]), ...arm([41, 66], [48, 72], [56, 73]));
	const leftAnkle: Pt = open ? [17, 12] : [44, 9];
	const rightAnkle: Pt = open ? [83, 12] : [56, 9];
	for (const [hip, ankle] of [[leftHip, leftAnkle], [rightHip, rightAnkle]] as [Pt, Pt][]) {
		const knee = between(hip, ankle, 0.52);
		layers.push(...leg(hip, knee, ankle, offset(ankle, 0, -3)));
		layers.push(focusRegion(between(hip, knee, 0.15), between(hip, knee, 0.55), 4));
	}
	layers.push(loopBand(leftAnkle, rightAnkle, 3.5));
	return layers;
}

/** Oblique high plank: both wrists and the stretched loop are visible. */
function bandPlank(tensioned: boolean): Layer[] {
	const layers: Layer[] = [path('M8 44L84 34L96 57L20 77Z', { fill: mat })];
	const farShoulder: Pt = [30, 32], nearShoulder: Pt = [41, 39];
	const farHip: Pt = [59, 38], nearHip: Pt = [70, 45];
	const farHand: Pt = [29, tensioned ? 53 : 55], nearHand: Pt = [43, tensioned ? 66 : 63];
	layers.push(...leg(farHip, [72, 41], [86, 44], [88, 48]), ...arm(farShoulder, between(farShoulder, farHand, 0.52), farHand));
	layers.push(body(farShoulder, nearShoulder, farHip, nearHip));
	const trunkStart = between(farShoulder, nearShoulder, 0.5), trunkEnd = between(farHip, nearHip, 0.5);
	layers.push(focusRegion(between(trunkStart, trunkEnd, 0.4), between(trunkStart, trunkEnd, 0.78), 4.5));
	layers.push(...leg(nearHip, [82, 48], [94, 51], [95, 55]));
	layers.push(...face([22, 30], false, [35, 35]));
	layers.push(...arm(nearShoulder, between(nearShoulder, nearHand, 0.52), nearHand));
	layers.push(loopBand(farHand, nearHand, 2.6));
	return layers;
}

/** Three-quarter bridge. Both feet remain planted as the pelvis moves toward the shoulder-to-knee line. */
function bandBridge(raised: boolean): Layer[] {
	const layers: Layer[] = [path('M10 53L28 77L96 59L78 36Z', { fill: mat })];
	const farShoulder: Pt = [26, 53], nearShoulder: Pt = [37, 60];
	const farHip: Pt = raised ? [48, 39] : [48, 55];
	const nearHip: Pt = raised ? [59, 46] : [59, 62];
	const farKnee: Pt = [66, 28], nearKnee: Pt = [77, 35];
	layers.push(...arm(farShoulder, [40, 53], [55, 54]));
	layers.push(...leg(farHip, farKnee, [78, 50], [83, 51]));
	layers.push(focusRegion(between(farHip, farKnee, 0.12), between(farHip, farKnee, 0.48), 4.4));
	layers.push(body(farShoulder, nearShoulder, farHip, nearHip), ...face([19, 62], true, [31, 56]));
	layers.push(...leg(nearHip, nearKnee, [89, 58], [94, 59]));
	layers.push(focusRegion(between(nearHip, nearKnee, 0.12), between(nearHip, nearKnee, 0.48), 4.4));
	layers.push(...arm(nearShoulder, [52, 66], [66, 66]));
	const farContact = between(farHip, farKnee, 0.78);
	const nearContact = between(nearHip, nearKnee, 0.78);
	layers.push(loopBand(farContact, nearContact, 4));
	return layers;
}

/** Rear overhead view. The head rests on a towel while the shoulder blades converge. */
function proneRetraction(retracted: boolean): Layer[] {
	const layers = backdrop();
	layers.push({ tag: 'rect', x: 40, y: 5, w: 20, h: 15, rx: 2, fill: sole });
	const leftShoulder: Pt = retracted ? [40, 27] : [38, 25];
	const rightShoulder = mirror(leftShoulder);
	layers.push(...leg([44, 49], [43, 62], [43, 72], [40, 75]), ...leg([56, 49], [57, 62], [57, 72], [60, 75]));
	layers.push(...arm(leftShoulder, [36, 39], [39, 49]), ...arm(rightShoulder, [64, 39], [61, 49]));
	layers.push(body(leftShoulder, rightShoulder, [44, 49], [56, 49]), ...face([50, 15], false, [50, 25]));
	for (const side of [false, true]) {
		const flip = (p: Pt) => side ? mirror(p) : p;
		const upper = flip(retracted ? [43, 29] : [40, 27]);
		const lower = flip(retracted ? [47, 39] : [44, 37]);
		const middle = flip(retracted ? [46, 32] : [43, 30]);
		layers.push(focusRegion(upper, lower, 4));
		layers.push(path(`M${point(upper)}Q${point(middle)} ${point(lower)}`, { stroke: line, width: 0.75, opacity: 0.65 }));
		layers.push(motion(flip([36, 32]), flip([44, 36])));
	}
	return layers;
}

/** Supine overhead view, with the longitudinal towel roll exposed at both ends of the spine. */
function chestOpener(open: boolean): Layer[] {
	const layers = backdrop();
	layers.push({ tag: 'rect', x: 44, y: 3, w: 12, h: 59, rx: 6, fill: sole });
	layers.push(path('M46 8Q50 3 54 8M46 58Q50 62 54 58', { stroke: line, width: 0.8 }));
	layers.push(...leg([44, 49], [42, 61], [42, 72], [39, 75]), ...leg([56, 49], [58, 61], [58, 72], [61, 75]));
	for (const side of [false, true]) {
		const flip = (p: Pt) => side ? mirror(p) : p;
		const hand = flip(open ? [9, 25] : [14, 14]);
		layers.push(...arm(flip([38, 26]), flip(open ? [23, 27] : [25, 19]), hand));
		layers.push(stroke([offset(hand, -0.7, 0), offset(hand, 0.7, 0)], line, 0.45));
	}
	layers.push(body([38, 26], [62, 26], [44, 49], [56, 49]), ...face([50, 15], true, [50, 26]));
	layers.push(focusRegion([42, 30], [48, 32], 4.4), focusRegion([52, 32], [58, 30], 4.4));
	return layers;
}

/** Side-lying shoulder rotation. The elbow stays on the towel and only the forearm and dumbbell rotate. */
function sideRotation(raised: boolean): Layer[] {
	const layers: Layer[] = [path('M8 51L23 76L96 65L80 40Z', { fill: mat })];
	const shoulder: Pt = [32, 40];
	const elbow: Pt = [48, 47];
	const hand: Pt = raised ? [53, 28] : [42, 63];
	layers.push(...leg([57, 51], [77, 59], [73, 70], [79, 72]));
	layers.push(...arm([28, 50], [18, 60], [14, 45]));
	layers.push(...leg([60, 45], [80, 51], [77, 63], [83, 65]));
	layers.push(body(shoulder, [28, 50], [60, 45], [57, 51]), ...face([19, 43], true, [30, 45]));
	layers.push({ tag: 'rect', x: 43, y: 49, w: 11, h: 4, rx: 1, fill: sole });
	layers.push(...arm(shoulder, elbow, hand));
	layers.push(focusRegion(between(shoulder, elbow, 0.12), between(shoulder, elbow, 0.4), 3.7));
	const vx = hand[0] - elbow[0], vy = hand[1] - elbow[1];
	const length = Math.hypot(vx, vy);
	const weightA = offset(hand, -vy / length * 4.5, vx / length * 4.5);
	const weightB = offset(hand, vy / length * 4.5, -vx / length * 4.5);
	layers.push(stroke([weightA, weightB], line, 2.1), disk(weightA, 2.8, 'var(--ill-weight)'), disk(weightB, 2.8, 'var(--ill-weight)'));
	layers.push(path('M54 66Q69 48 60 29', { stroke: accent, width: 1.25, marker: 'url(#motion-arrow)' }));
	return layers;
}

/** Rear view against a wall. Both forearms stay upright while the loop tensions across the wrists. */
function serratusWallPress(tensioned: boolean): Layer[] {
	const layers: Layer[] = [
		{ tag: 'rect', x: 10, y: 3, w: 80, h: 69, rx: 1, fill: 'var(--ill-wall)' },
		stroke([[10, 72], [90, 72]], line, 0.65)
	];
	const leftShoulder: Pt = [41, 30], rightShoulder = mirror(leftShoulder);
	const leftElbow: Pt = [tensioned ? 32 : 35, 33];
	const leftWrist: Pt = [leftElbow[0], 12];
	layers.push(...leg([45, 49], [44, 60], [43, 71], [41, 74]), ...leg([55, 49], [56, 60], [57, 71], [59, 74]));
	layers.push(...arm(leftShoulder, leftElbow, leftWrist), ...arm(rightShoulder, mirror(leftElbow), mirror(leftWrist)));
	layers.push(body(leftShoulder, rightShoulder, [44, 49], [56, 49]), ...face([50, 20], false, [50, 30]));
	layers.push(focusRegion([43, 33], [47, 41], 3.5), focusRegion([57, 33], [53, 41], 3.5));
	layers.push(loopBand(leftWrist, mirror(leftWrist), 2.5));
	layers.push(motion([leftElbow[0] - 3, 22], [leftElbow[0] - 10, 22]), motion([100 - leftElbow[0] + 3, 22], [100 - leftElbow[0] + 10, 22]));
	return layers;
}

/** Oblique chest press. The elastic crosses behind the upper back, emerging on each side into the fists. */
function chestPress(pressed: boolean): Layer[] {
	const layers: Layer[] = [stroke([[25, 74], [69, 74]], 'var(--ill-mat)', 2.4)];
	const nearShoulder: Pt = [42, 31], farShoulder: Pt = [57, 26];
	const nearHand: Pt = pressed ? [82, 41] : [59, 37];
	const farHand: Pt = pressed ? [92, 31] : [71, 29];
	const nearElbow: Pt = pressed ? between(nearShoulder, nearHand, 0.51) : [36, 40];
	const farElbow: Pt = pressed ? between(farShoulder, farHand, 0.51) : [54, 33];
	const nearBandExit: Pt = [34, 31], farBandExit: Pt = [58, 25];
	const bandStroke = (from: Pt, to: Pt): Path[] => outlined([from, to], band, 2.3);
	layers.push(...leg([42, 50], [41, 61], [41, 72], [47, 73]), ...leg([54, 47], [55, 58], [56, 68], [62, 70]));
	layers.push(...bandStroke(nearBandExit, farBandExit));
	layers.push(...bandStroke(farBandExit, farHand), ...arm(farShoulder, farElbow, farHand));
	layers.push(body(farShoulder, nearShoulder, [54, 47], [42, 50]), ...face([46, 16], true, [49, 28]));
	layers.push(focusRegion([45, 34], [54, 31], 4.2));
	layers.push(...bandStroke(nearBandExit, nearHand), ...arm(nearShoulder, nearElbow, nearHand));
	// A small section of each end is visible at the wrist; the grip itself covers the middle.
	layers.push(stroke([offset(farHand, -1, 0), offset(farHand, 3, 0.5)], band, 2.3));
	layers.push(stroke([offset(nearHand, -1, 0), offset(nearHand, 3, 0.5)], band, 2.3));
	return layers;
}

/** Fixed shin in an oblique close-up. Foreshortening shows a full ankle circle without turning the leg. */
function ankleCircle(position: number, backwards: boolean): Layer[] {
	const ankle: Pt = [43, 41];
	const toes: Pt[] = [[68, 28], [83, 46], [64, 65], [53, 47]];
	const toe = toes[position];
	const delta: Pt = [toe[0] - ankle[0], toe[1] - ankle[1]];
	const length = Math.hypot(...delta);
	const normal: Pt = [-delta[1] / length, delta[0] / length];
	const front = (p: Pt, n: number): Pt => offset(p, normal[0] * n, normal[1] * n);
	const heel = front(ankle, -4.2);
	const heelBottom = front(ankle, 4.2);
	const upper = front(between(ankle, toe, 0.68), -5.4);
	const lower = front(between(ankle, toe, 0.68), 5.4);
	const toeUpper = front(toe, -4);
	const toeLower = front(toe, 4.6);
	const layers: Layer[] = [
		...outlined([[23, 7], [38, 33], ankle], pants, 13),
		focusRegion([32, 23], [39, 36], 4.8),
		disk(ankle, 5.2, skin),
		path(`M${point(heel)}Q${point(front(between(ankle, toe, 0.3), -6.1))} ${point(upper)}Q${point(toeUpper)} ${point(toe)}Q${point(toeLower)} ${point(lower)}L${point(heelBottom)}Q${point(offset(ankle, -5, 1))} ${point(heel)}Z`, { fill: shoe, stroke: line, width: 1.3 }),
		path(`M${point(heelBottom)}L${point(lower)}Q${point(toeLower)} ${point(toe)}`, { stroke: sole, width: 2 }),
		stroke([front(between(ankle, toe, 0.55), -3), front(between(ankle, toe, 0.55), 3)], sole, 0.8),
		stroke([front(between(ankle, toe, 0.68), -3), front(between(ankle, toe, 0.68), 3)], sole, 0.8)
	];
	// Direction reverses with the second circuit around the fixed ankle.
	layers.push(path(backwards ? 'M91 49Q94 17 64 18' : 'M64 18Q94 17 91 49', { stroke: accent, width: 1.5, marker: 'url(#motion-arrow)' }));
	return layers;
}

const ankleDetail: DetailDef = {
	frames: [0, 1, 2, 3].map((i) => ankleCircle(i, false)).concat([0, 3, 2, 1].map((i) => ankleCircle(i, true))),
	still: 1,
	loop: true,
	dur: 4,
	illustratedSide: 'right'
};

/** Supine overhead view with both shoulders on the mat and the bent legs moving together. */
function reclinedTwist(turned: boolean): Layer[] {
	const layers = backdrop();
	const leftHip: Pt = [43, 43], rightHip: Pt = [57, 43];
	const leftKnee: Pt = turned ? [22, 55] : [46, 60];
	const rightKnee: Pt = turned ? [28, 52] : [54, 60];
	const leftAnkle: Pt = turned ? [17, 70] : [46, 72];
	const rightAnkle: Pt = turned ? [23, 67] : [54, 72];
	layers.push(...arm([39, 23], [24, 23], [10, 23]), ...arm([61, 23], [76, 23], [90, 23]));
	layers.push(body([39, 23], [61, 23], leftHip, rightHip), ...face([50, 13]));
	layers.push(focusRegion([44, 32], [46, 40], 4), focusRegion([56, 32], [54, 40], 4));
	layers.push(...leg(rightHip, rightKnee, rightAnkle, offset(rightAnkle, -3, 3)));
	layers.push(...leg(leftHip, leftKnee, leftAnkle, offset(leftAnkle, -3, 3)));
	layers.push(motion([43, 62], [30, 57]));
	return layers;
}

/** The bent support leg is drawn behind the crosswise ankle; the hands pull the supporting thigh toward the body. */
function reclinedFigureFour(pulled: boolean): Layer[] {
	const layers = backdrop();
	const leftHip: Pt = [43, 43], rightHip: Pt = [57, 43];
	const supportKnee: Pt = pulled ? [56, 51] : [56, 60];
	const supportAnkle: Pt = pulled ? [64, 70] : [62, 74];
	const crossedKnee: Pt = pulled ? [28, 45] : [28, 52];
	const crossedAnkle: Pt = offset(supportKnee, -2, -1);
	layers.push(body([39, 23], [61, 23], leftHip, rightHip), ...face([50, 13]));
	layers.push(...leg(rightHip, supportKnee, supportAnkle, offset(supportAnkle, 5, 1)));
	layers.push(...leg(leftHip, crossedKnee, crossedAnkle, offset(crossedAnkle, 5, 0)));
	layers.push(focusRegion(between(leftHip, crossedKnee, 0.1), between(leftHip, crossedKnee, 0.58), 4.2));
	const grip = between(rightHip, supportKnee, 0.7);
	layers.push(...arm([39, 23], [35, 38], offset(grip, -5, -1)));
	layers.push(...arm([61, 23], [69, 38], offset(grip, 5, -1)));
	layers.push(motion([76, 57], [76, 47]));
	return layers;
}

/** Close-up of axial head rotation; the shoulders and horizontal eye line remain level. */
function neckRotation(turned: boolean): Layer[] {
	const nose = turned ? 64 : 50;
	const brow = turned ? 58 : 50;
	const rightEdge = turned ? 69 : 66;
	const earRadius = turned ? 0.9 : 3.1;
	return [
		path('M18 72Q18 56 34 53L42 50L58 50L66 53Q82 56 82 72Z', { fill: shirt, stroke: line, width: 1.25 }),
		path('M43 40L43 53Q50 59 57 53L57 40Z', { fill: skin, stroke: line, width: 1.1 }),
		focusRegion([46, 44], [49, 52], 3.8),
		disk([34, 34], 3.4, skin),
		disk([turned ? 62.5 : 66, 34], earRadius, skin),
		path(`M50 13Q66 13 66 30L${rightEdge} 35Q66 38 63 40Q61 49 50 49Q37 49 34 35Q31 13 50 13Z`,
			{ fill: skin, stroke: line, width: 1.25 }),
		path(`M34 33Q30 12 50 12Q66 12 66 29Q57 27 ${turned ? 60 : 50} 22Q44 32 34 33Z`, { fill: hair }),
		stroke([[brow - (turned ? 4.4 : 6), 31], [brow - (turned ? 2.5 : 3.5), 31]], line, 1.1),
		stroke([[brow + (turned ? 1.3 : 3.5), 31], [brow + (turned ? 2.5 : 6), 31]], line, 1.1),
		path(`M${nose - 2} 31Q${nose - 1} 35 ${nose + (turned ? 3 : 1)} 35L${nose - 1} 37`,
			{ stroke: line, width: 0.9 }),
		path(`M${brow - 3} 42Q${brow} 43 ${brow + 3} 42`, { stroke: line, width: 0.85 }),
		path('M35 8Q50 -1 65 8', { stroke: accent, width: 1.45, marker: 'url(#motion-arrow)' })
	];
}

export const bodyDetails: Record<string, DetailDef> = {
	'neck-rotation': { frames: [neckRotation(false), neckRotation(true)], still: 1, dur: 4, illustratedSide: 'left' },
	'reclined-twist': { frames: [reclinedTwist(false), reclinedTwist(true)], still: 1, dur: 4, illustratedSide: 'right' },
	'reclined-figure-four': { frames: [reclinedFigureFour(false), reclinedFigureFour(true)], still: 1, dur: 4, illustratedSide: 'right' },
	'happy-baby': { frames: [happyBaby(false), happyBaby(true)], still: 1, dur: 4 },
	frog: { frames: [frog(false), frog(true)], still: 1, dur: 4 },
	'ninety-ninety': { frames: [hipSwitch(-1), hipSwitch(0), hipSwitch(1)], still: 0, dur: 4 },
	'thread-needle': { frames: [threadNeedle(false), threadNeedle(true)], still: 1, dur: 3, illustratedSide: 'left' },
	'band-supine-abduction': { frames: [bentKneeBand(false), bentKneeBand(true)], still: 1, dur: 3 },
	'band-straight-leg-abduction': { frames: [straightLegBand(false), straightLegBand(true)], still: 1, dur: 3 },
	'band-plank': { frames: [bandPlank(false), bandPlank(true)], still: 1, dur: 3 },
	'band-glute-bridge': { frames: [bandBridge(false), bandBridge(true)], still: 1, dur: 3 },
	'prone-retraction': { frames: [proneRetraction(false), proneRetraction(true)], still: 1, dur: 3 },
	'supine-chest-opener': { frames: [chestOpener(false), chestOpener(true)], still: 1, dur: 4 },
	'sidelying-external-rotation': { frames: [sideRotation(false), sideRotation(true)], still: 1, dur: 4, illustratedSide: 'right' },
	'band-wall-press': { frames: [serratusWallPress(false), serratusWallPress(true)], still: 1, dur: 3 },
	'band-chest-press': { frames: [chestPress(false), chestPress(true)], still: 1, dur: 3 },
	'ankle-circles': ankleDetail,
	'lying-ankle-circles': ankleDetail
};
