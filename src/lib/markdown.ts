import type { Routine, Stretch } from './types.ts';
import { clampMoveSets, clampReps, clampRepSeconds, clampRest, clampRounds, clampSeconds, repBpm, repPhaseSeconds, secondsText } from './timeline.ts';
import { stockStretches } from './stockStretches.ts';

/*
 * Routines as plain Markdown, readable on their own and importable again:
 *
 *   # Wrist rehab
 *
 *   - Rest between moves: 10s
 *   - Progression: reps, then load
 *
 *   ## Repeat 3× · 30s rest between rounds
 *
 *   ### Wrist flexion curl
 *   - Reps: 15
 *   - Tempo: 1s up, 1.4s down
 *   - Load: 1 kg
 *   - Sides: each side
 *
 *   Rest your forearm on your thigh, palm up…
 *
 * A "## Repeat" heading starts a repeat block; its moves are "###" headings, and the next "##"
 * heading ends it. Moves outside a block are "##". Field bullets come straight after a move's
 * heading; text after the first blank line is the description, where a line starting with "#" or
 * "---" is written with a "\\" in front so it isn't read as a heading or a divider.
 * Photos and play history aren't included.
 */

/** "Repeat 3×", "Repeat 3 times, rest 30s", "Repeat 2x · 20s rest between rounds"; not "Repeat 3 lunges". */
const REPEAT = /^repeat\s+(\d+)\s*(?:×|x\b|times?\b|rounds?\b)?\s*(?=$|[·,;:(—–-]|rest\b)/i;

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** 45 → "45s", 90 → "1m 30s", 120 → "2m". */
export function mdDuration(seconds: number): string {
	const s = Math.max(0, Math.round(seconds));
	if (s < 60) return `${s}s`;
	const m = Math.floor(s / 60);
	return s % 60 ? `${m}m ${s % 60}s` : `${m}m`;
}

/** "45s", "45 sec", "1m 30s", "1 min", "1:30", "90" → seconds; null if none. */
export function parseDuration(text: string): number | null {
	const t = text.trim().toLowerCase();
	const clock = t.match(/^(\d+):(\d{1,2})\b/);
	if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
	const min = t.match(/(\d+(?:\.\d+)?)\s*m(?:in(?:ute)?s?)?\b/);
	const sec = t.match(/(\d+(?:\.\d+)?)\s*s(?:ec(?:ond)?s?)?\b/);
	if (min || sec) return Math.round((min ? Number(min[1]) * 60 : 0) + (sec ? Number(sec[1]) : 0));
	const bare = t.match(/^(\d+(?:\.\d+)?)\b/);
	return bare ? Math.round(Number(bare[1])) : null;
}

/** A picture key worth writing: set, and not what the move's name already gives. */
function pictureKey(s: Stretch): string | undefined {
	if (!s.iconKey) return undefined;
	const byName = stockStretches.find((x) => x.name.toLowerCase() === s.name.trim().toLowerCase());
	return byName?.iconKey === s.iconKey ? undefined : s.iconKey;
}

function moveLines(s: Stretch, level: string): string[] {
	const lines = [`${level} ${s.name.trim() || 'Untitled stretch'}`];
	if (s.mode === 'reps') {
		lines.push(`- Reps: ${clampReps(s.reps)}`);
		const tempo = clampRepSeconds(s.repSeconds);
		const { up, down } = repPhaseSeconds(s);
		lines.push(
			Math.abs(up - down) < 0.005
				? `- Tempo: ${secondsText(tempo)}s a rep (${repBpm(s)} bpm)`
				: `- Tempo: ${secondsText(up)}s up, ${secondsText(down)}s down`
		);
	} else {
		lines.push(`- Hold: ${mdDuration(s.durationSeconds)}`);
	}
	if ((s.sets ?? 1) > 1) lines.push(`- Sets: ${clampMoveSets(s.sets)}`);
	if (s.load?.trim()) lines.push(`- Load: ${s.load.trim()}`);
	if (s.sides === 'two') lines.push('- Sides: each side');
	if (s.restAfter && s.restAfter > 0) lines.push(`- Rest after: ${mdDuration(s.restAfter)}`);
	if (s.muscles?.length) lines.push(`- Muscles: ${s.muscles.join(', ')}`);
	const pic = pictureKey(s);
	if (pic) lines.push(`- Picture: ${pic}`);
	const description = s.description.trim();
	if (description) lines.push('', description.replace(/^(\s*)(#|---|\*\*\*|\\)/gm, '$1\\$2'));
	return lines;
}

export function routineToMarkdown(r: Routine): string {
	const out = [`# ${r.name.trim() || 'Untitled routine'}`, ''];
	const meta: string[] = [];
	if (r.breakSeconds !== undefined) meta.push(`- Rest between moves: ${r.breakSeconds > 0 ? mdDuration(r.breakSeconds) : 'off'}`);
	if ((r.sets ?? 1) > 1) meta.push(`- Repeat everything: ${r.sets}×`);
	if (r.progression === 'reps-load') meta.push('- Progression: reps, then load');
	if (r.schedule) {
		const days = [...r.schedule.days].sort().map((d) => DAY_NAMES[d]).join(', ');
		meta.push(`- Days: ${days || 'none'}${r.schedule.times.length ? ` at ${r.schedule.times.join(', ')}` : ''}`);
	} else if (r.frequency?.per === 'week') {
		meta.push(`- Goal: ${r.frequency.times}× a week`);
	}
	if (r.cue?.trim()) meta.push(`- Habit cue: After I ${r.cue.trim()}`);
	if (r.fallback === 'gentle') meta.push('- Plan B: gentle version');
	if (meta.length) out.push(...meta, '');

	const groups = new Map((r.groups ?? []).map((g) => [g.id, g]));
	let open: string | undefined;
	for (const s of r.stretches) {
		const group = s.groupId ? groups.get(s.groupId) : undefined;
		if (group && open !== group.id) {
			const rest = group.restBetween ? ` · ${mdDuration(group.restBetween)} rest between rounds` : '';
			out.push(`## Repeat ${group.rounds}×${rest}`, '');
			open = group.id;
		} else if (!group) {
			open = undefined;
		}
		out.push(...moveLines(s, group ? '###' : '##'), '');
	}
	return out.join('\n').trimEnd() + '\n';
}

export function routinesToMarkdown(list: Routine[]): string {
	return list.map(routineToMarkdown).join('\n---\n\n');
}

/** A routine read from Markdown, in the shape a backup file holds (ids are fresh on import). */
export interface ParsedRoutine {
	name: string;
	breakSeconds?: number;
	sets?: number;
	progression?: 'reps-load';
	schedule?: { days: number[]; times: string[] };
	frequency?: { per: 'week'; times: number };
	cue?: string;
	fallback?: 'gentle';
	groups: { id: string; rounds: number; restBetween?: number }[];
	stretches: Partial<Stretch>[];
}

function bullet(line: string): [string, string] | null {
	// "- Load: 1 kg", "- **Load:** 1 kg", "- **Load**: 1 kg"
	const m = line.replace(/\*\*|__/g, '').match(/^\s*[-*+]\s+([^:]+?)\s*:\s*(.*)$/);
	return m ? [m[1].trim().toLowerCase(), m[2].trim()] : null;
}

function routineField(r: ParsedRoutine, key: string, value: string): void {
	const v = value.toLowerCase();
	if (/^rest/.test(key)) {
		const d = /off|none|no\b/.test(v) ? 0 : parseDuration(v);
		r.breakSeconds = d === null ? undefined : clampRest(d);
	} else if (/sets|repeat/.test(key)) {
		const n = parseInt(v, 10);
		if (n > 1) r.sets = Math.min(20, n);
	} else if (key.startsWith('progression')) {
		if (/load|weight/.test(v)) r.progression = 'reps-load';
	} else if (key === 'days' || key === 'schedule') {
		const [dayPart, timePart = ''] = v.split(/\bat\b/);
		const days = DAY_NAMES.map((d, i) => (new RegExp(`\\b${d.toLowerCase()}`).test(dayPart) ? i : -1)).filter((i) => i >= 0);
		const times = [...timePart.matchAll(/\b(\d{1,2}):(\d{2})\b/g)].map((m) => `${m[1].padStart(2, '0')}:${m[2]}`).sort();
		if (days.length) r.schedule = { days, times: [...new Set(times)] };
	} else if (key === 'goal') {
		const n = parseInt(v, 10);
		if (n > 0 && /week/.test(v)) r.frequency = { per: 'week', times: Math.min(7, n) };
	} else if (key.includes('cue')) {
		const cue = value.replace(/^after i\s+/i, '').trim();
		if (cue) r.cue = cue.slice(0, 60);
	} else if (key.startsWith('plan b')) {
		if (/gentle/.test(v)) r.fallback = 'gentle';
	}
}

/** True when the bullet was a known move field. */
function moveField(s: Partial<Stretch>, key: string, value: string): boolean {
	const v = value.toLowerCase();
	if (key === 'hold' || key === 'time' || key === 'duration') {
		const d = parseDuration(v);
		if (d) s.durationSeconds = clampSeconds(d, 1, 3600);
		s.mode = 'hold';
	} else if (key === 'reps') {
		s.mode = 'reps';
		s.reps = clampReps(parseInt(v, 10) || 10);
	} else if (key === 'tempo') {
		const up = v.match(/(\d+(?:\.\d+)?)\s*s?\s*up/);
		const down = v.match(/(\d+(?:\.\d+)?)\s*s?\s*down/);
		const bpm = v.match(/(\d+(?:\.\d+)?)\s*bpm/);
		if (up && down) {
			s.repSeconds = clampRepSeconds(Number(up[1]) + Number(down[1]));
			s.upSeconds = Math.min(10, Number(up[1]));
		} else if (bpm && !/s\b|sec/.test(v.replace(/bpm.*/, ''))) {
			s.repSeconds = clampRepSeconds(120 / Number(bpm[1]));
		} else {
			const d = v.match(/(\d+(?:\.\d+)?)/);
			if (d) s.repSeconds = clampRepSeconds(Number(d[1]));
		}
	} else if (key === 'sets') {
		const n = parseInt(v, 10);
		if (n > 1) s.sets = clampMoveSets(n);
	} else if (key === 'load' || key === 'weight') {
		if (value) s.load = value.slice(0, 60);
	} else if (key === 'sides' || key === 'side') {
		s.sides = /each|both|two|2|left and right|right and left|alternat|per side/.test(v) ? 'two' : 'one';
	} else if (key.startsWith('rest')) {
		const d = parseDuration(v);
		if (d) s.restAfter = clampRest(d);
	} else if (key === 'muscles') {
		const list = value.split(/[,;]/).map((m) => m.trim()).filter(Boolean);
		if (list.length) s.muscles = list;
	} else if (key === 'picture') {
		if (value) s.iconKey = value;
	} else {
		return false;
	}
	return true;
}

/** Every routine in a Markdown text: each "# " heading starts one. */
export function routinesFromMarkdown(text: string): ParsedRoutine[] {
	const result: ParsedRoutine[] = [];
	let routine: ParsedRoutine | null = null;
	let move: Partial<Stretch> | null = null;
	let group: ParsedRoutine['groups'][number] | null = null;
	let notes: string[] = [];
	/** past the move's field bullets: everything now is description */
	let inNotes = false;
	let sawField = false;

	const finishMove = () => {
		if (move) {
			move.description = notes.join('\n').replace(/\n{3,}/g, '\n\n').trim();
			if (move.mode === 'reps') move.durationSeconds = Math.round(clampReps(move.reps) * clampRepSeconds(move.repSeconds) * 100) / 100;
			move.durationSeconds ??= 30;
		}
		move = null;
		notes = [];
		inNotes = false;
		sawField = false;
	};

	for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
		const line = raw.trimEnd();
		const heading = line.match(/^(#{1,4})\s+(.*?)(?:\s+#+)?\s*$/);
		if (heading) {
			const level = heading[1].length;
			const title = heading[2].trim();
			finishMove();
			if (level === 1) {
				routine = { name: title || 'Imported routine', groups: [], stretches: [] };
				result.push(routine);
				group = null;
				continue;
			}
			routine ??= (result.push({ name: 'Imported routine', groups: [], stretches: [] }), result[result.length - 1]);
			const repeat = level === 2 && title.match(REPEAT);
			if (repeat) {
				// "· 30s rest between rounds" or ", rest 30s"
				const tail = title.slice(repeat[0].length);
				const at = tail.search(/rest/i);
				const before = at >= 0 ? tail.slice(0, at).replace(/^.*[·,;(—–]/, '').replace(/^[\s-]+/, '') : '';
				const rest = at < 0 ? null : (before.trim() ? parseDuration(before) : null) ?? parseDuration(tail.slice(at + 4).replace(/^\s*(?:of|for|:)?\s*/i, ''));
				group = { id: `g${routine.groups.length + 1}`, rounds: clampRounds(Number(repeat[1])), ...(rest ? { restBetween: clampRest(rest) } : {}) };
				routine.groups.push(group);
				continue;
			}
			if (level === 2) group = null;
			move = { name: title.replace(/^\d+[.)]\s+/, '') || 'Untitled stretch', sides: 'one', ...(group && { groupId: group.id }) };
			routine.stretches.push(move);
			continue;
		}
		if (/^\s*(---+|\*\*\*+)\s*$/.test(line)) continue;
		const kv = bullet(line);
		if (move) {
			if (!inNotes) {
				if (kv && moveField(move, kv[0], kv[1])) {
					sawField = true;
					continue;
				}
				// A blank line after the fields, or any other line, starts the description.
				if (line.trim() || sawField) inNotes = true;
				if (!line.trim()) continue;
			}
			notes.push(line.replace(/^(\s*)\\(#|---|\*\*\*|\\)/, '$1$2'));
		} else if (routine && kv) {
			routineField(routine, kv[0], kv[1]);
		}
	}
	finishMove();
	return result.filter((r) => r.stretches.length > 0);
}
