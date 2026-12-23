<script lang="ts">
	import { page } from '$app/state';
	import { beforeNavigate, goto } from '$app/navigation';
	import { deletePhotoData, getPhotoData, savePhotoData } from '$lib/storage';
	import {
		addRoutineSet,
		deleteRoutineWithUndo,
		discardIfEmpty,
		dismissEase,
		easeOffRoutine,
		getRoutine,
		morningChecks,
		newStretch,
		painLog,
		sessions,
		saveAll,
		settings,
		skipProgress,
		stepUpRoutine,
		adjustDose,
		stretchFromStock
	} from '$lib/stores.svelte';
	import { doseWindowStart, easeRoutine, needsEasing, playDays, progressRoutine, readyToProgress, PROGRESS_AFTER_DEFAULT } from '$lib/recovery';
	import { normalizeGroups, groupMoves, ungroup } from '$lib/groups';
	import { buildTimeline, clampMoveSets, clampRounds, clampRepSeconds, clampReps, clampRest, durationText, hundredths, repBpm, routineBlocks, repPhaseEditable, secondsText, stretchDurationLabel, stretchSeconds, timelineTotal } from '$lib/timeline';
	import { formatSeconds, todayKey } from '$lib/time';
	import { uid } from '$lib/util';
	import { showToast } from '$lib/toast.svelte';
	import { swapToVariant, variantOf } from '$lib/variants';
	import { type RepeatGroup, type Segment, type Stretch, type StockStretch } from '$lib/types';
	import Stepper from '$lib/components/Stepper.svelte';
	import RoutineConsistency from '$lib/components/RoutineConsistency.svelte';
	import Segmented from '$lib/components/Segmented.svelte';
	import { formatTime, frequencyLabel, scheduleLabel } from '$lib/frequency';
	import { googleCalendarUrl } from '$lib/calendar';
	import PhotoPicker from '$lib/components/PhotoPicker.svelte';
	import PhotoThumb from '$lib/components/PhotoThumb.svelte';
	import StretchIllustration from '$lib/components/StretchIllustration.svelte';
	import StockStretchPicker from '$lib/components/StockStretchPicker.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import MuscleChips from '$lib/components/MuscleChips.svelte';
	import { muscleLabels, muscleList, musclesFor, type Muscle } from '$lib/muscles';

	const routine = $derived(getRoutine(page.params.id ?? '') ?? null);
	const timeline = $derived(routine ? buildTimeline(routine, settings) : []);
	const total = $derived(timelineTotal(timeline));
	const automaticBreak = $derived(settings.breaksEnabled ? Math.max(0, Math.round(routine?.breakSeconds ?? settings.breakSeconds)) : 0);
	let showTimeline = $state(false);
	/** Each segment with the clock time it starts at, for the timeline preview. */
	const timelineRows = $derived.by(() => {
		let at = 0;
		return timeline.map((seg) => {
			const row = { seg, at };
			at += seg.seconds;
			return row;
		});
	});

	function segmentNote(seg: Segment): string {
		const parts: string[] = [];
		if (seg.side) parts.push(seg.side === 'left' ? 'Left' : 'Right');
		if (seg.reps) parts.push(`${seg.reps} reps`);
		if (seg.moveSets && seg.moveSets > 1) parts.push(`set ${seg.moveSet}/${seg.moveSets}`);
		if (seg.rounds && seg.rounds > 1) parts.push(`round ${seg.round}/${seg.rounds}`);
		return parts.join(' · ');
	}

	$effect(() => {
		if (routine && routine.breakSeconds === undefined) {
			routine.breakSeconds = settings.breakSeconds;
			saveAll();
		}
	});

	/** Edit history: snapshots of the routine before each change (rapid changes, like stepper taps, count as one). */
	let history = $state<string[]>([]);
	let lastSnap: string | null = null;
	let lastId: string | null = null;
	let lastPushAt = 0;
	let restoring = false;
	$effect(() => {
		if (!routine) return;
		const snap = JSON.stringify(routine);
		if (routine.id !== lastId) {
			lastId = routine.id;
			lastSnap = snap;
			history = [];
			return;
		}
		if (snap === lastSnap) return;
		if (restoring) {
			restoring = false;
		} else if (lastSnap !== null && Date.now() - lastPushAt > 800) {
			history = [...history.slice(-49), lastSnap];
			lastPushAt = Date.now();
		} else {
			lastPushAt = Date.now();
		}
		lastSnap = snap;
	});

	function undoEdit(): void {
		if (!routine || history.length === 0) return;
		const data = JSON.parse(history[history.length - 1]) as Record<string, unknown>;
		history = history.slice(0, -1);
		restoring = true;
		lastPushAt = 0;
		const target = routine as unknown as Record<string, unknown>;
		for (const key of Object.keys(target)) if (!(key in data)) delete target[key];
		Object.assign(target, data);
		if (editingId && !routine.stretches.some((s) => s.id === editingId)) editingId = null;
		saveAll();
	}

	let editingId = $state<string | null>(null);
	const editing = $derived(routine?.stretches.find((s) => s.id === editingId) ?? null);
	const editingIndex = $derived(routine && editing ? routine.stretches.indexOf(editing) : -1);
	let editingGroupId = $state<string | null>(null);
	const editingGroup = $derived(groupOf(editingGroupId ?? undefined));
	let editingRestId = $state<string | null>(null);
	const editingRest = $derived(routine?.stretches.find((s) => s.id === editingRestId && clampRest(s.restAfter) > 0));
	let showPicker = $state(false);
	let editingPhotoUrl = $state<string | null>(null);

	/** Picking moves for a new repeat block. */
	let selecting = $state(false);
	let selected = $state<string[]>([]);
	let dragIndex = $state<number | null>(null);
	/** Where a dragged move or repeat block would land: before list position `at`, in group `groupId`
	 * (undefined = outside any repeat). `mark` says which row shows the drop line. */
	type Drop = { at: number; groupId: string | undefined; mark: string };
	let drop = $state<Drop | null>(null);
	/** id of the repeat block being dragged by its header */
	let groupDrag = $state<string | null>(null);

	$effect(() => {
		const photoId = editing?.photoId;
		editingPhotoUrl = null;
		if (!photoId) return;
		let cancelled = false;
		getPhotoData(photoId)
			.then((url) => {
				if (!cancelled) editingPhotoUrl = url;
			})
			.catch(() => {});
		return () => {
			cancelled = true;
		};
	});

	function handleSelectStock(stock: StockStretch): void {
		if (!routine) return;
		routine.stretches.push(stretchFromStock(stock));
		saveAll();
		// The picker stays open (filters intact) so several stretches can be added in a row.
		showToast(`Added “${stock.name}”`);
	}

	function handleAddCustom(): void {
		if (!routine) return;
		const s = newStretch();
		routine.stretches.push(s);
		saveAll();
		editingId = s.id;
		showPicker = false;
	}

	const modeOptions = [
		{ value: 'hold', label: 'Hold' },
		{ value: 'reps', label: 'Reps' }
	];

	/** Keep durationSeconds equal to reps x tempo so code that only reads durationSeconds stays sensible. */
	function syncRepDuration(s: Stretch): void {
		s.durationSeconds = hundredths(clampReps(s.reps) * clampRepSeconds(s.repSeconds));
	}

	function setStretchMode(s: Stretch, value: string): void {
		if (value === 'reps') {
			s.mode = 'reps';
			s.reps = clampReps(s.reps);
			s.repSeconds = clampRepSeconds(s.repSeconds);
			syncRepDuration(s);
		} else {
			// Reps fields stay in place (harmless); the hold keeps the current durationSeconds within the hold range.
			s.mode = undefined;
			s.durationSeconds = Math.min(600, Math.max(5, s.durationSeconds));
		}
		saveAll();
	}

	function setReps(s: Stretch, value: number): void {
		s.reps = value;
		syncRepDuration(s);
		saveAll();
	}

	/** Set the up or down seconds of each rep; the rep's total tempo is up + down. */
	function setRepPhase(s: Stretch, phase: 'up' | 'down', value: number): void {
		const cur = repPhaseEditable(s);
		const up = phase === 'up' ? value : cur.up;
		const down = phase === 'down' ? value : cur.down;
		s.upSeconds = hundredths(up);
		s.repSeconds = clampRepSeconds(up + down);
		syncRepDuration(s);
		saveAll();
	}

	/** Metronome shortcut: up and down each last one beat at `bpm`. */
	function setRepBpm(s: Stretch, bpm: number): void {
		const beat = hundredths(60 / bpm);
		s.upSeconds = beat;
		s.repSeconds = clampRepSeconds(beat * 2);
		syncRepDuration(s);
		saveAll();
	}

	function setMoveSets(s: Stretch, value: number): void {
		s.sets = value > 1 ? value : undefined;
		saveAll();
	}

	function setLoad(s: Stretch, value: string): void {
		s.load = value === '' ? undefined : value;
		saveAll();
	}

	function deleteStretch(index: number): void {
		if (!routine) return;
		const [removed] = routine.stretches.splice(index, 1);
		normalizeGroups(routine);
		saveAll();
		if (editingId === removed.id) editingId = null;
		const routineId = routine.id;
		const list = routine.stretches;
		showToast(`Removed “${removed.name || 'Untitled stretch'}”`, {
			action: 'Undo',
			onAction: () => {
				// The routine itself may have been deleted while the toast was showing.
				const target = getRoutine(routineId)?.stretches;
				if (!target) return;
				target.splice(Math.min(index, target.length), 0, removed);
				const r = getRoutine(routineId);
				if (r) normalizeGroups(r, Math.min(index, target.length - 1));
				saveAll();
			},
			onExpire: () => {
				const current = getRoutine(routineId)?.stretches ?? list;
				if (removed.photoId && !current.some((s) => s.id === removed.id)) {
					void deletePhotoData(removed.photoId).catch(() => {});
				}
			}
		});
	}

	/** Swap a move for its easier or harder version from the library (same place, sets and load). */
	function swapVariant(index: number, dir: 'easier' | 'harder'): void {
		if (!routine) return;
		const original = routine.stretches[index];
		const target = original && variantOf(original, dir);
		if (!target) return;
		routine.stretches[index] = swapToVariant(original, target, dir);
		saveAll();
		const routineId = routine.id;
		showToast(`Swapped to ${dir === 'easier' ? 'the easier' : 'the harder'} “${target.name}”`, {
			action: 'Undo',
			onAction: () => {
				const list = getRoutine(routineId)?.stretches;
				const at = list?.findIndex((x) => x.id === original.id) ?? -1;
				if (!list || at < 0) return;
				list[at] = original;
				saveAll();
			},
			onExpire: () => {
				const current = getRoutine(routineId)?.stretches ?? [];
				if (original.photoId && !current.some((x) => x.photoId === original.photoId)) {
					void deletePhotoData(original.photoId).catch(() => {});
				}
			}
		});
	}

	async function duplicateStretch(index: number): Promise<void> {
		if (!routine) return;
		const src = routine.stretches[index];
		const copy: Stretch = { ...src, id: uid(), photoId: null };
		if (src.photoId) {
			const data = await getPhotoData(src.photoId).catch(() => null);
			if (data) {
				const pid = uid();
				copy.photoId = pid;
				await savePhotoData(pid, data).catch(() => {});
			}
		}
		routine.stretches.splice(index + 1, 0, copy);
		saveAll();
		editingId = copy.id;
		showToast('Stretch duplicated');
	}

	function toggleSelected(id: string): void {
		selected = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
	}

	function startSelecting(): void {
		selected = [];
		selecting = true;
	}

	function makeRepeat(): void {
		if (!routine || selected.length === 0) return;
		editingGroupId = groupMoves(routine, selected, 2);
		selecting = false;
		selected = [];
		saveAll();
	}

	function removeRepeat(id: string): void {
		if (!routine) return;
		ungroup(routine, id);
		saveAll();
	}

	function setRoundRest(group: RepeatGroup, v: number): void {
		const rest = clampRest(v);
		if (rest > 0) group.restBetween = rest;
		else delete group.restBetween;
		saveAll();
	}

	function groupOf(id: string | undefined) {
		return id ? routine?.groups?.find((g) => g.id === id) : undefined;
	}

	/** Set (or clear, with 0) the manual rest after a move. */
	function setRest(s: Stretch, seconds: number): void {
		s.restAfter = seconds > 0 ? clampRest(seconds) : undefined;
		saveAll();
	}

	/** Add a 30s rest at the end of the list (or the latest free spot), to be dragged into place. */
	function addRest(): void {
		if (!routine) return;
		const list = routine.stretches;
		let at = list.length - 1;
		while (at >= 0 && clampRest(list[at].restAfter) > 0) at--;
		if (at < 0) {
			showToast('Every move already has a rest after it');
			return;
		}
		list[at].restAfter = 30;
		saveAll();
		showToast('Rest added: drag ⠿ to move it');
	}

	/** Move the rest after move `from` to after move `to` (swapping with any rest already there). */
	function moveRest(from: number, to: number): void {
		const list = routine?.stretches;
		if (!list || from === to || to < 0 || to >= list.length) return;
		const moving = list[from].restAfter;
		list[from].restAfter = list[to].restAfter;
		list[to].restAfter = moving;
		saveAll();
	}

	/* Rest dragging: drop the rest into the gap after whichever move the pointer is nearest. */
	let restDrag = $state<number | null>(null);
	let restOver = $state<number | null>(null);

	function restGapAt(clientY: number): number {
		const items = listEl?.querySelectorAll<HTMLElement>('.st-item');
		if (!items || items.length === 0) return 0;
		for (let i = 0; i < items.length; i++) {
			const r = items[i].getBoundingClientRect();
			if (clientY < r.top + r.height / 2) return Math.max(0, i - 1);
		}
		return items.length - 1;
	}

	function restPointerDown(e: PointerEvent, index: number): void {
		if (e.button !== 0 && e.pointerType === 'mouse') return;
		e.preventDefault();
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		restDrag = index;
		restOver = index;
	}

	function restPointerMove(e: PointerEvent): void {
		if (restDrag === null) return;
		restOver = restGapAt(e.clientY);
	}

	function restPointerUp(): void {
		if (restDrag === null) return;
		const from = restDrag;
		const to = restOver;
		restDrag = null;
		restOver = null;
		if (to !== null && to !== from) {
			moveRest(from, to);
			navigator.vibrate?.(15);
		}
	}

	function restPointerCancel(): void {
		restDrag = null;
		restOver = null;
	}

	function restHandleKey(e: KeyboardEvent, index: number): void {
		if (e.key === 'ArrowUp') {
			e.preventDefault();
			moveRest(index, index - 1);
		} else if (e.key === 'ArrowDown') {
			e.preventDefault();
			moveRest(index, index + 1);
		}
	}

	function moveItem(from: number, to: number): void {
		if (!routine || from === to || to < 0 || to >= routine.stretches.length) return;
		const [item] = routine.stretches.splice(from, 1);
		routine.stretches.splice(to, 0, item);
		normalizeGroups(routine, to);
		saveAll();
	}

	/* -------- Drag reordering: pointer events on the handle (touch + mouse) -------- */
	let listEl = $state<HTMLElement>();

	/**
	 * The drop spot under the pointer. Over a move: its top half is before it, its bottom half after it, and
	 * either way the move joins that move's repeat (if any). Over a repeat's header: before the repeat,
	 * outside it, which is how a move lands between two repeats. Below the list: the end, outside any repeat.
	 */
	function dropAt(clientY: number): Drop | null {
		const list = routine?.stretches;
		if (!list || !listEl) return null;
		const rows = listEl.querySelectorAll<HTMLElement>('[data-index], [data-head]');
		for (const row of rows) {
			const r = row.getBoundingClientRect();
			if (clientY >= r.bottom) continue;
			if (row.dataset.head !== undefined) {
				const at = Number(row.dataset.first);
				return { at, groupId: undefined, mark: `head-${row.dataset.head}` };
			}
			const i = Number(row.dataset.index);
			const before = clientY < r.top + r.height / 2;
			return { at: before ? i : i + 1, groupId: list[i].groupId, mark: `${before ? 'before' : 'after'}-${i}` };
		}
		return { at: list.length, groupId: undefined, mark: 'end' };
	}

	/** For a whole repeat block: snap a drop that falls inside another block to that block's start. */
	function blockDropAt(clientY: number, gid: string): Drop | null {
		const list = routine?.stretches;
		const d = dropAt(clientY);
		if (!list || !d) return null;
		let at = d.at;
		const prev = list[at - 1]?.groupId;
		if (prev && prev === list[at]?.groupId) {
			if (prev === gid) return null;
			while (at > 0 && list[at - 1]?.groupId === prev) at--;
		}
		const first = list.findIndex((s) => s.groupId === gid);
		const count = list.filter((s) => s.groupId === gid).length;
		if (at >= first && at <= first + count) return null;
		const mark = list[at]?.groupId && list[at - 1]?.groupId !== list[at].groupId ? `head-${list[at].groupId}` : at >= list.length ? 'end' : `before-${at}`;
		return { at, groupId: undefined, mark };
	}

	/** Move one move to before position `at` (in the list as it is now), into repeat `groupId` or none. */
	function moveItemTo(from: number, at: number, groupId: string | undefined): void {
		const list = routine?.stretches;
		if (!routine || !list) return;
		const item = list[from];
		if ((at === from || at === from + 1) && item.groupId === groupId) return;
		list.splice(from, 1);
		list.splice(at > from ? at - 1 : at, 0, item);
		item.groupId = groupId;
		normalizeGroups(routine);
		saveAll();
		navigator.vibrate?.(15);
	}

	/** Move a whole repeat block to before position `at` (in the list as it is now). */
	function moveGroupTo(gid: string, at: number): void {
		const list = routine?.stretches;
		if (!routine || !list) return;
		const first = list.findIndex((s) => s.groupId === gid);
		const members = list.filter((s) => s.groupId === gid);
		if (first < 0 || (at >= first && at <= first + members.length)) return;
		const rest = list.filter((s) => s.groupId !== gid);
		rest.splice(at > first ? at - members.length : at, 0, ...members);
		list.splice(0, list.length, ...rest);
		normalizeGroups(routine);
		saveAll();
		navigator.vibrate?.(15);
	}

	/** Keyboard: move a repeat block past the block (or single move) before or after it. */
	function moveGroupBy(gid: string, dir: -1 | 1): void {
		const list = routine?.stretches;
		if (!routine || !list) return;
		const blocks = routineBlocks(routine);
		const b = blocks.findIndex((x) => x.groupId === gid);
		const other = blocks[b + dir];
		if (!other) return;
		const otherStart = list.indexOf(other.stretches[0]);
		moveGroupTo(gid, dir < 0 ? otherStart : otherStart + other.stretches.length);
	}

	function handlePointerDown(e: PointerEvent, index: number): void {
		if (e.button !== 0 && e.pointerType === 'mouse') return;
		e.preventDefault();
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		dragIndex = index;
		drop = null;
	}

	function handlePointerMove(e: PointerEvent): void {
		if (dragIndex === null) return;
		drop = dropAt(e.clientY);
	}

	function handlePointerUp(): void {
		if (dragIndex === null) return;
		const from = dragIndex;
		const d = drop;
		dragIndex = null;
		drop = null;
		if (d) moveItemTo(from, d.at, d.groupId);
	}

	function handlePointerCancel(): void {
		dragIndex = null;
		drop = null;
	}

	function groupPointerDown(e: PointerEvent, gid: string): void {
		if (e.button !== 0 && e.pointerType === 'mouse') return;
		e.preventDefault();
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		groupDrag = gid;
		drop = null;
	}

	function groupPointerMove(e: PointerEvent): void {
		if (groupDrag === null) return;
		drop = blockDropAt(e.clientY, groupDrag);
	}

	function groupPointerUp(): void {
		if (groupDrag === null) return;
		const gid = groupDrag;
		const d = drop;
		groupDrag = null;
		drop = null;
		if (d) moveGroupTo(gid, d.at);
	}

	function groupPointerCancel(): void {
		groupDrag = null;
		drop = null;
	}

	function groupHandleKey(e: KeyboardEvent, gid: string): void {
		if (e.key === 'ArrowUp') {
			e.preventDefault();
			moveGroupBy(gid, -1);
		} else if (e.key === 'ArrowDown') {
			e.preventDefault();
			moveGroupBy(gid, 1);
		}
	}

	function handleHandleKey(e: KeyboardEvent, index: number): void {
		if (e.key === 'ArrowUp') {
			e.preventDefault();
			moveItem(index, index - 1);
		} else if (e.key === 'ArrowDown') {
			e.preventDefault();
			moveItem(index, index + 1);
		} else if (e.key === 'Enter' || e.key === ' ') {
			// The edit sheet has explicit move controls.
			e.preventDefault();
			editingId = routine?.stretches[index]?.id ?? null;
		}
	}

	const scheduleOptions = [
		{ value: 'off', label: 'Off' },
		{ value: 'days', label: 'Set days' },
		{ value: 'week', label: 'Weekly goal' }
	];
	/** Chip order Monday first; values are Date.getDay(). */
	const weekdayChips: Array<[number, string]> = [
		[1, 'M'],
		[2, 'T'],
		[3, 'W'],
		[4, 'T'],
		[5, 'F'],
		[6, 'S'],
		[0, 'S']
	];
	const scheduleMode = $derived(routine?.schedule ? 'days' : routine?.frequency?.per === 'week' ? 'week' : 'off');

	function setScheduleMode(value: string): void {
		if (!routine) return;
		routine.schedule = value === 'days' ? { days: [1, 2, 3, 4, 5], times: [], since: todayKey() } : undefined;
		routine.frequency = value === 'week' ? { per: 'week', times: 3, since: todayKey() } : undefined;
		saveAll();
	}

	function toggleDay(day: number): void {
		const s = routine?.schedule;
		if (!s) return;
		if (s.days.includes(day)) s.days = s.days.filter((d) => d !== day);
		else {
			s.days = [...s.days, day].sort();
			s.since = todayKey(); // new days only count from today in reviews
		}
		saveAll();
	}

	function setTime(index: number, value: string): void {
		const s = routine?.schedule;
		if (!s || !value) return;
		s.times[index] = value;
		s.times = [...new Set(s.times)].sort();
		s.since = todayKey();
		saveAll();
	}

	function addTime(): void {
		const s = routine?.schedule;
		if (!s) return;
		const last = s.times.at(-1);
		const next = last ? `${String(Math.min(23, Number(last.slice(0, 2)) + 3)).padStart(2, '0')}:${last.slice(3)}` : '09:00';
		s.times = [...new Set([...s.times, next])].sort();
		s.since = todayKey();
		saveAll();
	}

	function setCue(value: string): void {
		if (!routine) return;
		routine.cue = value.trim() ? value : undefined;
		saveAll();
	}

	const fallbackOptions = [
		{ value: 'micro', label: '2-min break' },
		{ value: 'gentle', label: 'Gentle version' }
	];

	function setFallback(value: string): void {
		if (!routine) return;
		routine.fallback = value === 'gentle' ? 'gentle' : undefined;
		saveAll();
	}

	/* ---------------------- ready to progress? ---------------------- */

	// Switched-off tracking doesn't count, so old scores or mornings can't trigger or block it.
	const progress = $derived(
		routine && routine.managed !== 'rehab' && settings.progressPrompts
			? readyToProgress(
					routine,
					settings.painTracking ? painLog : [],
					settings.morningCheck ? morningChecks : [],
					todayKey(),
					sessions,
					settings.progressAfter ?? PROGRESS_AFTER_DEFAULT
				)
			: null
	);
	/** Days played since the dose last changed, shown beside the quick Easier / Harder buttons. */
	const daysAtDose = $derived(routine?.doseSince ? playDays(routine, sessions, doseWindowStart(routine)) : null);

	function quickDose(dir: 'up' | 'down'): void {
		if (!routine) return;
		const result = adjustDose(routine.id, dir);
		previewing = false;
		if (result && result.changes.length === 0) {
			showToast(
				dir === 'up'
					? result.tips[0] ?? 'Already at the top: add a set, or swap a move for a harder one.'
					: 'Already at its lightest. Try the gentle version for a few days.'
			);
		}
	}
	/** What "Step up" would change, shown before it's applied. */
	const stepPlan = $derived(progress && routine ? progressRoutine(routine) : null);
	let previewing = $state(false);

	function plural(n: number, word: string): string {
		return `${n} ${word}${n === 1 ? '' : 's'}`;
	}

	/** Graded loading, one variable at a time: a small step up, an extra set, or neither for now. */
	function applyStepUp(): void {
		if (!routine) return;
		const result = stepUpRoutine(routine.id);
		previewing = false;
		if (result?.changes.length) showToast(`Stepped up: ${plural(result.changes.length, 'change')}`);
	}

	function addSet(): void {
		if (!routine) return;
		addRoutineSet(routine.id);
		previewing = false;
		showToast(`Now ${routine.sets} sets`);
	}

	function notYet(): void {
		if (!routine) return;
		skipProgress(routine.id);
		previewing = false;
	}

	/* ---------------------------- ease off? ---------------------------- */

	// Pain and morning signals follow the pain alerts switch; "how did it feel?" answers follow progress prompts.
	const easing = $derived(
		routine && routine.managed !== 'rehab' && (settings.painAlerts || settings.progressPrompts)
			? needsEasing(
					routine,
					settings.painAlerts && settings.painTracking ? painLog : [],
					settings.painAlerts && settings.morningCheck ? morningChecks : [],
					todayKey(),
					settings.progressPrompts ? sessions : []
				)
			: null
	);
	const easePlan = $derived(easing && routine ? easeRoutine(routine) : null);

	function applyEase(): void {
		if (!routine) return;
		const result = easeOffRoutine(routine.id);
		if (result?.changes.length) showToast(`Eased off: ${plural(result.changes.length, 'change')}`);
	}

	function removeTime(index: number): void {
		const s = routine?.schedule;
		if (!s) return;
		s.times = s.times.filter((_, i) => i !== index);
		saveAll();
	}

	function toggleMuscle(s: Stretch, m: Muscle): void {
		const current = new Set(musclesFor(s));
		if (current.has(m)) current.delete(m);
		else current.add(m);
		s.muscles = muscleList.filter((k) => current.has(k));
		saveAll();
	}

	function resetMuscles(s: Stretch): void {
		delete s.muscles;
		saveAll();
	}

	// A routine is only kept once it has a stretch; leaving an empty one drops it.
	beforeNavigate((nav) => {
		const id = routine?.id;
		if (!id || nav.type === 'leave' || (nav.to?.route.id === '/routine/[id]' && nav.to.params?.id === id)) return;
		if (discardIfEmpty(id)) showToast('Empty routine not saved');
	});

	function removeRoutine(): void {
		if (!routine) return;
		const id = routine.id;
		goto('/routines').then(() => deleteRoutineWithUndo(id));
	}
</script>

<svelte:head>
	<title>{routine ? `${routine.name || 'Untitled routine'} · Stretch & Recovery` : 'Routine · Stretch & Recovery'}</title>
</svelte:head>

{#snippet repeatIcon()}
	<svg class="row-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		<path d="m17 3 4 4-4 4M3 11V9a2 2 0 0 1 2-2h16M7 21l-4-4 4-4M21 13v2a2 2 0 0 1-2 2H3" />
	</svg>
{/snippet}

{#snippet restIcon()}
	<svg class="row-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
		<circle cx="12" cy="12" r="9" />
		<path d="M10 8v8M14 8v8" />
	</svg>
{/snippet}

{#if !routine}
	<div class="card">
		<p class="muted" style="margin: 0">This routine doesn’t exist any more.</p>
		<a class="btn small" href="/routines" style="margin-top: 0.6rem">← Back to routines</a>
	</div>
{:else}
	<a class="back-link" href="/routines">‹ Routines</a>

	<input
		class="title-input"
		type="text"
		bind:value={routine.name}
		oninput={saveAll}
		placeholder="Name this routine"
		aria-label="Routine name"
	/>
	<div class="summary-row">
		<p class="summary muted">
			<strong>{formatSeconds(total)}</strong> total · {routine.stretches.length} stretch{routine.stretches.length === 1 ? '' : 'es'}
		</p>
		{#if timeline.length > 0}
			<button class="btn small summary-action" type="button" aria-expanded={showTimeline} onclick={() => (showTimeline = !showTimeline)}>
				{showTimeline ? 'Hide' : 'Timeline'}
			</button>
		{/if}
		<button class="btn small summary-action" type="button" disabled={history.length === 0} onclick={undoEdit} title="Undo last edit">↶ Undo</button>
	</div>
	{#if showTimeline && timeline.length > 0}
		<ol class="card timeline-list" aria-label="Timeline">
			{#each timelineRows as { seg, at }, k (k)}
				<li class:is-break={seg.kind === 'break'}>
					<span class="tl-at">{formatSeconds(at)}</span>
					<span class="tl-name">
						{#if seg.totalSets && seg.totalSets > 1 && (k === 0 || timelineRows[k - 1].seg.set !== seg.set)}<span class="tl-set">Set {seg.set} of {seg.totalSets}</span>{/if}
						{seg.kind === 'break' ? (seg.intro ? 'Get ready' : seg.label) : seg.label}
						{#if seg.kind === 'stretch' && segmentNote(seg)}<span class="muted small"> · {segmentNote(seg)}</span>{/if}
					</span>
					<span class="tl-dur">{durationText(seg.seconds)}</span>
				</li>
			{/each}
			<li class="tl-end"><span class="tl-at">{formatSeconds(total)}</span><span class="tl-name">Done</span></li>
		</ol>
	{/if}

	{#if easing && easePlan}
		<section class="card progress-card ease-card" aria-labelledby="ease-title">
			<h2 id="ease-title">Ease off for a week?</h2>
			<p class="small">{easing.reason}</p>
			<p class="muted small">
				Pain during exercise up to about 5/10 is fine if it settles by the next morning. When it doesn’t, doing a bit
				less for a week usually helps more than stopping. <a href="/learn#pain-rule">Why</a>
			</p>
			{#if easePlan.changes.length > 0}
				<ul class="dose-list">
					{#each easePlan.changes.slice(0, 5) as line}
						<li>{line}</li>
					{/each}
					{#if easePlan.changes.length > 5}<li class="muted">and {easePlan.changes.length - 5} more</li>{/if}
				</ul>
				<div class="progress-choices">
					<button class="btn small" onclick={applyEase}>Ease off</button>
					<button class="btn small ghost" onclick={() => dismissEase(routine.id)}>Not now</button>
				</div>
			{:else}
				<p class="muted small">
					This routine is already at its lightest. Try the gentle version or a micro-break for a few days.
				</p>
				<div class="progress-choices">
					<button class="btn small" onclick={() => dismissEase(routine.id)}>OK</button>
				</div>
			{/if}
		</section>
	{:else if progress && stepPlan}
		<section class="card progress-card" aria-labelledby="progress-title">
			<h2 id="progress-title">Ready to progress?</h2>
			<p class="muted small">
				{#if progress.byFeel}
					Your last three plays felt easy, with no hard ones in the last two weeks.
				{:else}
					Played on {progress.plays} days {progress.atDose ? 'at this dose' : 'in the last two weeks'}, pain no higher than {progress.worst}/10 and no worse mornings.
				{/if}
				Change one thing at a time, then see how the next morning feels.
			</p>
			{#if previewing && stepPlan.changes.length > 0}
				<ul class="dose-list">
					{#each stepPlan.changes.slice(0, 5) as line}
						<li>{line}</li>
					{/each}
					{#if stepPlan.changes.length > 5}<li class="muted">and {stepPlan.changes.length - 5} more</li>{/if}
				</ul>
			{/if}
			{#if stepPlan.changes.length === 0 && stepPlan.tips.length === 0}
				<p class="muted small">{routine.progression === 'reps-load' ? 'Reps, then load only steps rep moves.' : 'Every hold is already a minute or more.'} Add a set, or swap a move for a harder one.</p>
			{/if}
			{#if (previewing || stepPlan.changes.length === 0) && stepPlan.tips.length > 0}
				<ul class="dose-list muted">
					{#each stepPlan.tips as tip}
						<li>{tip}</li>
					{/each}
				</ul>
			{/if}
			<div class="progress-choices">
				{#if previewing}
					<button class="btn small" onclick={applyStepUp}>Apply</button>
					<button class="btn small ghost" onclick={() => (previewing = false)}>Cancel</button>
				{:else}
					<button class="btn small" onclick={() => (previewing = true)} disabled={stepPlan.changes.length === 0}>Step up</button>
					<button class="btn small" onclick={addSet} disabled={(routine.sets ?? 1) >= 20}>＋1 set</button>
					<button class="btn small ghost" onclick={notYet}>Not yet</button>
				{/if}
			</div>
		</section>
	{/if}


	<div class="spread list-heading">
		<h2>Stretches</h2>
		{#if routine.stretches.length > 1}
			<span class="muted small">Drag to reorder</span>
		{/if}
	</div>

	{#if routine.managed === 'rehab'}
		<p class="muted small rehab-note">
			This is your rehab plan's routine. Moves are re-picked when an area changes stage; you can still edit them here.
			<a href="/plan">Open plan ›</a>
		</p>
	{/if}

	{#if routine.stretches.length === 0}
		<div class="card empty-list">
			<p style="margin: 0 0 0.75rem">No stretches yet.</p>
			<button class="btn primary" onclick={() => (showPicker = true)}>＋ Add your first stretch</button>
		</div>
	{:else}
		<ol class="st-list" bind:this={listEl}>
			{#each routine.stretches as s, i (s.id)}
				{@const group = groupOf(s.groupId)}
				{#if group && routine.stretches[i - 1]?.groupId !== group.id}
					{@const roundRest = clampRest(group.restBetween)}
					<li
						class="group-head"
						class:drop-before={drop?.mark === `head-${group.id}`}
						class:dragging={groupDrag === group.id}
						data-head={group.id}
						data-first={i}
					>
						<span
							class="drag-handle group-handle"
							role="button"
							tabindex="0"
							aria-label="Move this repeat (use arrow keys)"
							title="Drag to move the whole repeat"
							onpointerdown={(e) => groupPointerDown(e, group.id)}
							onpointermove={groupPointerMove}
							onpointerup={groupPointerUp}
							onpointercancel={groupPointerCancel}
							onkeydown={(e) => groupHandleKey(e, group.id)}>⠿</span
						>
						<button class="block-summary group-summary" type="button" onclick={() => (editingGroupId = group.id)} aria-label={`Edit repeat, ${clampRounds(group.rounds)} rounds`}>
							{@render repeatIcon()}
							<span class="block-copy">
								<span class="block-title">Repeat ×{clampRounds(group.rounds)}</span>
								<span class="muted small">
									{#if roundRest > 0}{durationText(roundRest)} between rounds
									{:else if automaticBreak > 0}{durationText(automaticBreak)} default break
									{:else}No rest between rounds{/if}
								</span>
							</span>
							<span class="chevron" aria-hidden="true">›</span>
						</button>
					</li>
				{/if}
				<li
					class="card st-item"
					class:in-group={!!group}
					class:group-end={!!group && routine.stretches[i + 1]?.groupId !== group.id}
					class:selected={selecting && selected.includes(s.id)}
					class:drop-before={drop?.mark === `before-${i}`}
					class:drop-after={drop?.mark === `after-${i}`}
					class:in-dragged-group={!!groupDrag && s.groupId === groupDrag}
					data-index={i}
					class:rest-target={restDrag !== null && restOver === i && restDrag !== i}
					class:dragging={dragIndex === i}
				>
					<span
						class="drag-handle"
						role="button"
						tabindex="0"
						aria-label={`Reorder ${s.name || 'stretch'} (use arrow keys)`}
						title="Drag to reorder"
						onpointerdown={(e) => handlePointerDown(e, i)}
						onpointermove={handlePointerMove}
						onpointerup={handlePointerUp}
						onpointercancel={handlePointerCancel}
						onkeydown={(e) => handleHandleKey(e, i)}>⠿</span
					>
					<button
						class="st-body"
						aria-pressed={selecting ? selected.includes(s.id) : undefined}
						onclick={() => (selecting ? toggleSelected(s.id) : (editingId = s.id))}
					>
						<PhotoThumb photoId={s.photoId} iconKey={s.iconKey} name={s.name} size={48} rounded={8} />
						<span class="st-copy">
							<span class="st-name">{s.name || 'Untitled stretch'}</span>
							<span class="st-meta muted small">{stretchDurationLabel(s)}{s.load?.trim() ? ` · ${s.load.trim()}` : ''}</span>
						</span>
						{#if selecting}
							<span class="select-mark" aria-hidden="true">{selected.includes(s.id) ? '✓' : ''}</span>
						{:else}
							<span class="chevron" aria-hidden="true">›</span>
						{/if}
					</button>
				</li>
				{#if !selecting && clampRest(s.restAfter) > 0}
					{@const lastOfGroup = !!group && routine.stretches[i + 1]?.groupId !== group.id}
					{@const plays = i < routine.stretches.length - 1 || (routine.sets ?? 1) > 1}
					<li class="rest-slot" class:in-group={!!group && !lastOfGroup} class:dragging={restDrag === i}>
						<div class="rest-row" class:idle={!plays}>
							<span
								class="drag-handle rest-handle"
								role="button"
								tabindex="0"
								aria-label="Move rest (use arrow keys)"
								title="Drag to move"
								onpointerdown={(e) => restPointerDown(e, i)}
								onpointermove={restPointerMove}
								onpointerup={restPointerUp}
								onpointercancel={restPointerCancel}
								onkeydown={(e) => restHandleKey(e, i)}>⠿</span
							>
							<button class="block-summary rest-summary" type="button" onclick={() => (editingRestId = s.id)} aria-label={`Edit ${durationText(clampRest(s.restAfter))} rest after ${s.name || 'stretch'}`}>
								{@render restIcon()}
								<span class="block-copy">
									<span class="block-title">Rest{plays && i === routine.stretches.length - 1 ? ' between sets' : plays && lastOfGroup ? ' after repeat' : ''}</span>
									{#if !plays}<span class="muted small">Drag to place</span>{/if}
								</span>
								<span class="rest-duration">{durationText(clampRest(s.restAfter))}</span>
								<span class="chevron" aria-hidden="true">›</span>
							</button>
						</div>
					</li>
				{/if}
			{/each}
		</ol>
		{#if selecting}
			<div class="select-bar">
				<span class="muted small">Tap the moves to repeat together</span>
				<div class="select-actions">
					<button class="btn small" onclick={() => (selecting = false)}>Cancel</button>
					<button class="btn small primary" disabled={selected.length === 0} onclick={makeRepeat}>
						Repeat {selected.length || ''} move{selected.length === 1 ? '' : 's'}
					</button>
				</div>
			</div>
		{:else}
			<div class="add-row" class:drop-before={drop?.mark === 'end'}>
				<button class="btn add-btn" onclick={() => (showPicker = true)}>＋ Stretch</button>
				<button class="btn add-btn" onclick={addRest}>＋ Rest</button>
				<button class="btn add-btn" onclick={startSelecting}>{@render repeatIcon()} Repeat</button>
			</div>
		{/if}
	{/if}

	{#if routine.stretches.length > 0}
		<details class="card disclosure">
			<summary>Muscles worked</summary>
			<MuscleChips {routine} limit={8} />
		</details>
	{/if}

	<details class="card options-card disclosure">
		<summary>Routine settings <span class="muted small">{routine.sets ?? 1}× · {settings.breaksEnabled ? durationText(routine.breakSeconds ?? settings.breakSeconds) + ' rest' : 'No auto rest'}</span></summary>
		<div class="disclosure-body">
			<div class="option-row">
				<div class="option-copy">
					<span class="option-title">Rest</span>
					<span class="muted small">Between stretches and sides</span>
				</div>
				<Stepper
					bind:value={() => routine.breakSeconds ?? settings.breakSeconds, (v) => (routine.breakSeconds = v)}
					min={0}
					max={300}
					step={5}
					label="Rest"
					format={(v) => (v === 0 ? 'Off' : durationText(v))}
					onchange={saveAll}
				/>
			</div>
			<div class="option-row">
				<div class="option-copy">
					<span class="option-title">Sets</span>
					<span class="muted small">{(routine.sets ?? 1) <= 1 ? 'Play through once' : `Repeat everything ${routine.sets}×`}</span>
				</div>
				<Stepper
					bind:value={() => routine.sets ?? 1, (v) => (routine.sets = v)}
					min={1}
					max={20}
					step={1}
					label="Sets"
					suffix="×"
					onchange={saveAll}
				/>
			</div>
			{#if routine.managed !== 'rehab' && routine.stretches.length > 0}
				<div class="dose-row">
					<div class="dose-text">
						<span class="set-label">Dose</span>
						<span class="muted small"
							>{daysAtDose === null ? 'Step every move at once' : `${daysAtDose} ${daysAtDose === 1 ? 'day' : 'days'} at this dose`}</span
						>
					</div>
					<div class="dose-buttons">
						<button class="btn small" type="button" aria-label="Make the routine easier: about a quarter less" onclick={() => quickDose('down')}>− Easier</button>
						<button class="btn small" type="button" aria-label={routine.progression === 'reps-load' ? 'Make the routine harder: 2 more reps, or more load at 25' : 'Make the routine harder: holds 5 seconds longer, 2 more reps'} onclick={() => quickDose('up')}>Harder ＋</button>
					</div>
				</div>
			{/if}

			{#if routine.managed !== 'rehab'}
				<div class="cue-field">
					<span class="option-title">Progression</span>
					<Segmented
						value={routine.progression ?? 'standard'}
						options={[
							{ value: 'standard', label: 'Small steps' },
							{ value: 'reps-load', label: 'Reps, then load' }
						]}
						label="Progression"
						onchange={(v) => {
							routine.progression = v === 'reps-load' ? 'reps-load' : undefined;
							saveAll();
						}}
					/>
					<span class="muted small"
						>{routine.progression === 'reps-load'
							? 'Rep moves: +2 reps a step, up to 25. Then about 0.5 kg (1 lb) more load and back to 12. Offered at most weekly, after 4 days with pain at 3/10 or less. Holds stay as they are.'
							: 'Holds +5s and reps +2 a step, up to 15 reps.'}</span
					>
				</div>
			{/if}
		</div>
	</details>

	<details class="card options-card disclosure">
		<summary>Schedule
			<span class="muted small">
				{#if routine.schedule}
					{scheduleLabel(routine.schedule)}
				{:else if routine.frequency?.per === 'week'}
					{frequencyLabel(routine.frequency)}, any days
				{:else}
					Not scheduled
				{/if}
			</span>
		</summary>
		<div class="schedule-card disclosure-body">
			<Segmented value={scheduleMode} options={scheduleOptions} label="Schedule" onchange={setScheduleMode} />
			{#if routine.schedule}
				{@const sched = routine.schedule}
				<div class="day-chips" role="group" aria-label="Days">
					{#each weekdayChips as [day, letter] (day)}
						<button
							type="button"
							class="day-chip"
							class:on={sched.days.includes(day)}
							aria-pressed={sched.days.includes(day)}
							aria-label={['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][day]}
							onclick={() => toggleDay(day)}>{letter}</button
						>
					{/each}
				</div>
				<div class="time-list">
					{#each sched.times as time, i (time)}
						<div class="time-row">
							<input type="time" value={time} onchange={(e) => setTime(i, e.currentTarget.value)} aria-label={`Time ${i + 1}`} />
							{#if sched.days.length > 0}
								<a class="btn small ghost" href={googleCalendarUrl(routine, time, settings, location.origin)} target="_blank" rel="noopener">
								<svg class="row-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></svg>
								Google Calendar
								</a>
							{/if}
							<button type="button" class="icon-btn" aria-label={`Remove ${formatTime(time)}`} onclick={() => removeTime(i)}>✕</button>
						</div>
					{/each}
					<button type="button" class="btn small" onclick={addTime}>＋ Add a time</button>
					<p class="muted small" style="margin: 0">
						{sched.times.length === 0
							? 'No times: once a day, whenever suits you.'
							: `${sched.times.length} play${sched.times.length === 1 ? '' : 's'} on each of these days. Add each time to your calendar for an alarm.`}
					</p>
				</div>
			{:else if routine.frequency?.per === 'week'}
				{@const freq = routine.frequency}
				<div class="option-row">
					<div class="option-copy">
						<span class="option-title">Times a week</span>
						<span class="muted small">Shows in Up next until you’ve hit it</span>
					</div>
					<Stepper bind:value={freq.times} min={1} max={7} step={1} label="Times a week" suffix="×" onchange={saveAll} />
				</div>
			{/if}
			<label class="cue-field">
				<span class="option-title">Habit cue</span>
				<span class="cue-input">
					<span class="muted">After I</span>
					<input
						type="text"
						value={routine.cue ?? ''}
						oninput={(e) => setCue(e.currentTarget.value)}
						placeholder="pour my morning coffee"
						maxlength="60"
					/>
				</span>
				<span class="muted small">Tie it to something you already do every day — it’s the cue to start.</span>
			</label>
			<div class="cue-field">
				<span class="option-title">If I can’t, I’ll do</span>
				<Segmented value={routine.fallback ?? 'micro'} options={fallbackOptions} label="If I can’t, I’ll do" onchange={setFallback} />
				<span class="muted small">Plan B for a busy or sore day. A little still keeps the habit going.</span>
			</div>
		</div>
	</details>

	<RoutineConsistency {routine} />

	{#if routine.history?.length}
		<details class="card disclosure dose-history">
			<summary>Dose history</summary>
			<ul>
				{#each [...routine.history].reverse() as change}
					<li class="muted small"><span class="dose-date">{change.date}</span> {change.note}</li>
				{/each}
			</ul>
		</details>
	{/if}

	<div class="danger-zone">
		<button class="btn ghost danger small" onclick={removeRoutine}>Delete routine</button>
	</div>

	{#if routine.stretches.length > 0}
		<div class="play-bar">
			<button class="btn primary play-bar-btn" onclick={() => goto(`/player/${routine.id}`)}>
				<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" /></svg>
				Start · {formatSeconds(total)}
			</button>
		</div>
	{/if}

	{#if showPicker}
		<StockStretchPicker existing={routine.stretches} onselect={handleSelectStock} oncustom={handleAddCustom} onclose={() => (showPicker = false)} />
	{/if}

	{#if editingGroup}
		{@const group = editingGroup}
		<Modal title="Edit repeat" onclose={() => (editingGroupId = null)}>
			<div class="option-row block-editor-row">
				<span class="option-title">Rounds</span>
				<Stepper bind:value={() => clampRounds(group.rounds), (v) => (group.rounds = v)} min={2} max={20} step={1} label="Rounds" format={(v) => `${v}×`} onchange={saveAll} />
			</div>
			<div class="option-row block-editor-row">
				<span class="option-title">Rest between rounds</span>
				<Stepper bind:value={() => clampRest(group.restBetween), (v) => setRoundRest(group, v)} min={0} max={600} step={5} label="Rest between rounds" format={(v) => (v > 0 ? durationText(v) : 'Default')} />
			</div>
			<div class="block-editor-actions">
				<button class="btn" onclick={() => { removeRepeat(group.id); editingGroupId = null; }}>Ungroup</button>
				<button class="btn primary" onclick={() => (editingGroupId = null)}>Done</button>
			</div>
		</Modal>
	{/if}

	{#if editingRest}
		{@const s = editingRest}
		<Modal title="Edit rest" onclose={() => (editingRestId = null)}>
			<div class="option-row block-editor-row">
				<span class="option-title">Duration</span>
				<Stepper bind:value={() => clampRest(s.restAfter), (v) => setRest(s, v)} min={5} max={600} step={5} label="Rest" format={durationText} />
			</div>
			<div class="block-editor-actions">
				<button class="btn danger" onclick={() => { setRest(s, 0); editingRestId = null; }}>Remove rest</button>
				<button class="btn primary" onclick={() => (editingRestId = null)}>Done</button>
			</div>
		</Modal>
	{/if}

	{#if editing}
		{@const s = editing}
		<Modal title="Edit stretch" onclose={() => (editingId = null)} class="stretch-sheet">
			<div class="sheet-visual">
				{#if editingPhotoUrl}
					<img src={editingPhotoUrl} alt={s.name} />
				{:else}
					<StretchIllustration iconKey={s.iconKey} name={s.name} tempo={s.mode === 'reps' ? s : undefined} size="100%" rounded={14} />
				{/if}
			</div>

			{@const easier = variantOf(s, 'easier')}
			{@const harder = variantOf(s, 'harder')}
			{#if easier || harder}
				<div class="variant-row" role="group" aria-label="Swap for another version">
					{#if easier}
						<button class="btn small" onclick={() => swapVariant(editingIndex, 'easier')} title={`Swap for ${easier.name}`}>
							<span><span aria-hidden="true">‹</span> Easier</span><span class="variant-name muted">{easier.name}</span>
						</button>
					{/if}
					{#if harder}
						<button class="btn small" onclick={() => swapVariant(editingIndex, 'harder')} title={`Swap for ${harder.name}`}>
							<span>Harder <span aria-hidden="true">›</span></span><span class="variant-name muted">{harder.name}</span>
						</button>
					{/if}
				</div>
			{/if}

			<div class="field">
				<label for="stretch-name">Name</label>
				<input id="stretch-name" type="text" bind:value={s.name} oninput={saveAll} placeholder="e.g. Hamstring stretch" />
			</div>

			<div class="field">
				<label for="stretch-desc">How to do it <span class="muted">(optional)</span></label>
				<textarea
					id="stretch-desc"
					bind:value={s.description}
					oninput={saveAll}
					rows={3}
					placeholder="Posture cues, breathing tips…"
				></textarea>
			</div>

			<div class="field">
				<span class="flabel">Sides</span>
				<div class="sides-switch" role="radiogroup" aria-label="Sides">
					<button
						role="radio"
						aria-checked={s.sides === 'one'}
						class:selected={s.sides === 'one'}
						onclick={() => {
							s.sides = 'one';
							saveAll();
						}}
					>
						<strong>One</strong>
						<span class="muted small">Single timer</span>
					</button>
					<button
						role="radio"
						aria-checked={s.sides === 'two'}
						class:selected={s.sides === 'two'}
						onclick={() => {
							s.sides = 'two';
							saveAll();
						}}
					>
						<strong>Both sides</strong>
						<span class="muted small">Left, then right</span>
					</button>
				</div>
			</div>

			<div class="option-row sheet-duration">
				<div class="option-copy">
					<span class="option-title">Number of sets</span>
					<span class="muted small">How many times you do this move in a row</span>
				</div>
				<Stepper
					bind:value={() => clampMoveSets(s.sets), (v) => setMoveSets(s, v)}
					min={1}
					max={10}
					step={1}
					label="Number of sets"
					format={(v) => `${v}×`}
				/>
			</div>

			<div class="field">
				<span class="flabel">Type</span>
				<Segmented
					value={s.mode ?? 'hold'}
					options={modeOptions}
					label="Hold or reps"
					onchange={(v) => setStretchMode(s, v)}
				/>
			</div>

			{#if s.mode === 'reps'}
				<div class="option-row sheet-duration">
					<div class="option-copy">
						<span class="option-title">Reps</span>
						<span class="muted small">
							{durationText(stretchSeconds(s))}{s.sides === 'two' ? ' per side' : ' total'}
						</span>
					</div>
					<Stepper
						bind:value={() => clampReps(s.reps), (v) => setReps(s, v)}
						min={1}
						max={50}
						step={1}
						label="Reps"
						suffix=" reps"
					/>
				</div>

				<div class="option-row sheet-duration">
					<div class="option-copy">
						<span class="option-title">Up</span>
						<span class="muted small">Seconds lifting, beep as it starts</span>
					</div>
					<Stepper
						bind:value={() => repPhaseEditable(s).up, (v) => setRepPhase(s, 'up', v)}
						min={0.5}
						max={10}
						step={0.1}
						label="Seconds up"
						format={(v) => `${secondsText(v)}s`}
					/>
				</div>

				<div class="option-row sheet-duration">
					<div class="option-copy">
						<span class="option-title">Down</span>
						<span class="muted small">Seconds lowering, beep as it starts</span>
					</div>
					<Stepper
						bind:value={() => repPhaseEditable(s).down, (v) => setRepPhase(s, 'down', v)}
						min={0.5}
						max={10}
						step={0.1}
						label="Seconds down"
						format={(v) => `${secondsText(v)}s`}
					/>
				</div>

				<div class="option-row sheet-duration">
					<div class="option-copy">
						<span class="option-title">Beat</span>
						<span class="muted small">Sets up and down to one beat each</span>
					</div>
					<Stepper
						bind:value={() => repBpm(s), (v) => setRepBpm(s, v)}
						min={20}
						max={120}
						step={1}
						label="Beats per minute"
						format={(v) => `${v} bpm`}
					/>
				</div>

			{:else}
				<div class="option-row sheet-duration">
					<div class="option-copy">
						<span class="option-title">{s.sides === 'two' ? 'Time per side' : 'Time'}</span>
						{#if s.sides === 'two'}<span class="muted small">{durationText(s.durationSeconds * 2)} for both</span>{/if}
					</div>
					<Stepper bind:value={s.durationSeconds} min={5} max={600} step={5} label="Time" format={durationText} onchange={saveAll} />
				</div>
			{/if}
			<div class="field">
				<label for="stretch-load">Load <span class="muted">(optional)</span></label>
				<input
					id="stretch-load"
					type="text"
					value={s.load ?? ''}
					oninput={(e) => setLoad(s, e.currentTarget.value)}
					placeholder="e.g. red band, 1 kg"
					maxlength="60"
				/>
			</div>

			<div class="field">
				<span class="flabel">
					Muscles worked
					{#if s.muscles}<button type="button" class="link-btn small" style="margin-left: 0.4rem" onclick={() => resetMuscles(s)}>Reset</button>{/if}
				</span>
				<div class="muscle-pick" role="group" aria-label="Muscles worked">
					{#each muscleList as m (m)}
						{@const on = musclesFor(s).includes(m)}
						<button type="button" class="muscle-toggle" class:on aria-pressed={on} onclick={() => toggleMuscle(s, m)}>
							{muscleLabels[m]}
						</button>
					{/each}
				</div>
			</div>

			<div class="field">
				<span class="flabel">Photo <span class="muted">(optional, replaces the drawing)</span></span>
				<PhotoPicker
					photoId={s.photoId}
					onphoto={(id) => {
						s.photoId = id;
						saveAll();
					}}
				/>
			</div>

			<div class="sheet-tools">
				<button class="btn small" onclick={() => moveItem(editingIndex, editingIndex - 1)} disabled={editingIndex <= 0}>↑ Move up</button>
				<button
					class="btn small"
					onclick={() => moveItem(editingIndex, editingIndex + 1)}
					disabled={editingIndex >= routine.stretches.length - 1}>↓ Move down</button
				>
				<button class="btn small" onclick={() => duplicateStretch(editingIndex)}>Duplicate</button>
				<button class="btn small danger" onclick={() => deleteStretch(editingIndex)}>Remove</button>
			</div>

			<button class="btn primary sheet-done" onclick={() => (editingId = null)}>Done</button>
		</Modal>
	{/if}
{/if}

<style>
	.back-link {
		display: inline-flex;
		align-items: center;
		color: var(--accent);
		text-decoration: none;
		font-weight: 600;
		font-size: 0.95rem;
		padding: 0.2rem 0;
		margin-bottom: 0.35rem;
	}

	.title-input {
		width: 100%;
		font: inherit;
		font-size: 1.55rem;
		font-weight: 800;
		letter-spacing: -0.02em;
		color: var(--text);
		background: transparent;
		border: 1px solid transparent;
		border-radius: 10px;
		padding: 0.15rem 0.35rem;
		margin-left: -0.35rem;
	}
	.title-input:hover {
		border-color: var(--border);
	}
	.title-input:focus {
		outline: none;
		border-color: var(--accent);
		background: var(--surface);
	}

	.summary-row {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin: 0.1rem 0 0.9rem;
	}
	.summary {
		flex: 1;
		margin: 0;
		font-size: 0.92rem;
	}
	.summary-action {
		border-color: transparent;
		background: transparent;
		color: var(--muted);
		padding-inline: 0.35rem;
	}
	.summary-action[aria-expanded='true'] {
		color: var(--accent);
	}
	.timeline-list {
		list-style: none;
		margin: -0.3rem 0 1rem;
		padding: 0.4rem 0.8rem;
		max-height: 50vh;
		overflow-y: auto;
		font-size: 0.88rem;
	}
	.timeline-list li {
		display: flex;
		align-items: baseline;
		gap: 0.6rem;
		padding: 0.3rem 0;
		border-bottom: 1px solid var(--border);
	}
	.timeline-list li:last-child {
		border-bottom: 0;
	}
	.timeline-list .is-break,
	.timeline-list .tl-end {
		color: var(--muted);
	}
	.tl-at {
		min-width: 2.8rem;
		font-variant-numeric: tabular-nums;
		color: var(--muted);
	}
	.tl-name {
		flex: 1;
		min-width: 0;
	}
	.is-break .tl-name {
		font-style: italic;
	}
	.tl-set {
		display: block;
		font-size: 0.75rem;
		font-weight: 700;
		color: var(--accent);
	}
	.tl-dur {
		font-variant-numeric: tabular-nums;
	}
	.summary strong {
		color: var(--text);
	}

	.options-card {
		padding: 0.2rem 0.9rem;
		margin-bottom: 0.6rem;
	}

	.option-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 0.6rem 0;
	}
	.options-card .option-row + .option-row {
		border-top: 1px solid var(--border);
	}

	.schedule-card {
		display: flex;
		flex-direction: column;
		gap: 0.7rem;
		padding-top: 0.7rem;
	}
	.dose-row { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap; padding: 0.6rem 0; border-top: 1px solid var(--border); }
	.dose-text { display: flex; flex-direction: column; gap: 0.1rem; min-width: 0; }
	.dose-text .set-label { font-weight: 600; }
	.dose-buttons { display: flex; gap: 0.4rem; }
	.progress-card {
		margin-bottom: 1.2rem;
		border-left: 4px solid #2fa86b;
	}
	.progress-card h2 {
		margin: 0;
		font-size: 1.05rem;
	}
	.progress-card p {
		margin: 0.3rem 0 0.6rem;
	}
	.progress-card.ease-card {
		border-left-color: #e3a21a;
	}
	.progress-choices {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	.dose-history {
		margin: 0 0 0.6rem;
	}
	.dose-history ul {
		margin: 0.4rem 0 0;
		padding: 0;
		list-style: none;
	}
	.dose-history li + li {
		margin-top: 0.25rem;
	}
	.dose-date {
		font-variant-numeric: tabular-nums;
		margin-right: 0.3rem;
	}
	.cue-field {
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
		padding-top: 0.7rem;
		border-top: 1px solid var(--border);
	}
	.cue-input {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.cue-input input {
		flex: 1;
		min-width: 0;
	}
	.schedule-card .option-row:not(:first-child) {
		border-top: 1px solid var(--border);
	}
	.day-chips {
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		gap: 0.35rem;
	}
	.day-chip {
		min-height: 44px;
		border-radius: 999px;
		border: 1px solid var(--border);
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-weight: 700;
		cursor: pointer;
	}
	.day-chip.on {
		background: var(--accent);
		border-color: var(--accent);
		color: var(--on-accent);
	}
	.time-list {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.5rem;
	}
	.time-row {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		width: 100%;
	}
	.time-row input[type='time'] {
		background: var(--surface);
		color: var(--text);
		border: 1px solid var(--border);
		border-radius: 10px;
		padding: 0.45rem 0.6rem;
		font: inherit;
	}
	.time-row .icon-btn {
		margin-left: auto;
	}

	.option-copy {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.option-title {
		font-weight: 650;
	}

	.disclosure {
		padding: 0 0.9rem;
		margin: 0 0 0.6rem;
	}
	.disclosure summary {
		cursor: pointer;
		min-height: 48px;
		padding: 0.7rem 0;
		font-weight: 650;
	}
	.disclosure summary .small {
		display: block;
		font-weight: 400;
		margin-left: 1rem;
	}
	.disclosure[open] {
		padding-bottom: 0.9rem;
	}
	.disclosure-body {
		border-top: 1px solid var(--border);
		padding-top: 0.2rem;
	}
	.muscle-pick {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem;
	}
	.muscle-toggle {
		padding: 0.3rem 0.65rem;
		border: 1px solid var(--border);
		border-radius: 999px;
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-size: 0.8rem;
		cursor: pointer;
		touch-action: manipulation;
	}
	.muscle-toggle.on {
		background: var(--accent);
		border-color: var(--accent);
		color: var(--on-accent);
	}
	.list-heading {
		align-items: baseline;
		margin-bottom: 0.55rem;
	}
	.list-heading h2 {
		font-size: 1.1rem;
	}
	.rehab-note {
		margin: 0 0 0.6rem;
		line-height: 1.4;
	}

	.empty-list {
		text-align: center;
		padding: 1.4rem 1rem;
		margin-bottom: 1.2rem;
	}

	.st-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
	}

	.st-item {
		display: flex;
		align-items: stretch;
		padding: 0;
		margin: 0;
		transition:
			box-shadow 0.12s,
			border-color 0.12s,
			opacity 0.12s;
	}
	/* Drop line: where a dragged move or repeat will land. */
	.st-item.drop-before,
	.group-head.drop-before,
	.add-row.drop-before {
		box-shadow: 0 -3px 0 0 var(--accent);
	}
	.st-item.drop-after {
		box-shadow: 0 3px 0 0 var(--accent);
	}
	.group-head.dragging,
	.st-item.in-dragged-group {
		opacity: 0.55;
	}
	.st-item.dragging {
		opacity: 0.55;
	}

	.drag-handle {
		display: grid;
		place-items: center;
		width: 2.2rem;
		flex-shrink: 0;
		color: var(--muted);
		font-size: 1.15rem;
		cursor: grab;
		touch-action: none;
		user-select: none;
		border-radius: 12px 0 0 12px;
	}
	.drag-handle:active {
		cursor: grabbing;
	}
	.drag-handle:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: -2px;
	}

	.st-body {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 0.65rem;
		padding: 0.45rem 0.65rem 0.45rem 0;
		background: none;
		border: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
		border-radius: 0 12px 12px 0;
	}

	.st-copy {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 0.1rem;
	}
	.st-name {
		font-weight: 650;
		line-height: 1.25;
	}
	.st-meta {
		line-height: 1.3;
		overflow-wrap: anywhere;
	}

	.group-head {
		display: flex;
		align-items: stretch;
		background: color-mix(in srgb, var(--accent) 6%, var(--surface));
		border-left: 2px solid color-mix(in srgb, var(--accent) 65%, var(--border));
		border-radius: 0 9px 9px 0;
		margin-top: 0.25rem;
	}
	.block-summary {
		flex: 1;
		min-width: 0;
		min-height: 44px;
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.45rem 0.65rem 0.45rem 0;
		border: none;
		background: transparent;
		font: inherit;
		color: var(--text);
		text-align: left;
		cursor: pointer;
		border-radius: 0 9px 9px 0;
	}
	.block-copy {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.1rem 0.6rem;
		line-height: 1.3;
	}
	.block-title {
		font-size: 0.9rem;
		font-weight: 600;
	}
	.group-summary .block-title, .group-summary .row-icon {
		color: var(--accent);
	}
	.row-icon {
		width: 1.1rem;
		height: 1.1rem;
		flex-shrink: 0;
	}
	.st-item.in-group,
	.rest-slot.in-group {
		margin-left: 0.65rem;
		position: relative;
	}
	.st-item.in-group {
		border: 0;
		border-bottom: 1px solid var(--border);
		background: transparent;
		border-radius: 0;
	}
	.st-item.in-group.group-end {
		border-bottom-color: transparent;
	}
	.st-item.in-group::before,
	.rest-slot.in-group::before {
		content: '';
		position: absolute;
		left: -0.65rem;
		top: -0.4rem;
		bottom: -0.4rem;
		border-left: 2px solid color-mix(in srgb, var(--accent) 65%, var(--border));
	}
	.st-item.in-group.group-end:not(:has(+ .rest-slot.in-group))::before,
	.rest-slot.in-group:not(:has(+ .st-item.in-group))::before {
		bottom: 0;
	}
	.st-item.selected {
		border-color: var(--accent);
		box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 35%, transparent);
	}
	.select-mark {
		display: grid;
		place-items: center;
		width: 1.5rem;
		height: 1.5rem;
		flex: none;
		border: 2px solid var(--border);
		border-radius: 999px;
		color: var(--on-accent);
		font-size: 0.8rem;
		font-weight: 800;
	}
	.st-item.selected .select-mark {
		border-color: var(--accent);
		background: var(--accent);
	}
	.add-row {
		display: flex;
		border: 1px solid var(--border);
		border-radius: 10px;
		background: var(--surface);
		margin: 0.65rem 0 1.1rem;
	}
	.add-row .add-btn {
		flex: 1;
		min-width: 0;
		border: 0;
		border-radius: 0;
	}
	.add-row .add-btn + .add-btn {
		border-left: 1px solid var(--border);
	}
	.select-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		margin: 0.6rem 0 1.2rem;
	}
	.select-actions {
		display: flex;
		gap: 0.5rem;
	}
	.rest-slot {
		display: flex;
		justify-content: center;
		margin: 0.1rem 0;
	}
	.st-item.rest-target {
		box-shadow: 0 3px 0 0 var(--accent);
	}
	.rest-slot.dragging {
		opacity: 0.55;
	}
	.rest-row.idle {
		opacity: 0.7;
	}
	.rest-row {
		display: flex;
		align-items: stretch;
		width: 100%;
		border-radius: 9px;
		background: var(--surface-2);
	}
	.rest-summary .row-icon {
		color: var(--muted);
	}
	.rest-duration {
		font-size: 0.9rem;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.block-editor-row {
		border-bottom: 1px solid var(--border);
	}
	.block-editor-actions {
		display: flex;
		justify-content: space-between;
		gap: 0.5rem;
		margin-top: 0.9rem;
	}
	.add-btn {
		background: transparent;
		color: var(--accent);
		font-weight: 600;
		padding: 0.65rem 0.25rem;
	}

	.danger-zone {
		display: flex;
		justify-content: center;
		margin: 2rem 0 0.5rem;
	}

	.play-bar {
		position: sticky;
		bottom: calc(3.6rem + max(0.45rem, env(safe-area-inset-bottom)));
		margin-top: 1rem;
		margin-inline: -0.9rem;
		padding: 0.35rem 0.9rem;
		background: var(--bg);
		z-index: 5;
		display: flex;
		justify-content: center;
		pointer-events: none;
	}
	@media (min-width: 601px) {
		.play-bar {
			bottom: 1rem;
		}
	}
	.play-bar-btn {
		pointer-events: auto;
		width: 100%;
		max-width: 420px;
		padding: 0.65rem 1.2rem;
		min-height: 48px;
		font-size: 1rem;
		font-weight: 650;
		border-radius: 14px;
		box-shadow: none;
	}

	/* ---- Edit sheet ---- */
	:global(.stretch-sheet) {
		max-width: 480px;
	}
	.sheet-visual {
		display: flex;
		justify-content: center;
		margin-bottom: 0.9rem;
	}
	.sheet-visual :global(svg),
	.sheet-visual img {
		width: min(100%, 170px) !important;
	}
	.sheet-visual img {
		aspect-ratio: 5 / 4;
		object-fit: cover;
		border-radius: 14px;
	}

	.sides-switch {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
	}
	.sides-switch button {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.05rem;
		padding: 0.6rem 0.75rem;
		border-radius: 12px;
		border: 1.5px solid var(--border);
		background: var(--surface);
		color: var(--text);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.sides-switch button.selected {
		border-color: var(--accent);
		background: color-mix(in srgb, var(--accent) 10%, var(--surface));
	}

	.sheet-duration {
		flex-wrap: wrap;
		margin-bottom: 0.6rem;
	}

	.sheet-tools {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.45rem;
		margin: 0.4rem 0 0.9rem;
		padding-top: 0.9rem;
		border-top: 1px solid var(--border);
	}

	.sheet-done {
		width: 100%;
		font-weight: 700;
		padding: 0.75rem;
	}
	.variant-row {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(0, 1fr));
		gap: 0.5rem;
	}
	.variant-row .btn {
		display: grid;
		justify-items: center;
		gap: 0.1rem;
		min-width: 0;
		text-align: center;
	}
	.variant-name {
		font-size: 0.75rem;
		font-weight: 400;
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
