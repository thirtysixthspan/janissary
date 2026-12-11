import type { EntryHooks } from './types.js';
import type { TabRuntime } from '../tab/types.js';

// Settlement of the per-entry hooks a caller registered through `ScheduleManager.add`, held on
// each tab's runtime keyed by entry id. Every hook is taken out of the map before it runs, so it
// is reported at most once and a later entry reusing the id is not answered by its callbacks.

// Hand a delivered entry's caller its outcome, once.
export function fireEntryHook(runtime: TabRuntime, id: string): void {
  const hooks = runtime.scheduleHooks?.get(id);
  if (!hooks) return;
  forgetEntryHook(runtime, id);
  hooks.fired?.();
}

// An entry left the schedule without being delivered — the user cancelled it, or a tab close or a
// clear took the whole set. Its caller learns that too, so a pending action it is displaying does
// not outlive the entry backing it. Reported exactly once, and never for an entry that was never
// there.
export function removeEntryHook(runtime: TabRuntime, id: string): void {
  takeEntryHook(runtime, id)?.removed?.();
}

export function takeEntryHook(runtime: TabRuntime, id: string): EntryHooks | undefined {
  const hooks = runtime.scheduleHooks?.get(id);
  if (hooks) forgetEntryHook(runtime, id);
  return hooks;
}

function forgetEntryHook(runtime: TabRuntime, id: string): void {
  const hooks = runtime.scheduleHooks;
  hooks?.delete(id);
  if (hooks?.size === 0) runtime.scheduleHooks = undefined;
}

// Settle every hook still registered on the runtime as removed, clearing the map first so a hook
// that re-enters the schedule manager cannot be fired a second time.
export function removeAllEntryHooks(runtime: TabRuntime): void {
  const hooks = runtime.scheduleHooks;
  if (!hooks) return;
  runtime.scheduleHooks = undefined;
  for (const entryHooks of hooks.values()) entryHooks.removed?.();
}

export function registerEntryHooks(runtime: TabRuntime, id: string, hooks: EntryHooks): void {
  runtime.scheduleHooks ??= new Map<string, EntryHooks>();
  runtime.scheduleHooks.set(id, hooks);
}
