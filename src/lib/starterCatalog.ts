export const starterActivityLabels = {
	running: 'Running',
	stretching: 'Stretching',
	posture: 'Posture',
	yoga: 'Yoga',
	pilates: 'Pilates',
	balance: 'Balance',
	mobility: 'Mobility',
	strength: 'Strength',
	'desk-breaks': 'Desk breaks',
	'rehab-recovery': 'Rehab & recovery'
} as const;

export type StarterActivity = keyof typeof starterActivityLabels;

export interface StarterMetadata {
	title: string;
	description: string;
	activity: StarterActivity;
	onboardingDescription?: string;
	routineName?: string;
}

/** Starters in suggested browsing order. */
export const starterCatalog = {
	'desk-reset': { title: 'Desk reset', description: 'Neck, shoulders and wrists', activity: 'desk-breaks' },
	'typing-break': { title: 'Typing break', description: 'A quick reset between keyboard sessions', activity: 'desk-breaks' },
	'rsi-upper-body': { title: 'RSI circuit', description: 'Neck to fingertips in one go', activity: 'rehab-recovery', routineName: 'RSI upper-body circuit' },
	'elbow-relief': { title: 'Elbow relief', description: 'Tennis and golfer’s elbow rehab', activity: 'rehab-recovery' },
	'tennis-elbow-loading': { title: 'Tennis elbow loading', description: 'A wrist hold, then 3 × 15 Tyler twists. Loading is the core treatment', activity: 'rehab-recovery', onboardingDescription: 'For outer elbow pain. A wrist hold, then Tyler twists' },
	'golfers-elbow-loading': { title: 'Golfer’s elbow loading', description: 'A wrist hold, then 3 × 15 reverse Tyler twists. Loading is the core treatment', activity: 'rehab-recovery', onboardingDescription: 'For inner elbow pain. A wrist hold, then reverse Tyler twists' },
	'neck-shoulder-wrist-stretch': { title: 'Neck, shoulders & wrists', description: '24 short stretches, 15 seconds each: neck, shoulders, chest and wrists, standing or on a chair', activity: 'stretching' },
	'loop-band-full-body': { title: 'Loop band full body', description: '15 beginner moves with a loop band: arms, legs, glutes and core, 10 reps each', activity: 'strength', onboardingDescription: 'Beginner band reps for arms, chest and legs' },
	'physio-wrist-shoulder': { title: 'Physio programme', description: '16 moves for wrist, forearm and shoulder blades, 2–3 sets each', activity: 'rehab-recovery', routineName: 'Physio programme: wrist & shoulder' },
	'shoulder-rehab': { title: 'Shoulder & upper back', description: 'Rotator cuff and posture work', activity: 'rehab-recovery' },
	'neck-shoulder-strength': { title: 'Neck & shoulder strength', description: 'About 3 minutes with a light band, most days. The kind of dose that helped office neck pain in trials', activity: 'strength', onboardingDescription: 'A few minutes with a light band' },
	'wrist-relief': { title: 'Wrist & forearm', description: 'For RSI-prone hands and forearms', activity: 'rehab-recovery', onboardingDescription: 'Gentle moves for RSI-prone hands', routineName: 'Wrist & forearm relief' },
	'thoracic-outlet': { title: 'Thoracic outlet', description: 'Open the neck, chest and collarbone', activity: 'rehab-recovery', routineName: 'Thoracic outlet relief' },
	'finger-band': { title: 'Finger band', description: 'Extensor band: reps, holds and slow lowers', activity: 'rehab-recovery', routineName: 'Finger band workout' },
	'wrist-dumbbells': { title: 'Wrist dumbbells', description: 'Six wrist movements, three rounds', activity: 'strength' },
	'wrist-forearm-strength': { title: 'Wrist & forearm strength', description: 'Light dumbbell reps for extension, flexion and rotation, one round', activity: 'strength', onboardingDescription: 'Light dumbbell reps, one round' },
	'wrist-dumbbell-holds': { title: 'Dumbbell holds', description: 'Isometric holds for all six directions', activity: 'strength', routineName: 'Wrist dumbbell holds' },
	'nerve-glides': { title: 'Nerve glides', description: 'Gentle arm nerve flossing, two rounds', activity: 'rehab-recovery' },
	'neck-shoulder-release': { title: 'Neck & shoulders', description: 'Ease tension from desk work', activity: 'desk-breaks', routineName: 'Neck & shoulder release' },
	'morning-mobility': { title: 'Morning mobility', description: 'Wake up your whole body', activity: 'mobility', onboardingDescription: 'Spine, hips and hamstrings to start the day' },
	'bedtime-wind-down': { title: 'Bedtime wind-down', description: 'Slow, gentle evening movement', activity: 'stretching', onboardingDescription: 'Slow floor stretches before sleep' },
	'lower-body-reset': { title: 'Lower-body reset', description: 'Hips, legs and calves', activity: 'stretching' },
	'runner-recovery': { title: 'Runner’s recovery', description: 'Easy post-run release', activity: 'running' },
	'full-body-mobility': { title: 'Full-body mobility', description: 'A balanced daily flow', activity: 'mobility', onboardingDescription: 'Head to toe in one easy flow' },
	'posture-fix': { title: 'Posture fix', description: 'Upper back, chest and neck', activity: 'posture' },
	'lower-back-relief': { title: 'Lower-back relief', description: 'Gentle floor release for the spine', activity: 'rehab-recovery' },
	'hip-opener': { title: 'Hip opener', description: 'Deep work for tight hips', activity: 'stretching' },
	'pre-workout-warmup': { title: 'Pre-workout warm-up', description: 'Raise heart rate and loosen up', activity: 'mobility', onboardingDescription: 'Get warm before training' },
	'core-isometrics': { title: 'Core isometrics', description: 'Two rounds of core holds', activity: 'strength' },
	'band-isometrics': { title: 'Mini-band isometrics', description: 'Arms and shoulders with a loop band', activity: 'strength', onboardingDescription: 'Shoulder and arm holds with a light band' },
	'isometric-flexibility': { title: 'Isometric flexibility', description: 'Contract-relax to gain range', activity: 'stretching', onboardingDescription: 'Contract, then relax deeper into each stretch' },
	'pre-run-warm-up': { title: 'Pre-run warm-up', description: 'Wake up your ankles, hips and legs before an easy run', activity: 'running' },
	'runner-ankle-hip-mobility': { title: 'Runner ankle & hip mobility', description: 'Build comfortable range through the ankles and hips', activity: 'running' },
	'full-body-stretch': { title: 'Full-body stretch', description: 'Stretch your sides, chest, hips and legs', activity: 'stretching' },
	'upper-body-stretch': { title: 'Upper-body stretch', description: 'Ease into stretches for your chest, shoulders and sides', activity: 'stretching' },
	'seated-posture-break': { title: 'Seated posture break', description: 'Move your neck, shoulders and upper back from a chair', activity: 'posture' },
	'wall-posture-circuit': { title: 'Wall posture circuit', description: 'Move your upper back, then work your shoulders and chest at the wall', activity: 'posture' },
	'gentle-floor-yoga': { title: 'Gentle floor yoga', description: 'A slow mat sequence for your back, hips and shoulders', activity: 'yoga' },
	'standing-yoga-basics': { title: 'Standing yoga basics', description: 'Practise five foundational standing poses', activity: 'yoga' },
	'mat-pilates-foundations': { title: 'Mat Pilates foundations', description: 'Practise breathing, core control and slow leg movements', activity: 'pilates' },
	'mat-pilates-hips-glutes': { title: 'Mat Pilates hips & glutes', description: 'Work your glutes with bridges and side-lying exercises', activity: 'pilates' },
	'standing-balance-basics': { title: 'Standing balance basics', description: 'Practise weight shifts and supported single-leg holds', activity: 'balance' },
	'low-impact-warm-up': { title: 'Low-impact warm-up', description: 'Warm up from shoulders to legs with easy standing movements', activity: 'mobility' }
} satisfies Record<string, StarterMetadata>;

export type StarterRoutineKind = keyof typeof starterCatalog;
export type StarterOption = StarterMetadata & { kind: StarterRoutineKind };

export const starterOptions: StarterOption[] = (Object.keys(starterCatalog) as StarterRoutineKind[])
	.map((kind) => ({ kind, ...starterCatalog[kind] }));
