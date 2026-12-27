import type { Angles, PoseDef } from './figure.ts';

/*
 * Angle cheat sheet: 0 = down, 90 = right, 180 = up, -90 = left.
 * Side-view figures face right unless noted. In front view the "near" limbs
 * are on the right of the picture.
 */

const STAND: Angles = { torso: 180, arm: 4, forearm: 12, farArm: -6, farForearm: 2, thigh: 4, shin: 0, farThigh: -4, farShin: -2 };
const FRONT: Angles = { torso: 180, arm: 16, forearm: 8, farArm: -16, farForearm: -8, thigh: 5, shin: 1, farThigh: -5, farShin: -1 };
/** hands and knees, head to the right */
const FOURS: Angles = { torso: 110, head: 105, arm: 0, forearm: 0, farArm: -4, farForearm: -4, thigh: 0, shin: -90, farThigh: -4, farShin: -90, foot: -90, farFoot: -90 };
/** lying on the back, head to the left */
const SUPINE: Angles = { torso: -90, head: -90, arm: 92, forearm: 90, farArm: 88, farForearm: 90, thigh: 90, shin: 90, farThigh: 90, farShin: 90, foot: 180, farFoot: 180 };
/** lying face down, head to the right */
const PRONE: Angles = { torso: 92, head: 95, arm: 70, forearm: 90, farArm: 66, farForearm: 90, thigh: -90, shin: -90, farThigh: -90, farShin: -90, foot: -90, farFoot: -90 };
/** seated on the floor, legs out front */
const SEATED: Angles = { torso: 178, arm: -12, forearm: -6, farArm: -18, farForearm: -10, thigh: 90, shin: 90, farThigh: 90, farShin: 90, foot: 180, farFoot: 180 };
/** straight-arm plank, head to the right */
const HIGH_PLANK: Angles = { torso: 117, head: 112, arm: 0, forearm: 0, farArm: -3, farForearm: -3, thigh: -63, shin: -63, farThigh: -63, farShin: -63 };
/** forearm plank, head to the right */
const FOREARM_PLANK: Angles = { ...HIGH_PLANK, torso: 104, head: 100, arm: 0, forearm: 90, farArm: -3, farForearm: 88, thigh: -76, shin: -76, farThigh: -76, farShin: -76 };
/** kneeling low lunge, right foot forward */
const LUNGE: Angles = { torso: 178, arm: 20, forearm: 70, farArm: 10, farForearm: 60, thigh: 85, shin: 0, farThigh: -15, farShin: -90, farFoot: -90 };
/** standing split stance */
const SPLIT: Angles = { torso: 180, arm: -25, forearm: 55, farArm: -30, farForearm: 50, thigh: 90, shin: 0, farThigh: -12, farShin: -78, farFoot: 0 };
/** sitting upright on a chair, facing right */
const CHAIR: Angles = { torso: 180, head: 180, arm: 4, forearm: 40, farArm: -2, farForearm: 36, thigh: 90, shin: 0, farThigh: 88, farShin: -2 };
/** Wide front-view stance. */
const WIDE = { thigh: 22, shin: 22, farThigh: -22, farShin: -22 };
const SEAT = [{ type: 'chair' as const, at: 'pelvis' as const }];
/** sitting on a chair facing the viewer: thighs come out of the picture, so they're foreshortened */
const CHAIR_FRONT: Angles = { ...FRONT, thigh: 24, shin: 3, farThigh: -24, farShin: -3, len: { thigh: 0.3, farThigh: 0.3 } };
const DOWN_DOG: Angles = { torso: 50, head: 40, arm: 50, forearm: 50, farArm: 48, farForearm: 48, thigh: -20, shin: -20, farThigh: -22, farShin: -22, foot: 90, farFoot: 90 };

export const poses: Record<string, PoseDef> = {
	/* ---------------------------------------------------------------- Neck */
	'neck-release': {
		view: 'front',
		frames: [{ ...CHAIR_FRONT, head: 168, arm: 146, forearm: -112, farArm: -10, farForearm: -4 }, { head: 150, arm: 134, forearm: -102 }],
		anchor: 'pelvis',
		props: SEAT,
		glow: [['neck', 'farShoulder']],
		arrows: [{ at: 'head', d: 'M-10 -6q4 -7 11 -7', gold: true }]
	},
	'upper-trap': {
		view: 'front',
		frames: [{ ...CHAIR_FRONT, head: 162, headTurn: 24, headPitch: 18, arm: 150, forearm: -118, farArm: 6, farForearm: 0 }, { head: 140, headTurn: 40, headPitch: 30, arm: 128, forearm: -98 }],
		anchor: 'pelvis',
		props: SEAT,
		glow: [['neck', 'farShoulder']],
		arrows: [{ at: 'head', d: 'M-9 -8q5 -6 12 -5', gold: true }]
	},
	'neck-press': {
		view: 'front',
		frames: [{ ...CHAIR_FRONT, head: 180, arm: 110, forearm: -120 }, { head: 175 }],
		anchor: 'pelvis',
		props: SEAT,
		dur: 2,
		glow: ['neck'],
		arrows: [{ at: 'head', d: 'M14 0h-6', gold: true }]
	},
	'neck-circles': {
		view: 'front',
		frames: [{ ...CHAIR_FRONT, head: 150, headPitch: 18 }, { head: 180, headPitch: 55 }, { head: -150, headPitch: 18 }],
		anchor: 'pelvis',
		props: SEAT,
		dur: 4,
		glow: ['neck'],
		arrows: [{ at: 'head', d: 'M-9 4q9 8 18 0' }]
	},

	/* ----------------------------------------------------------- Shoulders */
	'shoulder-rolls': {
		// forward, up, back, down: the shrug carries the shoulders over the top of the circle
		frames: [STAND, { arm: 14, forearm: 18, shrug: 1 }, { arm: 4, forearm: 8, shrug: 2.6 }, { arm: -10, forearm: -4, shrug: 1, bend: 1 }],
		loop: true,
		dur: 2.4,
		glow: ['shoulder'],
		arrows: [{ at: 'shoulder', d: 'M-6 -2a6 6 0 1 1 3 5' }]
	},
	'shrug-and-drop': {
		view: 'front',
		frames: [{ ...FRONT, arm: 4, forearm: 4, farArm: -4, farForearm: -4, shrug: 0 }, { shrug: 2.6 }],
		dur: 2.4,
		still: 1,
		glow: ['neck', 'shoulder', 'farShoulder'],
		arrows: [{ at: 'shoulder', d: 'M6 2v-6' }, { at: 'farShoulder', d: 'M-6 2v-6' }]
	},
	'arm-circles': {
		view: 'three-quarter',
		// A complete projected circle, keeping both elbows straight; return in the reverse direction.
		frames: [
			{ ...FRONT, arm: 90, forearm: 90, farArm: 84, farForearm: 84 },
			{ arm: 135, forearm: 135, farArm: 129, farForearm: 129 },
			{ arm: 180, forearm: 180, farArm: 174, farForearm: 174 },
			{ arm: -135, forearm: -135, farArm: -141, farForearm: -141 },
			{ arm: -90, forearm: -90, farArm: -96, farForearm: -96 },
			{ arm: -45, forearm: -45, farArm: -51, farForearm: -51 },
			{ arm: 0, forearm: 0, farArm: -6, farForearm: -6 },
			{ arm: 45, forearm: 45, farArm: 39, farForearm: 39 },
			{ arm: 90, forearm: 90, farArm: 84, farForearm: 84 }
		],
		dur: 4.8,
		still: 0,
		arrows: [{ at: 'shoulder', d: 'M0 -14a14 14 0 1 1 -10 4' }]
	},
	'wall-angels': {
		view: 'front',
		frames: [
			{ ...FRONT, arm: 92, forearm: 180, farArm: -92, farForearm: 180, handSurface: 'palm', farHandSurface: 'palm' },
			{ arm: 138, forearm: 168, farArm: -138, farForearm: -168 }
		],
		props: [{ type: 'wall-behind' }],
		dur: 3,
		glow: [['shoulder', 'farShoulder']]
	},
	'chest-opener': {
		frames: [
			{ ...STAND, head: 182, arm: -28, forearm: -38, farArm: -32, farForearm: -42 },
			{ head: 188, bend: 1.8, arm: -48, forearm: -58, farArm: -52, farForearm: -62 }
		],
		glow: [['shoulder', 'neck']],
		arrows: [{ at: 'hand', d: 'M3 4q-4 4 -9 3', gold: true }]
	},
	'scapular-squeeze': {
		view: 'rear',
		still: 1,
		frames: [
			{ ...FRONT, arm: 18, forearm: 155, farArm: -18, farForearm: -155, scapula: 0 },
			{ arm: 27, forearm: 162, farArm: -27, farForearm: -162, scapula: 1.2 }
		],
		dur: 2.6,
		glow: ['shoulder', 'farShoulder'],
		arrows: [{ at: 'neck', d: 'M-13 10h8', gold: true }, { at: 'neck', d: 'M13 10h-8', gold: true }]
	},
	'cross-body-shoulder': {
		view: 'front',
		frames: [
			{ ...FRONT, arm: -80, forearm: -84, farArm: 20, farForearm: -148 },
			{ arm: -86, forearm: -90, farArm: 24, farForearm: -142 }
		],
		glow: ['shoulder'],
		arrows: [{ at: 'hand', d: 'M6 -6h-6', gold: true }]
	},
	'overhead-triceps': {
		view: 'front',
		frames: [
			{ ...FRONT, arm: 168, forearm: -20, farArm: -150, farForearm: 85 },
			{ arm: 172, forearm: -12, farArm: -146, farForearm: 80 }
		],
		glow: ['elbow']
	},
	'thread-needle': {
		still: 1,
		frames: [
			{ ...FOURS, arm: 175, forearm: 178, head: 130 },
			{ torso: 100, head: 70, arm: -55, forearm: -90 }
		],
		dur: 3.6,
		mat: true,
		glow: [['shoulder', 'neck']]
	},

	/* --------------------------------------------------------- Arms & wrists */
	'wrist-forearm': {
		frames: [{ ...FOURS, palm: -90, farPalm: -90, handSurface: 'back', farHandSurface: 'back' }, { torso: 120, thigh: -22, farThigh: -26, arm: -14, forearm: -14, farArm: -18, farForearm: -18 }],
		mat: true,
		anchor: 'hand',
		glow: ['hand'],
		arrows: [{ at: 'pelvis', d: 'M-2 -8h-7', gold: true }]
	},
	'wrist-circles': {
		view: 'front',
		frames: [
			{ ...CHAIR_FRONT, arm: 20, forearm: -115, farArm: -20, farForearm: 115 },
			{ forearm: -100, farForearm: 130 },
			{ forearm: -125, farForearm: 105 }
		],
		anchor: 'pelvis',
		props: SEAT,
		loop: true,
		dur: 1.8,
		glow: ['hand'],
		arrows: [{ at: 'hand', d: 'M-4 -6a6 6 0 1 1 -3 9' }]
	},
	'chair-dips': {
		repStartAtEnd: true,
		// hands on the bench edge behind, hips just in front of it; the dip bends the elbows back to 90° and drops the hips
		frames: [
			{ torso: 176, arm: -15, forearm: -15, farArm: -18, farForearm: -18, thigh: 70, shin: 15, farThigh: 68, farShin: 13 },
			{ arm: -95, forearm: 0, farArm: -97, farForearm: -2, thigh: 122, shin: 1, farThigh: 120, farShin: -1 }
		],
		anchor: 'hand',
		dur: 2.4,
		props: [{ type: 'block', at: 'hand', w: 16, dx: -8 }],
		glow: [['shoulder', 'elbow']]
	},

	/* --------------------------------------------------------------- Spine */
	'cat-cow': {
		frames: [
			{ ...FOURS, head: 128, bend: 4 },
			{ head: 55, bend: -5 }
		],
		mat: true,
		dur: 4,
		glow: [['pelvis', 'neck']]
	},
	'childs-pose': {
		frames: [
			{ torso: 80, bend: -1.8, head: 74, arm: 73, forearm: 78, farArm: 75, farForearm: 80, thigh: 55, shin: -90, farThigh: 53, farShin: -90, foot: -90, farFoot: -90 },
			{ torso: 78, bend: -2.2, head: 72, arm: 75, forearm: 80, farArm: 77, farForearm: 82, thigh: 52, farThigh: 50 }
		],
		mat: true,
		dur: 4.5,
		glow: [['pelvis', 'neck']]
	},
	'puppy-pose': {
		frames: [
			{ ...FOURS, torso: 62, head: 80, arm: 95, forearm: 90, farArm: 97, farForearm: 92 },
			{ torso: 58, arm: 98, forearm: 92 }
		],
		mat: true,
		dur: 4,
		glow: ['shoulder']
	},
	'cobra-stretch': {
		still: 1,
		frames: [
			{ ...PRONE, torso: 112, head: 118, arm: -45, forearm: 104, farArm: -47, farForearm: 103 },
			{ torso: 154, head: 158, arm: 35, forearm: 30, farArm: 33, farForearm: 32 }
		],
		anchor: 'pelvis',
		mat: true,
		dur: 4,
		glow: [['pelvis', 'neck']]
	},
	sphinx: {
		frames: [
			{ ...PRONE, torso: 122, head: 128, arm: 0, forearm: 90, farArm: -3, farForearm: 90 },
			{ torso: 128, head: 135 }
		],
		anchor: 'pelvis',
		mat: true,
		dur: 4,
		glow: ['pelvis']
	},
	superman: {
		still: 1,
		frames: [
			{ ...PRONE, torso: 94, head: 98, arm: 96, forearm: 96, farArm: 98, farForearm: 98, thigh: -94, shin: -94, farThigh: -96, farShin: -96 },
			{ torso: 102, head: 106, arm: 108, forearm: 108, farArm: 110, farForearm: 110, thigh: -102, shin: -102, farThigh: -104, farShin: -104 }
		],
		anchor: 'pelvis',
		mat: true,
		glow: [['pelvis', 'neck']]
	},
	'bird-dog': {
		frames: [
			{ ...FOURS, farArm: -2, farForearm: -2, arm: 98, forearm: 98, farThigh: -92, farShin: -92, farFoot: -90 },
			{ arm: 102, forearm: 102, farThigh: -98, farShin: -98 }
		],
		anchor: 'farHand',
		mat: true,
		glow: ['pelvis']
	},
	'standing-side-bend': {
		still: 1,
		view: 'front',
		frames: [
			{ ...FRONT, arm: 178, forearm: 182, farArm: -12, farForearm: -8 },
			{ torso: -162, head: -158, bend: 4, arm: -148, forearm: -128, farArm: -2, farForearm: 6 }
		],
		dur: 3.6,
		glow: [['shoulder', 'pelvis']]
	},
	'seated-twist': {
		view: 'three-quarter',
		still: 1,
		frames: [
			{ ...FRONT, arm: 24, forearm: 30, farArm: 55, farForearm: 82, thigh: 135, shin: 0, foot: 80, farThigh: -75, farShin: 85, farFoot: -80, torsoTurn: 5, headTurn: 5 },
			{ torsoTurn: 40, headTurn: 55, farArm: 58, farForearm: 84 }
		],
		mat: true,
		anchor: 'pelvis',
		glow: [['pelvis', 'neck']],
		arrows: [{ at: 'neck', d: 'M8 -2q-8 -6 -16 0' }]
	},
	'torso-rotations': {
		view: 'front',
		frames: [
			{ ...FRONT, arm: 12, forearm: 15, farArm: -12, farForearm: -15, torsoTurn: 0, headTurn: 0 },
			{ torsoTurn: -45, headTurn: -35, arm: -22, forearm: -78, farArm: -30, farForearm: -58 },
			{ torsoTurn: 0, headTurn: 0, arm: 12, forearm: 15, farArm: -12, farForearm: -15 },
			{ torsoTurn: 45, headTurn: 35, arm: 30, forearm: 58, farArm: 22, farForearm: 78 }
		],
		loop: true,
		dur: 3,
		glow: [['pelvis', 'neck']],
		arrows: [{ at: 'neck', d: 'M-10 6q10 6 20 0' }]
	},
	'thoracic-rotation': {
		view: 'front',
		frames: [
			{ torso: 90, head: 90, arm: 70, forearm: 80, farArm: 30, farForearm: 20, thigh: -112, shin: -70, farThigh: -108, farShin: -66, foot: -150, farFoot: -146, len: { arm: 0.6, forearm: 0.6, farArm: 0.6, farForearm: 0.6, thigh: 0.75, farThigh: 0.75 } },
			{ farArm: 150, farForearm: 175 }
		],
		mat: true,
		anchor: 'pelvis',
		dur: 4,
		glow: ['farShoulder'],
		arrows: [{ at: 'farShoulder', d: 'M-8 -4q6 -8 14 -2' }]
	},
	'reclined-twist': {
		frames: [
			{ ...SUPINE, arm: -96, forearm: -92, farArm: -100, farForearm: -94, thigh: 150, shin: 92, farThigh: 146, farShin: 90, foot: 180, farFoot: 180 },
			{ thigh: 100, shin: 84, farThigh: 98, farShin: 82, foot: 120, farFoot: 120, len: { thigh: 0.55, shin: 0.55, farThigh: 0.5, farShin: 0.5 } }
		],
		mat: true,
		anchor: 'pelvis',
		dur: 4,
		glow: ['pelvis'],
		arrows: [{ at: 'knee', d: 'M2 -6q6 2 6 8' }]
	},
	'knees-to-chest': {
		frames: [
			{ ...SUPINE, head: -100, arm: 140, forearm: 100, farArm: 136, farForearm: 96, thigh: 158, shin: 102, farThigh: 154, farShin: 98, foot: 190, farFoot: 186 },
			{ thigh: -178, shin: 116, farThigh: 178, farShin: 112, arm: 150, forearm: 112 }
		],
		mat: true,
		anchor: 'pelvis',
		dur: 4,
		glow: ['pelvis']
	},
	'happy-baby': {
		frames: [
			{ ...SUPINE, head: -100, thigh: -135, shin: 180, farThigh: -130, farShin: 178, foot: 90, farFoot: 92, arm: 160, forearm: 172, farArm: 156, farForearm: 168 },
			{ thigh: -128, farThigh: -124, arm: 156, forearm: 168 }
		],
		mat: true,
		anchor: 'pelvis',
		dur: 3,
		glow: ['pelvis']
	},
	'legs-up-wall': {
		frames: [
			{ ...SUPINE, thigh: 180, shin: 180, farThigh: 178, farShin: 178, foot: 92, farFoot: 92, arm: -100, forearm: -92, farArm: 96, farForearm: 90 },
			{ arm: -104, forearm: -94 }
		],
		mat: true,
		anchor: 'pelvis',
		dur: 5,
		props: [{ type: 'wall', at: 'foot', dx: 5 }],
		glow: ['pelvis']
	},

	/* ---------------------------------------------------------------- Hips */
	'low-lunge': {
		frames: [LUNGE, { thigh: 95, farThigh: -32, torso: 176 }],
		mat: true,
		glow: [['pelvis', 'farKnee']]
	},
	'hip-flexor-press': {
		frames: [{ ...LUNGE, thigh: 95, farThigh: -32, torso: 176 }, { torso: 178, farThigh: -28 }],
		mat: true,
		contractRelax: true,
		dur: 10,
		glow: [['pelvis', 'farKnee']],
		arrows: [{ at: 'farKnee', d: 'M0 -12v6', gold: true }]
	},
	'couch-stretch': {
		frames: [
			{ ...LUNGE, thigh: 92, farThigh: -6, farShin: -166, farFoot: -90, torso: 172 },
			{ torso: 180, thigh: 98 }
		],
		mat: true,
		anchor: 'farKnee',
		props: [{ type: 'wall', at: 'farKnee', dx: -4 }],
		glow: [['pelvis', 'farKnee']]
	},
	lizard: {
		frames: [
			{ ...LUNGE, torso: 128, head: 110, thigh: 100, shin: -6, farThigh: -62, farShin: -82, arm: 0, forearm: 0, farArm: -2, farForearm: -2 },
			{ torso: 116, head: 100, arm: -20, forearm: 70, farArm: -22, farForearm: 68 }
		],
		mat: true,
		dur: 4,
		glow: ['pelvis']
	},
	'pigeon-pose': {
		frames: [
			{ torso: 170, arm: 8, forearm: 0, farArm: 2, farForearm: -4, thigh: 72, shin: -102, foot: -60, farThigh: -86, farShin: -88, farFoot: -90 },
			{ torso: 118, head: 108, arm: 92, forearm: 92, farArm: 94, farForearm: 94 }
		],
		mat: true,
		anchor: 'pelvis',
		dur: 4,
		glow: ['pelvis']
	},
	'reclined-figure-four': {
		frames: [
			{ ...SUPINE, farThigh: 150, farShin: 90, farFoot: 180, thigh: 100, shin: -145, foot: -60, arm: 132, forearm: 116, farArm: 128, farForearm: 112 },
			{ farThigh: 168, farShin: 104, thigh: 115, shin: -160, arm: 138, forearm: 126 }
		],
		mat: true,
		anchor: 'pelvis',
		glow: ['pelvis']
	},
	'butterfly-stretch': {
		view: 'front',
		frames: [
			{ ...FRONT, torso: 180, arm: 14, forearm: -12, farArm: -14, farForearm: 12, thigh: 64, shin: -68, farThigh: -64, farShin: 68, foot: -100, farFoot: 100 },
			{ thigh: 76, shin: -78, farThigh: -76, farShin: 78 }
		],
		anchor: 'pelvis',
		mat: true,
		glow: [
			['pelvis', 'knee'],
			['pelvis', 'farKnee']
		]
	},
	'butterfly-press': {
		view: 'front',
		frames: [
			{ ...FRONT, arm: 38, forearm: 25, farArm: -38, farForearm: -25, palm: 0, farPalm: 0, thigh: 74, shin: -76, farThigh: -74, farShin: 76, foot: -100, farFoot: 100 },
			{ thigh: 66, shin: -68, farThigh: -66, farShin: 68 }
		],
		anchor: 'pelvis',
		mat: true,
		contractRelax: true,
		dur: 10,
		glow: [
			['pelvis', 'knee'],
			['pelvis', 'farKnee']
		],
		arrows: [
			{ at: 'knee', d: 'M0 2v-7', gold: true },
			{ at: 'farKnee', d: 'M0 2v-7', gold: true }
		]
	},
	frog: {
		frames: [
			{ ...FOURS, torso: 100, head: 100, arm: -16, forearm: 90, farArm: -20, farForearm: 88, thigh: 10, shin: -90, farThigh: 6, farShin: -90 },
			{ torso: 96, head: 96, thigh: -24, farThigh: -28 }
		],
		mat: true,
		anchor: 'knee',
		dur: 4,
		glow: [['pelvis', 'knee']],
		arrows: [{ at: 'pelvis', d: 'M-2 -6h-8', gold: true }]
	},
	'ninety-ninety': {
		frames: [
			{ torso: 180, arm: 30, forearm: 60, farArm: -20, farForearm: -10, thigh: 88, shin: -92, foot: -60, farThigh: -88, farShin: -150, farFoot: -60 },
			{ torso: 168, head: 160, arm: 40, forearm: 70 }
		],
		anchor: 'pelvis',
		mat: true,
		dur: 3,
		glow: ['pelvis']
	},
	'deep-squat-pry': {
		view: 'front',
		frames: [
			{ ...FRONT, arm: 28, forearm: -62, farArm: -28, farForearm: 62, thigh: 74, shin: -4, farThigh: -74, farShin: 4, foot: 40, farFoot: -40 },
			{ arm: 34, forearm: -50, farArm: -34, farForearm: 50, thigh: 80, farThigh: -80, shin: -10, farShin: 10 }
		],
		dur: 3.4,
		glow: ['pelvis']
	},
	'side-lunge': {
		view: 'front',
		frames: [
			{ ...FRONT, arm: 40, forearm: -60, farArm: -40, farForearm: 60, thigh: 52, shin: -8, farThigh: -36, farShin: -36, foot: 20, farFoot: -100 },
			{ thigh: 56, shin: -12 }
		],
		dur: 3.6,
		glow: [['pelvis', 'farKnee']]
	},
	cossack: {
		view: 'front',
		frames: [
			{ ...FRONT, arm: 40, forearm: -60, farArm: -40, farForearm: 60, thigh: 52, shin: -8, farThigh: -36, farShin: -36, foot: 20, farFoot: -100 },
			{ thigh: 36, shin: 36, farThigh: -52, farShin: 8, foot: 100, farFoot: -20 }
		],
		anchor: 'pelvis',
		dur: 3.2,
		glow: ['pelvis']
	},
	'hip-circles': {
		view: 'front',
		frames: [
			{ ...FRONT, arm: 30, forearm: 25, farArm: -26, farForearm: -20, thigh: 65, shin: -10, farThigh: -2, farShin: 0, foot: 80, len: { thigh: 0.45 } },
			{ thigh: 103, shin: -6, len: { thigh: 0.85 } },
			{ thigh: 70, shin: 5, len: { thigh: 1 } },
			{ thigh: 30, shin: 5, len: { thigh: 0.45 } }
		],
		loop: true,
		anchor: 'farFoot',
		dur: 3,
		still: 1,
		glow: ['pelvis'],
		arrows: [{ at: 'knee', d: 'M0 -6a6 6 0 1 1 -5 3' }]
	},

	/* ---------------------------------------------------------------- Legs */
	'quad-stretch': {
		frames: [
			{ ...STAND, thigh: -4, shin: -168, foot: -100, arm: -22, forearm: -4, farArm: 80, farForearm: 90, farThigh: 0, farShin: 0 },
			{ thigh: -14, shin: -164, arm: -28, forearm: -2 }
		],
		anchor: 'farFoot',
		glow: [['pelvis', 'knee']]
	},
	'forward-fold': {
		frames: [
			{ ...STAND, torso: 150, head: 145, arm: 60, forearm: 70, farArm: 56, farForearm: 66, thigh: 6, farThigh: 2 },
			{ torso: 28, head: 18, arm: 4, forearm: 0, farArm: 0, farForearm: -4, thigh: 10, shin: 0, farThigh: 8, farShin: 0 }
		],
		still: 1,
		dur: 4,
		glow: [['pelvis', 'knee']]
	},
	'wide-leg-fold': {
		view: 'front',
		frames: [
			{ torso: 0, head: 0, arm: -18, forearm: 0, farArm: 18, farForearm: 0, thigh: 28, shin: 28, farThigh: -28, farShin: -28, foot: 100, farFoot: -100 },
			{ thigh: 31, shin: 31, farThigh: -31, farShin: -31 }
		],
		anchor: 'pelvis',
		dur: 4,
		glow: [
			['pelvis', 'knee'],
			['pelvis', 'farKnee']
		]
	},
	'hamstring-fold': {
		frames: [
			{ ...SEATED, torso: 160, arm: 110, forearm: 106, farArm: 106, farForearm: 102, farThigh: 112, farShin: -112, farFoot: -60 },
			{ torso: 112, head: 104, arm: 94, forearm: 92, farArm: 92, farForearm: 90 }
		],
		mat: true,
		anchor: 'pelvis',
		dur: 4,
		still: 1,
		glow: [['pelvis', 'knee']]
	},
	'hamstring-press': {
		frames: [
			{ ...SEATED, torso: 120, head: 110, arm: 96, forearm: 94, farArm: 94, farForearm: 92, farThigh: 112, farShin: -112, farFoot: -60 },
			{ torso: 126, head: 116 }
		],
		mat: true,
		anchor: 'pelvis',
		contractRelax: true,
		dur: 10,
		glow: [['pelvis', 'knee']],
		arrows: [{ at: 'foot', d: 'M0 -9v6', gold: true }]
	},
	'seated-forward-fold': {
		frames: [
			{ ...SEATED, torso: 164, arm: 110, forearm: 108, farArm: 108, farForearm: 106 },
			{ torso: 108, head: 100, arm: 92, forearm: 90, farArm: 90, farForearm: 88 }
		],
		mat: true,
		anchor: 'pelvis',
		dur: 4.4,
		still: 1,
		glow: [['pelvis', 'knee']]
	},
	'standing-calf': {
		frames: [
			{ torso: 158, head: 162, arm: 112, forearm: 104, farArm: 110, farForearm: 102, thigh: 22, shin: -6, farThigh: -18, farShin: -18, farFoot: 90 },
			{ torso: 154, thigh: 28, shin: 0, farThigh: -22, farShin: -22 }
		],
		anchor: 'farFoot',
		props: [{ type: 'wall', at: 'hand', dx: 3 }],
		glow: [['farKnee', 'farFoot']]
	},
	'calf-raise': {
		frames: [STAND, { foot: 30, farFoot: 30 }],
		dur: 2.4,
		still: 1,
		glow: [['knee', 'foot']],
		arrows: [{ at: 'knee', d: 'M6 6v-7' }]
	},
	'ankle-circles': {
		frames: [
			{ ...CHAIR, arm: 20, forearm: 75, farArm: 14, farForearm: 70, thigh: 80, shin: 62, foot: 40 },
			{ foot: 90 },
			{ foot: 140 },
			{ foot: 90 }
		],
		loop: true,
		props: SEAT,
		anchor: 'pelvis',
		dur: 2.4,
		glow: ['foot'],
		arrows: [{ at: 'foot', d: 'M2 -6a6 6 0 1 1 -5 2' }]
	},
	'ankle-dorsiflexion': {
		frames: [
			{ ...LUNGE, thigh: 92, shin: 0, arm: 40, forearm: 80, farArm: 36, farForearm: 76, farThigh: -20 },
			{ thigh: 104, shin: 18, arm: 50, forearm: 90 }
		],
		mat: true,
		anchor: 'foot',
		dur: 2.6,
		glow: ['foot'],
		arrows: [{ at: 'knee', d: 'M2 -6h7' }]
	},
	'leg-swings': {
		frames: [
			{ ...STAND, arm: 100, forearm: 100, farArm: 96, farForearm: 98, thigh: 40, shin: 40 },
			{ thigh: -35, shin: -30 }
		],
		props: [{ type: 'wall', at: 'hand', dx: 3 }],
		anchor: 'farFoot',
		dur: 1.6,
		glow: [['pelvis', 'knee']],
		arrows: [{ at: 'pelvis', d: 'M-10 20q10 10 20 0' }]
	},
	'lateral-swings': {
		view: 'rear',
		frames: [
			{ ...FRONT, arm: 85, forearm: 105, farArm: -85, farForearm: -105, palm: 180, farPalm: 180, len: { arm: 0.58, forearm: 0.52, farArm: 0.58, farForearm: 0.52 }, thigh: 42, shin: 42, foot: 100, farThigh: -2, farShin: 0 },
			{ thigh: -18, shin: -18, foot: 60 }
		],
		anchor: 'farFoot',
		props: [{ type: 'wall-behind' }],
		dur: 1.6,
		glow: ['pelvis'],
		arrows: [{ at: 'pelvis', d: 'M-10 22q10 8 20 0' }]
	},

	/* ---------------------------------------------------------- Isometrics */
	'plank-hold': {
		frames: [FOREARM_PLANK, { torso: 103, thigh: -77, shin: -77, farThigh: -77, farShin: -77 }],
		mat: true,
		dur: 3,
		glow: [['pelvis', 'neck']]
	},
	'high-plank': {
		frames: [HIGH_PLANK, { torso: 116, thigh: -64, shin: -64, farThigh: -64, farShin: -64 }],
		mat: true,
		dur: 3,
		glow: [['pelvis', 'neck']]
	},
	'side-plank': {
		view: 'front',
		frames: [
			{ torso: 104, head: 104, arm: 0, forearm: 90, farArm: 180, farForearm: 180, thigh: -76, shin: -76, farThigh: -76, farShin: -76, foot: -40, farFoot: -40 },
			{ torso: 106, thigh: -74, shin: -74, farThigh: -74, farShin: -74, farArm: 176, farForearm: 176 }
		],
		mat: true,
		dur: 3,
		glow: ['pelvis']
	},
	'wall-sit': {
		frames: [
			{ torso: 180, arm: 20, forearm: 80, farArm: 16, farForearm: 76, thigh: 90, shin: 0, farThigh: 88, farShin: -2 },
			{ arm: 24, forearm: 86 }
		],
		anchor: 'pelvis',
		props: [{ type: 'wall', at: 'pelvis', dx: -5 }],
		glow: [['pelvis', 'knee']]
	},
	squat: {
		repStartAtEnd: true,
		frames: [
			{ ...STAND, arm: 90, forearm: 90, farArm: 88, farForearm: 88 },
			{ torso: 145, head: 160, arm: 92, forearm: 92, farArm: 90, farForearm: 90, thigh: 82, shin: -16, farThigh: 80, farShin: -18 }
		],
		dur: 2.4,
		still: 1,
		glow: [['pelvis', 'knee']]
	},
	'squat-hold': {
		frames: [
			{ torso: 145, head: 160, arm: 92, forearm: 92, farArm: 90, farForearm: 90, thigh: 82, shin: -16, farThigh: 80, farShin: -18 },
			{ torso: 147, thigh: 84, farThigh: 82 }
		],
		dur: 3,
		glow: [['pelvis', 'knee']]
	},
	'chair-pose': {
		frames: [
			{ torso: 155, head: 160, arm: 160, forearm: 162, farArm: 158, farForearm: 160, thigh: 70, shin: -16, farThigh: 68, farShin: -18 },
			{ arm: 164, forearm: 166, thigh: 74, farThigh: 72 }
		],
		dur: 3,
		glow: [['pelvis', 'knee']]
	},
	'split-squat': {
		frames: [SPLIT, { thigh: 94, farThigh: -16 }],
		mat: true,
		dur: 3,
		glow: [['pelvis', 'knee']]
	},
	'reverse-lunge': {
		loop: true,
		frames: [
			{ ...STAND, arm: -25, forearm: 55, farArm: -30, farForearm: 50, thigh: 0, shin: 0, farThigh: -4, farShin: 0 },
			SPLIT,
			{ ...STAND, arm: -25, forearm: 55, farArm: -30, farForearm: 50, thigh: 0, shin: 0, farThigh: -4, farShin: 0 },
			{ ...SPLIT, thigh: -12, shin: -78, foot: 0, farThigh: 90, farShin: 0, farFoot: 90 }
		],
		anchor: 'pelvis',
		dur: 2.4,
		still: 1,
		glow: [['pelvis', 'knee']]
	},
	'push-up': {
		repStartAtEnd: true,
		frames: [HIGH_PLANK, { torso: 96, head: 96, arm: -108, forearm: -2, farArm: -110, farForearm: -4, thigh: -84, shin: -84, farThigh: -84, farShin: -84 }],
		mat: true,
		anchor: 'foot',
		dur: 2.2,
		glow: [['shoulder', 'elbow']]
	},
	'push-up-hold': {
		frames: [
			{ ...HIGH_PLANK, torso: 104, head: 102, arm: -70, forearm: 0, farArm: -72, farForearm: -2, thigh: -76, shin: -76, farThigh: -76, farShin: -76 },
			{ torso: 103, thigh: -77, shin: -77, farThigh: -77, farShin: -77 }
		],
		mat: true,
		dur: 3,
		glow: [['shoulder', 'elbow']]
	},
	'bridge-hold': {
		frames: [
			{ ...SUPINE, torso: -66, head: -80, arm: 90, forearm: 90, farArm: 88, farForearm: 88, thigh: 124, shin: 4, farThigh: 122, farShin: 2, foot: 94, farFoot: 92 },
			{ torso: -68, thigh: 122 }
		],
		mat: true,
		anchor: 'foot',
		dur: 3,
		glow: ['pelvis']
	},
	'bridge-pulses': {
		frames: [
			{ ...SUPINE, torso: -88, head: -92, arm: 90, forearm: 90, farArm: 88, farForearm: 88, thigh: 140, shin: 18, farThigh: 138, farShin: 16, foot: 108, farFoot: 106 },
			{ torso: -66, head: -80, thigh: 124, shin: 4, farThigh: 122, farShin: 2, foot: 94, farFoot: 92 }
		],
		mat: true,
		anchor: 'foot',
		dur: 1.6,
		still: 1,
		glow: ['pelvis'],
		arrows: [{ at: 'pelvis', d: 'M0 8v-8' }]
	},
	'heel-slides': {
		view: 'three-quarter',
		illustratedSide: 'right',
		frames: [
			{ ...SUPINE, thigh: 138, shin: 22, foot: 112, farThigh: 138, farShin: 22, farFoot: 112 },
			{ thigh: 90, shin: 82, foot: 175 }
		],
		mat: true,
		anchor: 'pelvis',
		dur: 4,
		glow: ['pelvis'],
		arrows: [{ at: 'foot', d: 'M-4 6h8' }]
	},
	'tabletop-toe-taps': {
		view: 'three-quarter',
		illustratedSide: 'right',
		frames: [
			{ ...SUPINE, thigh: 180, shin: 90, foot: 145, farThigh: 180, farShin: 90, farFoot: 145 },
			{ thigh: 130, shin: 40, foot: 8 }
		],
		mat: true,
		anchor: 'pelvis',
		dur: 4,
		glow: ['pelvis'],
		arrows: [{ at: 'foot', d: 'M0 -10v7' }]
	},
	'clamshells': {
		view: 'three-quarter',
		illustratedSide: 'right',
		frames: [
			{ ...SUPINE, torso: 92, head: 95, arm: 90, forearm: 86, farArm: 90, farForearm: 90, thigh: -125, shin: -32, foot: -92, farThigh: -125, farShin: -32, farFoot: -92 },
			{ thigh: -141, shin: -37, len: { thigh: 0.94, shin: 1.12 } }
		],
		mat: true,
		anchor: 'pelvis',
		dur: 4,
		glow: ['pelvis'],
		arrows: [{ at: 'knee', d: 'M0 8v-8' }]
	},
	'single-leg-bridge': {
		frames: [
			{ ...SUPINE, torso: -66, head: -80, arm: 90, forearm: 90, farArm: 88, farForearm: 88, thigh: 122, shin: 122, foot: 212, farThigh: 122, farShin: 2, farFoot: 92 },
			{ torso: -68, thigh: 120, shin: 120 }
		],
		mat: true,
		anchor: 'farFoot',
		dur: 3,
		glow: ['pelvis']
	},
	'bear-crawl': {
		frames: [
			{ ...FOURS, torso: 98, head: 96, thigh: 34, shin: -62, farThigh: 32, farShin: -64, foot: 10, farFoot: 8 },
			{ torso: 97, thigh: 36, farThigh: 34 }
		],
		mat: true,
		dur: 3,
		glow: [['pelvis', 'neck']]
	},

	// Bodyweight holds
	'airplane-hold': {
		view: 'three-quarter',
		illustratedSide: 'left',
		frames: [
			{ torso: 90, head: 92, arm: 30, forearm: 30, farArm: -150, farForearm: -150, len: { arm: 0.62, forearm: 0.62, farArm: 0.62, farForearm: 0.62 }, thigh: 0, shin: 0, farThigh: -90, farShin: -90, foot: 90, farFoot: 180 },
			{ torso: 88, farThigh: -92, farShin: -92 }
		],
		anchor: 'foot',
		dur: 3,
		glow: [['pelvis', 'neck']]
	},
	'aquaman-hold': {
		frames: [
			{ ...PRONE, arm: 108, forearm: 108, farArm: 70, farForearm: 70, farThigh: -104, farShin: -104 },
			{ arm: 112, forearm: 112, farThigh: -108, farShin: -108 }
		],
		mat: true,
		dur: 3,
		glow: ['pelvis']
	},
	'back-leg-raise-hold': {
		illustratedSide: 'left',
		frames: [
			{ ...STAND, arm: 70, forearm: 88, farArm: 66, farForearm: 86, farThigh: -35, farShin: -35 },
			{ farThigh: -39, farShin: -39 }
		],
		props: [{ type: 'wall', at: 'hand', dx: 4 }],
		dur: 3,
		glow: ['pelvis']
	},
	'bent-arm-pike-hold': {
		frames: [
			{ ...DOWN_DOG, torso: 62, head: 60, arm: -30, forearm: 40, farArm: -32, farForearm: 38, thigh: -25, shin: -25, farThigh: -27, farShin: -27 },
			{ torso: 60, head: 58 }
		],
		anchor: 'hand',
		mat: true,
		dur: 3,
		glow: [['shoulder', 'elbow']]
	},
	'bicycle-crunch-hold': {
		frames: [
			{ ...SUPINE, torso: -135, head: -145, arm: 90, forearm: 150, farArm: -150, farForearm: -100, thigh: 165, shin: 85, farThigh: 100, farShin: 100 },
			{ torso: -139, head: -149 }
		],
		mat: true,
		dur: 3,
		glow: [['pelvis', 'neck']]
	},
	'bird-dog-plank': {
		frames: [
			{ ...HIGH_PLANK, arm: 105, forearm: 105, farThigh: -88, farShin: -88 },
			{ arm: 108, forearm: 108, farThigh: -91, farShin: -91 }
		],
		anchor: 'farHand',
		mat: true,
		dur: 3,
		glow: [['pelvis', 'neck']]
	},
	'chair-cactus-arms': {
		view: 'front',
		frames: [
			{ ...CHAIR_FRONT, arm: 90, forearm: 180, farArm: -90, farForearm: 180 },
			{ arm: 98, forearm: 176, farArm: -98, farForearm: -176 }
		],
		anchor: 'pelvis',
		props: SEAT,
		dur: 3,
		glow: [['shoulder', 'farShoulder']]
	},
	'chin-retraction-hold': {
		frames: [
			{ ...CHAIR, head: 180, headRetract: 2.4 },
			{ headRetract: 2.4 }
		],
		anchor: 'pelvis',
		props: SEAT,
		dur: 3,
		glow: ['neck'],
		arrows: [{ at: 'head', d: 'M8 -2h-6', gold: true }]
	},
	'crunch-hold': {
		frames: [
			{ ...SUPINE, torso: -118, head: -128, arm: 100, forearm: 100, farArm: 98, farForearm: 98, thigh: 140, shin: 35, farThigh: 138, farShin: 33 },
			{ torso: -121, head: -131 }
		],
		mat: true,
		dur: 3,
		glow: [['pelvis', 'neck']]
	},
	'dead-bug-hold': {
		frames: [
			{ ...SUPINE, arm: 180, forearm: 180, farArm: 178, farForearm: 178, thigh: 180, shin: 90, farThigh: 178, farShin: 92 },
			{ arm: 176, forearm: 176, farArm: 174, farForearm: 174 }
		],
		mat: true,
		dur: 3,
		glow: [['pelvis', 'neck']]
	},
	'dead-hang': {
		frames: [
			{ ...STAND, arm: 172, forearm: 178, farArm: 176, farForearm: 178, thigh: 28, shin: -40, farThigh: 22, farShin: -46 },
			{ thigh: 24, shin: -36 }
		],
		lift: [2, 2],
		props: [{ type: 'bar', at: 'hand', angle: [90, 90] }],
		dur: 3,
		glow: [['shoulder', 'elbow']]
	},
	'dip-hold': {
		frames: [
			{ ...SUPINE, torso: -125, head: -135, arm: -75, forearm: 5, farArm: -78, farForearm: 3, thigh: 120, shin: 10, farThigh: 118, farShin: 8, foot: 90, farFoot: 90 },
			{ torso: -123, arm: -72 }
		],
		mat: true,
		dur: 3,
		glow: [['shoulder', 'elbow']]
	},
	'elbow-pike-hold': {
		frames: [
			{ ...FOREARM_PLANK, torso: 55, head: 52, thigh: -35, shin: -35, farThigh: -37, farShin: -37 },
			{ torso: 53, head: 50 }
		],
		anchor: 'hand',
		mat: true,
		dur: 3,
		glow: [['pelvis', 'neck']]
	},
	'elbow-plank-leg-lift': {
		illustratedSide: 'left',
		frames: [
			{ ...FOREARM_PLANK, farThigh: -98, farShin: -98 },
			{ torso: 103, farThigh: -101, farShin: -101 }
		],
		mat: true,
		dur: 3,
		glow: ['pelvis']
	},
	'side-plank-leg-lift': {
		view: 'front',
		frames: [
			{ torso: 104, head: 104, arm: 0, forearm: 90, farArm: 180, farForearm: 180, thigh: -76, shin: -76, farThigh: -104, farShin: -104, foot: -40, farFoot: -40 },
			{ torso: 106, farThigh: -108, farShin: -108, farArm: 176, farForearm: 176 }
		],
		mat: true,
		dur: 3,
		glow: ['pelvis']
	},
	'front-leg-raise-hold': {
		illustratedSide: 'left',
		frames: [
			{ ...STAND, arm: 70, forearm: 88, farArm: 66, farForearm: 86, farThigh: 76, farShin: 76 },
			{ farThigh: 79, farShin: 79 }
		],
		props: [{ type: 'wall', at: 'hand', dx: 4 }],
		anchor: 'foot',
		dur: 3,
		glow: [['pelvis', 'knee']]
	},
	'high-plank-leg-lift': {
		illustratedSide: 'left',
		frames: [
			{ ...HIGH_PLANK, farThigh: -88, farShin: -88 },
			{ torso: 116, farThigh: -91, farShin: -91 }
		],
		mat: true,
		dur: 3,
		glow: [['pelvis', 'neck']]
	},
	'high-side-plank': {
		view: 'front',
		frames: [
			{ torso: 114, head: 114, arm: 0, forearm: 0, farArm: 180, farForearm: 180, thigh: -66, shin: -66, farThigh: -66, farShin: -66, foot: -40, farFoot: -40 },
			{ torso: 116, thigh: -64, shin: -64, farThigh: -64, farShin: -64, farArm: 176, farForearm: 176 }
		],
		mat: true,
		dur: 3,
		glow: ['pelvis']
	},
	'high-side-plank-leg-lift': {
		view: 'front',
		frames: [
			{ torso: 114, head: 114, arm: 0, forearm: 0, farArm: 180, farForearm: 180, thigh: -66, shin: -66, farThigh: -96, farShin: -96, foot: -40, farFoot: -40 },
			{ torso: 116, farThigh: -100, farShin: -100, farArm: 176, farForearm: 176 }
		],
		mat: true,
		dur: 3,
		glow: ['pelvis']
	},
	'hollow-hold': {
		frames: [
			{ ...SUPINE, torso: -115, head: -122, arm: -112, forearm: -112, farArm: -108, farForearm: -108, thigh: 115, shin: 115, farThigh: 115, farShin: 115 },
			{ torso: -113, thigh: 113, shin: 113, farThigh: 113, farShin: 113 }
		],
		mat: true,
		anchor: 'pelvis',
		dur: 3,
		glow: ['pelvis']
	},
	'leg-lift-hold': {
		frames: [
			{ ...SUPINE, thigh: 108, shin: 108, farThigh: 108, farShin: 108 },
			{ thigh: 104, shin: 104, farThigh: 104, farShin: 104 }
		],
		mat: true,
		anchor: 'pelvis',
		dur: 3,
		glow: ['pelvis']
	},
	'lying-side-leg-raise': {
		view: 'front',
		frames: [
			{ ...FRONT, torso: 92, head: 95, arm: 92, forearm: 92, farArm: 84, farForearm: 84, thigh: -88, shin: -88, farThigh: -125, farShin: -125, foot: -90, farFoot: -125 },
			{ farThigh: -129, farShin: -129 }
		],
		mat: true,
		anchor: 'pelvis',
		dur: 3,
		glow: [['pelvis', 'farKnee']]
	},
	'lying-toe-touch': {
		frames: [
			{ ...SUPINE, torso: -132, head: -140, arm: 140, forearm: 140, farArm: 138, farForearm: 138, thigh: 180, shin: 180, farThigh: 180, farShin: 180, foot: 90, farFoot: 90 },
			{ torso: -136, head: -144, arm: 144, forearm: 144, farArm: 142, farForearm: 142 }
		],
		mat: true,
		anchor: 'pelvis',
		dur: 3,
		glow: ['pelvis']
	},
	'narrow-push-up-hold': {
		frames: [
			{ ...HIGH_PLANK, torso: 104, head: 102, arm: -78, forearm: 0, farArm: -80, farForearm: -2, thigh: -76, shin: -76, farThigh: -76, farShin: -76 },
			{ torso: 103, thigh: -77, shin: -77, farThigh: -77, farShin: -77 }
		],
		mat: true,
		dur: 3,
		glow: [['shoulder', 'elbow']]
	},
	'pelvic-tilt-press': {
		frames: [
			{ ...SUPINE, thigh: 120, shin: 55, farThigh: 120, farShin: 55, foot: 90, farFoot: 90 },
			{ torso: -89, thigh: 122, shin: 52, farThigh: 122, farShin: 52 }
		],
		mat: true,
		anchor: 'foot',
		dur: 3,
		glow: ['pelvis']
	},
	'pike-hold': {
		frames: [
			{ ...DOWN_DOG, torso: 75, head: 40, arm: 0, forearm: 0, farArm: 2, farForearm: 2, thigh: -16, shin: -16, farThigh: -18, farShin: -18, foot: 90, farFoot: 90 },
			{ torso: 74, thigh: -15, shin: -15, farThigh: -17, farShin: -17 }
		],
		mat: true,
		anchor: 'hand',
		dur: 3,
		glow: [['shoulder', 'elbow']]
	},
	'reverse-plank': {
		frames: [
			{ ...SUPINE, torso: -117, head: -120, arm: 8, forearm: 8, farArm: 6, farForearm: 6, thigh: 63, shin: 63, farThigh: 63, farShin: 63, foot: 150, farFoot: 150 },
			{ torso: -116, thigh: 64, shin: 64, farThigh: 64, farShin: 64 }
		],
		mat: true,
		dur: 3,
		glow: ['pelvis']
	},
	'reverse-plank-leg-lift': {
		illustratedSide: 'left',
		frames: [
			{ ...SUPINE, torso: -117, head: -120, arm: 8, forearm: 8, farArm: 6, farForearm: 6, thigh: 63, shin: 63, farThigh: 100, farShin: 100, foot: 150, farFoot: 100 },
			{ farThigh: 105, farShin: 105 }
		],
		mat: true,
		anchor: 'foot',
		dur: 3,
		glow: ['pelvis']
	},
	'reverse-table-top': {
		frames: [
			{ ...SUPINE, torso: -113, head: -118, arm: 0, forearm: 0, farArm: 2, farForearm: 2, thigh: 88, shin: 0, farThigh: 88, farShin: 0, foot: 90, farFoot: 90 },
			{ torso: -112, thigh: 87, farThigh: 87 }
		],
		mat: true,
		dur: 3,
		glow: ['pelvis']
	},
	'side-leg-raise-hold': {
		view: 'front',
		frames: [
			{ ...FRONT, arm: 30, forearm: 20, farArm: -70, farForearm: -80, thigh: 4, shin: 4, farThigh: -4, farShin: -2 },
			{ thigh: 36, shin: 36, foot: 94 },
			{ thigh: 38, shin: 38 }
		],
		props: [{ type: 'wall', at: 'farHand', dx: -3 }],
		anchor: 'farFoot',
		dur: 3,
		still: 1,
		glow: ['pelvis']
	},
	'single-arm-plank': {
		illustratedSide: 'left',
		frames: [
			{ ...HIGH_PLANK, farArm: 100, farForearm: 100 },
			{ torso: 116, farArm: 104, farForearm: 104, thigh: -64, shin: -64, farThigh: -64, farShin: -64 }
		],
		mat: true,
		dur: 3,
		glow: [['pelvis', 'neck']]
	},
	'single-leg-deadlift': {
		illustratedSide: 'left',
		frames: [
			{ torso: 92, head: 75, arm: 8, forearm: 4, farArm: 6, farForearm: 2, thigh: 4, shin: -2, farThigh: -88, farShin: -90 },
			{ torso: 94, head: 78, arm: 12, forearm: 6, farArm: 10, farForearm: 4, farThigh: -90, farShin: -92 }
		],
		dur: 3,
		glow: [['pelvis', 'knee']]
	},
	'spiderman-push-up-hold': {
		frames: [
			{ ...HIGH_PLANK, torso: 104, head: 102, arm: -70, forearm: 0, farArm: -72, farForearm: -2, thigh: 100, shin: -50, farThigh: -76, farShin: -76, foot: 40 },
			{ torso: 103, thigh: 104, shin: -48 }
		],
		mat: true,
		dur: 3,
		glow: [['pelvis', 'knee']]
	},
	'v-sit-hold': {
		frames: [
			{ ...SEATED, torso: -135, head: -140, arm: 92, forearm: 92, farArm: 98, farForearm: 98, thigh: 135, shin: 135, farThigh: 135, farShin: 135 },
			{ torso: -137, thigh: 137, shin: 137, farThigh: 137, farShin: 137 }
		],
		mat: true,
		anchor: 'pelvis',
		dur: 3,
		glow: ['pelvis']
	},
	'wall-handstand': {
		frames: [
			{ ...HIGH_PLANK, torso: -9, head: -5, arm: 0, forearm: 0, farArm: 2, farForearm: 2, thigh: 171, shin: 170, farThigh: 171, farShin: 170, foot: 160, farFoot: 160, len: { thigh: 0.8, shin: 0.8, farThigh: 0.8, farShin: 0.8 } },
			{ torso: -7, thigh: 173, shin: 172, farThigh: 173, farShin: 172, len: { thigh: 0.8, shin: 0.8, farThigh: 0.8, farShin: 0.8 } }
		],
		mat: true,
		anchor: 'hand',
		dur: 3,
		props: [{ type: 'wall', at: 'foot', dx: 2 }],
		glow: [['shoulder', 'elbow']]
	},
	'wall-pike-hold': {
		frames: [
			{ ...HIGH_PLANK, torso: 0, head: 0, arm: 0, forearm: 0, farArm: 2, farForearm: 2, thigh: 90, shin: 90, farThigh: 90, farShin: 90, foot: 180, farFoot: 180 },
			{ torso: 2, thigh: 92, shin: 92, farThigh: 92, farShin: 92 }
		],
		mat: true,
		anchor: 'hand',
		dur: 3,
		props: [{ type: 'wall', at: 'foot', dx: 3 }],
		glow: [['shoulder', 'elbow']]
	},
	'wall-plank': {
		frames: [
			{ ...HIGH_PLANK, torso: 66, head: 60, arm: 0, forearm: 0, farArm: 2, farForearm: 2, thigh: -114, shin: -114, farThigh: -114, farShin: -114, foot: 0, farFoot: 0 },
			{ torso: 65, thigh: -115, shin: -115, farThigh: -115, farShin: -115 }
		],
		mat: true,
		anchor: 'hand',
		dur: 3,
		props: [{ type: 'wall', at: 'foot', dx: -3 }],
		glow: [['pelvis', 'neck']]
	},

	// Dynamic warm-ups
	'controlled-butt-kicks': {
		frames: [
			{ ...STAND, arm: 40, forearm: 90, farArm: -30, farForearm: 40, thigh: -2, shin: -150, farThigh: -4, farShin: -2 },
			{ arm: -30, forearm: 40, farArm: 40, farForearm: 90, thigh: 4, shin: 0, farThigh: -2, farShin: -150 }
		],
		anchor: 'pelvis',
		dur: 2.4,
		still: 0,
		glow: [['pelvis', 'knee']]
	},

	'dynamic-chest-flys': {
		view: 'front',
		frames: [
			{ ...FRONT, arm: 90, forearm: 90, farArm: -90, farForearm: -90 },
			{ arm: -90, forearm: -90, farArm: 90, farForearm: 90, len: { arm: 0.16, forearm: 0.16, farArm: 0.16, farForearm: 0.16 } }
		],
		dur: 2.6,
		still: 0,
		glow: [['shoulder', 'farShoulder']],
		arrows: [{ at: 'hand', d: 'M6 0h8m-3 -3l3 3l-3 3', gold: true }]
	},

	'dynamic-quad-stretch': {
		frames: [
			{ ...STAND, arm: -15, forearm: -20, farArm: 140, farForearm: 150, thigh: -2, shin: -150, farThigh: -2, farShin: 0 },
			{ ...STAND },
			{ ...STAND, farArm: -15, farForearm: -20, arm: 140, forearm: 150, farThigh: -2, farShin: -150, thigh: -2, shin: 0 },
			{ ...STAND }
		],
		loop: true,
		anchor: 'pelvis',
		dur: 4.5,
		still: 0,
		glow: [['pelvis', 'knee'], ['pelvis', 'farKnee']]
	},

	'dynamic-side-bend': {
		view: 'front',
		frames: [
			{ ...FRONT, torso: 200, head: 202, arm: 40, forearm: -50, farArm: 222, farForearm: 245 },
			{ ...FRONT, torso: 160, head: 158, farArm: -40, farForearm: 50, arm: 138, forearm: 115 }
		],
		dur: 3,
		still: 0,
		glow: [['pelvis', 'neck']]
	},

	'dynamic-wide-leg-fold': {
		view: 'front',
		frames: [
			{ ...FRONT, ...WIDE, arm: 30, forearm: -40, farArm: -30, farForearm: 40 },
			{ ...FRONT, ...WIDE, torso: 0, head: 0, arm: 8, forearm: 0, farArm: -8, farForearm: 0 }
		],
		dur: 3.5,
		still: 1,
		glow: [['pelvis', 'knee']]
	},

	'gate-openers': {
		view: 'front',
		frames: [
			{ ...FRONT },
			{ thigh: 0, shin: 0, len: { thigh: 0.3 } },
			{ thigh: 85, shin: -15, len: {} },
			{ ...FRONT, len: {} },
			{ farThigh: 0, farShin: 0, len: { farThigh: 0.3 } },
			{ farThigh: -85, farShin: 15, len: {} }
		],
		anchor: 'pelvis',
		loop: true,
		dur: 5.6,
		still: 2,
		glow: ['pelvis'],
		arrows: [{ at: 'knee', d: 'M5 0h8m-3 -3l3 3l-3 3', gold: true }]
	},

	'hamstring-scoops': {
		frames: [
			{ ...STAND, torso: 180, arm: 25, forearm: 35, farArm: 20, farForearm: 30, thigh: 24, shin: 24, foot: 150, farThigh: -4, farShin: -4 },
			{ torso: 125, head: 140, arm: 40, forearm: 30, farArm: 35, farForearm: 28 },
			{ ...STAND, foot: 90, farFoot: 90 },
			{ ...STAND, torso: 180, arm: 25, forearm: 35, farArm: 20, farForearm: 30, farThigh: 24, farShin: 24, foot: 90, farFoot: 150, thigh: -4, shin: -4 },
			{ torso: 125, head: 140, arm: 40, forearm: 30, farArm: 35, farForearm: 28, farThigh: 24, farShin: 24, foot: 90, farFoot: 150, thigh: -4, shin: -4 },
			{ ...STAND, foot: 90, farFoot: 90 }
		],
		anchor: 'pelvis',
		loop: true,
		dur: 6.4,
		still: 1,
		glow: [['pelvis', 'knee']]
	},

	'heel-toe-rocks': {
		frames: [
			{ ...STAND, torso: 176, thigh: 2, shin: 4, farThigh: -2, farShin: 2, foot: 140, farFoot: 140 },
			{ torso: 180, thigh: 4, shin: -2, farThigh: 0, farShin: -4, foot: 40, farFoot: 40 }
		],
		anchor: 'pelvis',
		dur: 2.4,
		still: 1,
		glow: [['knee', 'foot']]
	},

	'knee-circles': {
		view: 'front',
		frames: [
			{ ...FRONT, thigh: -5, shin: 0, farThigh: 5, farShin: 0, arm: -8, forearm: -8, farArm: 8, farForearm: 8, palm: 0, farPalm: 0, len: { torso: 0.65 } },
			{ thigh: 12, shin: -18, farThigh: 24, farShin: -21, arm: 6, forearm: 0, farArm: 20, farForearm: 20 },
			{ thigh: -5, shin: 0, farThigh: 5, farShin: 0, arm: -8, forearm: -8, farArm: 8, farForearm: 8, len: { torso: 0.65, thigh: 0.84, farThigh: 0.84 } },
			{ thigh: -24, shin: 21, farThigh: -12, farShin: 18, arm: -20, forearm: -20, farArm: -6, farForearm: 0, len: { torso: 0.65 } }
		],
		loop: true,
		anchor: 'foot',
		dur: 4,
		still: 1,
		glow: ['knee', 'farKnee'],
		arrows: [{ at: 'knee', d: 'M0 -5a5 5 0 1 1 -4 3' }]
	},

	'knee-hugs': {
		frames: [
			{ ...STAND, arm: 40, forearm: 85, farArm: 32, farForearm: 80, thigh: 130, shin: 5, farThigh: -2, farShin: 0 },
			{ arm: 4, forearm: 12, farArm: -6, farForearm: 2, thigh: 4, shin: 0, farThigh: 130, farShin: 5 }
		],
		anchor: 'foot',
		dur: 3,
		still: 0,
		glow: [['pelvis', 'knee']]
	},

	'lying-ankle-circles': {
		frames: [
			{ ...SUPINE, thigh: 180, shin: 180, farThigh: 90, farShin: 90, farFoot: 180, foot: 70, arm: 92, forearm: 90 },
			{ foot: 125 },
			{ foot: 170 }
		],
		loop: true,
		mat: true,
		anchor: 'pelvis',
		dur: 3,
		still: 1,
		glow: ['foot']
	},

	'side-foot-rocks': {
		view: 'front',
		frames: [
			{ ...FRONT, thigh: 2, shin: 8, farThigh: -2, farShin: -8, arm: 14, forearm: 10, farArm: -14, farForearm: -10, foot: 45, farFoot: -45 },
			{ thigh: 6, shin: -4, farThigh: -6, farShin: 4, foot: 135, farFoot: -135 }
		],
		anchor: 'pelvis',
		dur: 2.8,
		still: 0,
		glow: [['knee', 'foot']]
	},

	'dynamic-side-lunge': {
		view: 'front',
		frames: [
			{ ...FRONT, arm: 40, forearm: 130, farArm: -40, farForearm: -130, thigh: 70, shin: 0, farThigh: -48, farShin: -48 },
			{ thigh: 44, shin: 44, farThigh: -44, farShin: -44 },
			{ thigh: 48, shin: 48, farThigh: -70, farShin: 0 }
		],
		anchor: 'pelvis',
		dur: 3.4,
		still: 0,
		glow: [['pelvis', 'knee']]
	},

	'toe-touch-twist': {
		view: 'front',
		frames: [
			{ ...FRONT, thigh: 30, shin: 30, farThigh: -30, farShin: -30, torso: 25, head: 25, arm: 42, forearm: 42, farArm: -145, farForearm: -145, torsoTurn: 30, len: { torso: 0.6, arm: 0.8, forearm: 0.8, farArm: 0.8, farForearm: 0.8 } },
			{ torso: 0, head: 0, arm: 25, forearm: 25, farArm: -25, farForearm: -25, torsoTurn: 0 },
			{ torso: -25, head: -25, arm: 145, forearm: 145, farArm: -42, farForearm: -42, torsoTurn: -30 }
		],
		anchor: 'pelvis',
		dur: 3.4,
		still: 0,
		glow: [['pelvis', 'neck']]
	},

	'wide-leg-toe-touches': {
		view: 'front',
		frames: [
			{ ...FRONT, thigh: 30, shin: 30, farThigh: -30, farShin: -30, torso: 25, head: 25, arm: 42, forearm: 42, farArm: 7, farForearm: 13, len: { torso: 0.6, arm: 0.8, forearm: 0.8, farArm: 0.8, farForearm: 0.8 } },
			{ torso: 0, head: 0, arm: 8, forearm: 0, farArm: -8, farForearm: 0 },
			{ torso: -25, head: -25, arm: -7, forearm: -13, farArm: -42, farForearm: -42 }
		],
		anchor: 'pelvis',
		dur: 3.6,
		still: 0,
		glow: [['pelvis', 'knee']]
	},

	'wide-leg-trunk-circles': {
		view: 'front',
		frames: [
			{ ...FRONT, ...WIDE, torso: 205, head: 205, arm: 45, forearm: -50, farArm: -45, farForearm: 50, headPitch: 0 },
			{ torso: 180, head: 180, headPitch: 40, len: { torso: 0.72 } },
			{ torso: 155, head: 155, headPitch: 0, len: {} },
			{ torso: 180, head: 180, headPitch: -25, len: { torso: 0.95 } },
			{ torso: 205, head: 205, headPitch: 0, len: {} },
			{ torso: 180, head: 180, headPitch: -25, len: { torso: 0.95 } },
			{ torso: 155, head: 155, headPitch: 0, len: {} },
			{ torso: 180, head: 180, headPitch: 40, len: { torso: 0.72 } }
		],
		loop: true,
		anchor: 'pelvis',
		dur: 7,
		still: 0,
		glow: [['pelvis', 'neck']]
	},

	'zombie-walks': {
		frames: [
			{ ...STAND, arm: 90, forearm: 90, farArm: 90, farForearm: 90, thigh: 80, shin: 80, farThigh: -2, farShin: -2, foot: 170 },
			{ thigh: 4, shin: 0, farThigh: 80, farShin: 80, farFoot: 170 }
		],
		anchor: 'pelvis',
		dur: 2.6,
		still: 0,
		glow: [['pelvis', 'knee']]
	},

	/* ---------------------------------------------------------- Mini band */
	'band-pull-apart': {
		view: 'front',
		frames: [
			{ ...FRONT, arm: 90, forearm: 90, farArm: -90, farForearm: -90, len: { arm: 0.16, forearm: 0.16, farArm: 0.16, farForearm: 0.16 } },
			{ arm: 90, forearm: 90, farArm: -90, farForearm: -90, len: { arm: 1, forearm: 1, farArm: 1, farForearm: 1 } }
		],
		dur: 2.6,
		still: 1,
		props: [{ type: 'band', from: 'hand', to: 'farHand', w: 2.8, foreground: true }],
		glow: [['shoulder', 'farShoulder']]
	},
	'band-external-rotation': {
		view: 'front',
		frames: [
			{ ...FRONT, arm: 4, forearm: -90, farArm: -4, farForearm: 90, len: { forearm: 0.45, farForearm: 0.45 } },
			{ forearm: 80, farForearm: -80, len: { forearm: 1, farForearm: 1 } }
		],
		dur: 2.6,
		still: 1,
		props: [{ type: 'band', from: 'hand', to: 'farHand', w: 2 }],
		glow: ['shoulder', 'farShoulder']
	},
	'band-wall-press': {
		frames: [
			{ ...STAND, torso: 172, head: 174, arm: 102, forearm: 180, farArm: 98, farForearm: 176, thigh: -6, shin: -6, farThigh: -10, farShin: -10 },
			{ torso: 168, arm: 106, farArm: 102 }
		],
		anchor: 'foot',
		dur: 2.6,
		props: [
			{ type: 'wall', at: 'hand', dx: 3.5 },
			{ type: 'band', from: 'hand', to: 'farHand', w: 1.6 }
		],
		glow: ['shoulder']
	},
	'band-bicep': {
		frames: [
			{ ...STAND, arm: 4, forearm: 30, farArm: 0, farForearm: 0 },
			{ forearm: 96 }
		],
		dur: 2.6,
		still: 1,
		props: [{ type: 'band', from: 'hand', to: 'farHand', w: 1.6 }],
		glow: [['shoulder', 'elbow']]
	},
	'band-tricep': {
		frames: [
			{ ...STAND, arm: 6, forearm: 90, farArm: 36, farForearm: -150 },
			{ forearm: 4 }
		],
		dur: 2.6,
		still: 1,
		props: [{ type: 'band', from: 'hand', to: 'farHand', w: 1.6 }],
		glow: [['shoulder', 'elbow']]
	},
	/* ------------------------------------------- Standing upper-body holds */
	'band-bicep-tricep': {
		frames: [{ ...STAND, arm: 4, forearm: 70, farArm: 6, farForearm: 40 }, { forearm: 96, farForearm: 4 }],
		dur: 2.6, still: 1,
		props: [{ type: 'band', from: 'hand', to: 'farHand', w: 1.6 }],
		glow: [['shoulder', 'elbow']]
	},
	'loop-band-overhead': {
		view: 'front',
		frames: [{ ...FRONT, arm: 146, forearm: 152, farArm: -146, farForearm: -152 }, { arm: 130, forearm: 132, farArm: -130, farForearm: -132 }],
		dur: 2.6, still: 1,
		props: [{ type: 'band', from: 'hand', to: 'farHand', w: 2 }],
		glow: [['shoulder', 'farShoulder']]
	},
	'loop-band-behind-back': {
		view: 'rear',
		frames: [{ ...FRONT, arm: -5, forearm: -5, farArm: 5, farForearm: 5 }, { arm: 24, forearm: 24, farArm: -24, farForearm: -24, scapula: 1.2 }],
		dur: 2.6, still: 1,
		props: [{ type: 'band', from: 'hand', to: 'farHand', w: 2.4, over: true }],
		glow: ['shoulder']
	},
	'palm-press': {
		view: 'front',
		frames: [{ ...FRONT, arm: 36, forearm: -105, farArm: -36, farForearm: 105, palm: 180, farPalm: 180, handSurface: 'edge', farHandSurface: 'edge' }],
		dur: 2,
		arrows: [{ at: 'hand', d: 'M9 0h-6', gold: true }, { at: 'farHand', d: 'M-9 0h6', gold: true }],
		glow: [['shoulder', 'farShoulder']]
	},
	'doorway-pec-press': {
		view: 'front',
		frames: [{ ...FRONT, arm: 90, forearm: 180 }, { arm: 88, forearm: 178 }],
		dur: 2,
		props: [{ type: 'wall', at: 'elbow', dx: 1.5 }],
		glow: ['shoulder'],
		arrows: [{ at: 'elbow', d: 'M-6 -2h-5', gold: true }]
	},
	'wall-push-hold': {
		frames: [{ ...STAND, torso: 160, head: 162, arm: 60, forearm: 140, farArm: 56, farForearm: 136, thigh: -12, shin: -12, farThigh: -16, farShin: -16 }, { arm: 62 }],
		anchor: 'foot', dur: 2,
		props: [{ type: 'wall', at: 'hand', dx: 1.5 }],
		glow: ['shoulder']
	},
	'band-chest-press': {
		frames: [{ ...STAND, arm: 58, forearm: 92, farArm: 54, farForearm: 88 }, { arm: 88, forearm: 90, farArm: 84, farForearm: 88 }],
		dur: 2.6, still: 1,
		props: [{ type: 'band', from: 'hand', to: 'shoulder', w: 1.6, fixed: { dx: -4, dy: 3 } }],
		glow: ['shoulder']
	},
	'doorframe-internal-rotation': {
		view: 'front',
		frames: [{ ...FRONT, arm: 6, forearm: -70 }, { forearm: -74 }],
		dur: 2,
		props: [{ type: 'wall', at: 'hand', dx: -1.5 }],
		glow: ['shoulder'],
		arrows: [{ at: 'hand', d: 'M6 -4h-5', gold: true }]
	},
	'wall-shoulder-flexion': {
		frames: [{ ...STAND, arm: 40, forearm: 90 }, { arm: 42 }],
		dur: 2,
		props: [{ type: 'wall', at: 'hand', dx: 1.5 }],
		glow: ['shoulder'],
		arrows: [{ at: 'elbow', d: 'M0 -2h5', gold: true }]
	},
	'wall-shoulder-abduction': {
		view: 'front',
		frames: [{ ...FRONT, arm: 22, forearm: -75, len: { forearm: 0.5 } }, { arm: 24 }],
		dur: 2,
		props: [{ type: 'wall', at: 'elbow', dx: 1.5 }],
		glow: ['shoulder'],
		arrows: [{ at: 'elbow', d: 'M-3 -4h4', gold: true }]
	},
	'wall-shoulder-extension': {
		frames: [{ ...STAND, arm: -14, forearm: 80 }, { arm: -16 }],
		dur: 2,
		props: [{ type: 'wall', at: 'elbow', dx: -1.5 }],
		glow: ['shoulder'],
		arrows: [{ at: 'elbow', d: 'M2 -4h-5', gold: true }]
	},
	'band-lateral-raise-hold': {
		view: 'front',
		frames: [{ ...FRONT, arm: 60, forearm: 66, farArm: -60, farForearm: -66 }, { arm: 88, forearm: 92, farArm: -88, farForearm: -92 }],
		dur: 2.6, still: 1,
		props: [{ type: 'band', from: 'hand', to: 'foot', w: 1.4 }, { type: 'band', from: 'farHand', to: 'farFoot', w: 1.4 }],
		glow: [['shoulder', 'farShoulder']]
	},
	'band-front-raise': {
		frames: [{ ...STAND, arm: 50, forearm: 52, farArm: 46, farForearm: 48 }, { arm: 88, forearm: 90, farArm: 84, farForearm: 86 }],
		dur: 2.6, still: 1,
		props: [{ type: 'band', from: 'hand', to: 'foot', w: 1.4 }],
		glow: ['shoulder']
	},
	'band-overhead-press': {
		view: 'front',
		frames: [{ ...FRONT, arm: 96, forearm: 176, farArm: -96, farForearm: -176 }, { arm: 146, forearm: 160, farArm: -146, farForearm: -160 }],
		dur: 2.6, still: 1,
		props: [{ type: 'band', from: 'hand', to: 'foot', w: 1.4 }, { type: 'band', from: 'farHand', to: 'farFoot', w: 1.4 }],
		glow: [['shoulder', 'farShoulder']]
	},
	'band-row-hold': {
		frames: [{ ...STAND, arm: 70, forearm: 88, farArm: 66, farForearm: 86 }, { arm: -24, forearm: 90, farArm: -28, farForearm: 88 }],
		dur: 2.6, still: 1,
		props: [{ type: 'band', from: 'hand', to: 'hand', w: 1.6, fixed: { dx: 38 } }],
		glow: [['shoulder', 'elbow']]
	},
	'band-face-pull': {
		view: 'three-quarter',
		frames: [{ ...STAND, arm: 110, forearm: 100, farArm: 109, farForearm: 99 }, { arm: 85, forearm: -145, farArm: 84, farForearm: -142 }],
		dur: 2.6, still: 1,
		props: [{ type: 'band', from: 'hand', to: 'hand', w: 1.6, fixed: { dx: 28, dy: -2 } }],
		glow: ['shoulder']
	},
	'self-curl-hold': {
		frames: [{ ...STAND, arm: 4, forearm: 96, farArm: 78, farForearm: 0 }, { forearm: 98, farArm: 76 }],
		dur: 2,
		glow: [['shoulder', 'elbow']],
		arrows: [{ at: 'hand', d: 'M0 -6v4', gold: true }]
	},
	'band-overhead-pulldown': {
		view: 'rear',
		frames: [
			{ ...FRONT, arm: 162, forearm: 172, farArm: -162, farForearm: -172 },
			{ arm: 100, forearm: 176, farArm: -100, farForearm: -176 }
		],
		dur: 2.6,
		still: 1,
		props: [{ type: 'band', from: 'hand', to: 'farHand', w: 2, over: true }],
		glow: [['shoulder', 'farShoulder']]
	},
	'band-behind-back': {
		view: 'rear',
		frames: [
			{ ...FRONT, arm: -5, forearm: -5, farArm: 5, farForearm: 5 },
			{ arm: 24, forearm: 24, farArm: -24, farForearm: -24, scapula: 1.2 }
		],
		dur: 2.6,
		still: 1,
		props: [{ type: 'band', from: 'hand', to: 'farHand', w: 2.4, over: true }],
		glow: [['shoulder', 'neck']]
	},
	'band-lateral-leg-raise': {
		view: 'front',
		frames: [
			{ ...FRONT, arm: 12, forearm: 8, farArm: -80, farForearm: -80, thigh: 4, shin: 4, farThigh: -4, farShin: -2 },
			{ thigh: 36, shin: 36, foot: 94 }
		],
		anchor: 'farFoot',
		dur: 2.4,
		still: 1,
		props: [{ type: 'wall', at: 'farHand', dx: -3 }, { type: 'band', from: 'foot', to: 'farFoot', w: 1.6 }],
		glow: ['pelvis']
	},
	'band-kickback': {
		frames: [
			{ ...STAND, torso: 174, arm: 60, forearm: 80, thigh: 2, shin: 0, farThigh: -2, farShin: -2 },
			{ thigh: -30, shin: -32 }
		],
		anchor: 'farFoot',
		dur: 2.4,
		still: 1,
		props: [{ type: 'band', from: 'foot', to: 'farFoot', w: 1.8 }],
		glow: ['pelvis']
	},
	'band-front-leg-raise': {
		frames: [
			{ ...STAND, arm: 8, forearm: 14, thigh: 2, shin: 0, farThigh: -4, farShin: -2 },
			{ thigh: 36, shin: 36 }
		],
		anchor: 'farFoot',
		dur: 2.4,
		still: 1,
		props: [{ type: 'band', from: 'foot', to: 'farFoot', w: 1.8 }],
		glow: [['pelvis', 'knee']]
	},
	'band-wide-squat': {
		repStartAtEnd: true,
		view: 'front',
		frames: [
			{ ...FRONT, arm: 30, forearm: -70, farArm: -30, farForearm: 70, thigh: 20, shin: 12, farThigh: -20, farShin: -12 },
			{ thigh: 66, shin: 14, farThigh: -66, farShin: -14 }
		],
		anchor: 'pelvis',
		dur: 2.6,
		still: 1,
		props: [{ type: 'band', from: 'knee', to: 'farKnee', aboveKnees: true, w: 1.6 }],
		glow: [['pelvis', 'knee'], ['pelvis', 'farKnee']]
	},
	'band-narrow-squat': {
		repStartAtEnd: true,
		view: 'front',
		frames: [
			{ ...FRONT, arm: 30, forearm: -70, farArm: -30, farForearm: 70, thigh: 8, shin: 2, farThigh: -8, farShin: -2 },
			{ thigh: 44, shin: -10, farThigh: -44, farShin: 10 }
		],
		anchor: 'pelvis',
		dur: 2.6,
		still: 1,
		props: [{ type: 'band', from: 'knee', to: 'farKnee', aboveKnees: true, w: 1.6 }],
		glow: [['pelvis', 'knee'], ['pelvis', 'farKnee']]
	},
	'band-glute-bridge': {
		frames: [
			{ ...SUPINE, torso: -88, head: -92, arm: 90, forearm: 90, farArm: 88, farForearm: 88, thigh: 140, shin: 18, farThigh: 128, farShin: 10, foot: 108, farFoot: 100 },
			{ torso: -66, head: -80, thigh: 124, shin: 4, farThigh: 112, farShin: -4, foot: 94, farFoot: 86 }
		],
		mat: true,
		anchor: 'foot',
		dur: 2.4,
		still: 1,
		props: [{ type: 'band', from: 'knee', to: 'farKnee', aboveKnees: true, w: 2.6, over: true }],
		glow: ['pelvis']
	},
	'band-supine-abduction': {
		frames: [
			{ ...SUPINE, arm: 90, forearm: 90, farArm: 88, farForearm: 88, thigh: 140, shin: 18, farThigh: 136, farShin: 16, foot: 108, farFoot: 106 },
			{ thigh: 158, shin: 34, farThigh: 112, farShin: 0 }
		],
		mat: true,
		anchor: 'pelvis',
		dur: 2.4,
		still: 1,
		props: [{ type: 'band', from: 'knee', to: 'farKnee', aboveKnees: true, w: 2.6, over: true }],
		glow: ['pelvis']
	},
	'band-straight-leg-abduction': {
		frames: [
			{ ...SUPINE, arm: 92, forearm: 90, farArm: 88, farForearm: 90, thigh: 176, shin: 176, farThigh: 172, farShin: 172, foot: 86, farFoot: 82 },
			{ thigh: -164, shin: -164, foot: 106, farThigh: 150, farShin: 150, farFoot: 60 }
		],
		mat: true,
		anchor: 'pelvis',
		dur: 2.4,
		still: 1,
		props: [{ type: 'band', from: 'foot', to: 'farFoot', w: 1.6 }],
		glow: ['pelvis']
	},
	'band-scissor-kicks': {
		frames: [
			{ ...SUPINE, arm: 92, forearm: 90, farArm: 88, farForearm: 90, thigh: 156, shin: 156, farThigh: 112, farShin: 112, foot: 66, farFoot: 22 },
			{ thigh: 112, shin: 112, foot: 22, farThigh: 156, farShin: 156, farFoot: 66 }
		],
		mat: true,
		anchor: 'pelvis',
		dur: 1.2,
		props: [{ type: 'band', from: 'foot', to: 'farFoot', w: 1.6 }],
		glow: [['pelvis', 'neck']]
	},
	'band-wrist-extension': {
		frames: [
			{ ...CHAIR, torso: 172, head: 176, arm: 22, forearm: 88, farArm: 14, farForearm: 86, palm: 90 },
			{ palm: 140 }
		],
		anchor: 'pelvis',
		dur: 2.4,
		props: [...SEAT, { type: 'band', from: 'hand', to: 'foot', w: 0.8 }],
		glow: [['elbow', 'hand']],
		arrows: [{ at: 'hand', d: 'M6 2v-8', gold: true }]
	},
	'tyler-twist': {
		frames: [
			{ ...STAND, arm: 22, forearm: 90, farArm: 30, farForearm: 120 },
			{ forearm: 90 }
		],
		dur: 3,
		props: [{ type: 'bar', at: 'hand', angle: [180, 100] }],
		glow: [['elbow', 'hand']],
		arrows: [{ at: 'hand', d: 'M2 -10q8 2 9 9', gold: true }]
	},
	'reverse-tyler-twist': {
		frames: [
			{ ...STAND, arm: 22, forearm: 90, farArm: 30, farForearm: 120 },
			{ forearm: 90 }
		],
		dur: 3,
		props: [{ type: 'bar', at: 'hand', angle: [0, 80] }],
		glow: [['elbow', 'hand']],
		arrows: [{ at: 'hand', d: 'M2 10q8 -2 9 -9', gold: true }]
	},
	'ball-squeeze': {
		still: 1,
		frames: [
			{ ...CHAIR, arm: 50, forearm: 92 },
			{ torso: 177, arm: 52 }
		],
		anchor: 'pelvis',
		dur: 2,
		props: [...SEAT, { type: 'block', at: 'hand', w: 14, dx: 9 }, { type: 'ball', at: 'hand' }],
		glow: [['elbow', 'hand']],
		arrows: [{ at: 'hand', d: 'M-3 -6l3 3l3 -3', gold: true }]
	},
	'prone-retraction': {
		frames: [
			{ ...PRONE, arm: -84, forearm: -86, farArm: -86, farForearm: -88 },
			{ arm: -74, forearm: -78, farArm: -76, farForearm: -80 }
		],
		mat: true,
		dur: 3,
		glow: [['shoulder', 'neck']],
		arrows: [{ at: 'shoulder', d: 'M2 -5h-7', gold: true }]
	},
	'sidelying-external-rotation': {
		frames: [
			{ ...SUPINE, torso: -90, head: -96, arm: 92, forearm: 70, farArm: 100, farForearm: 92, thigh: 140, shin: 50, farThigh: 136, farShin: 46, foot: 140, farFoot: 136 },
			{ forearm: 170 }
		],
		mat: true,
		anchor: 'pelvis',
		dur: 3,
		still: 1,
		props: [{ type: 'dumbbell', at: 'hand', angle: [90, 90] }],
		glow: ['shoulder'],
		arrows: [{ at: 'elbow', d: 'M8 2q2 -8 -4 -12' }]
	},
	'chair-overhead-triceps': {
		frames: [
			{ ...CHAIR, arm: 172, forearm: -14, farArm: 120, farForearm: -124 },
			{ arm: 176, forearm: -22, farArm: 124, farForearm: -128 }
		],
		anchor: 'pelvis',
		dur: 3,
		props: SEAT,
		glow: ['elbow']
	},
	'chair-shoulder-cross': {
		view: 'front',
		frames: [
			{ ...CHAIR_FRONT, arm: -75, forearm: -75, farArm: -20, farForearm: 170 },
			{ arm: -80, forearm: -80, farArm: -26, farForearm: 176 }
		],
		anchor: 'pelvis',
		dur: 3,
		props: SEAT,
		glow: ['shoulder'],
		arrows: [{ at: 'hand', d: 'M-2 -4h-6', gold: true }]
	},
	'neck-tilt': {
		view: 'front',
		frames: [{ ...FRONT, head: 180 }, { head: 152 }],
		dur: 3,
		glow: [['neck', 'farShoulder']],
		arrows: [{ at: 'head', d: 'M8 -6q4 3 4 8' }]
	},
	'reverse-shoulder': {
		frames: [
			{ ...STAND, arm: -30, forearm: -36, farArm: -34, farForearm: -40 },
			{ torso: 150, head: 152, arm: -112, forearm: -116, farArm: -116, farForearm: -120 }
		],
		dur: 3.4,
		glow: [['shoulder', 'neck']],
		arrows: [{ at: 'hand', d: 'M-3 3q-4 -3 -3 -9', gold: true }]
	},
	'upward-salute': {
		frames: [
			{ ...STAND, arm: 134, forearm: 128, farArm: 138, farForearm: 132 },
			{ head: 192, bend: 1.8, arm: 144, forearm: 142, farArm: 148, farForearm: 146 }
		],
		dur: 3.4,
		glow: [['shoulder', 'pelvis']]
	},
	'chair-wrist-extension': {
		frames: [
			{ ...CHAIR, arm: 90, forearm: 90, farArm: 62, farForearm: 104 },
			{ arm: 88, forearm: 88, farArm: 58, farForearm: 108 }
		],
		props: SEAT,
		glow: [['elbow', 'hand']],
		arrows: [{ at: 'hand', d: 'M5 3q2 -6 -2 -9', gold: true }]
	},
	'chair-shoulder-rolls': {
		view: 'three-quarter',
		frames: [
			{ ...CHAIR_FRONT, arm: 4, forearm: 0, farArm: -4, farForearm: 0 },
			{ arm: 14, forearm: 10, torsoTurn: 12, nearShrug: 1 },
			{ arm: 4, forearm: 0, torsoTurn: 0, nearShrug: 2.6 },
			{ arm: -10, forearm: -4, torsoTurn: -12, nearShrug: 1 },
			{ arm: 4, forearm: 0, torsoTurn: 0, nearShrug: 0 }
		],
		anchor: 'pelvis',
		loop: true,
		dur: 2.4,
		props: SEAT,
		glow: ['shoulder'],
		arrows: [{ at: 'shoulder', d: 'M-5 -2a5 5 0 1 1 3 4' }]
	},
	'chair-overhead-reach': {
		frames: [
			{ ...CHAIR, arm: 172, forearm: 176, farArm: 168, farForearm: 172 },
			{ head: 184, arm: 178, forearm: 180, farArm: 174, farForearm: 178 }
		],
		dur: 3,
		props: SEAT,
		glow: [['shoulder', 'pelvis']],
		arrows: [{ at: 'hand', d: 'M0 -4v-6' }]
	},
	'standing-diver': {
		frames: [
			{ ...STAND, arm: 148, forearm: 144, farArm: 152, farForearm: 148 },
			{ torso: 118, head: 112, arm: 112, forearm: 112, farArm: 108, farForearm: 108, thigh: 14, shin: -8, farThigh: 8, farShin: -10 }
		],
		dur: 3.6,
		glow: [['pelvis', 'knee']],
		arrows: [{ at: 'hand', d: 'M3 0h6' }]
	},
	'bear-hug': {
		view: 'front',
		frames: [
			{ ...FRONT, arm: -45, forearm: -170, farArm: 55, farForearm: 178 },
			{ headPitch: 25, torso: 174, head: 160, bend: -2, arm: -49, forearm: -172, farArm: 58, farForearm: 176 }
		],
		dur: 3.4,
		glow: [['shoulder', 'neck']]
	},
	'cactus-arms': {
		view: 'three-quarter',
		frames: [
			{ ...FRONT, arm: 90, forearm: 180, farArm: -90, farForearm: 180 },
			{ arm: 98, forearm: 176, farArm: -98, farForearm: -176 }
		],
		dur: 3,
		glow: [['shoulder', 'farShoulder']]
	},
	'band-plank': {
		frames: [
			{ ...HIGH_PLANK, arm: 6, forearm: 6, farArm: -10, farForearm: -10 },
			{ arm: 10, forearm: 10, farArm: -14, farForearm: -14 }
		],
		mat: true,
		dur: 2.6,
		props: [{ type: 'band', from: 'hand', to: 'farHand', w: 1.4 }],
		glow: [['pelvis', 'neck']]
	},
	'band-shrug': {
		view: 'front',
		frames: [
			{ ...FRONT, arm: 8, forearm: 4, farArm: -8, farForearm: -4 },
			{ arm: 4, forearm: 2, farArm: -4, farForearm: -2, shrug: 2.6 }
		],
		dur: 2.6,
		still: 1,
		props: [
			{ type: 'band', from: 'hand', to: 'foot', w: 1.4 },
			{ type: 'band', from: 'farHand', to: 'farFoot', w: 1.4 }
		],
		glow: [['neck', 'shoulder'], ['neck', 'farShoulder']],
		arrows: [{ at: 'shoulder', d: 'M4 -2v-7', gold: true }, { at: 'farShoulder', d: 'M-4 -2v-7', gold: true }]
	},
	'band-lateral-raise': {
		view: 'front',
		frames: [
			{ ...FRONT, arm: 10, forearm: 6, farArm: -10, farForearm: -6 },
			{ arm: 84, forearm: 80, farArm: -84, farForearm: -80 }
		],
		dur: 3,
		still: 1,
		props: [
			{ type: 'band', from: 'hand', to: 'foot', w: 1.4 },
			{ type: 'band', from: 'farHand', to: 'farFoot', w: 1.4 }
		],
		glow: [['shoulder', 'farShoulder']]
	},
	'band-row': {
		frames: [
			{ ...STAND, arm: 88, forearm: 90, farArm: 84, farForearm: 88 },
			{ arm: -22, forearm: 84, farArm: -26, farForearm: 80 }
		],
		dur: 3,
		props: [
			{ type: 'wall', at: 'hand', dx: 6 },
			{ type: 'band', from: 'hand', to: 'hand', fixed: { dx: 6 }, w: 1.4 }
		],
		glow: [['shoulder', 'neck']],
		arrows: [{ at: 'hand', d: 'M-2 -6h-9', gold: true }]
	},

	/* -------------------------------------------------- Yoga & full body */
	'downward-dog': {
		frames: [DOWN_DOG, { thigh: -30, shin: -8, foot: 58 }, DOWN_DOG, { farThigh: -32, farShin: -10, farFoot: 58 }],
		loop: true,
		still: 0,
		anchor: 'hand',
		mat: true,
		dur: 4,
		glow: [['pelvis', 'knee']]
	},
	inchworm: {
		frames: [
			{ ...STAND, torso: 10, head: 4, arm: 4, forearm: 0, farArm: 0, farForearm: -4, thigh: 10, farThigh: 8 },
			DOWN_DOG,
			{ ...HIGH_PLANK, torso: 117 }
		],
		mat: true,
		anchor: 'foot',
		x: 26,
		dur: 4.5,
		still: 1,
		glow: [['pelvis', 'knee']]
	},
	'warrior-two': {
		view: 'front',
		frames: [
			{ ...FRONT, headTurn: 65, arm: 90, forearm: 90, farArm: -90, farForearm: -90, thigh: 44, shin: 0, foot: 60, farThigh: -38, farShin: -38, farFoot: -100 },
			{ thigh: 48, shin: 2, arm: 92, forearm: 92, farArm: -92, farForearm: -92 }
		],
		dur: 4,
		glow: [['pelvis', 'knee']]
	},
	'triangle-pose': {
		view: 'front',
		frames: [
			{ torso: 115, head: 125, arm: 4, forearm: 2, farArm: 180, farForearm: 180, thigh: 34, shin: 34, farThigh: -34, farShin: -34, foot: 100, farFoot: -100 },
			{ torso: 112, head: 122, arm: 6, forearm: 4, farArm: 178, farForearm: 178 }
		],
		dur: 4,
		glow: [['pelvis', 'neck']]
	},
	'tree-pose': {
		view: 'front',
		frames: [
			{ ...FRONT, arm: 160, forearm: -135, farArm: -160, farForearm: 135, thigh: 46, shin: -75, foot: -40, farThigh: -2, farShin: 0 },
			{ arm: 164, forearm: -140, farArm: -164, farForearm: 140 }
		],
		anchor: 'farFoot',
		dur: 4,
		glow: ['pelvis']
	},
	'worlds-greatest': {
		frames: [
			{ torso: 125, head: 115, arm: 30, forearm: 20, farArm: 4, farForearm: 0, thigh: 98, shin: -4, farThigh: -56, farShin: -66, farFoot: 0 },
			{ arm: 178, forearm: 180, head: 150 }
		],
		mat: true,
		anchor: 'foot',
		dur: 3.6,
		glow: [['pelvis', 'neck']]
	},

	/* --------------------------------------------------------------- Cardio */
	'jumping-jacks': {
		still: 1,
		view: 'front',
		frames: [
			{ ...FRONT, arm: 14, forearm: 8, farArm: -14, farForearm: -8, thigh: 3, shin: 1, farThigh: -3, farShin: -1 },
			{ arm: 156, forearm: 164, farArm: -156, farForearm: -164, thigh: 24, shin: 24, farThigh: -24, farShin: -24 }
		],
		anchor: 'pelvis',
		dur: 1.2
	},
	'high-knees': {
		frames: [
			{ ...STAND, arm: -40, forearm: 60, farArm: 40, farForearm: 150, thigh: 92, shin: 4, farThigh: -2, farShin: 0 },
			{ arm: 40, forearm: 150, farArm: -40, farForearm: 60, thigh: -2, shin: 0, farThigh: 92, farShin: 4 }
		],
		anchor: 'pelvis',
		dur: 0.9,
		glow: ['pelvis']
	},
	'butt-kicks': {
		frames: [
			{ ...STAND, arm: -30, forearm: 50, farArm: 30, farForearm: 140, thigh: -6, shin: -170, foot: -100, farThigh: 0, farShin: 0 },
			{ arm: 30, forearm: 140, farArm: -30, farForearm: 50, thigh: 0, shin: 0, foot: 90, farThigh: -6, farShin: -170, farFoot: -100 }
		],
		anchor: 'pelvis',
		dur: 0.9,
		glow: [['pelvis', 'knee']]
	},
	'mountain-climbers': {
		frames: [
			{ ...HIGH_PLANK, thigh: 55, shin: -40, farThigh: -63, farShin: -63 },
			{ thigh: -63, shin: -63, farThigh: 55, farShin: -40 }
		],
		mat: true,
		anchor: 'hand',
		dur: 1,
		glow: [['pelvis', 'neck']]
	},
	skater: {
		view: 'front',
		frames: [
			{ torso: 160, head: 170, arm: 120, forearm: 130, farArm: -40, farForearm: 20, thigh: 30, shin: -8, foot: 60, farThigh: 50, farShin: -50, farFoot: -120 },
			{ torso: -160, head: -170, arm: 40, forearm: -20, farArm: -120, farForearm: -130, thigh: -50, shin: 50, foot: 120, farThigh: -30, farShin: 8, farFoot: -60 }
		],
		anchor: 'pelvis',
		dur: 1.3,
		glow: ['pelvis']
	},
	'shadow-boxing': {
		still: 1,
		frames: [
			{ ...STAND, torso: 176, arm: 40, forearm: 150, farArm: 30, farForearm: 160, thigh: 16, shin: 0, farThigh: -16, farShin: -4 },
			{ arm: 92, forearm: 92 },
			{ arm: 40, forearm: 150, farArm: 90, farForearm: 90 }
		],
		loop: true,
		anchor: 'foot',
		dur: 1.4
	},

	/* ------------------------------------------------------------ Fallback */
	stretch: {
		still: 0,
		view: 'front',
		frames: [
			{ ...FRONT, torso: 180, head: 180, arm: 150, forearm: 222, farArm: -150, farForearm: -222 },
			{ torso: 172, head: 174, arm: 142, forearm: 214, farArm: -158, farForearm: -230 },
			{ torso: 180, head: 180, arm: 150, forearm: 222, farArm: -150, farForearm: -222 },
			{ torso: 188, head: 186, arm: 158, forearm: 230, farArm: -142, farForearm: -214 }
		],
		loop: true,
		dur: 6
	},

	/* ------------------------------------------------- RSI and thoracic outlet */
	'chin-tuck': {
		frames: [{ ...CHAIR, head: 180, headRetract: 0 }, { headRetract: 2.4 }],
		dur: 2.4,
		anchor: 'pelvis',
		props: SEAT,
		glow: ['neck'],
		arrows: [{ at: 'head', d: 'M8 -2h-6', gold: true }]
	},
	scalene: {
		view: 'front',
		frames: [{ ...CHAIR_FRONT, head: 192, farArm: -8, farForearm: 128 }, { head: 208 }],
		anchor: 'pelvis',
		props: SEAT,
		glow: [['neck', 'shoulder']],
		arrows: [{ at: 'head', d: 'M-4 -10q-6 2 -8 8', gold: true }]
	},
	levator: {
		frames: [{ ...CHAIR, head: 150, arm: 172, forearm: 112 }, { head: 132, arm: 166, forearm: 104 }],
		anchor: 'pelvis',
		props: SEAT,
		glow: [['neck', 'shoulder']],
		arrows: [{ at: 'head', d: 'M6 -4q3 5 0 9', gold: true }]
	},
	'wrist-flexor': {
		frames: [
			{ ...STAND, arm: 90, forearm: 90, farArm: 62, farForearm: 104 },
			{ arm: 88, forearm: 88, farArm: 58, farForearm: 108 }
		],
		glow: [['elbow', 'hand']],
		arrows: [{ at: 'hand', d: 'M5 3q2 -6 -2 -9', gold: true }]
	},
	'wrist-extensor': {
		frames: [
			{ ...STAND, arm: 90, forearm: 90, farArm: 70, farForearm: 96 },
			{ arm: 88, forearm: 88, farArm: 66, farForearm: 100 }
		],
		glow: [['elbow', 'hand']],
		arrows: [{ at: 'hand', d: 'M5 -3q2 6 -2 9', gold: true }]
	},
	'prayer-stretch': {
		view: 'front',
		frames: [
			{ ...FRONT, arm: 34, forearm: -92, farArm: -34, farForearm: 92 },
			{ arm: 50, forearm: -100, farArm: -50, farForearm: 100 }
		],
		dur: 3,
		glow: ['hand'],
		arrows: [{ at: 'hand', d: 'M0 8v6', gold: true }]
	},
	'tendon-glides': {
		view: 'front',
		frames: [
			{ ...CHAIR_FRONT, arm: 18, forearm: 160, farArm: -18, farForearm: -160, palm: 165, farPalm: -165 },
			{ arm: 22, forearm: 150, farArm: -22, farForearm: -150, palm: 95, farPalm: -95 }
		],
		anchor: 'pelvis',
		props: SEAT,
		dur: 2,
		glow: ['hand', 'farHand']
	},
	'nerve-glide': {
		view: 'front',
		frames: [{ ...FRONT, arm: 90, forearm: 90, palm: 90, handSurface: 'palm' }, { palm: 145, head: 205 }],
		dur: 2.6,
		glow: [['shoulder', 'elbow']],
		arrows: [{ at: 'head', d: 'M-6 -10q-6 2 -8 8' }]
	},
	'ulnar-glide': {
		view: 'front',
		frames: [{ ...FRONT, arm: 90, forearm: -125, palm: -160, handSurface: 'palm' }, { arm: 93, forearm: -128, head: 202 }],
		dur: 2.6,
		glow: ['elbow']
	},
	'radial-glide': {
		view: 'front',
		frames: [{ ...FRONT, arm: 14, forearm: 8, palm: 8, handSurface: 'back' }, { arm: 20, forearm: 20, palm: -52, head: 205 }],
		dur: 2.6,
		glow: [['shoulder', 'hand']],
		arrows: [{ at: 'head', d: 'M-6 -10q-6 2 -8 8' }]
	},
	'doorway-stretch': {
		frames: [
			{ ...STAND, arm: -88, forearm: 180, farArm: -92, farForearm: 176, thigh: 18, shin: 4, farThigh: -10, farShin: -6 },
			{ torso: 172, head: 176, arm: -100, forearm: 178, farArm: -104, farForearm: 174, thigh: 24, shin: 2 }
		],
		anchor: 'hand',
		props: [{ type: 'wall', at: 'hand', dx: -1.5 }],
		glow: [['shoulder', 'neck']],
		arrows: [{ at: 'neck', d: 'M4 -4h6', gold: true }]
	},
	'thoracic-extension': {
		frames: [
			{ ...CHAIR, head: 184, arm: 152, forearm: -132, farArm: 148, farForearm: -136 },
			{ torso: 190, head: 212, bend: 4, arm: 164, forearm: -120, farArm: 160, farForearm: -124 }
		],
		anchor: 'pelvis',
		props: SEAT,
		dur: 3.4,
		glow: [['neck', 'pelvis']],
		arrows: [{ at: 'head', d: 'M-2 -10q-6 0 -9 5' }]
	},
	'belly-breathing': {
		view: 'front',
		frames: [
			{ ...CHAIR_FRONT, arm: 12, forearm: -64, farArm: -6, farForearm: 5, breath: 0 },
			{ arm: 16, forearm: -60, breath: 1.25 }
		],
		anchor: 'pelvis',
		props: SEAT,
		dur: 4.5,
		glow: [['neck', 'pelvis']]
	},

	/* -------------------------------------------- Finger extensor band (one hand) */
	'finger-band': {
		still: 1,
		view: 'front',
		frames: [
			{ ...CHAIR_FRONT, arm: 30, forearm: 140, palm: 150, farArm: -8, farForearm: 20 },
			{ arm: 32, forearm: 138, palm: 125 }
		],
		anchor: 'pelvis',
		props: SEAT,
		dur: 2.2,
		glow: ['hand'],
		arrows: [
			{ at: 'hand', d: 'M1 -5v-6', gold: true },
			{ at: 'hand', d: 'M4 -3l5 -5', gold: true },
			{ at: 'hand', d: 'M5 1h7', gold: true }
		]
	},
	'thumb-band': {
		still: 1,
		view: 'front',
		frames: [
			{ ...CHAIR_FRONT, arm: 30, forearm: 140, palm: 150, farArm: -8, farForearm: 20 },
			{ arm: 32, forearm: 138, palm: 125 }
		],
		anchor: 'pelvis',
		props: SEAT,
		dur: 2.2,
		glow: ['hand'],
		arrows: [{ at: 'hand', d: 'M-3 -3l-4 -6', gold: true }]
	},

	'thumb-band-extension': {
		view: 'front',
		frames: [
			{ ...CHAIR_FRONT, arm: 30, forearm: 140, palm: 150, farArm: -8, farForearm: 20 },
			{ arm: 32, forearm: 138, palm: 125 }
		],
		anchor: 'pelvis',
		props: SEAT,
		dur: 2.2,
		glow: ['hand'],
		arrows: [{ at: 'hand', d: 'M4 3h8', gold: true }]
	},
	'finger-band-single': {
		view: 'front',
		frames: [
			{ ...CHAIR_FRONT, arm: 48, forearm: 160, farArm: -16, farForearm: -8 },
			{ arm: 50, forearm: 164, palm: 160 }
		],
		dur: 2.2,
		anchor: 'pelvis',
		props: SEAT,
		glow: ['hand'],
		arrows: [{ at: 'hand', d: 'M1 -5v-7', gold: true }]
	},
	'thumb-opposition': {
		view: 'front',
		frames: [
			{ ...CHAIR_FRONT, arm: 48, forearm: 160, farArm: -16, farForearm: -8 },
			{ arm: 50, forearm: 164 }
		],
		dur: 2.2,
		anchor: 'pelvis',
		props: SEAT,
		glow: ['hand'],
		arrows: [{ at: 'hand', d: 'M-5 -2q1 -7 7 -7' }]
	},
	'ball-pinch': {
		frames: [{ ...CHAIR, arm: 18, forearm: 88 }, { arm: 19, forearm: 90 }],
		dur: 2,
		anchor: 'pelvis',
		props: [...SEAT, { type: 'ball', at: 'hand' }],
		glow: [['elbow', 'hand']],
		arrows: [{ at: 'hand', d: 'M7 -7l-3 3', gold: true }, { at: 'hand', d: 'M7 6l-3 -3', gold: true }]
	},
	'ball-thumb-press': {
		frames: [{ ...CHAIR, arm: 18, forearm: 88 }, { arm: 19, forearm: 90 }],
		dur: 2,
		anchor: 'pelvis',
		props: [...SEAT, { type: 'ball', at: 'hand' }],
		glow: [['elbow', 'hand']],
		arrows: [{ at: 'hand', d: 'M2 -10v5', gold: true }]
	},
	'ball-finger-squeeze': {
		frames: [{ ...CHAIR, arm: 18, forearm: 88 }, { arm: 19, forearm: 90 }],
		dur: 2,
		anchor: 'pelvis',
		props: [...SEAT, { type: 'ball', at: 'hand' }],
		glow: [['elbow', 'hand']],
		arrows: [{ at: 'hand', d: 'M-2 -8l3 4', gold: true }, { at: 'hand', d: 'M9 -8l-3 4', gold: true }]
	},
	'ball-fingertip-squeeze': {
		frames: [{ ...CHAIR, arm: 18, forearm: 88 }, { arm: 19, forearm: 90 }],
		dur: 2,
		anchor: 'pelvis',
		props: [...SEAT, { type: 'ball', at: 'hand' }],
		glow: [['elbow', 'hand']],
		arrows: [{ at: 'hand', d: 'M8 -5q3 4 -1 7', gold: true }]
	},
	'ball-roll': {
		frames: [
			{ ...CHAIR, arm: 50, forearm: 92 },
			{ arm: 62, forearm: 98, torso: 174 }
		],
		dur: 2.6,
		props: [...SEAT, { type: 'block', at: 'hand', w: 14, dx: 9 }, { type: 'ball', at: 'hand' }],
		glow: [['elbow', 'hand']],
		arrows: [{ at: 'hand', d: 'M-3 5h10' }]
	},

	/* ------------------------------------------------------- Wrist dumbbell */
	'db-wrist-extension': {
		still: 1,
		frames: [{ ...CHAIR, torso: 166, head: 172, arm: 36, forearm: 90, palm: 72 }, { palm: 118 }],
		dur: 2.4,
		anchor: 'pelvis',
		props: [...SEAT, { type: 'dumbbell', at: 'hand', angle: [-18, 28] }],
		glow: [['elbow', 'hand']],
		arrows: [{ at: 'hand', d: 'M6 2v-8', gold: true }]
	},
	'db-wrist-flexion': {
		still: 1,
		frames: [{ ...CHAIR, torso: 166, head: 172, arm: 36, forearm: 90, palm: 72 }, { palm: 90 }, { palm: 118 }],
		dur: 2.4,
		anchor: 'pelvis',
		props: [...SEAT, { type: 'dumbbell', at: 'hand', angle: [-18, 0, 28] }],
		glow: [['elbow', 'hand']],
		arrows: [{ at: 'hand', d: 'M6 -6v8', gold: true }]
	},
	'db-forearm-rotation': {
		still: 1,
		frames: [{ ...CHAIR, arm: 8, forearm: 90 }, { forearm: 91 }],
		dur: 2.6,
		anchor: 'pelvis',
		props: [...SEAT, { type: 'dumbbell', at: 'hand', angle: [0, 90] }],
		glow: [['elbow', 'hand']],
		arrows: [{ at: 'hand', d: 'M-2 -8a8 8 0 0 1 10 6', gold: true }]
	},
	'db-ulnar-deviation': {
		still: 1,
		frames: [{ ...CHAIR, arm: 6, forearm: 10 }, { forearm: 22 }],
		dur: 2.4,
		anchor: 'pelvis',
		props: [...SEAT, { type: 'dumbbell', at: 'hand', angle: [90, 125] }],
		glow: ['hand'],
		arrows: [{ at: 'hand', d: 'M-6 4v-7', gold: true }]
	},
	'db-radial-deviation': {
		still: 1,
		frames: [{ ...CHAIR, arm: 6, forearm: 10 }, { forearm: 22 }],
		dur: 2.4,
		anchor: 'pelvis',
		props: [...SEAT, { type: 'dumbbell', at: 'hand', angle: [90, 55] }],
		glow: ['hand'],
		arrows: [{ at: 'hand', d: 'M6 4v-7', gold: true }]
	},

	/* ---------------------------------------------------------- RSI rehab */
	'hand-resist-extension': {
		frames: [
			{ ...CHAIR, torso: 166, head: 172, arm: 36, forearm: 90, farArm: 30, farForearm: 86 },
			{ forearm: 89, farForearm: 85 }
		],
		dur: 2,
		anchor: 'pelvis',
		props: SEAT,
		glow: [['elbow', 'hand']],
		arrows: [{ at: 'hand', d: 'M5 3v-7', gold: true }]
	},
	'hand-resist-flexion': {
		frames: [
			{ ...CHAIR, torso: 166, head: 172, arm: 36, forearm: 90, farArm: 44, farForearm: 96 },
			{ forearm: 89, farForearm: 95 }
		],
		dur: 2,
		anchor: 'pelvis',
		props: SEAT,
		glow: [['elbow', 'hand']],
		arrows: [{ at: 'hand', d: 'M5 -4v7', gold: true }]
	},
	'elbow-glide': {
		frames: [{ ...STAND, arm: 8, forearm: 18, palm: 18, handSurface: 'back' }, { arm: 14, forearm: 160, palm: 160, handSurface: 'palm' }],
		dur: 2.6,
		glow: ['elbow'],
		arrows: [{ at: 'elbow', d: 'M7 2a8 8 0 0 0 -1 -11' }]
	},
	'wall-biceps': {
		frames: [
			{ ...STAND, arm: -88, forearm: -90, palm: 180, handSurface: 'edge' },
			{ torso: 170, head: 176, arm: -96, forearm: -98, thigh: 10, shin: 2 }
		],
		anchor: 'hand',
		props: [{ type: 'wall', at: 'hand', dx: -1.5 }],
		glow: [['shoulder', 'elbow']],
		arrows: [{ at: 'shoulder', d: 'M4 -4h6', gold: true }]
	},
	'wall-pec': {
		frames: [
			{ ...STAND, arm: -90, forearm: 180, thigh: 18, shin: 4, farThigh: -10, farShin: -6 },
			{ torso: 174, head: 178, arm: -98, forearm: 178, thigh: 24, shin: 2 }
		],
		anchor: 'hand',
		props: [{ type: 'wall', at: 'hand', dx: -1.5 }],
		glow: [['shoulder', 'neck']],
		arrows: [{ at: 'neck', d: 'M4 -4h6', gold: true }]
	},
	'towel-stretch': {
		frames: [
			{ ...STAND, arm: -176, forearm: -100, farArm: -24, farForearm: -150 },
			{ arm: -178, forearm: -92, farArm: -30, farForearm: -160 }
		],
		dur: 3,
		props: [{ type: 'strap', from: 'hand', to: 'farHand' }],
		glow: ['shoulder', 'farShoulder'],
		arrows: [{ at: 'hand', d: 'M-4 0v-6', gold: true }]
	},
	pendulum: {
		frames: [
			{ ...STAND, torso: 118, head: 112, arm: -10, forearm: -8, farArm: 72, farForearm: 70, thigh: 8, farThigh: -14, farShin: -10 },
			{ arm: 4, forearm: 4 },
			{ arm: 16, forearm: 18 }
		],
		loop: true,
		dur: 3,
		props: [{ type: 'block', at: 'farHand', w: 10 }],
		glow: ['shoulder'],
		arrows: [{ at: 'hand', d: 'M-6 2a7 4 0 1 0 12 0' }]
	},
	'wall-external-rotation': {
		view: 'front',
		frames: [{ ...FRONT, arm: 6, forearm: 86 }, { forearm: 88 }],
		dur: 2,
		props: [{ type: 'wall', at: 'hand', dx: 1.5 }],
		glow: ['shoulder'],
		arrows: [{ at: 'hand', d: 'M-6 -4h5', gold: true }]
	},
	'wall-slide': {
		frames: [
			{ ...STAND, arm: 98, forearm: 180, farArm: 98, farForearm: 180, palm: 180, farPalm: 180 },
			{ arm: 124, forearm: 180, farArm: 124, farForearm: 180 }
		],
		anchor: 'hand',
		props: [{ type: 'wall', at: 'hand', dx: 1.5 }],
		dur: 3,
		glow: [['shoulder', 'neck']],
		arrows: [{ at: 'hand', d: 'M3 4v-8' }]
	},
	'prone-ytw': {
		frames: [
			{ ...PRONE, head: 98, arm: 106, forearm: 106, farArm: 102, farForearm: 102 },
			{ arm: 158, forearm: 158, farArm: 154, farForearm: 154, len: { arm: 0.45, forearm: 0.45, farArm: 0.45, farForearm: 0.45 } },
			{ arm: 172, forearm: 100, farArm: 168, farForearm: 96, len: { arm: 0.45, forearm: 0.9, farArm: 0.45, farForearm: 0.9 } }
		],
		dur: 5,
		glow: [['shoulder', 'neck']],
		arrows: [{ at: 'shoulder', d: 'M-2 -6v-5', gold: true }]
	},
	'prone-cobra': {
		frames: [
			{ ...PRONE, torso: 98, head: 96, arm: -96, forearm: -96, farArm: -98, farForearm: -98 },
			{ torso: 104, head: 100, arm: -106, forearm: -106, farArm: -108, farForearm: -108 }
		],
		dur: 3,
		glow: [['shoulder', 'neck']],
		arrows: [{ at: 'neck', d: 'M0 -4v-6', gold: true }]
	},
	'reach-round': {
		frames: [
			{ ...STAND, head: 172, arm: 90, forearm: 92, farArm: 88, farForearm: 90 },
			{ torso: 174, head: 140, bend: -5, arm: 96, forearm: 96, farArm: 94, farForearm: 94 }
		],
		dur: 3.4,
		glow: [['neck', 'shoulder']],
		arrows: [{ at: 'hand', d: 'M3 0h6' }]
	},
	'supine-chest-opener': {
		frames: [
			{ ...SUPINE, arm: -96, forearm: -92, farArm: -100, farForearm: -96 },
			{ arm: -104, forearm: -98, farArm: -108, farForearm: -102 }
		],
		dur: 4,
		props: [{ type: 'block', at: 'shoulder', w: 30 }],
		glow: [['shoulder', 'neck']]
	},
	'supine-chin-nod': {
		still: 1,
		frames: [
			{ ...SUPINE, thigh: 140, shin: 18, farThigh: 138, farShin: 16, foot: 108, farFoot: 106 },
			{ head: -99, headRetract: 0.65 }
		],
		mat: true,
		dur: 2.4,
		glow: ['neck'],
		arrows: [{ at: 'head', d: 'M-2 -8q-6 3 -5 9', gold: true }]
	},
	'neck-rotation': {
		still: 1,
		view: 'front',
		frames: [{ ...CHAIR_FRONT, head: 180, headTurn: 0 }, { headTurn: 65 }],
		dur: 4,
		anchor: 'pelvis',
		props: SEAT,
		glow: ['neck'],
		arrows: [{ at: 'head', d: 'M-9 -9q9 -7 18 0' }]
	},
	'thumb-tuck': {
		view: 'front',
		frames: [{ ...FRONT, arm: 30, forearm: 92 }, { forearm: 112 }],
		dur: 3,
		glow: ['hand'],
		arrows: [{ at: 'hand', d: 'M4 -2q2 5 -1 8', gold: true }]
	},
	'thumb-band-flexion': {
		view: 'front',
		frames: [
			{ ...CHAIR_FRONT, arm: 30, forearm: 140, palm: 150, farArm: -8, farForearm: 20 },
			{ arm: 32, forearm: 138, palm: 125 }
		],
		anchor: 'pelvis',
		props: SEAT,
		dur: 2.2,
		glow: ['hand'],
		arrows: [{ at: 'hand', d: 'M2 3h-8', gold: true }]
	},
	'hand-resist-ulnar': {
		view: 'front',
		frames: [{ ...CHAIR_FRONT, arm: 30, forearm: 92, farArm: -10, farForearm: 70 }, { forearm: 91 }],
		dur: 2,
		anchor: 'pelvis',
		props: SEAT,
		glow: [['elbow', 'hand']],
		arrows: [{ at: 'hand', d: 'M4 2v7', gold: true }]
	},
	'hand-resist-radial': {
		view: 'front',
		frames: [{ ...CHAIR_FRONT, arm: 30, forearm: 92, farArm: -10, farForearm: 70 }, { forearm: 93 }],
		dur: 2,
		anchor: 'pelvis',
		props: SEAT,
		glow: [['elbow', 'hand']],
		arrows: [{ at: 'hand', d: 'M4 -2v-7', gold: true }]
	},
	'finger-flexion-hold': {
		frames: [
			{ ...CHAIR, torso: 166, head: 172, arm: 36, forearm: 90, farArm: 44, farForearm: 96 },
			{ forearm: 89, farForearm: 95 }
		],
		dur: 2,
		anchor: 'pelvis',
		props: SEAT,
		glow: ['hand'],
		arrows: [{ at: 'hand', d: 'M5 -3q4 3 1 7', gold: true }]
	},
	'ulnar-deviator-stretch': {
		view: 'front',
		frames: [{ ...FRONT, arm: 30, forearm: 92 }, { forearm: 74 }],
		dur: 3,
		glow: [['elbow', 'hand']],
		arrows: [{ at: 'hand', d: 'M4 2q2 -5 -1 -8', gold: true }]
	},
	'thumb-flexor-stretch': {
		frames: [
			{ ...STAND, arm: 90, forearm: 90, farArm: 62, farForearm: 104 },
			{ arm: 88, forearm: 88, farArm: 58, farForearm: 108 }
		],
		glow: ['hand'],
		arrows: [{ at: 'hand', d: 'M-2 -3l-5 -5', gold: true }]
	},
	'interossei-stretch': {
		view: 'front',
		frames: [
			{ ...CHAIR_FRONT, arm: 18, forearm: 160, farArm: -18, farForearm: -160, palm: 165, farPalm: -165 },
			{ arm: 20, forearm: 156, palm: 150 }
		],
		anchor: 'pelvis',
		props: SEAT,
		dur: 3,
		glow: ['hand'],
		arrows: [
			{ at: 'hand', d: 'M-2 -6l-4 -4', gold: true },
			{ at: 'hand', d: 'M2 -6l4 -4', gold: true }
		]
	},
	'lumbrical-stretch': {
		frames: [
			{ ...STAND, arm: 90, forearm: 90, farArm: 62, farForearm: 104 },
			{ arm: 88, forearm: 88, farArm: 60, farForearm: 106 }
		],
		glow: ['hand'],
		arrows: [{ at: 'hand', d: 'M5 2q2 -5 -1 -8', gold: true }]
	}
};
