import { fitLayers, frameOrder, type Layer, type Pt, type Rendered } from './figure.ts';
import type { Side } from '../types.ts';

type Path = Extract<Layer, { tag: 'path' }>;

/** Detailed SVG artwork uses the same path layers, camera and clock as poses. */
export interface DetailDef {
	frames: Layer[][];
	still?: number;
	loop?: boolean;
	dur?: number;
	illustratedSide?: Side;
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
	return [stroke(d, line, width + 1.5), stroke(d, color, width)];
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
			return { ...layer, d: def.frames.map((frame) => (frame[index] as Path).d[0]) };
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
	/** Rotation about the forearm: 0 is palm facing the viewer, 180 is the back. */
	yaw?: number;
	/** Rotation of the whole hand about the wrist in the picture plane. */
	angle?: number;
	/** Thumb tip in palm coordinates, independent of the four fingers. */
	thumb?: Pt;
	touchFinger?: number;
	ballBetween?: boolean;
	band?: 'all' | 'fingers' | 'thumb';
	ball?: { at: Pt; radius: number };
	dumbbell?: boolean;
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
	const layers: Layer[] = [
		...outlined(polyline([forearmEnd, wrist]), skin, 13),
		path(`M${p(-6, 2)}Q${p(-11, -7)} ${p(-11, -16)}Q${p(-10, -22)} ${p(0, -23)}Q${p(11, -22)} ${p(12, -15)}Q${p(12, -6)} ${p(6, 2)}Z`,
			{ fill: skin, stroke: line, width: 1.1 })
	];

	const bases: Pt[] = [[-8.5, -19.5], [-2.6, -21], [3.4, -20], [9, -17.5]];
	const lengths = [[9, 6, 4.3], [10, 7, 5], [9.5, 6.5, 4.4], [7.4, 4.8, 3.4]];
	const widths = [5.2, 5.5, 5.1, 4.5];
	const joints = bases.map(([bx, by], i) => {
		const flex = frame.fingers?.[i] ?? frame.flex ?? straight;
		const spread = rad((frame.spread ?? 0) * (i - 1.5));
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

	if (frame.ball && !frame.ballBetween) {
		layers.push(disk(project(...frame.ball.at, 5), frame.ball.radius, ball));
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
	if (frame.ball && frame.ballBetween) {
		const a = joints[0][2], b = joints[1][2];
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
	detail.frames.forEach((layers) => layers.push(arrow('M81 53q7 -10 0 -23', true)));
	return detail;
}

function forearmRotation(from: number, to: number, dumbbell = false): DetailDef {
	const grip = dumbbell ? wristGrip : {};
	const detail = hands([
		{ ...grip, yaw: from, angle: 90 },
		{ ...grip, yaw: (from + to) / 2, angle: 90 },
		{ ...grip, yaw: to, angle: 90 }
	], { still: 2 }, true);
	detail.frames.forEach((layers) => layers.push(arrow(from < to ? 'M39 20q10 -7 20 0' : 'M59 20q-10 -7 -20 0')));
	return detail;
}

/** The assisting hand remains in contact with the fingers during the stretch. */
function assistedWrist(yaw: number, hold = false): DetailDef {
	const artwork = (angle: number): Layer[] => {
		const wrist: Pt = [37, 36];
		const hand = handArtwork({ yaw, angle, flex: hold ? [20, 15, 0] : straight }, wrist, [8, 36]);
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
	return { frames: [artwork(hold ? 90 : 106), artwork(hold ? 90 : 145)], still: 1, dur: 3.6, illustratedSide: 'right' };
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
function proneArms(kind: 'Y' | 'T' | 'W'): Layer[] {
	const layers: Layer[] = [
		{ tag: 'rect', x: 30, y: 2, w: 40, h: 76, rx: 5, fill: 'var(--ill-mat)' },
		{ tag: 'rect', x: 41, y: 5, w: 18, h: 12, rx: 2, fill: 'var(--ill-sole)' },
		...outlined('M45 48L43 73', pants, 8),
		...outlined('M55 48L57 73', pants, 8),
		...outlined('M43 70L39 75', 'var(--ill-shoe)', 5),
		...outlined('M57 70L61 75', 'var(--ill-shoe)', 5),
		path('M39 25Q38 18 45 19L55 19Q62 18 61 25L58 46Q50 54 42 46Z', { fill: shirt, stroke: line, width: 1.2 }),
		disk([50, 14], 5.7, hair),
		path('M44 30Q45 35 48 37M56 30Q55 35 52 37', { stroke: line, width: 0.9, opacity: 0.6 })
	];
	const positions: Record<typeof kind, [Pt, Pt]> = {
		Y: [[29, 16], [16, 5]],
		T: [[22, 26], [7, 26]],
		W: [[26, 30], [30, 15]]
	};
	for (const side of [-1, 1]) {
		const mirror = ([x, y]: Pt): Pt => side === -1 ? [x, y] : [100 - x, y];
		const [elbow, hand] = positions[kind].map(mirror);
		const shoulder = mirror([40, 24]);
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
		{ yaw: 22, flex: straight },
		{ yaw: 22, flex: hook },
		{ yaw: 22, flex: fist, thumb: [-7, -17] },
		{ yaw: 22, flex: tabletop },
		{ yaw: 22, flex: straightFist }
	], { loop: true, still: 0, dur: 6 }),
	'forearm-rotations': forearmRotation(0, 180),
	'finger-band': hands([closedBand, openBand], { still: 1 }),
	'finger-band-half': hands([{ ...closedBand, spread: 4 }, { ...openBand, spread: 8, thumb: [-17, -14] }], { still: 1 }),
	'finger-band-no-thumb': hands([{ ...closedBand, band: 'fingers' }, { ...openBand, band: 'fingers' }], { still: 1 }),
	'finger-band-single': hands(Array.from({ length: 4 }, (_, i) => ({
		...closedBand, fingers: Array.from({ length: 4 }, (_, j) => j === i ? straight : [30, 35, 12] as Flex)
	})), { loop: true, still: 1, dur: 5 }),
	'finger-band-single-lower': hands(Array.from({ length: 4 }, (_, i) => [
		openBand,
		{ ...openBand, fingers: Array.from({ length: 4 }, (_, j) => j === i ? [30, 35, 12] as Flex : straight) }
	]).flat(), { loop: true, still: 1, dur: 6 }),
	'thumb-band': hands([thumbIn, thumbOut], { still: 1 }),
	'thumb-band-extension': hands([{ ...thumbIn, yaw: 40 }, { ...thumbOut, yaw: 40, thumb: [-25, -7] }], { still: 1 }),
	'thumb-band-flexion': hands([thumbOut, { ...thumbIn, thumb: [6, -10] }], { still: 1 }),
	'thumb-opposition': hands(Array.from({ length: 4 }, (_, i) => [
		openBand,
		{ ...closedBand, fingers: Array.from({ length: 4 }, (_, j) => j === i ? [15, 80, 20] as Flex : straight), touchFinger: i }
	]).flat(), { loop: true, still: 1, dur: 6 }),
	'db-wrist-extension': wristLift(135),
	'db-wrist-flexion': wristLift(35, true),
	'db-pronation': forearmRotation(90, 165, true),
	'db-supination': forearmRotation(90, 15, true),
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
		{ spread: 5, fingers: [[30, 35, 0], straight, straight, straight], thumb: [-20, -24], ball: { at: [-12, -30], radius: 5 } },
		{ spread: 5, fingers: [[30, 45, 10], straight, straight, straight], thumb: [-13, -27], ball: { at: [-12, -28], radius: 4 } }
	], { still: 1 }),
	'ball-fingertip-squeeze': hands([
		{ flex: hook, thumb: [-17, -24], ball: { at: [0, -27], radius: 10 } },
		{ flex: [10, 85, 45], thumb: [-10, -24], ball: { at: [0, -27], radius: 8.5 } }
	], { still: 1 }),
	'thumb-tuck': hands([
		{ flex: fist, thumb: [-2, -11], angle: 0 },
		{ flex: fist, thumb: [-2, -11], angle: 18 }
	], { still: 1 }),
	'db-ulnar-deviation': hands([
		{ ...wristGrip, yaw: 0, angle: 90 },
		{ ...wristGrip, yaw: 0, angle: 112 }
	], { still: 1 }, true),
	'db-radial-deviation': hands([
		{ ...wristGrip, yaw: 0, angle: 90 },
		{ ...wristGrip, yaw: 0, angle: 68 }
	], { still: 1 }, true),

	'wrist-flexor': assistedWrist(30),
	'chair-wrist-extension': assistedWrist(30),
	'wrist-extensor': assistedWrist(150),
	'hand-resist-extension': assistedWrist(150, true),
	'hand-resist-flexion': assistedWrist(30, true),
	'finger-flexion-hold': assistedWrist(30, true),
	'prayer-stretch': prayer(false),
	'reverse-prayer': prayer(true),

	'prone-ytw': { frames: [proneArms('Y'), proneArms('T'), proneArms('W')], loop: true, dur: 5, still: 0 }
};

/** Disambiguate existing shared assignments using the stored exercise name. */
export function detailFor(key: string, name?: string): DetailDef | undefined {
	const normalized = name?.trim().toLowerCase();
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
