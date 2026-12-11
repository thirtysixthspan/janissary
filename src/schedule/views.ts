import type { ScheduleEntry } from './types.js';
import type { Tab } from '../tab/types.js';
import type { AggregatedScheduleView, ScheduleView } from '../protocol.js';
import { fmtNextRun } from './display.js';
import type { SystemScheduleEntry } from './system/types.js';

// Pure view-shaping helpers extracted from ScheduleManager: turn the raw per-tab schedule entries
// into the row shapes the client renders, with no dependency on PTY/command dispatch.

// The schedule rows for a tab's view: id, spec, humanized next-run time, and the recurring flag.
export function scheduleView(entries: ScheduleEntry[] | undefined): ScheduleView[] {
  return (entries ?? []).map((e) => ({
    id: e.id, spec: e.spec, next: fmtNextRun(e.nextRun), recurring: e.recurring,
  }));
}

// Every scheduled entry across all still-open tabs, flattened and sorted soonest-first by the raw
// next-run timestamp, then shaped like `scheduleView` rows plus owner label and command. Each tab
// contributes the entries held on its runtime, in tab order; project rows are independent of the
// system tab.
export function aggregatedScheduleView(
  tabs: Tab[], systemEntries: SystemScheduleEntry[] = [],
): AggregatedScheduleView[] {
  const rows: (
    | { entry: ScheduleEntry; label: string; system: false }
    | { entry: SystemScheduleEntry; label: string; system: true }
  )[] = [];
  for (const tab of tabs) {
    const entries = tab.runtime?.scheduleEntries ?? [];
    for (const entry of entries) rows.push({ entry, label: tab.label, system: false });
  }
  for (const entry of systemEntries) rows.push({ entry, label: 'system', system: true });
  return rows
    .toSorted((a, b) => a.entry.nextRun - b.entry.nextRun)
    .map(({ entry: e, label, system }) => {
      const row = {
        tab: label, id: e.id, spec: e.spec, next: fmtNextRun(e.nextRun), recurring: e.recurring, command: e.command,
      };
      return system
        ? {
          ...row,
          owner: 'system' as const,
          key: e.key,
          ...(e.paused && { paused: true as const, next: 'paused' }),
        }
        : row;
    });
}
