import { messageBus } from '../bus.js';
import type { Managers } from '../managers.js';
import type { Tab } from '../tab/types.js';
import { releasePluginRemoteResource } from '../plugins/remote-capabilities.js';
import type { RemoteEntry } from './attach.js';
import type { RemoteProcessState } from './protocol-frames.js';
import type { RemoteStoreReadyFrame } from './sql-frames.js';

// A readiness frame names the far process, not a tab label. The harness tab that drives that process
// is the one whose PTY id the far side spawned, so that is the tab whose icon changes — including on
// a joined label where the channel owner has a different name.
export function storeReady(managers: Managers, entry: RemoteEntry, frame: RemoteStoreReadyFrame): void {
  const label = [...entry.labels].find((candidate) => {
    const tab = managers.tab.byLabel(candidate);
    return tab?.memory === true && tab.harness?.ptyId === frame.id;
  });
  if (label === undefined) return;
  const tab = managers.tab.byLabel(label);
  if (!tab) return;
  tab.memoryStoreId = frame.store;
  tab.memoryReady = true;
  messageBus.emit('state', { type: 'dirty', tab: label });
}

// Attaching rebuilds tabs from the far side's live process list. Only that list knows whether a
// memory store still exists after a detach, so readiness is restored from its process record rather
// than from the flag the tab happened to carry when the transport went away.
export function restoreReadiness(
  managers: Managers, entry: RemoteEntry, processes: readonly RemoteProcessState[],
): void {
  for (const label of entry.labels) {
    const tab = managers.tab.byLabel(label);
    if (!tab?.memory || tab.remote === undefined) continue;
    const state = processes.find((process) => process.id === tab.harness?.ptyId);
    tab.memoryStoreId = state?.store;
    tab.memoryReady = state?.store !== undefined;
    messageBus.emit('state', { type: 'dirty', tab: label });
  }
}

// The SQL tab a harness opened owns no path of its own: it rides its source's channel and is keyed to
// that source's session and process. One routine closes it on detach, transport loss and process
// exit, and releases its hold when either it or its source closes, so no path can leave it behind.
export class RemoteMemoryTabs {
  private closing = new Set<string>();

  constructor(private managers: Managers) {}

  channelEnded(entry: RemoteEntry): void {
    const session = entry.channel.sessionId;
    if (session === undefined) return;
    this.closeOwned(session);
  }

  processExited(session: string, process: string): void {
    this.closeOwned(session, process);
  }

  tabReleased(label: string, entry: RemoteEntry): void {
    const tab = this.managers.tab.byLabel(label);
    if (tab?.memorySqlSource !== undefined) { this.releaseOwned(tab); return; }
    if (tab?.harness?.ptyId === undefined) return;
    const session = entry.channel.sessionId;
    if (session !== undefined) this.closeOwned(session, tab.harness.ptyId);
  }

  private closeOwned(session: string, process?: string): void {
    this.discardArtifacts(session, process);
    const labels = this.managers.tab.tabs
      .filter((tab) => {
        const source = tab.memorySqlSource;
        return source?.session === session && (process === undefined || source.process === process);
      })
      .map((tab) => tab.label);
    for (const label of labels) {
      if (this.closing.has(label)) continue;
      this.closing.add(label);
      try {
        const index = this.managers.tab.findIndex(label);
        if (index !== -1) this.managers.tab.closeTab(index);
      } finally {
        this.closing.delete(label);
      }
    }
  }

  private releaseOwned(tab: Tab): void {
    if (tab.memorySqlSource === undefined) return;
    this.discardArtifacts(tab.memorySqlSource.session, tab.memorySqlSource.process);
    delete tab.memorySqlSource;
    this.managers.remote.release(tab.label);
    this.managers.remote.clearRemoteTarget(tab);
    releasePluginRemoteResource(tab.label);
    messageBus.emit('state', { type: 'dirty', tab: tab.label });
  }

  private discardArtifacts(session: string, process?: string): void {
    this.managers.remote?.entryForSession?.(session)?.channel.requests.discardSqlArtifacts(process);
  }
}
