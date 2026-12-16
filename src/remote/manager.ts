import { messageBus } from '../bus.js';
import type { Managers } from '../managers.js';
import type { RemoteTarget, Tab } from '../tab/types.js';
import type { RemoteAddress } from './address.js';
import type { RemoteChannel } from './channel/index.js';
import type { RemoteChildFrame } from './frame/decode-child.js';
import type { RemoteProcessState, ServerFrame } from './protocol-frames.js';
import type { RootRefusal } from './root-refusal.js';
import type { RemoteTranscriptSource } from './transcript-source.js';
import { pushEntryTranscript, resolveEntryTranscript } from './entry-transcripts.js';
import { detachRemoteEntry, dropTerminatedSessionRecord, dropRemoteLabels, emitSessionsChanged, isUsableEntry, markEntryEnded, terminateRemoteEntry, resumeRemote, type RemoteEntry as Entry } from './attach.js';
import type { RemoteResume } from './resume.js';
import { remoteChannelClosed } from './manager-closed.js';
import { createRemoteEntry } from './entry-factory.js';
import { RemoteMemoryTabs } from './memory-tabs.js';
import { RemoteChildTabs, type ProjectedChild } from './child-tabs.js';

// What the tab that owns a channel needs to hear back: its workspace clone is ready (or failed),
// and its channel has gone away.
export type RemoteLaunchHandlers = {
  // `notice` is the remote's own workspace-isolation notice, when it has one to give: isolation is
  // active where the remote is macOS and inactive otherwise, which is the remote's fact to report.
  // `cleaned` is the path of a leftover workspace the remote removed before cloning this one, and
  // `cloned` the project root it cloned first, after the user accepted its offer.
  onReady: (dir: string, notice?: string, cleaned?: string, cloned?: { url: string; path: string }, home?: string) => void;
  onFailed: (message: string) => void;
  onClosed: () => void;
  // The remote refused the launch's label (`name-in-use`). Optional because only a provisioning
  // launch can hear it: an attach or a terminate never provisions.
  onNameRefused?: (frame: Extract<ServerFrame, { type: 'name-in-use' }>) => void;
  // The remote could not settle a project root for the launch (`root-refused`). Optional for the
  // same reason.
  onRootRefused?: (refusal: RootRefusal) => void;
};


// One independently launched remote workspace owns one channel. Tabs joined through the metadata
// row and its file navigator are aliases onto that entry, so the channel survives until its last
// label releases it. Separate launches to the same host deliberately remain separate entries.
export class RemoteManager {
  private entries = new Map<string, Entry>();
  private runEntries = new Set<Entry>();
  private readonly memoryTabs: RemoteMemoryTabs;
  private readonly childTabs: RemoteChildTabs;
  private resume = messageBus.on('system', 'resumed', () => {
    const entries = new Set(this.entries.values());
    for (const entry of entries) resumeRemote(entry);
  });

  constructor(private managers: Managers) {
    this.memoryTabs = new RemoteMemoryTabs(managers);
    this.childTabs = new RemoteChildTabs(managers);
  }

  // Create a channel for `label` and start provisioning its remote workspace as soon as the handshake
  // lands. The tab is expected to already exist as a placeholder attached to the returned channel's
  // PTY, so ssh's prompts are answerable in it.
  //
  // With `resume`, the very same routine is an attach: the channel is created with its session id
  // already set, so the handshake takes the branch that sends `attach` rather than `provision` and
  // `attach-result` is handled by the code that already handles it. One connection routine serves
  // launches and attaches alike.
  create(
    label: string, address: RemoteAddress, cwd: string, handlers: RemoteLaunchHandlers,
    resume?: RemoteResume, options?: { nonInteractive?: boolean; depth?: number },
  ): RemoteChannel {
    const entry = createRemoteEntry({
      managers: this.managers, label, address, cwd, handlers, resume, nonInteractive: options?.nonInteractive,
      depth: options?.depth,
      channelClosed: (closed) => this.channelClosed(closed),
      sessionsChanged: () => this.sessionsChanged(),
    });
    this.entries.set(label, entry);
    this.sessionsChanged();
    return entry.channel;
  }

  // Register a second tab or navigator against the source tab's existing workspace and channel.
  attach(label: string, sourceLabel: string, handlers?: RemoteLaunchHandlers): boolean {
    if (this.entries.has(label)) return false;
    const entry = this.entries.get(sourceLabel);
    if (!entry || entry.closed) return false;
    entry.labels.add(label);
    entry.handlers.set(label, handlers ?? this.joinedHandlers(label));
    this.entries.set(label, entry);
    this.sessionsChanged();
    return true;
  }

  get(label: string): RemoteChannel | undefined { return this.entries.get(label)?.channel; }

  // The remote target a joined plugin tab copies from its source, and its counterpart when the join
  // is released. The channel bookkeeping stays with the caller; these own the tab-field write and
  // the broadcast that keeps the metadata row in step with it.
  setRemoteTarget(tab: Tab, remote: RemoteTarget): void {
    tab.remote = remote;
    messageBus.emit('state', { type: 'dirty' });
  }

  clearRemoteTarget(tab: Tab): void {
    delete tab.remote;
    messageBus.emit('state', { type: 'dirty' });
  }

  // The tab's remote address, for the connections panel's `ssh:<destination>` row.
  addressOf(label: string): RemoteAddress | undefined { return this.entries.get(label)?.address; }

  // Whether this tab's channel has lost its transport and is retrying. Read when the tab view is
  // built rather than marked onto the tab, so the metadata row's attach control can never be
  // showing a recovery that has already finished.
  reconnectingOf(label: string): boolean { return this.entries.get(label)?.attach.active ?? false; }

  // A remote harness's memory flag is usable only while this side still holds a live channel to the
  // host that owns the store. A detached label has no entry; a lost transport leaves one whose attach
  // is recovering; a channel that has not handshaken cannot answer an open.
  connectedOf(label: string): boolean {
    const entry = this.entries.get(label);
    return entry !== undefined && !entry.closed && !entry.attach.active && entry.channel.attached;
  }

  // The tab's local transcript source: what the remote's own `createTranscriptSource` pushes into.
  transcriptSource(label: string, processId?: string): RemoteTranscriptSource | undefined {
    const entry = this.entries.get(label);
    if (entry === undefined) return undefined;
    return resolveEntryTranscript(entry, processId, this.projectedChildOf(label)?.processId);
  }

  pushTranscript(entry: Entry, frame: Extract<ServerFrame, { type: 'transcript' }>): void {
    pushEntryTranscript(entry, frame);
  }

  readyOf(label: string): Promise<string> | undefined { return this.entries.get(label)?.ready; }

  workspaceOf(label: string): string | undefined { return this.entries.get(label)?.workspaceDir; }

  homeOf(label: string): string | undefined { return this.entries.get(label)?.home; }

  workspaceLabelOf(label: string): string | undefined { return this.entries.get(label)?.workspaceLabel; }

  acquireAgentLease(label: string, runId: string): () => Promise<void> {
    const entry = this.entries.get(label);
    if (!entry || !isUsableEntry(entry)) throw new Error('Agent: remote workspace is not ready.');
    if (entry.runRefs.has(runId)) throw new Error(`Remote agent run already owns a lease: ${runId}`);
    entry.runRefs.add(runId);
    this.runEntries.add(entry);
    let released = false;
    return async () => {
      if (released) return;
      released = true;
      entry.runRefs.delete(runId);
      if (entry.runRefs.size === 0) this.runEntries.delete(entry);
      if (entry.labels.size === 0 && entry.runRefs.size === 0) this.finishUnreferencedEntry(entry);
    };
  }

  // The remote workspace keeps its original identity for cached files, while the tab that owns its
  // session can change when a temporary attach prompt is replaced by the restored shell.
  promoteLaunchLabel(sourceLabel: string, launchLabel: string): boolean {
    const entry = this.entries.get(sourceLabel);
    if (!entry?.labels.has(launchLabel)) return false;
    if (entry.launchLabel === launchLabel) return true;
    entry.launchLabel = launchLabel;
    this.sessionsChanged();
    return true;
  }

  // `connections close ssh:<id>` — the user ending the shared session on purpose. The far side is
  // genuinely finished (`terminateRemoteEntry` sends the shutdown frames), recovery stops, and every
  // tab and navigator holding the channel closes, which is the only reason a remote tab's `ssh:` row
  // is separately closable at all. Nothing reaches the notifications feed: `remote-session-terminated`
  // exists to report a session the user did not end, and this is the opposite case.
  close(label: string): boolean {
    const entry = this.entries.get(label);
    if (!entry) return false;
    this.memoryTabs.channelEnded(entry);
    const handlers = terminateRemoteEntry(this.managers, entry, false);
    dropRemoteLabels(this.entries, entry);
    for (const handler of handlers) handler.onClosed();
    this.sessionsChanged();
    return true;
  }

  // Park this label's session on its host and give up the local hold (see `detachRemoteEntry`). The
  // entry leaves the table before the caller closes the tabs, so the tab-close walk's own `release`
  // finds nothing and cannot send the shutdown frames a detach exists to withhold.
  detach(label: string): boolean {
    const entry = this.entries.get(label);
    if (!entry || !detachRemoteEntry(entry)) return false;
    this.memoryTabs.channelEnded(entry);
    dropRemoteLabels(this.entries, entry);
    this.sessionsChanged();
    return true;
  }

  // Every live channel, once each — the table is keyed by label and a shared channel appears under
  // every one of them. What the sessions list is composed from (see `src/sessions/snapshot.ts`).
  liveEntries(): Entry[] { return [...new Set(this.entries.values())]; }

  // The entry a tab or navigator holds. A label is added to and removed from this table and the
  // entry's own `labels` together, so this is the same answer a scan of `liveEntries()` would give.
  entryOf(label: string): Entry | undefined { return this.entries.get(label); }

  // The live entry whose channel carries this session id, if this janissary still holds it.
  entryForSession(session: string): Entry | undefined {
    return this.liveEntries().find((entry) => entry.channel.sessionId === session);
  }

  // Drop one tab/navigator's reference, closing the transport only when it was the final user.
  release(label: string): boolean {
    const entry = this.entries.get(label);
    if (!entry) return false;
    this.memoryTabs.tabReleased(label, entry);
    this.childTabs.tabReleased(label, entry);
    this.entries.delete(label);
    entry.labels.delete(label);
    entry.handlers.delete(label);
    const survivor = entry.labels.values().next().value;
    if (survivor) this.managers.pty.reassignTransports(label, survivor);
    else if (entry.runRefs.size === 0) this.finishUnreferencedEntry(entry);
    this.sessionsChanged();
    return true;
  }

  closeAll(): void {
    const entries = new Set([...this.entries.values(), ...this.runEntries]);
    for (const entry of entries) { markEntryEnded(entry); entry.channel.finish(); entry.channel.closeAfterShutdown(); }
    this.entries.clear();
    this.runEntries.clear();
  }

  closeTab(label: string): void { this.release(label); }

  dispose(): void { this.resume.unsubscribe(); this.closeAll(); }

  private joinedHandlers(label: string): RemoteLaunchHandlers {
    return {
      onReady: () => {},
      onFailed: () => {},
      onNameRefused: () => {},
      onClosed: () => {
        const index = this.managers.tab.findIndex(label);
        if (index !== -1) this.managers.tab.closeTab(index);
      },
    };
  }

  processExited(session: string, process: string): void { this.memoryTabs.processExited(session, process); }

  // The caller-side projection of a delegated child: one tab per run, keyed by the stable run id
  // and addressed by the child's far-side process id.
  childFrame(entry: Entry, frame: RemoteChildFrame): void { this.childTabs.frame(entry, frame); }

  reconcileChildren(entry: Entry, processes: readonly RemoteProcessState[]): void {
    this.childTabs.reconcile(entry, processes);
  }

  // The projected child one near-side tab label stands for, with the run clone the Attach
  // inventory has named for it. Undefined for an ordinary remote or joined tab.
  projectedChildOf(label: string): ProjectedChild | undefined {
    const entry = this.entries.get(label);
    return entry === undefined ? undefined : this.childTabs.childOf(entry, label);
  }

  private channelClosed(entry: Entry, ending = false): void {
    this.memoryTabs.channelEnded(entry);
    remoteChannelClosed(this.managers, this.entries, entry, ending);
    messageBus.emit('state', { type: 'dirty' });
    this.sessionsChanged();
  }

  // The last label and the last agent lease are both gone. Shared by `release` and a lease's own
  // release, so the ending sequence is written once.
  private finishUnreferencedEntry(entry: Entry): void {
    if (entry.closed) return;
    // Captured before `finish()`, which forgets the channel's session id as part of closing.
    const session = entry.channel.sessionId;
    entry.channel.finish();
    this.channelClosed(entry, true);
    entry.channel.closeAfterShutdown();
    dropTerminatedSessionRecord(this.managers, session);
  }

  // The live set moved: a channel opened, joined, spawned, released, parked, or lost its transport.
  // Emitted from the lifecycle rather than from a read, so `SessionsManager` records a session the
  // moment it becomes recordable instead of the next time someone composes the list, and an open
  // list notices the change instead of waiting for Refresh.
  private sessionsChanged(): void { emitSessionsChanged(); }
}
