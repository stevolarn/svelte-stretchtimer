import { ARROW_WIDTH, OUTLINE, fitLayers, frameOrder, type Layer, type Pt, type Rendered } from './figure.ts';
import type { Side } from '../types.ts';

type Path = Extract<Layer, { tag: 'path' }>;

/** Detailed SVG artwork uses the same path layers, camera and clock as poses. */
export interface DetailDef {
	frames: Layer[][];
	still?: number;
	loop?: boolean;
	dur?: number;
	illustratedSide?: Side;
	/** Each configured repetition can demonstrate a distinct movement pattern. */
	repCycles?: number[][];
	peakHold?: number;
}

const skin = 'var(--ill-skin)';
const line = 'var(--ill-line)';
const band = 'var(--ill-band)';
const ball = 'var(--ill-ball, #f59e0b)';
const weight = 'var(--ill-weight)';
const shirt = 'var(--ill-shirt)';
const pants = 'var(--ill-body)';
const hair = 'var(--ill-hair)';
const accent = 'var(--ill-accent)';
const gold = 'var(--ill-gold)';

const rad = (angle: number) => angle * Math.PI / 180;
const pt = ([x, y]: Pt) => `${x.toFixed(2)} ${y.toFixed(2)}`;
const add = (p: Pt, q: Pt): Pt => [p[0] + q[0], p[1] + q[1]];
const path = (d: string, style: Omit<Path, 'tag' | 'd'>): Path => ({ tag: 'path', d: [d], ...style });
const polyline = (points: Pt[]) => points.map((point, i) => (i ? 'L' : 'M') + pt(point)).join('');
const stroke = (d: string, color: string, width: number): Path => path(d, { stroke: color, width });

function outlined(d: string, color: string, width: number): Path[] {
	return [stroke(d, line, width + OUTLINE), stroke(d, color, width)];
}

function disk(center: Pt, radius: number, color: string, edge = line): Path {
	const [x, y] = center;
	return path(`M${pt([x - radius, y])}a${radius} ${radius} 0 1 0 ${radius * 2} 0a${radius} ${radius} 0 1 0 ${-radius * 2} 0Z`,
		{ fill: color, stroke: edge, width: 1 });
}

function arrow(d: string, force = false): Path {
	return path(d, { stroke: force ? gold : accent, width: 1.5, marker: force ? 'url(#motion-gold-arrow)' : 'url(#motion-arrow)' });
}

export function renderDetail(def: DetailDef): Rendered {
	const layers = def.frames[0].map((layer, index): Layer => {
		if (layer.tag === 'path') {
			return { ...layer, width: layer.marker ? ARROW_WIDTH : layer.width, d: def.frames.map((frame) => (frame[index] as Path).d[0]) };
		}
		// Rectangles and circles are stationary scenery in detailed artwork.
		return layer;
	});
	return {
		layers,
		transform: fitLayers(layers),
		order: frameOrder(def.frames.length, def.loop),
		dur: def.dur ?? 3.2,
		still: def.still ?? 0
	};
}

type Flex = [number, number, number];
interface HandFrame {
	flex?: Flex;
	fingers?: Flex[];
	spread?: number;
	fingerSpread?: number[];
	/** Rotation about the forearm: 0 is palm facing the viewer, 180 is the back. */
	yaw?: number;
	/** Rotation of the whole hand about the wrist in the picture plane. */
	angle?: number;
	/** Thumb tip in palm coordinates, independent of the four fingers. */
	thumb?: Pt;
	touchFinger?: number;
	ballBetween?: boolean;
	ballPinch?: boolean;
	band?: 'all' | 'fingers' | 'thumb';
	ball?: { at: Pt; radius: number };
	dumbbell?: boolean;
	/** An off-centre grip with the heavily loaded end along this screen angle. */
	endWeight?: number;
	/** Compact area of emphasis in close-up artwork. */
	highlight?: 'forearm' | 'palm' | 'thumb';
}

const straight: Flex = [0, 0, 0];
const hook: Flex = [0, 90, 55];
const fist: Flex = [65, 85, 40];
const tabletop: Flex = [85, 0, 0];
const straightFist: Flex = [65, 70, 0];

function handArtwork(frame: HandFrame, wrist: Pt = [50, 58], forearmEnd: Pt = [50, 77]): Layer[] {
	const yaw = rad(frame.yaw ?? 0);
	const angle = rad(frame.angle ?? 0);
	// Orthographic view with a slight tilt so flexed digits can be seen over the palm.
	const project = (x: number, y: number, z = 0): Pt => {
		const across = x * Math.cos(yaw) + z * Math.sin(yaw);
		const vertical = y + z * 0.22;
		return add(wrist, [across * Math.cos(angle) - vertical * Math.sin(angle), across * Math.sin(angle) + vertical * Math.cos(angle)]);
	};
	const p = (x: number, y: number, z = 0) => pt(project(x, y, z));
	const dx = forearmEnd[0] - wrist[0], dy = forearmEnd[1] - wrist[1];
	const length = Math.hypot(dx, dy) || 1;
	const forearmPoint = (t: number, across: number): Pt => [
		wrist[0] + dx * t - dy / length * across,
		wrist[1] + dy * t + dx / length * across
	];
	const layers: Layer[] = [
		path(`M${pt(forearmPoint(0, 5.6))}Q${pt(forearmPoint(0.5, 8.2))} ${pt(forearmPoint(1, 7.5))}Q${pt(forearmPoint(1 + 5.5 / length, 0))} ${pt(forearmPoint(1, -7.5))}Q${pt(forearmPoint(0.5, -8.2))} ${pt(forearmPoint(0, -5.6))}Z`,
			{ fill: skin, stroke: line, width: 1 }),
		path(`M${p(-6, 2)}Q${p(-11, -7)} ${p(-11, -16)}Q${p(-10, -22)} ${p(0, -23)}Q${p(11, -22)} ${p(12, -15)}Q${p(12, -6)} ${p(6, 2)}Z`,
			{ fill: skin, stroke: line, width: 1 })
	];

	const highlight = frame.highlight ?? (frame.dumbbell || frame.endWeight !== undefined ? 'forearm' : frame.band === 'thumb' ? 'thumb' : frame.band || frame.ball ? 'palm' : undefined);
	if (highlight === 'forearm') {
		layers.push(path(polyline([forearmPoint(0.24, 0), forearmPoint(0.72, 0)]), { stroke: 'var(--ill-target)', width: 5, opacity: 0.48 }));
	} else if (highlight === 'thumb') {
		layers.push(path(`M${p(-8, -5)}Q${p(-10, -9)} ${p(-6, -14)}Q${p(-1, -11)} ${p(-3, -6)}Z`, { fill: 'var(--ill-target)', opacity: 0.44 }));
	} else if (highlight === 'palm') {
		layers.push(path(`M${p(-7, -10)}Q${p(-5, -16)} ${p(5, -16)}Q${p(8, -12)} ${p(5, -9)}Q${p(0, -5)} ${p(-7, -10)}Z`, { fill: 'var(--ill-target)', opacity: 0.4 }));
	}

	const bases: Pt[] = [[-8.5, -19.5], [-2.6, -21], [3.4, -20], [9, -17.5]];
	const lengths = [[9, 6, 4.3], [10, 7, 5], [9.5, 6.5, 4.4], [7.4, 4.8, 3.4]];
	const widths = [5.2, 5.5, 5.1, 4.5];
	const joints = bases.map(([bx, by], i) => {
		const flex = frame.fingers?.[i] ?? frame.flex ?? straight;
		const spread = rad(frame.fingerSpread?.[i] ?? (frame.spread ?? 0) * (i - 1.5));
		let x = bx, y = by, z = 0, bend = 0;
		const points = [project(x, y, z)];
		for (let j = 0; j < 3; j++) {
			bend += rad(flex[j]);
			const flat = lengths[i][j] * Math.cos(bend);
			x += flat * Math.sin(spread);
			y -= flat * Math.cos(spread);
			z += lengths[i][j] * Math.sin(bend);
			points.push(project(x, y, z));
		}
		return points;
	});
	const thumbTip = frame.thumb ?? [-17, -15];
	const thumbPoints = [project(-8, -7), project(-13, -10, 2), frame.touchFinger === undefined ? project(thumbTip[0], thumbTip[1], 3) : joints[frame.touchFinger][3]];

	if (frame.ball && !frame.ballBetween && !frame.ballPinch) {
		layers.push(disk(project(...frame.ball.at, 5), frame.ball.radius, ball));
	}
	if (frame.endWeight !== undefined) {
		const theta = rad(frame.endWeight);
		const axis: Pt = [Math.cos(theta), Math.sin(theta)];
		const perpendicular: Pt = [-axis[1], axis[0]];
		const center = project(0, -15, 7);
		const point = (distance: number, width = 0): Pt => add(center, [axis[0] * distance + perpendicular[0] * width, axis[1] * distance + perpendicular[1] * width]);
		layers.push(...outlined(polyline([point(-7), point(25)]), weight, 3.2));
		layers.push(...outlined(polyline([point(-6, -6), point(-6, 6)]), weight, 5));
		layers.push(...outlined(polyline([point(23, -9), point(23, 9)]), weight, 8));
	}
	if (frame.dumbbell) {
		// The handle runs through the curled fingers; the plates remain exposed.
		layers.push(...outlined(polyline([project(-22, -15, 7), project(22, -15, 7)]), weight, 3.2));
		layers.push(...outlined(polyline([project(19, -23, 7), project(19, -7, 7)]), weight, 6));
	}
	// Palm creases and dorsal knuckle/tendon lines distinguish facing directions.
	const palmFacing = Math.cos(yaw) >= 0;
	const crease = palmFacing
		? `M${p(-8, -11, 1)}Q${p(-3, -17, 1)} ${p(7, -14, 1)}M${p(-5, -7, 1)}Q${p(0, -10, 1)} ${p(4, -9, 1)}`
		: `M${p(-7, -17, -1)}Q${p(-5, -10, -1)} ${p(-3, -5, -1)}M${p(5, -17, -1)}Q${p(3, -10, -1)} ${p(2, -5, -1)}`;
	layers.push(path(crease, { stroke: line, width: 0.7, opacity: 0.55 }));

	for (let i = 0; i < joints.length; i++) {
		const points = joints[i];
		layers.push(...outlined(polyline(points), skin, widths[i]));
		// Two short transverse joint folds; orientation follows the digit.
		for (let j = 1; j <= 2; j++) {
			const at = points[j], next = points[j + 1];
			const dx = next[0] - at[0], dy = next[1] - at[1];
			const length = Math.hypot(dx, dy) || 1;
			const cross: Pt = [-dy / length * 1.25, dx / length * 1.25];
			layers.push(path(polyline([add(at, cross), add(at, [-cross[0], -cross[1]])]), { stroke: line, width: 0.55, opacity: 0.5 }));
		}
	}
	layers.push(...outlined(polyline(thumbPoints), skin, 5.8));
	if (frame.dumbbell) {
		layers.push(...outlined(polyline([project(-19, -23, 7), project(-19, -7, 7)]), weight, 6));
	}
	if (frame.ball && (frame.ballBetween || frame.ballPinch)) {
		const [a, b] = frame.ballPinch ? [joints[0][3], thumbPoints[2]] : [joints[0][2], joints[1][2]];
		layers.push(disk([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], frame.ball.radius, ball));
	}

	if (frame.band) {
		const contacts = joints.map((points) => points[1]);
		const anchor = thumbPoints[1];
		const tips = frame.band === 'thumb' ? [anchor, contacts[0]]
			: frame.band === 'all' ? [anchor, ...contacts] : contacts;
		layers.push(path(polyline([...tips, tips[0]]), { stroke: band, width: 1.75 }));
		for (const contact of tips) {
			layers.push(path(`M${pt(add(contact, [-3, 0]))}q3 -2 6 0q-3 2 -6 0Z`, { stroke: band, width: 1.15 }));
		}
	}
	return layers;
}

function hands(frames: HandFrame[], options: Omit<DetailDef, 'frames'> = {}, horizontal = false): DetailDef {
	return {
		...options,
		illustratedSide: 'right',
		frames: frames.map((frame) => horizontal
			? handArtwork(frame, [43, 40], [8, 40])
			: handArtwork(frame))
	};
}

const openBand: HandFrame = { spread: 13, thumb: [-21, -13], band: 'all' };
const closedBand: HandFrame = { spread: 1, thumb: [-12, -16], band: 'all' };
const thumbIn: HandFrame = { spread: 3, thumb: [-12, -16], band: 'thumb' };
const thumbOut: HandFrame = { ...thumbIn, thumb: [-23, -11] };
const wristGrip: HandFrame = { flex: fist, thumb: [-5, -17], dumbbell: true };

function wristLift(yaw: number, neutralStill = false): DetailDef {
	const detail = hands([
		{ ...wristGrip, yaw, angle: 111 },
		{ ...wristGrip, yaw, angle: 90 },
		{ ...wristGrip, yaw, angle: 69 }
	], { still: neutralStill ? 1 : 2 }, true);
	detail.frames.forEach((layers) => {
		layers.unshift({ tag: 'rect', x: 3, y: 47, w: 41, h: 4, rx: 1, fill: weight, opacity: 0.33 });
		layers.push(arrow('M81 53q7 -10 0 -23', true));
	});
	return detail;
}

function forearmRotation(from: number, to: number, dumbbell = false): DetailDef {
	const grip = dumbbell ? { flex: fist, thumb: [-5, -17] as Pt } : {};
	const detail = hands([from, (from + to) / 2, to].map((yaw) => ({
		...grip, yaw, angle: 90, highlight: 'forearm',
		endWeight: dumbbell ? -90 + (yaw - 90) : undefined
	})), { still: 2 }, true);
	detail.frames.forEach((layers) => layers.push(arrow(from < to ? 'M39 20q10 -7 20 0' : 'M59 20q-10 -7 -20 0')));
	return detail;
}

/** The assisting hand remains in contact with the fingers during the stretch. */
function assistedWrist(yaw: number, hold = false): DetailDef {
	if (hold) return resistedHand(yaw === 150 ? 'extension' : 'flexion');
	const artwork = (angle: number): Layer[] => {
		const wrist: Pt = [37, 36];
		const hand = handArtwork({ yaw, angle, flex: straight, highlight: 'forearm' }, wrist, [8, 36]);
		const direction = rad(angle);
		const contact: Pt = [wrist[0] + Math.sin(direction) * 33, wrist[1] - Math.cos(direction) * 33];
		const assistingWrist = add(contact, [12, -9]);
		hand.push(...outlined(polyline([add(assistingWrist, [18, -9]), assistingWrist, contact]), skin, 10));
		for (const offset of [-2, 1, 4]) {
			hand.push(...outlined(polyline([assistingWrist, add(contact, [-2, offset])]), skin, 3.8));
		}
		hand.push(arrow(`M${pt(add(contact, [-9, -12]))}v8`, true));
		return hand;
	};
	return { frames: [artwork(106), artwork(145)], still: 1, dur: 3.6, illustratedSide: 'right' };
}

/** Show the counter-hand above or below the working hand according to force. */
function counterHand(layers: Layer[], contact: Pt, fromBelow: boolean, direction = 1) {
	const offset = fromBelow ? 10 : -10;
	const wrist = add(contact, [12, offset]);
	layers.push(...outlined(polyline([add(wrist, [18, offset]), wrist, contact]), skin, 9));
	for (const finger of [-3, 0, 3]) {
		layers.push(...outlined(polyline([wrist, add(contact, [finger, 0])]), skin, 3.2));
	}
	layers.push(arrow(`M${pt(add(contact, [-8, direction > 0 ? -8 : 8]))}v${direction * 10}`, true));
}

function resistedHand(kind: 'extension' | 'flexion' | 'ulnar' | 'radial' | 'finger'): DetailDef {
	const yaw = kind === 'extension' ? 150 : kind === 'flexion' || kind === 'finger' ? 30 : 90;
	const upward = kind !== 'ulnar';
	const frame = handArtwork({ yaw, angle: 90, flex: [20, 15, 0], highlight: kind === 'finger' ? 'palm' : 'forearm' }, [36, 40], [8, 40]);
	frame.unshift({ tag: 'rect', x: 3, y: 47, w: 36, h: 4, rx: 1, fill: 'var(--ill-weight)', opacity: 0.33 });
	const contact: Pt = [kind === 'finger' ? 71 : 58, upward ? 35 : 45];
	counterHand(frame, contact, !upward, upward ? -1 : 1);
	return { frames: [frame], still: 0, dur: 3, illustratedSide: 'right' };
}

/** A light dumbbell is lifted with the other hand, then lowered independently.
 * The assisting hand moves away during the final low frame. */
function assistedLower(yaw: number): DetailDef {
	const wrist: Pt = [35, 40];
	const artwork = (angle: number, assistance = true): Layer[] => {
		const frame = handArtwork({ ...wristGrip, yaw, angle }, wrist, [8, 40]);
		frame.unshift({ tag: 'rect', x: 3, y: 47, w: 35, h: 4, rx: 1, fill: 'var(--ill-weight)', opacity: 0.33 });
		const theta = rad(angle);
		const contact: Pt = assistance
			? add(wrist, [Math.sin(theta) * 18, -Math.cos(theta) * 18 + 6])
			: [73, 62];
		const assistingWrist = add(contact, [13, 8]);
		frame.push(...outlined(polyline([add(assistingWrist, [17, 9]), assistingWrist, contact]), skin, 9));
		for (const offset of [-3, 0, 3]) frame.push(...outlined(polyline([assistingWrist, add(contact, [offset, 0])]), skin, 3.4));
		frame.push(arrow('M73 18q10 10 0 25', true));
		return frame;
	};
	return { frames: [artwork(111), artwork(90), artwork(69), artwork(90, false), artwork(111, false)], still: 2, repCycles: [[0, 1, 2, 3, 4]], dur: 5, illustratedSide: 'right' };
}

function deviation(radial: boolean): DetailDef {
	const frames = [180, radial ? 158 : 202].map((angle) => {
		const frame = handArtwork({ flex: fist, thumb: [-5, -17], yaw: 0, angle, endWeight: (radial ? 0 : 180) + angle - 180 }, [50, 36], [50, 5]);
		frame.push(arrow(radial ? 'M79 65v-13' : 'M21 65v-13', true));
		return frame;
	});
	return { frames, still: 1, dur: 3, illustratedSide: 'right' };
}

function bandWristExtension(): DetailDef {
	const frames = [111, 90, 69].map((angle) => {
		const frame = handArtwork({ flex: fist, thumb: [-5, -17], yaw: 150, angle, highlight: 'forearm' }, [35, 35], [8, 35]);
		frame.unshift({ tag: 'rect', x: 3, y: 42, w: 35, h: 4, rx: 1, fill: weight, opacity: 0.33 });
		const theta = rad(angle);
		const grip = add([35, 35], [Math.sin(theta) * 15, -Math.cos(theta) * 15]);
		frame.push(path(polyline([grip, [57, 72], add(grip, [5, 2])]), { stroke: band, width: 2 }));
		frame.push(arrow('M77 44v-15', true));
		return frame;
	});
	return { frames, still: 2, dur: 4, illustratedSide: 'right' };
}

/** Use a close-up and the assisting hand to show the precise tissue being stretched. */
function smallStretch(kind: 'ulnar' | 'thumb' | 'interossei' | 'lumbrical'): DetailDef {
	const frames = [false, true].map((stretched) => {
		const wrist: Pt = [48, 58];
		const frame: HandFrame = kind === 'ulnar' ? { yaw: 180, angle: stretched ? 22 : 0 }
			: kind === 'thumb' ? { thumb: stretched ? [-25, -9] : [-17, -15], yaw: 0 }
			: kind === 'interossei' ? { yaw: 180, fingerSpread: stretched ? [-16, 1, 2, 3] : [-3, 1, 2, 3] }
			: { yaw: 30, flex: stretched ? [-15, 90, 55] : hook };
		const layers = handArtwork(frame, wrist, [48, 76]);
		const contact: Pt = kind === 'thumb' ? add(wrist, [stretched ? -25 : -17, stretched ? -9 : -15])
			: kind === 'interossei' ? [52, 22] : kind === 'lumbrical' ? [50, 32] : [stretched ? 59 : 48, 30];
		const side = kind === 'thumb' ? -1 : 1;
		const assistingWrist = add(contact, [side * 12, 10]);
		layers.push(...outlined(polyline([add(assistingWrist, [side * 14, 10]), assistingWrist, contact]), skin, 9));
		for (const offset of [-3, 0, 3]) layers.push(...outlined(polyline([assistingWrist, add(contact, [offset, 0])]), skin, 3.4));
		layers.push(arrow(kind === 'thumb' ? 'M39 46h-12' : kind === 'interossei' ? 'M47 18h-10' : kind === 'lumbrical' ? 'M56 41v-9' : 'M41 21h12', true));
		if (kind === 'interossei') layers.push(arrow('M59 18h10', true));
		return layers;
	});
	return { frames, still: 1, dur: 3.4, illustratedSide: 'right' };
}

function wristCircles(): DetailDef {
	const frames = [0, 15, 0, -15, 0, 16, -16].map((angle, i) => {
		const wrist: Pt = [50, 45];
		const offset = i === 2 ? -5 : i === 4 ? 5 : 0;
		const center = add(wrist, [offset, 0]);
		const frame = [
			...handArtwork({ yaw: 55, flex: hook, angle: -90 + angle }, add(center, [5, 0]), [93, 52]),
			...handArtwork({ yaw: 125, flex: hook, angle: 90 + angle }, add(center, [-5, 0]), [7, 52]),
			arrow('M40 18q13 -9 22 0q5 8 -8 14')
		];
		return frame;
	});
	return { frames, still: 0, loop: true, dur: 6 };
}

function tylerTwist(reverse: boolean): DetailDef {
	const direction = reverse ? -1 : 1;
	const frames = [0, 1].map((twisted) => {
		const wrist: Pt = [43, 50];
		const grip: Pt = [59, 50];
		const topGrip: Pt = [59 + direction * twisted * 6, 23];
		const frame: Layer[] = [
			...outlined(polyline([add(topGrip, [23, -4]), add(topGrip, [10, -4]), topGrip]), skin, 10),
			...outlined(polyline([add(grip, [0, 12]), grip, topGrip, add(topGrip, [0, -10])]), 'var(--ill-band)', 7),
			...handArtwork({ flex: fist, yaw: reverse ? 25 : 155, angle: 90 + direction * (twisted ? -12 : 12), highlight: 'forearm' }, wrist, [8, 50]),
		];
		for (const offset of [-3, 0, 3]) frame.push(...outlined(polyline([add(topGrip, [6, -3]), add(topGrip, [offset, 3])]), skin, 3.5));
		frame.push(arrow(reverse ? 'M73 35q-9 -12 -21 -3' : 'M47 35q9 -12 21 -3', true));
		return frame;
	});
	return { frames, still: 1, dur: 5, illustratedSide: 'right' };
}

function prayer(reverse: boolean): DetailDef {
	const artwork = (offset: number): Layer[] => {
		const y = (reverse ? 24 : 51) + offset;
		const angle = reverse ? 180 : 0;
		return [
			...handArtwork({ yaw: 75, angle, thumb: [-10, -13] }, [47.5, y], [14, reverse ? 18 : 62]),
			...handArtwork({ yaw: 105, angle, thumb: [-10, -13] }, [52.5, y], [86, reverse ? 18 : 62]),
			arrow(reverse ? 'M29 34h10' : 'M26 39v12', true),
			arrow(reverse ? 'M71 34h-10' : 'M74 39v12', true)
		];
	};
	return { frames: [artwork(0), artwork(reverse ? 0 : 7)], still: 1, dur: 3.4 };
}

/** Overhead drawing of prone arm shapes, with the head and lower body fixed. */
function proneArms(kind: 'Y' | 'T' | 'W', lifted: boolean): Layer[] {
	const layers: Layer[] = [
		{ tag: 'rect', x: 30, y: 2, w: 40, h: 76, rx: 5, fill: 'var(--ill-mat)' },
		{ tag: 'rect', x: 41, y: 5, w: 18, h: 12, rx: 2, fill: 'var(--ill-sole)' },
		...outlined('M45 48L43 73', pants, 8),
		...outlined('M55 48L57 73', pants, 8),
		...outlined('M43 70L39 75', 'var(--ill-shoe)', 5),
		...outlined('M57 70L61 75', 'var(--ill-shoe)', 5),
		path('M39 25Q38 18 45 19L55 19Q62 18 61 25L58 46Q50 54 42 46Z', { fill: shirt, stroke: line, width: 1.2 }),
		disk([50, 14], 5.7, hair),
		path('M43 29Q45 34 48 38M57 29Q55 34 52 38', { stroke: 'var(--ill-target)', width: 3.8, opacity: 0.48 }),
		path('M44 30Q45 35 48 37M56 30Q55 35 52 37', { stroke: line, width: 0.9, opacity: 0.6 })
	];
	const positions: Record<typeof kind, [Pt, Pt]> = {
		Y: [[29, 16], [16, 5]],
		T: [[22, 26], [7, 26]],
		W: [[26, 30], [30, 15]]
	};
	for (const side of [-1, 1]) {
		const mirror = ([x, y]: Pt): Pt => side === -1 ? [x, y] : [100 - x, y];
		const [groundElbow, groundHand] = positions[kind].map(mirror);
		const elbow = add(groundElbow, [0, lifted ? -1.4 : 0]);
		const hand = add(groundHand, [0, lifted ? -3 : 0]);
		const shoulder = mirror([40, 24]);
		layers.push(path(polyline([shoulder, add(groundElbow, [0, 2]), add(groundHand, [0, 3])]), { stroke: line, width: 6.5, opacity: 0.18 }));
		layers.push(...outlined(polyline([shoulder, elbow, hand]), skin, 5.6));
		const sleeve: Pt = [shoulder[0] + (elbow[0] - shoulder[0]) * 0.55, shoulder[1] + (elbow[1] - shoulder[1]) * 0.55];
		layers.push(stroke(polyline([shoulder, sleeve]), shirt, 6.2));
		const end: Pt = [hand[0] + (hand[0] - elbow[0]) * 0.13, hand[1] + (hand[1] - elbow[1]) * 0.13];
		layers.push(...outlined(polyline([hand, end]), skin, 4.4));
	}
	layers.push(arrow('M35 36h10', true), arrow('M65 36h-10', true));
	return layers;
}

export const details: Record<string, DetailDef> = {
	'tendon-glides': hands([
		{ yaw: 22, highlight: 'palm', flex: straight },
		{ yaw: 22, highlight: 'palm', flex: hook },
		{ yaw: 22, highlight: 'palm', flex: fist, thumb: [-7, -17] },
		{ yaw: 22, highlight: 'palm', flex: tabletop },
		{ yaw: 22, highlight: 'palm', flex: straightFist }
	], { loop: true, still: 0, dur: 6 }),
	'forearm-rotations': forearmRotation(0, 180),
	'finger-band': hands([closedBand, openBand], { still: 1 }),
	'finger-band-half': hands([{ ...closedBand, spread: 4 }, { ...openBand, spread: 8, thumb: [-17, -14] }], { still: 1 }),
	'finger-band-no-thumb': hands([{ ...closedBand, band: 'fingers' }, { ...openBand, band: 'fingers' }], { still: 1 }),
	'finger-band-single': hands(Array.from({ length: 4 }, (_, i) => [
		{ ...closedBand, flex: [30, 35, 12] as Flex },
		{ ...closedBand, fingers: Array.from({ length: 4 }, (_, j) => j === i ? straight : [30, 35, 12] as Flex) }
	]).flat(), { loop: true, still: 1, dur: 5, repCycles: [[0, 1, 0], [2, 3, 2], [4, 5, 4], [6, 7, 6]] }),
	'finger-band-single-lower': hands(Array.from({ length: 4 }, (_, i) => [
		{ ...openBand, fingers: Array.from({ length: 4 }, (_, j) => j === i ? [30, 35, 12] as Flex : straight) },
		openBand
	]).flat(), { loop: true, still: 1, dur: 6, repCycles: [[0, 1, 0], [2, 3, 2], [4, 5, 4], [6, 7, 6]] }),
	'thumb-band': hands([thumbIn, thumbOut], { still: 1 }),
	'thumb-band-extension': hands([{ ...thumbIn, yaw: 40 }, { ...thumbOut, yaw: 40, thumb: [-25, -7] }], { still: 1 }),
	'thumb-band-flexion': hands([thumbOut, { ...thumbIn, thumb: [6, -10] }], { still: 1 }),
	'thumb-opposition': hands(Array.from({ length: 4 }, (_, i) => [
		openBand,
		{ ...closedBand, fingers: Array.from({ length: 4 }, (_, j) => j === i ? [15, 80, 20] as Flex : straight), touchFinger: i }
	]).flat(), { loop: true, still: 1, dur: 6, repCycles: [[0, 1, 0], [2, 3, 2], [4, 5, 4], [6, 7, 6]] }),
	'db-wrist-extension': wristLift(135),
	'db-wrist-flexion': wristLift(35, true),
	'db-pronation': forearmRotation(90, 165, true),
	'db-supination': forearmRotation(90, 15, true),
	'db-pronation-hold': { ...forearmRotation(90, 165, true), still: 1 },
	'db-supination-hold': { ...forearmRotation(90, 15, true), still: 1 },
	'db-wrist-extension-eccentric': assistedLower(135),
	'db-wrist-flexion-eccentric': assistedLower(35),
	'ball-squeeze': hands([
		{ flex: [20, 25, 15], ball: { at: [0, -14], radius: 11 }, thumb: [-17, -12] },
		{ flex: fist, ball: { at: [0, -14], radius: 9.5 }, thumb: [-6, -14] }
	], { still: 1 }),
	'ball-finger-squeeze': hands([
		{ spread: 26, ballBetween: true, ball: { at: [0, 0], radius: 5 } },
		{ spread: 18, ballBetween: true, ball: { at: [0, 0], radius: 4 } }
	], { still: 1 }),
	'ball-thumb-press': hands([
		{ ball: { at: [-1, -12], radius: 9 }, thumb: [-18, -12] },
		{ ball: { at: [-1, -12], radius: 8 }, thumb: [-6, -12] }
	], { still: 1 }),
	'ball-pinch': hands([
		{ spread: 5, thumb: [-22, -31], ballPinch: true, ball: { at: [0, 0], radius: 5 } },
		{ spread: 5, thumb: [-17, -34], ballPinch: true, ball: { at: [0, 0], radius: 4 } }
	], { still: 1 }),
	'ball-fingertip-squeeze': hands([
		{ flex: hook, thumb: [-17, -24], ball: { at: [0, -27], radius: 10 } },
		{ flex: [10, 85, 45], thumb: [-10, -24], ball: { at: [0, -27], radius: 8.5 } }
	], { still: 1 }),
	'thumb-tuck': hands([
		{ flex: fist, thumb: [-2, -11], angle: 0 },
		{ flex: fist, thumb: [-2, -11], angle: 18 }
	], { still: 1 }),
	'db-ulnar-deviation': deviation(false),
	'db-radial-deviation': deviation(true),
	'band-wrist-extension': bandWristExtension(),
	'tyler-twist': tylerTwist(false),
	'reverse-tyler-twist': tylerTwist(true),
	'wrist-circles': wristCircles(),
	'ulnar-deviator-stretch': smallStretch('ulnar'),
	'thumb-flexor-stretch': smallStretch('thumb'),
	'interossei-stretch': smallStretch('interossei'),
	'lumbrical-stretch': smallStretch('lumbrical'),

	'wrist-flexor': assistedWrist(30),
	'chair-wrist-extension': assistedWrist(30),
	'wrist-extensor': assistedWrist(150),
	'hand-resist-extension': assistedWrist(150, true),
	'hand-resist-flexion': assistedWrist(30, true),
	'finger-flexion-hold': resistedHand('finger'),
	'hand-resist-ulnar': resistedHand('ulnar'),
	'hand-resist-radial': resistedHand('radial'),
	'prayer-stretch': prayer(false),
	'reverse-prayer': prayer(true),

	'prone-ytw': { frames: (['Y', 'T', 'W'] as const).flatMap((kind) => [proneArms(kind, false), proneArms(kind, true)]), loop: true, dur: 5, still: 1, repCycles: [[0, 1, 0], [2, 3, 2], [4, 5, 4]] }
};

/** Disambiguate existing shared assignments using the stored exercise name. */
export function detailFor(key: string, name?: string): DetailDef | undefined {
	const normalized = name?.trim().toLowerCase();
	if (key === 'db-wrist-extension' && normalized === 'tennis elbow slow lowers') return details['db-wrist-extension-eccentric'];
	if (key === 'db-wrist-flexion' && normalized === 'golfer’s elbow slow lowers') return details['db-wrist-flexion-eccentric'];
	if (key === 'prayer-stretch' && normalized === 'reverse prayer stretch') return details['reverse-prayer'];
	if (key === 'tendon-glides' && normalized === 'forearm rotations') return details['forearm-rotations'];
	if (key === 'finger-band') {
		if (normalized === 'finger spreads (no thumb)') return details['finger-band-no-thumb'];
		if (normalized === 'finger band pulses' || normalized === 'finger band half-open hold') return details['finger-band-half'];
		if (normalized === 'single-finger slow lowers') return details['finger-band-single-lower'];
	}
	if (key === 'db-forearm-rotation') {
		const rotation = details[normalized?.includes('supination') ? 'db-supination' : 'db-pronation'];
		return normalized?.includes('hold') ? { ...rotation, still: 1 } : rotation;
	}
	return details[key];
}
