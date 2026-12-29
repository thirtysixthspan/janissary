import { messageBus } from '../../bus.js';
import { refreshGit } from './git-refresh.js';
import { watchDir, unwatchDir } from './watch.js';
import { pollForDir } from './poll.js';
import { writeCreatedPayload, writeRebuiltPayload } from './manager/payload.js';
import { invalidateDirectory } from './filesystem-cache.js';
import { closeFileNavigatorTabs } from './manager/close.js';
import { findOpenFilesTab, withFilesState } from './manager/state.js';
import type { Managers } from '../../managers.js';
import type { FilesTabState } from './state.js';

const DEBOUNCE_MS = 100;

// Owns the watch lifecycle every file navigator tab runs on: one non-recursive `fs.watch` per
// visible directory, a single debounced rebuild per tab when one fires, the stat-cache
// invalidation that makes that rebuild re-read what changed, and the payload writes that redraw
// the tab. Each tab's state itself lives on its own tab record (`runtime.filesState`) and is
// resolved through it here. `FileNavigatorManager` adds navigation, mutations, openers and git
// sync on top; everything here is the part a tab needs before any of that is asked of it.
export class WatchedFilesTabs {

  constructor(protected readonly managers: Managers) {}

  protected watchDir(label: string, absDir: string, relPath: string): void {
    watchDir(this.managers, label, absDir, relPath, () => this.scheduleRebuild(label, relPath));
  }

  // Poll a not-yet-existing root until it's created, then build the tree for real and start
  // watching it — the tail end of what `openFilesCommand` does for a root that already exists.
  protected pollForCreation(label: string, absDir: string): void {
    pollForDir(this.managers, label, absDir, () => this.onDirCreated(label, absDir));
  }

  protected unwatchDir(state: FilesTabState, relPath: string): void {
    unwatchDir(state, relPath);
  }

  protected refreshGit(label: string): void {
    refreshGit(this.managers, label, (l) => this.rebuild(l));
  }

  // Rebuild the visible row list (pruning expanded directories that no longer exist) and write it
  // onto the tab's payload.
  protected rebuild(label: string): void {
    const found = findOpenFilesTab(this.managers, label);
    if (!found) return;
    const { state, tab } = found;
    writeRebuiltPayload(tab, state, () => this.rebuild(label));
    messageBus.emit('state', { type: 'dirty' });
  }

  // Tear down one tab's watchers and debounce timer (on tab close).
  closeTab(label: string): void {
    closeFileNavigatorTabs(this.managers, label);
  }

  // Tear down every tab's watchers (app shutdown).
  dispose(): void {
    for (const tab of this.managers.tab.tabs) {
      if (tab.runtime?.filesState) this.closeTab(tab.label);
    }
  }

  private onDirCreated(label: string, absDir: string): void {
    const found = findOpenFilesTab(this.managers, label);
    if (!found) return;
    const { state, tab } = found;
    writeCreatedPayload(tab, state, absDir, () => this.rebuild(label));
    this.watchDir(label, absDir, '');
    this.refreshGit(label);
    messageBus.emit('state', { type: 'dirty' });
  }

  private scheduleRebuild(label: string, relPath = ''): void {
    withFilesState(this.managers, label, undefined, (state) => {
      if (state.debounce) clearTimeout(state.debounce);
      // The watcher fired, so every cached stat is suspect — empty the cache and let the rebuild
      // re-read only the rows that are actually visible.
      invalidateDirectory(state, relPath);
      state.debounce = setTimeout(() => { this.rebuild(label); this.refreshGit(label); }, DEBOUNCE_MS);
    });
  }
}
