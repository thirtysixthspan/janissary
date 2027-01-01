import { readFileSync } from 'node:fs';
import path from 'node:path';
import { atomicWriteFile } from '../atomic-write.js';
import { remoteFileFor, type RemoteFileRecord } from '../file/navigator/remote/file-cache.js';
import { editorSizeRefusal } from '../openers/editor.js';
import type { Managers } from '../managers.js';
import { tabRuntime } from '../tab/runtime.js';
import type { RemoteWatchState, TabRuntime } from '../tab/types.js';

const DEBOUNCE_MS = 100;

// Follows the remote files behind cached editors, held on each tab's runtime. A change on the
// host is written into the cached copy, where `EditorWatchManager` sees it like any other
// external edit.
export class RemoteEditorWatch {
  constructor(private managers: Managers) {}

  watch(label: string, file: string): void {
    const state = this.stateFor(label);
    const record = remoteFileFor(file);
    // An editor rename re-arms before the cache record follows it, and never leaves the directory.
    if (state && path.dirname(state.file) === path.dirname(file) && (!record || record.filesystem === state.filesystem)) {
      state.file = file;
      return;
    }
    this.unwatch(label);
    if (!record) return;
    const runtime = this.runtimeFor(label);
    if (!runtime) return;
    const next: RemoteWatchState = { file, filesystem: record.filesystem, generation: 0 };
    runtime.remoteEditorWatch = next;
    void this.acquire(label, next, record);
  }

  // A read that began before the save may hold the content the save replaced, so it is dropped.
  markSaved(label: string): void {
    this.schedule(label);
  }

  unwatch(label: string): void {
    const runtime = this.managers.tab.byLabel(label)?.runtime;
    const state = runtime?.remoteEditorWatch;
    if (!runtime || !state) return;
    runtime.remoteEditorWatch = undefined;
    clearTimeout(state.debounce);
    state.handle?.stop();
  }

  dispose(): void {
    const tabs = this.managers.tab.tabs ?? [];
    for (const tab of tabs) {
      const runtime = tab.runtime;
      const state = runtime?.remoteEditorWatch;
      if (!runtime || !state) continue;
      runtime.remoteEditorWatch = undefined;
      clearTimeout(state.debounce);
      state.handle?.stop();
    }
  }

  private runtimeFor(label: string): TabRuntime | undefined {
    const tab = this.managers.tab.byLabel(label);
    return tab ? tabRuntime(tab) : undefined;
  }

  private stateFor(label: string): RemoteWatchState | undefined {
    return this.managers.tab.byLabel(label)?.runtime?.remoteEditorWatch;
  }

  private async acquire(label: string, state: RemoteWatchState, record: RemoteFileRecord): Promise<void> {
    const directory = path.posix.dirname(record.relPath);
    try {
      const handle = await record.filesystem.watch(
        record.root, directory === '.' ? '' : directory, () => this.schedule(label),
      );
      if (this.stateFor(label) !== state) { handle.stop(); return; }
      state.handle = handle;
      this.schedule(label);
    } catch {
      // A refused or unavailable watch leaves the editor working, just without live reload.
    }
  }

  private schedule(label: string): void {
    const state = this.stateFor(label);
    if (!state) return;
    state.generation += 1;
    clearTimeout(state.debounce);
    state.debounce = setTimeout(() => { void this.check(label, state); }, DEBOUNCE_MS);
  }

  private async check(label: string, state: RemoteWatchState): Promise<void> {
    const { filesystem, generation } = state;
    const record = remoteFileFor(state.file);
    if (record?.filesystem !== filesystem) return;
    const isCurrent = () => this.stateFor(label) === state && state.generation === generation
      && remoteFileFor(state.file)?.filesystem === filesystem;
    try {
      const rows = await filesystem.statRows(record.root, [record.relPath]);
      const stat = rows[record.relPath];
      if (!stat || !isCurrent()) return;
      const seen = `${stat.size}:${stat.modified}`;
      if (seen === state.seen || editorSizeRefusal(path.basename(record.relPath), stat.size) !== undefined) return;
      const content = await filesystem.readFile(record.root, record.relPath);
      if (!isCurrent()) return;
      state.seen = seen;
      if (!readFileSync(state.file).equals(content)) atomicWriteFile(state.file, content);
    } catch {
      // The reload is best effort: the editor keeps the last content it had.
    }
  }
}
