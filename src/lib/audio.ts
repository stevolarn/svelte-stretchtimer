let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
	if (typeof window === 'undefined') return null;
	if (!ctx) {
		const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
		if (!AC) return null;
		ctx = new AC();
	}
	if (ctx.state === 'suspended') void ctx.resume();
	return ctx;
}

export interface BeepOptions {
	freq?: number;
	duration?: number;
	gain?: number;
	type?: OscillatorType;
	/** seconds from now to schedule the note */
	delay?: number;
}

const BEEP_GAIN_BOOST = 1.35;

/** Play a single short oscillator tone. Safe to call before any user gesture
 *  (it will simply be silent until the context can run). */
export function beep({ freq = 880, duration = 0.12, gain = 0.12, type = 'sine', delay = 0 }: BeepOptions = {}, volume = 100): void {
	if (volume === 0) return;
	const c = getCtx();
	if (!c) return;
	const t0 = c.currentTime + delay;
	const osc = c.createOscillator();
	const amp = c.createGain();
	osc.type = type;
	osc.frequency.value = freq;
	amp.gain.setValueAtTime(0.0001, t0);
	amp.gain.exponentialRampToValueAtTime(Math.min(1, gain * BEEP_GAIN_BOOST) * (volume / 100), t0 + 0.01);
	amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
	osc.connect(amp);
	amp.connect(c.destination);
	osc.start(t0);
	osc.stop(t0 + duration + 0.05);
}

/** Stretch start cue. */
export function beepStart(volume = 100): void {
	beep({ freq: 880, duration: 0.16, type: 'sine' }, volume);
}

/** Side switch cue (Left -> Right). */
export function beepSideSwitch(volume = 100): void {
	beep({ freq: 660, duration: 0.14, type: 'sine' }, volume);
	beep({ freq: 990, duration: 0.14, type: 'sine', delay: 0.16 }, volume);
}

/** Last-3-seconds tick; the final second is pitched higher. */
export function beepTick(secondsLeft: number, volume = 100): void {
	beep({ freq: secondsLeft <= 1 ? 1245 : 880, duration: 0.07, type: 'square', gain: 0.07 }, volume);
}

/** Rep click: an accented click as a rep's up phase starts, a lower one as the down phase starts. */
export function beepMetronome(accent: boolean, volume = 100): void {
	beep({ freq: accent ? 1320 : 740, duration: 0.03, type: 'triangle', gain: accent ? 0.09 : 0.07 }, volume);
}

/** Routine finish fanfare. */
export function beepFinish(volume = 100): void {
	beep({ freq: 523.25, duration: 0.16, type: 'sine' }, volume);
	beep({ freq: 659.25, duration: 0.16, type: 'sine', delay: 0.18 }, volume);
	beep({ freq: 783.99, duration: 0.16, type: 'sine', delay: 0.36 }, volume);
	beep({ freq: 1046.5, duration: 0.5, type: 'sine', delay: 0.54 }, volume);
}

/** Say a short cue aloud, cutting off anything still being said. */
export function speak(text: string, volume = 100): void {
	if (volume === 0 || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
	window.speechSynthesis.cancel();
	const utterance = new SpeechSynthesisUtterance(text);
	utterance.rate = 1.05;
	utterance.volume = volume / 100;
	window.speechSynthesis.speak(utterance);
}

export function stopSpeaking(): void {
	if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
}

/** Buzz on phones that support it (ignored elsewhere, including iOS Safari). */
export function vibrate(pattern: number | number[]): void {
	if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
}

/** Play a named cue directly (used by Settings "test" buttons). */
export function playCue(kind: 'start' | 'side' | 'tick' | 'rep' | 'metronome' | 'finish', volume = 100): void {
	if (kind === 'start') beepStart(volume);
	else if (kind === 'side') beepSideSwitch(volume);
	else if (kind === 'tick') beepTick(3, volume);
	else if (kind === 'rep' || kind === 'metronome') {
		beepMetronome(true, volume);
		setTimeout(() => beepMetronome(false, volume), 600);
	}
	else beepFinish(volume);
}
