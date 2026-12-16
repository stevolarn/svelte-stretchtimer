/**
 * List filters kept for the session, so they survive leaving a page (opening a routine, previewing,
 * the phone's back gesture) or closing and reopening the stretch picker. Not saved to storage.
 */
export const pickerFilters: Record<string, unknown> = $state({});
export const routineFilters: Record<string, unknown> = $state({});

/** The remembered value for `key`, else `fallback`. */
export function remembered<T>(store: Record<string, unknown>, key: string, fallback: T): T {
	return key in store ? (store[key] as T) : fallback;
}
