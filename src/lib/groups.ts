import type { Routine } from './types.ts';

/**
 * Keep repeat blocks consistent after the move list changes: a moved move joins the block it lands inside (or leaves
 * its own when it ends up away from it), each block stays one consecutive run, and empty or unknown blocks are dropped.
 */
export function normalizeGroups(routine: Routine, movedIndex?: number): void {
	const list = routine.stretches;
	if (movedIndex !== undefined && list[movedIndex]) {
		const item = list[movedIndex];
		const prev = list[movedIndex - 1]?.groupId;
		const next = list[movedIndex + 1]?.groupId;
		if (prev && prev === next) item.groupId = prev;
		else if (item.groupId && item.groupId !== prev && item.groupId !== next) item.groupId = undefined;
	}
	const known = new Set((routine.groups ?? []).map((g) => g.id));
	const seen = new Set<string>();
	let current: string | undefined;
	for (const s of list) {
		if (s.groupId && !known.has(s.groupId)) s.groupId = undefined;
		if (s.groupId && s.groupId !== current && seen.has(s.groupId)) s.groupId = undefined; // a second run: split off
		if (s.groupId) seen.add(s.groupId);
		current = s.groupId;
	}
	if (routine.groups) {
		routine.groups = routine.groups.filter((g) => seen.has(g.id));
		if (routine.groups.length === 0) routine.groups = undefined;
	}
}

/** Gather the chosen moves (by id) into one repeat block at the first one's position. Returns the block id. */
export function groupMoves(routine: Routine, ids: string[], rounds = 2): string | null {
	const chosen = routine.stretches.filter((s) => ids.includes(s.id));
	if (chosen.length === 0) return null;
	const at = routine.stretches.findIndex((s) => s.id === chosen[0].id);
	const id = `g-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
	const rest = routine.stretches.filter((s) => !ids.includes(s.id));
	const before = routine.stretches.slice(0, at).filter((s) => !ids.includes(s.id)).length;
	for (const s of chosen) s.groupId = id;
	rest.splice(before, 0, ...chosen);
	routine.stretches.splice(0, routine.stretches.length, ...rest);
	routine.groups = [...(routine.groups ?? []), { id, rounds }];
	normalizeGroups(routine);
	return id;
}

export function ungroup(routine: Routine, id: string): void {
	for (const s of routine.stretches) if (s.groupId === id) s.groupId = undefined;
	normalizeGroups(routine);
}
