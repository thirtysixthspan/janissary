import { lstatSync, realpathSync, statSync, watch, type FSWatcher } from 'node:fs';
import { messageBus } from '../bus.js';
import type { Managers } from '../managers.js';
import path from 'node:path';
import { RemoteEditorWatch } from './remote-watch.js';

const DEBOUNCE_MS = 100;

type WatchState = {
  filePath: string;
  linkTarget: string | undefined;
  watchers: FSWatcher[];
  baselineMtimeMs: number;
  debounce?: ReturnType<typeof setTimeout>;
};

function linkTargetOf(filePath: string): string | undefined {
  try { return lstatSync(filePath).isSymbolicLink() ? realpathSync(filePath) : undefined; } catch { return undefined; }
}

function closeWatchers(watchers: FSWatcher[]): void {
  for (const watcher of watchers) {
    try { watcher.close(); } catch { /* already gone */ }
  }
}

// Watches the directory containing an open editor file, keyed by tab label, so observation stays
// attached to the pathname when another process atomically replaces the file itself.
export class EditorWatchManager {
  private tabs = new Map<string, WatchState>();
  private remote = new RemoteEditorWatch();

  constructor(private managers: Managers) {}

  watch(label: string, filePath: string): void {
    this.unwatch(label);
    this.remote.watch(label, filePath);
    let baselineMtimeMs: number;
    try { baselineMtimeMs = statSync(filePath).mtimeMs; } catch { return; }
    const linkTarget = linkTargetOf(filePath);
    const files = linkTarget === undefined ? [filePath] : [filePath, linkTarget];
    const state: WatchState = { filePath, linkTarget, watchers: [], baselineMtimeMs };
    try {
      for (const file of files) {
        const watcher = watch(path.dirname(file), (_event, filename) => {
          if (filename && filename !== path.basename(file)) return;
          this.scheduleCheck(label);
        });
        state.watchers.push(watcher);
        watcher.on('error', () => this.handleWatcherError(label, state));
      }
      this.tabs.set(label, state);
    } catch {
      closeWatchers(state.watchers);
      // Exotic filesystems, fd limits, races — the editor still works, just without live reload.
    }
  }

  // Atomic saves replace the watched file. Observe its replacement with the saved baseline so
  // subsequent external edits are detected without reporting the save itself.
  markSaved(label: string, mtimeMs: number): void {
    const state = this.tabs.get(label);
    this.remote.markSaved(label);
    if (!state) return;
    this.watch(label, state.filePath);
    const replacement = this.tabs.get(label);
    if (replacement) replacement.baselineMtimeMs = mtimeMs;
  }

  closeTab(label: string): void {
    this.unwatch(label);
    this.remote.unwatch(label);
  }

  // Re-checks a label's file immediately and re-arms its watcher, rather than waiting for an
  // `fs.watch` event that a git-driven replace (e.g. a resync pull) may never deliver — confirmed
  // by experiment, a single-file `fs.watch` survives one such replace but silently misses the next.
  refresh(label: string): void {
    const state = this.tabs.get(label);
    if (!state) return;
    this.check(label);
    this.watch(label, state.filePath);
  }

  dispose(): void {
    for (const label of this.tabs.keys()) this.unwatch(label);
    this.remote.dispose();
  }

  private unwatch(label: string): void {
    const state = this.tabs.get(label);
    if (!state) return;
    if (state.debounce) clearTimeout(state.debounce);
    closeWatchers(state.watchers);
    this.tabs.delete(label);
  }

  private handleWatcherError(label: string, state: WatchState): void {
    if (this.tabs.get(label) !== state) return;
    if (state.debounce) clearTimeout(state.debounce);
    closeWatchers(state.watchers);
    this.tabs.delete(label);
  }

  private scheduleCheck(label: string): void {
    const state = this.tabs.get(label);
    if (!state) return;
    if (state.debounce) clearTimeout(state.debounce);
    state.debounce = setTimeout(() => this.check(label), DEBOUNCE_MS);
  }

  private check(label: string): void {
    const state = this.tabs.get(label);
    if (!state) return;
    let mtimeMs: number;
    try { mtimeMs = statSync(state.filePath).mtimeMs; } catch { return; }
    if (mtimeMs === state.baselineMtimeMs) return;
    state.baselineMtimeMs = mtimeMs;
    if (linkTargetOf(state.filePath) !== state.linkTarget) this.watch(label, state.filePath);
    const tab = this.managers.tab.byLabel(label);
    if (!tab?.editor) return;
    tab.editor = { ...tab.editor, mtimeMs };
    messageBus.emit('state', { type: 'dirty' });
  }
}
