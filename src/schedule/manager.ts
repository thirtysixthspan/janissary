import type { EntryHooks, ScheduleEntry } from './types.js';
import type { Tab, TabRuntime } from '../tab/types.js';
import { tabRuntime } from '../tab/runtime.js';
import type { AggregatedScheduleView, ScheduleLaunchView, ScheduleView } from '../protocol.js';
import { computeNextRun } from './time.js';
import type { Managers } from '../managers.js';
import { messageBus } from '../bus.js';
import { notify } from '../notifications/index.js';
import { scheduleView, aggregatedScheduleView } from './views.js';
import { formatLateDuration } from './display.js';
import { typeIntoHarness } from '../harness/input.js';
import { canRunSchedules } from './targets.js';
import { cachedRunscripts } from '../state/listings.js';
import {
  fireEntryHook, registerEntryHooks, removeAllEntryHooks, removeEntryHook, takeEntryHook,
} from './hooks.js';

// Independent of `resume-watch.ts`'s own threshold for "the machine was asleep": this one is the
// user-visible lateness bar `product/specs/scheduling.md` documents as five seconds, and it stays
// five seconds regardless of what wall-clock gap counts as a resume.
const SCHEDULE_LATE_THRESHOLD_MS = 5000;

// Owns the per-tab scheduled commands (held on each tab's runtime) and the 1-second firing loop: at
// each tick it fires any entry whose next-run time has passed, reschedules recurring ones, and drops
// one-shots. The controller owns the tabs and persistence; this module owns the schedule state and
// timing.
export class ScheduleManager {
  private timer: ReturnType<typeof setInterval> | undefined;
  private launchDialogOpen = false;
  // The wall-clock instant of the most recent resume, so a late entry is blamed on sleep only when
  // it was already overdue at that moment — not whenever any resume has ever happened.
  private lastResume = 0;
  private resumeSubscription = messageBus.on('system', 'resumed', () => { this.lastResume = Date.now(); });
  constructor(private managers: Managers) {}

  // Open the "New schedule" dialog (bare `schedule`). Held as a flag, mirroring
  // `HarnessManager.openLaunchDialog`; surfaced to the client via `scheduleLaunchView()`.
  openScheduleLaunch(): void {
    this.launchDialogOpen = true;
    messageBus.emit('state', { type: 'dirty' });
  }

  // Close the launch dialog (Cancel/Escape, or once a schedule has been submitted).
  closeScheduleLaunch(): void {
    this.launchDialogOpen = false;
    messageBus.emit('state', { type: 'dirty' });
  }

  // The launch dialog's target and runscript catalogs while open, or null when closed.
  scheduleLaunchView(): ScheduleLaunchView | null {
    if (!this.launchDialogOpen) return null;
    const targets = this.managers.tab.tabs
      .filter((t) => !t.systemShell && canRunSchedules(t, this.managers))
      .map((t) => t.label);
    return {
      targets,
      active: this.managers.tab.cur().label,
      runscripts: cachedRunscripts(this.managers.tab.launchDir ?? process.cwd()),
    };
  }

  // Resolve the tab a label addresses, at this public boundary only: the tab list first (the
  // stable record `tick()` iterates), then `byLabel`. Entries and their hooks then live on that
  // tab's runtime, keyed within the tab by entry id, so no label can be mistaken for part of an
  // id — a tab label may contain a space, and `codex team 2` must not read as an entry called
  // `2 …` on `codex team`. Hooks are held apart from the entries themselves because a
  // caller-supplied callback has no business on the plain entry data every schedule surface reads.
  private findTab(label: string): Tab | undefined {
    return this.managers.tab.tabs.find((tab) => tab.label === label) ?? this.managers.tab.byLabel(label);
  }

  // The tab's existing runtime for reads, which must not create one on a tab that never had one.
  private existingRuntime(label: string): TabRuntime | undefined {
    return this.findTab(label)?.runtime;
  }

  // The tab's runtime for writes, created once through `tabRuntime`; undefined when no tab is
  // open under the label, in which case there is nowhere for a schedule to live.
  private ensuredRuntime(label: string): TabRuntime | undefined {
    const tab = this.findTab(label);
    return tab ? tabRuntime(tab) : undefined;
  }

  // Begin the firing loop. `unref` so a pending tick never keeps the process alive on its own.
  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(), 1000);
    this.timer.unref?.();
  }

  // Stop the firing loop (app shutdown).
  stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
    this.resumeSubscription.unsubscribe();
  }

  dispose(): void {
    this.stop();
  }

  // A copy of a tab's scheduled commands, or undefined when it has none stored (for the command
  // context, which distinguishes "no schedule" from "empty schedule"). A copy, so a caller
  // mutating the array it was handed cannot add phantom entries to the tab.
  get(label: string): ScheduleEntry[] | undefined {
    const entries = this.existingRuntime(label)?.scheduleEntries;
    return entries ? [...entries] : undefined;
  }

  // Replace a tab's scheduled commands.
  set(label: string, entries: ScheduleEntry[]): void {
    const runtime = this.ensuredRuntime(label);
    if (!runtime) { this.announceChange(); return; }
    const previous = runtime.scheduleEntries ?? [];
    const nextById = new Map(entries.map((entry) => [entry.id, entry]));
    const removed = previous
      .filter((entry) => nextById.get(entry.id) !== entry)
      .map((entry) => takeEntryHook(runtime, entry.id)?.removed);
    runtime.scheduleEntries = [...entries];
    for (const callback of removed) callback?.();
    this.announceChange();
  }

  // Add one entry to a tab's schedule, replacing any entry carrying the same id. The two hooks are
  // how a caller that appends an entry learns what became of it without owning a timer of its own:
  // `onFired` runs once the entry has actually been delivered, and never on a tick where delivery had
  // to wait — a retry is not a firing — while `onRemoved` runs when the entry leaves the schedule any
  // other way, the user cancelling it or the tab closing. Hooks are held beside the entry rather than
  // on `ScheduleEntry`. For a harness tab: an entry the app appends itself lands in a schedule the
  // user also owns, and this appends to it rather than replacing it.
  add(label: string, entry: ScheduleEntry, hooks?: EntryHooks): void {
    const runtime = this.ensuredRuntime(label);
    if (!runtime) {
      this.announceChange();
      messageBus.emit('state', { type: 'dirty' });
      return;
    }
    const current = runtime.scheduleEntries ?? [];
    const next = [...current.filter((e) => e.id !== entry.id), entry];
    const removed = takeEntryHook(runtime, entry.id)?.removed;
    runtime.scheduleEntries = next;
    if (hooks) registerEntryHooks(runtime, entry.id, hooks);
    removed?.();
    this.announceChange();
    messageBus.emit('state', { type: 'dirty' });
  }

  // Forget a tab's schedule (on tab close).
  delete(label: string): void {
    const runtime = this.existingRuntime(label);
    if (runtime) {
      runtime.scheduleEntries = undefined;
      removeAllEntryHooks(runtime);
    }
    this.announceChange();
  }

  closeTab(label: string): void { this.delete(label); }

  // Remove one entry from a tab's schedule by id, after the client has confirmed the deletion.
  // Re-emits state so every schedule surface refreshes. Returns false (no emit) when the tab has no
  // matching entry.
  cancel(label: string, id: string): boolean {
    const runtime = this.existingRuntime(label);
    const current = runtime?.scheduleEntries ?? [];
    const next = current.filter((e) => e.id !== id);
    if (!runtime || next.length === current.length) return false;
    runtime.scheduleEntries = next;
    removeEntryHook(runtime, id);
    messageBus.emit('state', { type: 'dirty' });
    this.announceChange();
    return true;
  }

  clearAll(): boolean {
    let changed = false;
    for (const tab of this.managers.tab.tabs) {
      const runtime = tab.runtime;
      if (!runtime?.scheduleEntries?.length) continue;
      runtime.scheduleEntries = [];
      removeAllEntryHooks(runtime);
      changed = true;
    }
    if (changed) { messageBus.emit('state', { type: 'dirty' }); this.announceChange(); }
    return changed;
  }

  // The schedule rows for a tab's view: id, spec, humanized next-run time, and the recurring flag.
  view(label: string): ScheduleView[] {
    return scheduleView(this.existingRuntime(label)?.scheduleEntries);
  }

  // Every scheduled entry across open tabs and the project owner, flattened and sorted by raw time.
  aggregatedView(): AggregatedScheduleView[] {
    return aggregatedScheduleView(this.managers.tab.tabs, this.managers.systemSchedule.list());
  }

  // Fire any commands whose next-run time has passed, in every still-open tab. A recurring entry is
  // rescheduled to its next run; a one-shot drops off.
  tick(now = Date.now()): void {
    let changed = false;
    for (const tab of this.managers.tab.tabs) {
      const runtime = tab.runtime;
      const sched = runtime?.scheduleEntries;
      if (!runtime || !sched || sched.length === 0) continue;
      const remaining = this.fireDue(tab, runtime, sched, now);
      if (!remaining) continue;
      runtime.scheduleEntries = remaining;
      changed = true;
    }
    if (changed) { messageBus.emit('state', { type: 'dirty' }); this.announceChange(); }
    this.managers.systemSchedule?.tick(now);
    messageBus.emit('schedules', { type: 'tick' });
  }

  // The named, low-frequency signal a tab plugin may subscribe to: emitted wherever the scheduled
  // command set itself changes, which is at most once a second from the tick and otherwise only on
  // a user action. Separate from `state: dirty`, which fires on every mutation in the app.
  private announceChange(): void {
    messageBus.emit('schedules', { type: 'changed' });
  }

  // Fire one tab's due entries, returning the surviving schedule (recurring entries rescheduled,
  // one-shots dropped), or undefined when nothing fired. A harness tab receives at most one
  // delivered entry per tick: the command is submitted by a delayed Enter, so two entries due on
  // the same tick would both write their text before either submission landed and the harness
  // would read one concatenated prompt followed by an empty submission while both entries counted
  // as fired. The rest stay due for subsequent ticks. Agent tabs dispatch synchronously and keep
  // their existing multi-entry behavior.
  private fireDue(tab: Tab, runtime: TabRuntime, sched: ScheduleEntry[], now: number): ScheduleEntry[] | undefined {
    let isChanged = false;
    const remaining: ScheduleEntry[] = [];
    const budget = tab.view === 'harness' ? 1 : Infinity;
    let delivered = 0;
    for (const e of sched) {
      if (e.nextRun > now || delivered >= budget || !this.fire(tab, e)) { remaining.push(e); continue; }
      delivered++;
      fireEntryHook(runtime, e.id);
      if (now - e.nextRun > SCHEDULE_LATE_THRESHOLD_MS) {
        const duration = formatLateDuration(now - e.nextRun);
        const cause = e.nextRun < this.lastResume ? ' (system was asleep)' : '';
        notify(this.managers, 'schedule-late', tab.label, `${e.command} ran ${duration} late${cause}`);
      }
      isChanged = true;
      if (e.recurring) remaining.push({ ...e, nextRun: computeNextRun(e, new Date()) });
    }
    return isChanged ? remaining : undefined;
  }

  // Deliver a due entry to its tab: typed into a harness PTY or a plugin tab's own terminal as a
  // line of input, or dispatched through a plugin tab's command pipeline. Returns false when
  // delivery must wait (the harness is not running, or the terminal is gone), leaving the entry due
  // so it retries on a later tick.
  private fire(tab: Tab, e: ScheduleEntry): boolean {
    if (tab.sessionTerminated || (tab.remote && !this.managers.remote.get(tab.label)?.attached)) return false;
    if (tab.view === 'plugin') {
      const ptyId = this.managers.pty.terminalIdFor(tab.label);
      if (ptyId === undefined) return false;
      this.managers.pty.input(ptyId, `${e.command}\n`);
      notify(this.managers, 'schedule-fire', tab.label, e.command);
      return true;
    }
    if (tab.view === 'harness') {
      if (tab.harness?.status !== 'running' || !tab.harness.ptyId) return false;
      typeIntoHarness(this.managers.pty, tab.harness.ptyId, tab.harness.name, e.command);
      notify(this.managers, 'schedule-fire', tab.label, e.command);
      return true;
    }
    this.managers.command.dispatchTo(tab.label, `${e.command} ## scheduled ##`);
    notify(this.managers, 'schedule-fire', tab.label, e.command);
    return true;
  }
}
