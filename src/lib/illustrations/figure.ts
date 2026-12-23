/**
 * Pose engine for stretch illustrations.
 *
 * A pose is a set of absolute segment angles (forward kinematics), so every
 * figure shares the same proportions. Angles use dir(θ) = (sin θ, cos θ) in
 * screen space: 0 = down, 90 = right, 180 = up, -90 = left.
 * The figure is grounded on the floor automatically and centred unless placed.
 *
 * The body is drawn as filled, tapered shapes (torso with chest/waist/glutes,
 * muscled limbs, sneakers, hands, T-shirt sleeves) rather than strokes.
 * Each depth group gets a single outline underlay so internal seams vanish and
 * overlapping parts stay readable. Every frame emits the same path commands,
 * so SMIL can interpolate between frames.
 */

export type Pt = [number, number];

export type JointName =
	| 'head'
	| 'neck'
	| 'shoulder'
	| 'farShoulder'
	| 'pelvis'
	| 'elbow'
	| 'hand'
	| 'farElbow'
	| 'farHand'
	| 'knee'
	| 'foot'
	| 'farKnee'
	| 'farFoot';

export interface Angles {
	torso: number;
	/** neck → head direction; defaults to torso */
	head?: number;
	/** Rotation around the vertical head axis, in degrees (front/three-quarter views). */
	headTurn?: number;
	/** Chin tuck/extension in a frontal projection, in degrees. */
	headPitch?: number;
	/** Head translation toward the back of the neck (side view). */
	headRetract?: number;
	/** Rotation of the torso around its vertical axis, in degrees. */
	torsoTurn?: number;
	/** Medial scapular movement shown in rear views, in illustration units. */
	scapula?: number;
	/** spine curve, positive bows toward the front */
	bend?: number;
	arm: number;
	forearm: number;
	farArm: number;
	farForearm: number;
	thigh: number;
	shin: number;
	farThigh: number;
	farShin: number;
	/** foot direction; defaults to perpendicular to the shin, toward the front */
	foot?: number;
	farFoot?: number;
	/** wrist → fingertips; defaults to the forearm, or flat on the floor when the hand is planted */
	palm?: number;
	farPalm?: number;
	/** Surface presented toward the viewer when the hand is open. */
	handSurface?: 'palm' | 'back' | 'edge';
	farHandSurface?: 'palm' | 'back' | 'edge';
	/** shoulders lifted toward the ears (units, ~0–2.5), for shrugs */
	shrug?: number;
	/** Independent shoulder lift, used for one-sided shoulder rolls. */
	nearShrug?: number;
	/** Abdominal expansion in a breathing exercise. */
	breath?: number;
	/**
	 * Foreshortening: segment length as a fraction of full length, for limbs pointing toward or away
	 * from the viewer (e.g. thighs of a figure seated facing out of the picture). A frame that sets it
	 * replaces the whole object.
	 */
	len?: Partial<Record<Segment, number>>;
}

export type Segment = 'torso' | 'arm' | 'forearm' | 'farArm' | 'farForearm' | 'thigh' | 'shin' | 'farThigh' | 'farShin';

export type Prop =
	| { type: 'wall'; at: JointName; dx: number }
	/** Wall directly behind the figure in a front/rear projection. */
	| { type: 'wall-behind' }
	| { type: 'block'; at: JointName; w?: number; dx?: number }
	/** a chair seat under the joint (usually the pelvis); the backrest goes behind the back */
	| { type: 'chair'; at: JointName; dx?: number }
	/**
	 * over: drawn on top of the near leg, e.g. a loop round both knees seen side on.
	 * fixed: the `to` end stays put at that joint's still-frame position plus an offset (a band anchored to a wall).
	 */
	| { type: 'band'; from: JointName; to: JointName; w?: number; over?: boolean; foreground?: boolean; aboveKnees?: boolean; fixed?: { dx: number; dy?: number } }
	/** a towel or strap held between two joints */
	| { type: 'strap'; from: JointName; to: JointName }
	/** FlexBar or rolled towel held in the hand; angle per frame like a dumbbell */
	| { type: 'bar'; at: JointName; angle: number[] }
	/** soft ball squeezed in the hand */
	| { type: 'ball'; at: JointName }
	/** handle direction per frame (same angle convention as limbs) */
	| { type: 'dumbbell'; at: JointName; angle: number[] };

export interface Arrow {
	at: JointName;
	/** path relative to the joint */
	d: string;
	gold?: boolean;
}

export type FigureView = 'side' | 'front' | 'three-quarter' | 'rear';

export interface PoseDef {
	view?: FigureView;
	/** The active limb in the original (unmirrored) drawing. */
	illustratedSide?: 'left' | 'right';
	/** Repeat a contract-relax pattern even though the library classifies it as isometric. */
	contractRelax?: boolean;
	/** which way the front of the body points, relative to the spine */
	facing?: 1 | -1;
	frames: [Angles, ...Partial<Angles>[]];
	/** cycle frames A→B→C→A instead of ping-pong */
	loop?: boolean;
	/** Start a configured rep at the last frame when the authored sequence begins with lowering. */
	repStartAtEnd?: boolean;
	dur?: number;
	/** joint kept at a fixed x across frames */
	anchor?: JointName;
	/** place the anchor joint at this x instead of centring */
	x?: number;
	/** lift the figure off the floor per frame (e.g. a hop) */
	lift?: number[];
	/** frame shown when not animated */
	still?: number;
	mat?: boolean;
	props?: Prop[];
	/** highlighted muscle: a joint or the midpoint of two joints */
	glow?: Array<JointName | [JointName, JointName]>;
	arrows?: Arrow[];
}

export type Layer =
	| {
			tag: 'path';
			d: string[];
			stroke?: string;
			fill?: string;
			width?: number;
			opacity?: number;
			dash?: string;
			cls?: string;
			marker?: string;
			/** part of the body silhouette (used to clip muscle highlights) */
			silhouette?: boolean;
			/** Clip a highlight to the painted body. */
			clip?: boolean;
	  }
	| {
			tag: 'circle';
			cx: number[];
			cy: number[];
			r: number;
			fill: string;
			opacity?: number;
			cls?: string;
			/** clip to the body silhouette */
			clip?: boolean;
	  }
	| { tag: 'rect'; x: number; y: number; w: number; h: number; rx: number; fill: string; opacity?: number };

export interface Rendered {
	layers: Layer[];
	/** A single camera shared by every keyframe. */
	transform: string;
	/** SMIL values helper: indices into the frame arrays, in play order */
	order: number[];
	dur: number;
	still: number;
}

export const FLOOR = 70;
const L = { torso: 19, head: 7, arm: 11, forearm: 10, thigh: 14, shin: 13, foot: 3.6 };
const R = { head: 5.1, hand: 2.3, trunk: 4.3, limb: 2.6 };
/** Outline underlay width, shared by full-body and detailed drawings. */
export const OUTLINE = 1.2;
export const ARROW_WIDTH = 1.65;

const HIGHLIGHT_RADIUS: Record<JointName, number> = {
	head: 3.8, neck: 3.6, shoulder: 4.4, farShoulder: 4.4, pelvis: 5.4,
	elbow: 3, farElbow: 3, hand: 3.2, farHand: 3.2, knee: 3.5, farKnee: 3.5, foot: 3.2, farFoot: 3.2
};

const C = {
	shirt: 'var(--ill-shirt)',
	shirtFar: 'var(--ill-shirt-far)',
	pants: 'var(--ill-body)',
	pantsFar: 'var(--ill-body-far)',
	skin: 'var(--ill-skin)',
	skinFar: 'var(--ill-skin-far, var(--ill-skin))',
	hair: 'var(--ill-hair)',
	shoe: 'var(--ill-shoe)',
	sole: 'var(--ill-sole, #f1f5f9)',
	line: 'var(--ill-line, #0f172a)',
	accent: 'var(--ill-accent)',
	gold: 'var(--ill-gold)',
	mat: 'var(--ill-mat)',
	matEdge: 'var(--ill-mat-edge, var(--ill-mat))',
	wall: 'var(--ill-wall)',
	prop: 'var(--ill-prop, var(--ill-wall))',
	band: 'var(--ill-band)',
	weight: 'var(--ill-weight)',
	strap: 'var(--ill-strap, #c9a46b)',
	bar: 'var(--ill-bar, #2f9e6a)',
	ball: 'var(--ill-ball, #f59e0b)'
};

const rad = (deg: number) => (deg * Math.PI) / 180;
const dir = (deg: number): Pt => [Math.sin(rad(deg)), Math.cos(rad(deg))];
const add = (a: Pt, b: Pt, s = 1): Pt => [a[0] + b[0] * s, a[1] + b[1] * s];
const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const unit = (v: Pt): Pt => {
	const l = Math.hypot(v[0], v[1]);
	return l < 1e-6 ? [0, 1] : [v[0] / l, v[1] / l];
};
/** rotate +90° in screen space */
const perp = (v: Pt): Pt => [-v[1], v[0]];
const n2 = (v: number) => Math.round(v * 100) / 100;
const pt = (p: Pt) => `${n2(p[0])} ${n2(p[1])}`;

interface Skeleton {
	joints: Record<JointName, Pt>;
	spineMid: Pt;
	toe: Pt;
	farToe: Pt;
	hipNear: Pt;
	hipFar: Pt;
	face: Pt;
	up: Pt;
	/** front of the chest (side view) / picture-right (front view) */
	right: Pt;
	shrug: number;
	nearShrug: number;
}

function solve(a: Angles, view: FigureView, facing: 1 | -1): Skeleton {
	const pelvis: Pt = [0, 0];
	const up = dir(a.torso);
	const right: Pt = [-up[1] * facing, up[0] * facing];
	const k = (seg: Segment) => a.len?.[seg] ?? 1;
	const neck = add(pelvis, up, L.torso * k('torso'));
	const bend = a.bend ?? 0;
	const spineMid = add(mid(pelvis, neck), right, bend);

	const front = view !== 'side';
	const quarter = view === 'three-quarter';
	const projectedWidth = Math.max(0.3, Math.abs(Math.cos(rad(a.torsoTurn ?? 0))));
	const sw = front ? 4.6 * projectedWidth : 0;
	const hw = front ? 3 : 0;
	const shrug = a.shrug ?? 0;
	const nearShrug = a.nearShrug ?? shrug;
	const shoulderBase = add(neck, up, shrug - 1.6);
	const shoulder = add(add(shoulderBase, right, sw), up, nearShrug - shrug);
	const farShoulder = add(shoulderBase, right, -sw * (quarter ? 0.55 : 1));
	const hipNear = add(pelvis, right, hw);
	const hipFar = add(pelvis, right, -hw * (quarter ? 0.55 : 1));

	const headDir = dir(a.head ?? a.torso);
	const headFacing: Pt = [-headDir[1] * facing, headDir[0] * facing];
	const head = add(add(neck, headDir, L.head), headFacing, -(a.headRetract ?? 0));
	const elbow = add(shoulder, dir(a.arm), L.arm * k('arm'));
	const hand = add(elbow, dir(a.forearm), L.forearm * k('forearm'));
	const farElbow = add(farShoulder, dir(a.farArm), L.arm * k('farArm'));
	const farHand = add(farElbow, dir(a.farForearm), L.forearm * k('farForearm'));
	const knee = add(hipNear, dir(a.thigh), L.thigh * k('thigh'));
	const foot = add(knee, dir(a.shin), L.shin * k('shin'));
	const farKnee = add(hipFar, dir(a.farThigh), L.thigh * k('farThigh'));
	const farFoot = add(farKnee, dir(a.farShin), L.shin * k('farShin'));
	const footLen = front ? 2.4 : L.foot;
	const toe = add(foot, dir(footAngle(a, 'near', front, facing)), footLen);
	const farToe = add(farFoot, dir(footAngle(a, 'far', front, facing)), footLen);
	const face = headFacing;

	return {
		joints: { head, neck, shoulder, farShoulder, pelvis, elbow, hand, farElbow, farHand, knee, foot, farKnee, farFoot },
		spineMid,
		toe,
		farToe,
		hipNear,
		hipFar,
		face,
		up: headDir,
		right,
		shrug,
		nearShrug
	};
}

function footAngle(a: Angles, side: 'near' | 'far', front: boolean, facing: 1 | -1): number {
	if (side === 'near') return a.foot ?? a.shin + (front ? 30 : 90 * facing);
	return a.farFoot ?? a.farShin + (front ? -30 : 90 * facing);
}

/* ------------------------------------------------------------------ Shapes */

type Cmd = { c: 'M' | 'L' | 'C' | 'Q' | 'Z'; p: Pt[] };
type Shape = Cmd[];

const KAPPA = 0.5523;

function shapeToD(s: Shape): string {
	let d = '';
	for (const cmd of s) d += cmd.c + cmd.p.map(pt).join(' ');
	return d;
}

function mapShape(s: Shape, f: (p: Pt) => Pt): Shape {
	return s.map((c) => ({ c: c.c, p: c.p.map(f) }));
}

/** Semicircular cap from c+n*r round through c+u*r to c-n*r, as two cubics. */
function cap(c: Pt, u: Pt, n: Pt, r: number): Cmd[] {
	const a = add(c, n, r);
	const tip = add(c, u, r);
	const b = add(c, n, -r);
	return [
		{ c: 'C', p: [add(a, u, KAPPA * r), add(tip, n, KAPPA * r), tip] },
		{ c: 'C', p: [add(tip, n, -KAPPA * r), add(b, u, KAPPA * r), b] }
	];
}

interface TaperOpts {
	/** outline width at the middle on the +n / -n side (defaults to straight) */
	wn?: number;
	ws?: number;
	/** where along the segment the bulge sits (0–1) */
	at?: number;
	/** square off the far end (sleeve hems) */
	flatB?: boolean;
}

/** A limb segment: round end at a (radius ra), end at b (radius rb), optional muscle bulges. */
function taper(a: Pt, ra: number, b: Pt, rb: number, o: TaperOpts = {}): Shape {
	const u = unit(sub(b, a));
	const n = perp(u);
	const at = o.at ?? 0.5;
	const m = lerp(a, b, at);
	const base = (ra + rb) / 2;
	const cn = add(m, n, 2 * (o.wn ?? base) - base);
	const cs = add(m, n, -(2 * (o.ws ?? base) - base));
	const s: Shape = [{ c: 'M', p: [add(a, n, ra)] }, { c: 'Q', p: [cn, add(b, n, rb)] }];
	if (o.flatB) {
		const b1 = add(b, n, -rb);
		s.push({ c: 'C', p: [add(add(b, n, rb), u, 0.25), add(b1, u, 0.25), b1] });
	} else s.push(...cap(b, u, n, rb));
	s.push({ c: 'Q', p: [cs, add(a, n, -ra)] });
	s.push(...cap(a, [-u[0], -u[1]], [-n[0], -n[1]], ra));
	s.push({ c: 'Z', p: [] });
	return s;
}

/** Closed smooth curve through points (Catmull-Rom → cubic Béziers). */
function smooth(ps: Pt[]): Shape {
	const n = ps.length;
	const s: Shape = [{ c: 'M', p: [ps[0]] }];
	for (let i = 0; i < n; i++) {
		const p0 = ps[(i - 1 + n) % n];
		const p1 = ps[i];
		const p2 = ps[(i + 1) % n];
		const p3 = ps[(i + 2) % n];
		s.push({
			c: 'C',
			p: [
				[p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6],
				[p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6],
				p2
			]
		});
	}
	s.push({ c: 'Z', p: [] });
	return s;
}

/** Signed area of a polygon; used to keep every shape wound the same way. */
function area(ps: Pt[]): number {
	let a = 0;
	for (let i = 0; i < ps.length; i++) {
		const p = ps[i];
		const q = ps[(i + 1) % ps.length];
		a += p[0] * q[1] - q[0] * p[1];
	}
	return a / 2;
}
/** taper() winds with positive area in screen space; match it. */
const wound = (ps: Pt[]) => (area(ps) < 0 ? [...ps].reverse() : ps);

function shapePoints(s: Shape): Pt[] {
	return s.flatMap((c) => c.p);
}

/* ------------------------------------------------------------------- Body */

type Profile = Array<[t: number, front: number, back: number]>;

// Side view, measured from the spine line toward the chest (front) and back.
const SHIRT_SIDE: Profile = [
	[0.13, 3.3, 3.9],
	[0.3, 3.15, 3.35],
	[0.5, 3.45, 3.5],
	[0.7, 4.25, 3.85],
	[0.85, 3.95, 3.85],
	[0.96, 2.7, 3.2],
	[1.04, 1.7, 2.1]
];
const PANTS_SIDE: Profile = [
	[-0.17, 1.2, 2.2],
	[-0.08, 2.8, 4.3],
	[0.06, 3.35, 4.7],
	[0.24, 3.2, 3.7]
];
// Front view: half widths.
const SHIRT_FRONT: Profile = [
	[0.13, 5.2, 5.2],
	[0.34, 4.75, 4.75],
	[0.55, 5.0, 5.0],
	[0.74, 5.6, 5.6],
	[0.88, 5.8, 5.8],
	[0.96, 5.1, 5.1],
	[1.03, 2.6, 2.6]
];
const PANTS_FRONT: Profile = [
	[-0.16, 2.6, 2.6],
	[-0.06, 5.5, 5.5],
	[0.08, 5.6, 5.6],
	[0.24, 5.0, 5.0]
];

function spineAt(s: Skeleton, t: number): { p: Pt; n: Pt } {
	const p0 = s.joints.pelvis;
	const c = s.spineMid;
	const p2 = s.joints.neck;
	const p: Pt = [
		(1 - t) ** 2 * p0[0] + 2 * t * (1 - t) * c[0] + t * t * p2[0],
		(1 - t) ** 2 * p0[1] + 2 * t * (1 - t) * c[1] + t * t * p2[1]
	];
	const tan = unit([2 * (1 - t) * (c[0] - p0[0]) + 2 * t * (p2[0] - c[0]), 2 * (1 - t) * (c[1] - p0[1]) + 2 * t * (p2[1] - c[1])]);
	// front normal: the same handedness as `right` in solve()
	const r = s.right;
	const n0 = perp(tan);
	const n: Pt = n0[0] * r[0] + n0[1] * r[1] >= 0 ? n0 : [-n0[0], -n0[1]];
	return { p, n };
}

function trunk(s: Skeleton, prof: Profile, rounded: boolean): Shape {
	const fronts: Pt[] = [];
	const backs: Pt[] = [];
	// a shrug lifts the shirt's shoulder line with the shoulder joints
	const lift = (t: number, amount = s.shrug) => (rounded ? 0 : amount * Math.min(1, Math.max(0, (t - 0.7) / 0.26)));
	const up = unit(sub(s.joints.neck, s.joints.pelvis));
	for (const [t, f, b] of prof) {
		const { p, n } = spineAt(s, t);
		fronts.push(add(add(p, n, f), up, lift(t, s.nearShrug)));
		backs.push(add(add(p, n, -b), up, lift(t)));
	}
	const first = prof[0][0];
	const last = prof[prof.length - 1][0];
	const top = add(spineAt(s, last + 0.03).p, up, lift(1, (s.nearShrug + s.shrug) / 2));
	const bottom = spineAt(s, first - (rounded ? 0.03 : 0.005)).p;
	return smooth(wound([...fronts, top, ...backs.reverse(), bottom]));
}

interface Fig {
	parts: Record<string, Shape>;
	bounds: { minX: number; maxX: number; maxY: number };
}

type ArmSide = 'near' | 'far';

function buildFigure(s: Skeleton, a: Angles, view: FigureView, facing: 1 | -1, def: PoseDef, floorY: number): Fig {
	const front = view !== 'side';
	const j = s.joints;
	const parts: Record<string, Shape> = {};

	// Legs: thick at the hip, calf bulge behind the shin.
	const leg = (side: 'near' | 'far') => {
		const hip = side === 'near' ? s.hipNear : s.hipFar;
		const knee = side === 'near' ? j.knee : j.farKnee;
		const ankle = side === 'near' ? j.foot : j.farFoot;
		// +n of a limb is its back (posterior) when facing right
		const post = (w: number, ant: number) => (front ? { wn: (w + ant) / 2, ws: (w + ant) / 2 } : facing === 1 ? { wn: w, ws: ant } : { wn: ant, ws: w });
		parts[side + 'Thigh'] = taper(hip, front ? 3.1 : 3.35, knee, 2.15, post(2.95, 2.9));
		parts[side + 'Shin'] = taper(knee, 2.15, ankle, 1.3, { ...post(2.5, 1.85), at: 0.34 });
		const toe = side === 'near' ? s.toe : s.farToe;
		const fa = dir(footAngle(a, side, front, facing));
		if (front) {
			parts[side + 'Shoe'] = taper(add(ankle, unit(sub(ankle, knee)), 0.2), 1.45, add(toe, fa, 0.2), 1.75);
			parts[side + 'Sole'] = [];
		} else {
			// local frame: x toward the toes, y toward the sole
			const sole = dir(footAngle(a, side, front, facing) - 90 * facing);
			const P = (x: number, y: number): Pt => add(add(ankle, fa, x), sole, y);
			parts[side + 'Shoe'] = smooth(
				wound([P(-1.45, -1.45), P(-1.95, 0.4), P(-1.7, 2.2), P(-0.6, 2.62), P(2.6, 2.62), P(4.35, 2.35), P(4.75, 1.4), P(3.9, 0.55), P(1.9, -0.25), P(0.95, -1.5)])
			);
			parts[side + 'Sole'] = smooth(wound([P(-1.75, 1.75), P(-0.6, 2.62), P(2.6, 2.62), P(4.4, 2.3), P(4.3, 1.7), P(2.6, 1.95), P(-0.5, 1.95)]));
		}
	};
	leg('far');
	leg('near');

	// Arms: short sleeves over a tapered upper arm, forearm, mitten hand (a fist when holding something).
	const holds = new Set<JointName>();
	for (const p of def.props ?? []) {
		if (p.type === 'dumbbell' || p.type === 'bar' || p.type === 'ball') holds.add(p.at);
		if (p.type === 'strap' || p.type === 'band') {
			holds.add(p.from);
			holds.add(p.to);
		}
	}
	const towardHead = Math.sign(j.head[0] - j.pelvis[0]) || facing;
	const arm = (side: ArmSide) => {
		const sh = side === 'near' ? j.shoulder : j.farShoulder;
		const el = side === 'near' ? j.elbow : j.farElbow;
		const wr = side === 'near' ? j.hand : j.farHand;
		const fore = unit(sub(wr, el));
		parts[side + 'Upper'] = taper(sh, 2.2, el, 1.6, { wn: 1.95, ws: 1.95, at: 0.4 });
		parts[side + 'Fore'] = taper(el, 1.6, wr, 1.12, { wn: 1.65, ws: 1.65, at: 0.3 });
		parts[side + 'Sleeve'] = taper(add(sh, unit(sub(el, sh)), -0.35), 2.65, lerp(sh, el, 0.5), 2.2, { flatB: true });
		const palmA = side === 'near' ? a.palm : a.farPalm;
		const name: JointName = side === 'near' ? 'hand' : 'farHand';
		const grip = holds.has(name);
		const planted = !grip && fore[1] > 0.45 && floorY - wr[1] < 3.8
			&& (palmA === undefined || Math.abs(dir(palmA)[1]) < 0.15);
		const hd: Pt = palmA !== undefined ? dir(palmA) : planted ? [towardHead, 0] : fore;
		const base: Pt = planted ? [wr[0] - towardHead * 0.3, wr[1] + 0.8] : add(wr, hd, 0.2);
		const transverse = perp(hd);
		const surface = (side === 'near' ? a.handSurface : a.farHandSurface) ?? 'edge';
		const thumbSide = (side === 'near' ? -1 : 1) * (surface === 'back' ? -1 : 1);
		const thumb: Pt = [transverse[0] * thumbSide, transverse[1] * thumbSide];
		const tip = add(base, hd, grip ? 1.55 : 2.45);
		parts[side + 'Hand'] = taper(base, 1.15, tip, grip ? 1.4 : 1.2);
		const thumbRoot = add(add(base, hd, 0.6), thumb, 0.65);
		const thumbTip = add(add(base, hd, grip ? 1.35 : 1.5), thumb, planted ? 0.9 : 1.35);
		parts[side + 'Thumb'] = taper(thumbRoot, 0.6, thumbTip, 0.48);
		const markStart = add(add(tip, hd, -0.7), thumb, 0.55);
		const markEnd = add(add(tip, hd, -0.4), thumb, -0.5);
		parts[side + 'HandDetail'] = [
			{ c: 'M', p: [markStart] },
			{ c: 'Q', p: [add(tip, hd, surface === 'palm' ? -0.9 : -0.3), markEnd] }
		];
	};
	arm('far');
	arm('near');

	parts.pants = trunk(s, front ? PANTS_FRONT : PANTS_SIDE, true);
	const projectedWidth = Math.max(0.3, Math.abs(Math.cos(rad(a.torsoTurn ?? 0))));
	const shirtProfile: Profile = (front ? SHIRT_FRONT : SHIRT_SIDE).map(([t, f, b]) => {
		const expansion = (a.breath ?? 0) * Math.max(0, 1 - Math.abs(t - 0.34) / 0.24);
		return front ? [t, f * projectedWidth + expansion, b * projectedWidth + expansion] : [t, f + expansion, b];
	});
	parts.shirt = trunk(s, shirtProfile, false);

	// Neck, head, hair, ears
	const hc = j.head;
	const f = s.face;
	const u = s.up;
	parts.neck = taper(add(j.neck, unit(sub(j.neck, j.pelvis)), -1.2), 1.6, add(j.neck, u, 4.2), 1.45);
	const HR = 5.0;
	const pitch = front ? Math.sin(rad(a.headPitch ?? 0)) : 0;
	const headHeight = 1 - Math.abs(pitch) * 0.16;
	const ring = (r: number, from: number, to: number, steps: number) =>
		Array.from({ length: steps }, (_, i) => {
			const deg = from + ((to - from) * i) / (steps - 1);
			return add(hc, add([f[0] * Math.cos(rad(deg)), f[1] * Math.cos(rad(deg))], u, Math.sin(rad(deg)) * headHeight), r);
		});
	const headOutline = ring(HR, 0, 345, 24);
	if (front && view !== 'rear') {
		const yaw = Math.sin(rad(a.headTurn ?? a.torsoTurn ?? (view === 'three-quarter' ? 35 : 0)));
		headOutline[0] = add(add(headOutline[0], f, Math.max(0, yaw) * 0.9), u, -Math.max(0, yaw) * 0.4);
		headOutline[12] = add(add(headOutline[12], f, Math.min(0, yaw) * 0.9), u, Math.min(0, yaw) * 0.4);
	}
	parts.head = smooth(wound(headOutline));
	const hr = HR + 0.45;
	if (view === 'rear') {
		parts.hair = smooth(wound([...ring(hr, 0, 180, 9), add(add(hc, f, -4.2), u, -2.7), add(hc, u, -4.3), add(add(hc, f, 4.2), u, -2.7)]));
		parts.ears = [...taper(add(hc, f, HR - 0.2), 1.05, add(add(hc, f, HR - 0.2), u, -0.8), 0.95), ...taper(add(hc, f, -(HR - 0.2)), 1.05, add(add(hc, f, -(HR - 0.2)), u, -0.8), 0.95)];
	} else if (front) {
		parts.hair = smooth(wound([...ring(hr, 0, 180, 9), add(add(hc, f, -3.6), u, 1.4), add(hc, u, 2.6), add(add(hc, f, 3.6), u, 1.4)]));
		parts.ears = [...taper(add(hc, f, HR - 0.2), 1.05, add(add(hc, f, HR - 0.2), u, -0.8), 0.95), ...taper(add(hc, f, -(HR - 0.2)), 1.05, add(add(hc, f, -(HR - 0.2)), u, -0.8), 0.95)];
	} else {
		parts.hair = smooth(
			wound([
				...ring(hr, 50, 235, 10),
				add(add(hc, f, -2.8), u, -2.2),
				add(add(hc, f, -2.0), u, 0.2),
				add(add(hc, f, -0.4), u, 1.6),
				add(add(hc, f, 2.2), u, 2.2)
			])
		);
		parts.ears = taper(add(add(hc, f, -0.7), u, -0.2), 1.15, add(add(hc, f, -0.6), u, -1.1), 0.95);
	}

	parts.backDetail = [];
	if (view === 'rear') {
		for (const side of [-1, 1]) {
			const medial = (a.scapula ?? 0);
			const B = (x: number, y: number) => add(add(j.neck, s.right, side * (x - medial)), u, -y);
			parts.backDetail.push(
				{ c: 'M', p: [B(4.1, 4.8)] },
				{ c: 'Q', p: [B(3.1, 8.5), B(1.8, 11.6)] },
				{ c: 'Q', p: [B(3.8, 10.6), B(4.6, 8.2)] }
			);
		}
	}
	const facialPoint = (x: number, y: number) => add(add(hc, f, x), u, y * headHeight - pitch * 1.8);
	if (view === 'rear') {
		parts.faceDetail = [];
	} else if (front) {
		const turn = rad(a.headTurn ?? a.torsoTurn ?? (view === 'three-quarter' ? 35 : 0));
		const center = Math.sin(turn) * 2.65;
		const spacing = Math.max(0.45, Math.cos(turn) * 1.65);
		parts.faceDetail = [
			{ c: 'M', p: [facialPoint(center - spacing - 0.28, 0.35)] },
			{ c: 'L', p: [facialPoint(center - spacing + 0.28, 0.35)] },
			{ c: 'M', p: [facialPoint(center + spacing - 0.28, 0.35)] },
			{ c: 'L', p: [facialPoint(center + spacing + 0.28, 0.35)] },
			{ c: 'M', p: [facialPoint(center, 0.05)] },
			{ c: 'Q', p: [facialPoint(center + Math.sin(turn) * 1.8, -0.65), facialPoint(center + 0.1, -1)] },
			{ c: 'M', p: [facialPoint(center - 0.65, -2.05)] },
			{ c: 'Q', p: [facialPoint(center, -2.2), facialPoint(center + 0.65, -2.05)] }
		];
	} else {
		parts.faceDetail = [
			{ c: 'M', p: [facialPoint(2.75, 0.45)] },
			{ c: 'L', p: [facialPoint(3.15, 0.45)] },
			{ c: 'M', p: [facialPoint(3.55, 0.15)] },
			{ c: 'L', p: [facialPoint(4.65, -0.52)] },
			{ c: 'L', p: [facialPoint(3.8, -0.8)] },
			{ c: 'M', p: [facialPoint(3.1, -2)] },
			{ c: 'L', p: [facialPoint(3.75, -2)] }
		];
	}

	// Slightly smaller head proportions give the full figure a more natural adult silhouette.
	for (const name of ['head', 'hair', 'ears', 'faceDetail']) {
		parts[name] = mapShape(parts[name], (p) => add(hc, sub(p, hc), 0.93));
	}

	let minX = Infinity;
	let maxX = -Infinity;
	let maxY = -Infinity;
	for (const [k, shape] of Object.entries(parts)) {
		if (k.endsWith('Sole') || k.endsWith('Detail') || k === 'hair' || k === 'ears') continue;
		for (const p of shapePoints(shape)) {
			minX = Math.min(minX, p[0]);
			maxX = Math.max(maxX, p[0]);
			maxY = Math.max(maxY, p[1]);
		}
	}
	return { parts, bounds: { minX, maxX, maxY } };
}

/** Joint-circle extents of the bare skeleton; only used to tell whether a hand is on the floor. */
function skeletonMaxY(s: Skeleton): number {
	let maxY = -Infinity;
	for (const [name, p] of Object.entries(s.joints) as [JointName, Pt][]) {
		const r = name === 'head' ? R.head : name === 'hand' || name === 'farHand' ? R.hand : ['pelvis', 'neck', 'shoulder', 'farShoulder'].includes(name) ? R.trunk : R.limb;
		maxY = Math.max(maxY, p[1] + r);
	}
	for (const p of [s.toe, s.farToe]) maxY = Math.max(maxY, p[1] + R.limb);
	return maxY;
}

function shift(s: Skeleton, dx: number, dy: number): Skeleton {
	const m = (p: Pt): Pt => [p[0] + dx, p[1] + dy];
	const joints = Object.fromEntries(Object.entries(s.joints).map(([k, v]) => [k, m(v)])) as Skeleton['joints'];
	return { ...s, joints, spineMid: m(s.spineMid), toe: m(s.toe), farToe: m(s.farToe), hipNear: m(s.hipNear), hipFar: m(s.hipFar) };
}

function bandPath(a: Pt, b: Pt, w: number): string {
	const dx = b[0] - a[0];
	const dy = b[1] - a[1];
	const len = Math.hypot(dx, dy) || 1;
	const nx = (-dy / len) * w;
	const ny = (dx / len) * w;
	const m = mid(a, b);
	return `M${pt(a)}Q${pt([m[0] + nx, m[1] + ny])} ${pt(b)}Q${pt([m[0] - nx, m[1] - ny])} ${pt(a)}Z`;
}

export function renderPose(def: PoseDef): Rendered {
	const view = def.view ?? 'side';
	const facing = def.facing ?? 1;
	const front = view !== 'side';
	const base = def.frames[0];
	const angles = def.frames.map((f) => ({ ...base, ...f }) as Angles);
	const anchor = def.anchor ?? 'foot';

	// Weight-bearing feet under a forward-tilted shin (squats, lunges) sit flat rather than perpendicular to the shin.
	if (!front) {
		for (const a of angles) {
			const s = solve(a, view, facing);
			const floorY = skeletonMaxY(s);
			for (const side of ['near', 'far'] as const) {
				const key = side === 'near' ? 'foot' : 'farFoot';
				const shin = side === 'near' ? a.shin : a.farShin;
				const ankle = side === 'near' ? s.joints.foot : s.joints.farFoot;
				const tilt = (((shin * facing) % 360) + 540) % 360 - 180;
				if (a[key] === undefined && tilt > 4 && tilt < 75 && floorY - ankle[1] < 4) a[key] = 90 * facing;
			}
		}
	}
	const raw = angles.map((a) => solve(a, view, facing));
	const figs = raw.map((s, i) => buildFigure(s, angles[i], view, facing, def, skeletonMaxY(s)));
	const b0 = figs[0].bounds;
	const dx0 = def.x !== undefined ? def.x - raw[0].joints[anchor][0] : 50 - (b0.minX + b0.maxX) / 2;
	const anchorX = raw[0].joints[anchor][0] + dx0;
	const offsets = raw.map((s, i) => [anchorX - s.joints[anchor][0], FLOOR - 0.3 - figs[i].bounds.maxY - (def.lift?.[i] ?? 0)] as Pt);
	const sk = raw.map((s, i) => shift(s, offsets[i][0], offsets[i][1]));
	const parts = figs.map((fg, i) => {
		const [dx, dy] = offsets[i];
		const out: Record<string, Shape> = {};
		for (const [k, v] of Object.entries(fg.parts)) out[k] = mapShape(v, (p) => [p[0] + dx, p[1] + dy]);
		return out;
	});

	const P = (fn: (s: Skeleton, i: number) => string) => sk.map(fn);
	const grip = (s: Skeleton, i: number, name: JointName): Pt => {
		if (name !== 'hand' && name !== 'farHand') return s.joints[name];
		const a = angles[i];
		const direction = name === 'hand' ? a.palm ?? a.forearm : a.farPalm ?? a.farForearm;
		return add(s.joints[name], dir(direction), 1.35);
	};
	const J = (name: JointName) => sk.map((s) => s.joints[name]);
	const D = (...names: string[]) => parts.map((ps) => names.map((n) => shapeToD(ps[n])).join(''));
	const layers: Layer[] = [];
	// static scenery and arrows follow the frame shown when not animating
	const restIdx = Math.min(def.still ?? 0, sk.length - 1);
	const rest = sk[restIdx];
	const restBounds = (() => {
		const b = figs[restIdx].bounds;
		const [dx, dy] = offsets[restIdx];
		return { minX: b.minX + dx, maxX: b.maxX + dx };
	})();

	// Scenery
	for (const prop of def.props ?? []) {
		if (prop.type === 'wall-behind') {
			// Keep the complete arm sweep in front of a visible wall, with fixed edges.
			const left = Math.min(...figs.map((fig, i) => fig.bounds.minX + offsets[i][0])) - 4;
			const right = Math.max(...figs.map((fig, i) => fig.bounds.maxX + offsets[i][0])) + 4;
			const top = Math.min(...parts.flatMap((frame) => Object.values(frame).flatMap(shapePoints).map((point) => point[1]))) - 3;
			layers.push({ tag: 'rect', x: left, y: top, w: right - left, h: FLOOR - top, rx: 0.6, fill: C.wall });
			layers.push({ tag: 'path', d: [`M${n2(left)} ${n2(top)}V${FLOOR}H${n2(right)}V${n2(top)}`], stroke: C.prop, width: 0.85, opacity: 0.85 });
		} else if (prop.type === 'wall') {
			const x = rest.joints[prop.at][0] + prop.dx;
			const w = 14;
			const left = prop.dx < 0;
			layers.push({ tag: 'rect', x: n2(left ? x - w : x), y: 4, w, h: FLOOR - 4, rx: 0, fill: C.wall });
			layers.push({ tag: 'path', d: [`M${n2(x)} 4V${FLOOR}`], stroke: C.prop, width: 1.2, opacity: 0.9 });
		} else if (prop.type === 'block') {
			const p = rest.joints[prop.at];
			const w = prop.w ?? 14;
			const top = p[1] + (prop.at === 'pelvis' ? 4.6 : prop.at.toLowerCase().includes('hand') ? 2.3 : 2.6);
			layers.push({ tag: 'rect', x: n2(p[0] + (prop.dx ?? 0) - w / 2), y: n2(top), w, h: n2(FLOOR - top), rx: 1.5, fill: C.prop });
			layers.push({ tag: 'rect', x: n2(p[0] + (prop.dx ?? 0) - w / 2), y: n2(top), w, h: 1.6, rx: 0.8, fill: C.wall });
		} else if (prop.type === 'chair') {
			const p = rest.joints[prop.at];
			const top = n2(p[1] + 4.6);
			if (front) {
				const cx = p[0] + (prop.dx ?? 0);
				layers.push({ tag: 'rect', x: n2(cx - 8), y: n2(top - 21), w: 16, h: 11, rx: 2, fill: C.prop });
				layers.push({ tag: 'path', d: [`M${n2(cx - 9)} ${top}V${FLOOR}M${n2(cx + 9)} ${top}V${FLOOR}M${n2(cx - 7)} ${n2(top - 10)}V${top}M${n2(cx + 7)} ${n2(top - 10)}V${top}`], stroke: C.prop, width: 1.6 });
				layers.push({ tag: 'path', d: [`M${n2(cx - 10.5)} ${top}H${n2(cx + 10.5)}`], stroke: C.prop, width: 2.6 });
				continue;
			}
			const back = -facing;
			const cx = p[0] + (prop.dx ?? 0);
			const x0 = cx + back * 7.5;
			const x1 = cx - back * 7.5;
			const seat = `M${n2(x0)} ${top}H${n2(x1)}`;
			const legs = `M${n2(x0 - back * 0.6)} ${top}V${FLOOR}M${n2(x1 + back * 0.6)} ${top}V${FLOOR}`;
			const rest_ = `M${n2(x0)} ${top}L${n2(x0 + back * 1.6)} ${n2(top - 19)}`;
			layers.push({ tag: 'path', d: [legs], stroke: C.prop, width: 1.6 });
			layers.push({ tag: 'path', d: [rest_], stroke: C.prop, width: 1.9 });
			layers.push({ tag: 'path', d: [`M${n2(x0 + back * 0.95)} ${n2(top - 11)}L${n2(x0 + back * 1.5)} ${n2(top - 18)}`], stroke: C.prop, width: 3.4 });
			layers.push({ tag: 'path', d: [seat], stroke: C.prop, width: 2.6 });
		}
	}
	const sceneryEnd = layers.length;
	const shadowRx = n2(Math.max(8, (restBounds.maxX - restBounds.minX) / 2 + 2));
	const scx = (restBounds.minX + restBounds.maxX) / 2;

	/** One outlined depth group: outline underlay of every shape, then the fills. */
	const group = (items: Array<[string, string] | [string, string, 'nooutline']>) => {
		const outlined = items.filter((it) => it[2] !== 'nooutline').map((it) => it[0]);
		layers.push({ tag: 'path', d: D(...outlined), fill: C.line, stroke: C.line, width: OUTLINE, silhouette: true });
		for (const [name, fill] of items) layers.push({ tag: 'path', d: D(name), fill });
	};

	const bandContact = (s: Skeleton, i: number, name: JointName, aboveKnees?: boolean): Pt => {
		if (aboveKnees && (name === 'knee' || name === 'farKnee')) {
			return lerp(s.joints[name], name === 'knee' ? s.hipNear : s.hipFar, 0.24);
		}
		return grip(s, i, name);
	};
	const band = (prop: Extract<Prop, { type: 'band' }>): Layer => ({
		tag: 'path',
		d: P((s, i) => {
			const end: Pt = prop.fixed ? [rest.joints[prop.to][0] + prop.fixed.dx, rest.joints[prop.to][1] + (prop.fixed.dy ?? 0)] : bandContact(s, i, prop.to, prop.aboveKnees);
			return bandPath(bandContact(s, i, prop.from, prop.aboveKnees), end, prop.w ?? 2.4);
		}),
		stroke: C.band,
		width: prop.foreground ? 1.4 : 1.8,
		fill: 'none'
	});

	const flatView = view === 'front' || view === 'rear';
	const pantsFar = flatView ? C.pants : C.pantsFar;
	const shirtFar = flatView ? C.shirt : C.shirtFar;
	const skinFar = flatView ? C.skin : C.skinFar;
	const armGroup = (side: ArmSide) => {
		const skin = side === 'near' ? C.skin : skinFar;
		group([
			[side + 'Upper', skin],
			[side + 'Fore', skin],
			[side + 'Hand', skin],
			[side + 'Thumb', skin],
			[side + 'Sleeve', side === 'near' ? C.shirt : shirtFar]
		]);
		layers.push({ tag: 'path', d: D(side + 'HandDetail'), stroke: C.line, width: 0.27, opacity: 0.65 });
	};
	const shoeGroup = (side: ArmSide) => {
		if (front) group([[side + 'Shoe', C.shoe]]);
		else group([[side + 'Shoe', C.shoe], [side + 'Sole', C.sole, 'nooutline']]);
	};

	if (front) {
		group([
			['farThigh', pantsFar],
			['farShin', pantsFar],
			['nearThigh', C.pants],
			['nearShin', C.pants],
			['pants', C.pants]
		]);
		shoeGroup('far');
		shoeGroup('near');
		for (const prop of def.props ?? []) if (prop.type === 'band' && !prop.over && !prop.foreground) layers.push(band(prop));
		group([['shirt', C.shirt]]);
		if (view === 'rear') layers.push({ tag: 'path', d: D('backDetail'), stroke: C.line, width: 0.45, opacity: 0.65 });
		for (const prop of def.props ?? []) if (prop.type === 'band' && prop.over && !prop.foreground && view !== 'rear') layers.push(band(prop));
		group([
			['ears', C.skinFar],
			['neck', C.skin],
			['head', C.skin],
			['hair', C.hair, 'nooutline']
		]);
		layers.push({ tag: 'path', d: D('faceDetail'), stroke: C.line, width: 0.4 });
		if (view === 'rear') for (const prop of def.props ?? []) if (prop.type === 'band' && prop.over && !prop.foreground) layers.push(band(prop));
		armGroup('far');
	} else {
		group([
			['farThigh', pantsFar],
			['farShin', pantsFar]
		]);
		shoeGroup('far');
		armGroup('far');
		// Bands sit between far and near limbs
		for (const prop of def.props ?? []) if (prop.type === 'band' && !prop.over && !prop.foreground) layers.push(band(prop));
		group([
			['pants', C.pants],
			['nearThigh', C.pants],
			['nearShin', C.pants]
		]);
		shoeGroup('near');
		for (const prop of def.props ?? []) if (prop.type === 'band' && prop.over && !prop.foreground) layers.push(band(prop));
		group([['shirt', C.shirt]]);
		group([
			['neck', C.skin],
			['head', C.skin],
			['hair', C.hair, 'nooutline'],
			['ears', C.skinFar, 'nooutline']
		]);
		layers.push({ tag: 'path', d: D('faceDetail'), stroke: C.line, width: 0.4 });
	}

	// Near arm on top, gripping any dumbbell
	for (const prop of def.props ?? []) {
		if (prop.type !== 'bar') continue;
		const d = sk.map((s, i) => {
			const a = prop.angle[Math.min(i, prop.angle.length - 1)] * (Math.PI / 180);
			const u: Pt = [Math.sin(a), Math.cos(a)];
			const p = grip(s, i, prop.at);
			return `M${pt(add(p, u, -3))}L${pt(add(p, u, 10))}`;
		});
		layers.push({ tag: 'path', d, stroke: C.line, width: 4.4 });
		layers.push({ tag: 'path', d, stroke: C.bar, width: 3 });
	}
	armGroup('near');
	for (const prop of def.props ?? []) {
		if (prop.type !== 'dumbbell') continue;
		const ends = sk.map((s, i) => {
			const a = prop.angle[Math.min(i, prop.angle.length - 1)] * (Math.PI / 180);
			const d: Pt = [Math.sin(a), Math.cos(a)];
			const n: Pt = [-d[1], d[0]];
			const p = grip(s, i, prop.at);
			return { a: add(p, d, -3.6), b: add(p, d, 3.6), n };
		});
		layers.push({ tag: 'path', d: ends.map((e) => `M${pt(e.a)}L${pt(e.b)}`), stroke: C.weight, width: 1.4 });
		layers.push({
			tag: 'path',
			d: ends.map((e) => `M${pt(add(e.a, e.n, 2.4))}L${pt(add(e.a, e.n, -2.4))}M${pt(add(e.b, e.n, 2.4))}L${pt(add(e.b, e.n, -2.4))}`),
			stroke: C.weight,
			width: 2.8
		});
	}

	// Straps sit on top so the towel reads even when it runs behind the body
	for (const prop of def.props ?? []) {
		if (prop.type === 'strap') layers.push({ tag: 'path', d: P((s, i) => `M${pt(grip(s, i, prop.from))}L${pt(grip(s, i, prop.to))}`), stroke: C.strap, width: 2.2 });
	}
	for (const prop of def.props ?? []) {
		if (prop.type !== 'ball') continue;
		const pts = J(prop.at);
		layers.push({ tag: 'circle', cx: pts.map((p) => n2(p[0] + 1.4)), cy: pts.map((p) => n2(p[1] - 0.4)), r: 3.2, fill: C.line });
		layers.push({ tag: 'circle', cx: pts.map((p) => n2(p[0] + 1.4)), cy: pts.map((p) => n2(p[1] - 0.4)), r: 2.6, fill: C.ball });
	}

	// Compact joint regions and elongated muscle regions follow the anatomy
	// through each keyframe. Clip them to the painted body.
	for (const target of def.glow ?? []) {
		const style = { fill: 'url(#ill-glow)', cls: 'muscle-highlight', clip: true };
		if (Array.isArray(target)) {
			const d = P((s) => {
				const start = s.joints[target[0]];
				const end = s.joints[target[1]];
				const radius = Math.min(4.7, Math.max(2.2, Math.hypot(...sub(end, start)) * 0.24));
				return shapeToD(taper(lerp(start, end, 0.2), radius, lerp(start, end, 0.8), radius * 0.85));
			});
			layers.push({ tag: 'path', d, ...style });
		} else {
			const points = J(target);
			layers.push({ tag: 'circle', cx: points.map((p) => n2(p[0])), cy: points.map((p) => n2(p[1])), r: HIGHLIGHT_RADIUS[target], ...style });
		}
	}

	// A band held across outstretched wrists must remain visible over the arms.
	for (const prop of def.props ?? []) if (prop.type === 'band' && prop.foreground) layers.push(band(prop));

	for (const a of def.arrows ?? []) {
		const p = rest.joints[a.at];
		layers.push({
			tag: 'path',
			d: [relPath(a.d, p)],
			stroke: a.gold ? C.gold : C.accent,
			width: ARROW_WIDTH,
			cls: 'motion-indicator',
			marker: a.gold ? 'url(#motion-gold-arrow)' : 'url(#motion-arrow)'
		});
	}

	// Fit the full motion envelope once, including equipment and arrowheads.
	// Clipped muscle highlights cannot extend the visible envelope.
	const bounds = layerBounds(layers);
	const left = Math.min(bounds.minX - 2, scx - shadowRx);
	const right = Math.max(bounds.maxX + 2, scx + shadowRx);
	const width = right - left;
	const ground: Layer[] = def.mat
		? [
			{ tag: 'rect', x: left, y: FLOOR - 1.4, w: width, h: 3.6, rx: 1.8, fill: C.matEdge, opacity: 0.9 },
			{ tag: 'rect', x: left, y: FLOOR - 1.4, w: width, h: 2.4, rx: 1.2, fill: C.mat }
		]
		: [{ tag: 'path', d: [`M${n2(left)} ${FLOOR + 0.6}H${n2(right)}`], stroke: C.mat, width: 1.2, opacity: 0.7 }];
	ground.push({
		tag: 'path',
		d: [`M${n2(scx - shadowRx)} ${FLOOR}a${shadowRx} 2 0 1 0 ${n2(shadowRx * 2)} 0a${shadowRx} 2 0 1 0 ${n2(-shadowRx * 2)} 0`],
		fill: 'var(--ill-shadow)'
	});
	layers.splice(sceneryEnd, 0, ...ground);
	const groundBounds = layerBounds(ground);
	const framed = {
		minX: Math.min(bounds.minX, groundBounds.minX),
		minY: Math.min(bounds.minY, groundBounds.minY),
		maxX: Math.max(bounds.maxX, groundBounds.maxX),
		maxY: Math.max(bounds.maxY, groundBounds.maxY)
	};
	const transform = frameTransform(framed);

	const n = sk.length;
	const order = frameOrder(n, def.loop);
	return { layers, transform, order, dur: def.dur ?? 3.2, still: def.still ?? 0 };
}

/** Translate a path whose first command is a relative-style `M x y` to an absolute joint position. */
function relPath(d: string, p: Pt): string {
	return d.replace(/^M\s*(-?[\d.]+)[\s,]+(-?[\d.]+)/, (_, x, y) => `M${n2(p[0] + Number(x))} ${n2(p[1] + Number(y))}`);
}

/**
 * Conservative extents for the path commands emitted by the engine. Bézier
 * control points bound the whole curve, including interpolated keyframes.
 * All arcs emitted here have axis-aligned ellipses.
 */
function pathPoints(d: string): Pt[] {
	const points: Pt[] = [];
	let current: Pt = [0, 0];
	let start: Pt = current;
	for (const match of d.matchAll(/([MLCQHVAZmlcqhvaz])([^A-Za-z]*)/g)) {
		const [, command, args] = match;
		const values = (args.match(/-?\d*\.?\d+/g) ?? []).map(Number);
		const origin: Pt = command === command.toLowerCase() ? current : [0, 0];
		const type = command.toUpperCase();
		if (type === 'Z') {
			current = start;
		} else if (type === 'H') {
			current = [origin[0] + values[0], current[1]];
		} else if (type === 'V') {
			current = [current[0], origin[1] + values[0]];
		} else if (type === 'A') {
			const [rx0, ry0, , large, sweep, x, y] = values;
			const end = add(origin, [x, y]);
			// SVG enlarges radii when necessary to span the endpoints.
			const half = sub(mid(current, end), end);
			const factor = Math.max(1, Math.hypot(half[0] / rx0, half[1] / ry0));
			const rx = rx0 * factor;
			const ry = ry0 * factor;
			const distance = (half[0] / rx) ** 2 + (half[1] / ry) ** 2;
			const offset = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (1 - distance) / distance));
			const center = add(mid(current, end), [offset * rx * half[1] / ry, -offset * ry * half[0] / rx]);
			points.push(add(center, [-rx, -ry]), add(center, [rx, ry]));
			current = end;
		} else {
			for (let i = 0; i < values.length; i += 2) {
				current = add(origin, [values[i], values[i + 1]]);
				points.push(current);
			}
			if (type === 'M') start = current;
		}
		points.push(current);
	}
	return points;
}

function layerBounds(layers: Layer[]) {
	const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
	function include([x, y]: Pt, radius = 0) {
		bounds.minX = Math.min(bounds.minX, x - radius);
		bounds.minY = Math.min(bounds.minY, y - radius);
		bounds.maxX = Math.max(bounds.maxX, x + radius);
		bounds.maxY = Math.max(bounds.maxY, y + radius);
	}
	for (const layer of layers) {
		if (layer.tag === 'rect') {
			include([layer.x, layer.y]);
			include([layer.x + layer.w, layer.y + layer.h]);
		} else if (layer.tag === 'circle') {
			if (!layer.clip) layer.cx.forEach((x, i) => include([x, layer.cy[i]], layer.r));
		} else if (!layer.clip) {
			// Allow for the arrow marker and its contrasting edge at either end.
			const radius = layer.marker ? 5 : (layer.width ?? 0) / 2;
			for (const frame of layer.d) {
				for (const point of pathPoints(frame)) include(point, radius);
			}
		}
	}
	return bounds;
}

/** Fit dedicated artwork with the same padding and camera as full figures. */
export function fitLayers(layers: Layer[]): string {
	return frameTransform(layerBounds(layers));
}

function frameTransform(bounds: ReturnType<typeof layerBounds>): string {
	const padding = 4;
	const scale = Math.min(1.65, (100 - padding * 2) / (bounds.maxX - bounds.minX), (80 - padding * 2) / (bounds.maxY - bounds.minY));
	const cx = (bounds.minX + bounds.maxX) / 2;
	const cy = (bounds.minY + bounds.maxY) / 2;
	return `translate(50 40) scale(${scale}) translate(${-cx} ${-cy})`;
}

export function frameOrder(count: number, loop?: boolean): number[] {
	const forward = [...Array(count).keys()];
	return loop ? [...forward, 0] : [...forward, ...forward.slice(0, -1).reverse()];
}
