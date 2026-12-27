import { readFileSync } from 'node:fs';
import path from 'node:path';
import { atomicWriteFile } from '../atomic-write.js';
import type { FileSystemPort, WatchHandle } from '../file-navigator/filesystem-port.js';
import { remoteFileFor, type RemoteFileRecord } from '../file-navigator/remote/file-cache.js';
import { editorSizeRefusal } from '../openers/editor.js';

const DEBOUNCE_MS = 100;

type RemoteWatchState = {
  file: string;
  filesystem: FileSystemPort;
  generation: number;
  seen?: string;
  debounce?: ReturnType<typeof setTimeout>;
  handle?: WatchHandle;
};

// Follows the remote files behind cached editors, keyed by tab label. A change on the host is
// written into the cached copy, where `EditorWatchManager` sees it like any other external edit.
export class RemoteEditorWatch {
  private tabs = new Map<string, RemoteWatchState>();

  watch(label: string, file: string): void {
    const state = this.tabs.get(label);
    const record = remoteFileFor(file);
    // An editor rename re-arms before the cache record follows it, and never leaves the directory.
    if (state && path.dirname(state.file) === path.dirname(file) && (!record || record.filesystem === state.filesystem)) {
      state.file = file;
      return;
    }
    this.unwatch(label);
    if (!record) return;
    const next: RemoteWatchState = { file, filesystem: record.filesystem, generation: 0 };
    this.tabs.set(label, next);
    void this.acquire(label, next, record);
  }

  // A read that began before the save may hold the content the save replaced, so it is dropped.
  markSaved(label: string): void {
    this.schedule(label);
  }

  unwatch(label: string): void {
    const state = this.tabs.get(label);
    if (!state) return;
    this.tabs.delete(label);
    clearTimeout(state.debounce);
    state.handle?.stop();
  }

  dispose(): void {
    for (const label of this.tabs.keys()) this.unwatch(label);
  }

  private async acquire(label: string, state: RemoteWatchState, record: RemoteFileRecord): Promise<void> {
    const directory = path.posix.dirname(record.relPath);
    try {
      const handle = await record.filesystem.watch(
        record.root, directory === '.' ? '' : directory, () => this.schedule(label),
      );
      if (this.tabs.get(label) !== state) { handle.stop(); return; }
      state.handle = handle;
      this.schedule(label);
    } catch {
      // A refused or unavailable watch leaves the editor working, just without live reload.
    }
  }

  private schedule(label: string): void {
    const state = this.tabs.get(label);
    if (!state) return;
    state.generation += 1;
    clearTimeout(state.debounce);
    state.debounce = setTimeout(() => { void this.check(label, state); }, DEBOUNCE_MS);
  }

  private async check(label: string, state: RemoteWatchState): Promise<void> {
    const { filesystem, generation } = state;
    const record = remoteFileFor(state.file);
    if (record?.filesystem !== filesystem) return;
    const isCurrent = () => this.tabs.get(label) === state && state.generation === generation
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
