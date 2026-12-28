import type { TabPluginServerCapabilities } from '../api/index.js';
import { readChangeSet } from './change-set.js';
import { readRemoteChangeSet } from './remote-change-set.js';
import { DiffTab, type ChangeSetReader, type DiffOrigin } from './tab-state.js';
import type { DiffSource } from './shared.js';

// The state the whole plugin holds between calls: one diff tab per workspace it has been asked about,
// plus the layout they all open with. Kept beside `activate.ts` because it is the plugin's whole
// lifetime — `dispose` has to reach it — while `activate.ts` is about wiring handlers.
//
// Two keyspaces, because there are two kinds of diff. The project-root diff is one tab: `diff` and
// `diff <path>` focus and re-scope the same one, the way they always have. A workspace diff is one
// tab per workspace directory, so two routes for the same workspace find the same tab rather than
// opening a second one — the metadata row's ➕ means two shell tabs can share one clone, and the two
// are looking at the same thing.
//
// The capabilities the session is built with are only for what needs no origin tab: the settings
// entry and publishing to a tab by its instance key. Anything that acts for the tab a request came
// from — opening or focusing a diff tab, joining a channel, opening an editor, reading through a
// remote channel — goes through that request's own capabilities, because the first caller's origin
// may since have closed.

type SessionCapabilities = Pick<TabPluginServerCapabilities, 'readSettings' | 'saveSettings' | 'updateTab'>;

const ROOT_KEY = 'diff';
const WORKSPACE_KEY_PREFIX = 'workspace:';
const ROOT_TITLE = 'diff';
const TAB_TITLE_PREFIX = 'diff: ';

// The instance key a workspace diff is addressed by: the directory rather than the tab that opened
// it, so a second tab sharing the clone finds the diff tab that is already showing it.
export function workspaceKey(root: string): string {
  return `${WORKSPACE_KEY_PREFIX}${root}`;
}

// Where a workspace came from, which is what its tab is named after.
export type WorkspaceOrigin = { tab: string; root: string; workspace: { dir: string } } & (
  { host: string } | { host?: undefined }
);

// How a change set is read where the repository is. The local reader is handed the directory on every
// read, so a re-scoped tab reads the directory it now shows; the remote one forwards it too, because
// a diff tab for a delegated child's clone rides its caller's channel but reads the child's clone,
// not the entry workspace the channel serves by default.
function localReader(): ChangeSetReader {
  return (root, _capabilities, fullFiles, signal, source) => readChangeSet(root, fullFiles, signal, source);
}

function remoteReader(): ChangeSetReader {
  return (root, capabilities, fullFiles, _signal, source) => readRemoteChangeSet(capabilities, fullFiles, source, root);
}

export class DiffSession {
  private tabs = new Map<string, DiffTab>();
  // The layout as last read from or written to the settings entry, so a session that never changes
  // it does not rewrite the config, and a write the file refused is retried by the next change.
  private split = false;
  private savedSplit = false;

  constructor(private capabilities: SessionCapabilities) {
    const saved = capabilities.readSettings().split;
    if (typeof saved === 'boolean') {
      this.split = saved;
      this.savedSplit = saved;
    }
  }

  // The project-root diff: one tab, re-scoped in place, titled `diff`.
  open(root: string, origin: DiffOrigin, capabilities: TabPluginServerCapabilities): void {
    if (root === '') return;
    const tab = this.tabFor(ROOT_KEY, root, origin, { title: ROOT_TITLE, read: localReader() });
    tab.open(root, origin, capabilities);
  }

  // A workspace diff on this machine: one tab per clone, opened with `openOrFocusTab`.
  openWorkspace(origin: WorkspaceOrigin, capabilities: TabPluginServerCapabilities): void {
    if (origin.workspace.dir === '') return;
    const key = workspaceKey(origin.workspace.dir);
    const tab = this.tabFor(key, origin.workspace.dir, origin, {
      title: `${TAB_TITLE_PREFIX}${origin.tab}`, read: localReader(), workspace: true,
    });
    tab.open(origin.workspace.dir, origin, capabilities);
  }

  // A workspace diff on another host. The tab joins that tab's channel, which is what holds the
  // session and its workspace open for as long as the diff tab is, and reads through it. `launchTab`
  // never focuses an existing tab, so a workspace whose diff tab is already open is focused here
  // instead of joined a second time. The ready callback refreshes through the capabilities it is
  // handed, which answer as the new tab and so read through its own channel.
  openRemoteWorkspace(origin: WorkspaceOrigin, sourceLabel: string, capabilities: TabPluginServerCapabilities): void {
    if (origin.workspace.dir === '') return;
    const key = workspaceKey(origin.workspace.dir);
    const existing = this.tabs.get(key);
    if (existing) {
      capabilities.openOrFocusTab(key, () => ({ title: existing.title, payload: existing.opening() }));
      return;
    }
    const remote = { title: `${TAB_TITLE_PREFIX}${origin.tab}`, read: remoteReader(), workspace: true };
    capabilities.launchTab(
      key,
      { remote: { join: true, label: sourceLabel } },
      (resources, start) => {
        // The origin's directory wins over the join's: for a delegated child it is the child's
        // run clone, while the join reports the entry workspace the channel itself serves.
        const tab = this.tabFor(key, origin.workspace.dir, origin, {
          ...remote, ...(start.host !== undefined && { host: start.host }),
        });
        return { title: tab.title, payload: tab.opening() };
      },
      (_ready, readyCapabilities) => { void this.tabs.get(key)?.refresh(readyCapabilities); },
    );
  }

  async refresh(key: string, capabilities: TabPluginServerCapabilities): Promise<void> {
    await this.tabs.get(key)?.refresh(capabilities);
  }

  setSource(key: string, source: DiffSource, capabilities: TabPluginServerCapabilities): void {
    this.tabs.get(key)?.setSource(source, capabilities);
  }

  setFullFile(key: string, relPath: string, fullFile: boolean, capabilities: TabPluginServerCapabilities): void {
    this.tabs.get(key)?.setFullFile(relPath, fullFile, capabilities);
  }

  openFile(key: string, relPath: string, line: number, capabilities: TabPluginServerCapabilities): void {
    this.tabs.get(key)?.openFile(relPath, line, capabilities);
  }

  openMedia(key: string, relPath: string, capabilities: TabPluginServerCapabilities): void {
    this.tabs.get(key)?.openMedia(relPath, capabilities);
  }

  // The layout the user chose, remembered in this plugin's settings entry so every diff tab after
  // this one opens with it. A choice already saved writes nothing: the layout is a standing
  // preference rather than something a repaint rewrites, and a write the file refused is retried by
  // the next change.
  saveLayout(split: boolean): void {
    this.split = split;
    if (split !== this.savedSplit && this.capabilities.saveSettings({ split })) this.savedSplit = split;
    for (const tab of this.tabs.values()) tab.layout(split);
  }

  dispose(): void {
    for (const tab of this.tabs.values()) tab.dispose();
    this.tabs.clear();
  }

  // A diff tab closed: drop its state now, cancelling its in-flight read, so reopening the same
  // key starts fresh and a closed remote diff rejoins instead of refocusing. The host tells the
  // plugin through `tabClosed`; without it a closed tab would be reused as if still open.
  tabClosed(instanceKey: string): void {
    const tab = this.tabs.get(instanceKey);
    if (!tab) return;
    tab.dispose();
    this.tabs.delete(instanceKey);
  }

  private tabFor(
    key: string, root: string, origin: DiffOrigin,
    start: { title: string; read: ChangeSetReader; host?: string; workspace?: boolean },
  ): DiffTab {
    const existing = this.tabs.get(key);
    if (existing) return existing;
    const created = new DiffTab(key, start.title, root, origin, start.read, this.capabilities, {
      split: this.split, ...(start.host !== undefined && { host: start.host }), ...(start.workspace === true && { workspace: true }),
    });
    this.tabs.set(key, created);
    return created;
  }
}
