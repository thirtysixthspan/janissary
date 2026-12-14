import type { BusyOwner, Tab } from './types.js';
import type { ConnectionView, ScheduleView, TabView } from '../protocol.js';
import type { TabPluginTerminal, TabPluginTerminalOptions } from '../plugins/api.js';
import type { Managers } from '../managers.js';
import { abbreviateDisplayPath } from '../paths.js';
import { getConfig } from '../config.js';
import { messageBus } from '../bus.js';
import { TabTranscriptState } from './transcript/state.js';
import { FileRegistry } from './file-registry.js';
import { spawnPluginTerminal } from './plugin-terminals.js';
import { spawnRemotePluginTerminal } from './remote-plugin-terminal.js';
import { ZshStartupDirectory } from '../shell/zsh-startup/directory.js';
import { disposeDwell } from './dwell.js';
import { clearEditorCommit } from './runtime.js';
import * as tabOperations from './operations.js';
import * as lookup from './lookup.js';
import * as runtimeOperations from './runtime-operations.js';
import * as selectionOperations from './selection-operations.js';
import * as viewOperations from './view-operations.js';
import { retargetEditorTab as retargetEditorTabOp } from './retarget-editor.js';
import { inheritGroupNames } from './groups.js';
import { userCloseTab } from './user-close.js';
import { arrangeTab, type TabArrangement } from './arrange.js';

export class TabManager extends TabTranscriptState {
  tabs: Tab[] = [];
  activeTab = 0;
  secondaryTabLabel?: string;
  private fileRegistry = new FileRegistry();
  // The startup files a `zshHooks` terminal's zsh reads, created with the first such terminal and
  // removed on dispose, which runs after `pty` has already ended the shells that read them.
  private readonly zshStartup = new ZshStartupDirectory();
  // Labels of tabs that were previously active, most-recent-last. Closing the active tab pops
  // this to restore focus to whatever was focused right before it, rather than just clamping to
  // the nearest surviving index.
  focusHistory: string[] = [];
  private readonly rootDir: string;
  get launchDir(): string { return this.rootDir; }
  static readonly OPEN_MAX_FILES = 10;

  dispose(): void {
    disposeDwell();
    for (const tab of this.tabs) clearEditorCommit(tab.runtime);
    this.zshStartup.dispose();
  }

  get openFiles(): Map<string, string> { return this.fileRegistry.map; }
  get managerServices(): Managers { return this.managers; }
  // Starts with no tabs: the first is the launch shell, which `openLaunchShell` opens once every
  // manager exists, since it comes from the shell plugin.
  constructor(managers: Managers, projectDir?: string) {
    super(managers);
    this.rootDir = projectDir ?? process.cwd();
  }

  cur(): Tab {
    return this.tabs[this.activeTab] ?? this.tabs[0];
  }
  allLabels(): string[] {
    return this.tabs.map((t) => t.label);
  }
  allLabelOrAliasNames(): string[] {
    return lookup.allLabelOrAliasNames(this.tabs);
  }

  isBusy(label: string): boolean {
    return runtimeOperations.isBusy(this.tabs, label);
  }
  cwdOf(label: string): string | undefined {
    return runtimeOperations.cwdOf(this.tabs, label);
  }

  // Where a relative path typed in this tab lands: its recorded cwd, or the project directory the
  // session was started on until its shell reports one. Never `process.cwd()`, which is the
  // directory `janus` was launched from rather than the project.
  workingDirOf(label: string): string {
    return this.cwdOf(label) ?? this.launchDir;
  }

  setCwd(label: string, dir: string): void {
    runtimeOperations.setCwd(this.tabs, label, dir);
  }
  addBusy(label: string, owner?: BusyOwner): void {
    runtimeOperations.addBusy(this.tabs, label, owner);
  }

  deleteBusy(label: string, owner?: BusyOwner): void {
    runtimeOperations.deleteBusy(this.tabs, label, owner);
  }

  clearBusy(label: string): void {
    runtimeOperations.clearBusy(this.tabs, label);
  }

  setPluginBusy(tab: Tab, busy: boolean): void { tabOperations.setPluginBusy(tab, busy); }
  setPageSnapshot(tab: Tab, text: string): void { tabOperations.setPageSnapshot(tab, text); }
  protected queueChanged(): void {
    messageBus.emit('state', { type: 'dirty' });
  }

  contextFor(label: string): string[] {
    return runtimeOperations.contextFor(this.tabs, label);
  }
  setContext(label: string, ctx: string[]): void {
    runtimeOperations.setContext(this.tabs, label, ctx);
  }

  appendContext(label: string, text: string): void {
    runtimeOperations.appendContext(this.tabs, label, text);
  }
  findIndex(label: string): number {
    return this.tabs.findIndex((t) => t.label === label);
  }

  // By-label lookups (see `./lookup.ts`). The guard-typed five return a narrowed tab, so a caller
  // gets a non-optional payload rather than a `Tab` plus its own optional-chained check; the
  // keyed four cover the navigation keys that are not labels.
  byLabel(label: string): Tab | undefined {
    return lookup.byLabel(this.tabs, label);
  }
  // The tab a user-typed name means — its label or its display alias, ignoring case. The rule every
  // command that addresses a tab by typed name resolves it with, so a plugin asking about a tab by
  // name gets the same answer a command does.
  byLabelOrAlias(name: string): Tab | undefined {
    return lookup.byLabelOrAlias(this.tabs, name);
  }
  harnessTab(label: string) {
    return lookup.harnessTab(this.tabs, label);
  }
  editorTab(label: string) {
    return lookup.editorTab(this.tabs, label);
  }
  filesTab(label: string) {
    return lookup.filesTab(this.tabs, label);
  }
  pluginTab(label: string) {
    return lookup.pluginTab(this.tabs, label);
  }
  monitorTab(label: string) {
    return lookup.monitorTab(this.tabs, label);
  }
  harnessTabByPtyId(ptyId: string) {
    return lookup.harnessTabByPtyId(this.tabs, ptyId);
  }
  editorTabByUrl(url: string) {
    return lookup.editorTabByUrl(this.tabs, url);
  }
  pluginTabByInstanceKey(id: string, instanceKey: string) {
    return lookup.pluginTabByInstanceKey(this.tabs, id, instanceKey);
  }
  filesTabByRoot(root: string) {
    return lookup.filesTabByRoot(this.tabs, root);
  }

  // Selection and focus history (see `./selection-operations.ts`).
  markUnread(label: string): boolean { return selectionOperations.markUnread(this, label); }
  markUnreadQuestion(label: string): boolean { return selectionOperations.markUnreadQuestion(this, label); }
  clearUnread(label: string): void { selectionOperations.clearUnread(this, label); }

  recordLeavingActiveTab(newIndex: number): void { selectionOperations.recordLeavingActiveTab(this, newIndex); }

  popFocusHistory(eligible?: (tab: Tab) => boolean): number | undefined {
    return selectionOperations.popFocusHistory(this, eligible);
  }

  repairSelections(): void { selectionOperations.repairSelections(this); }

  mostRecentFileNavigatorLabel(): string | undefined { return selectionOperations.mostRecentFileNavigatorLabel(this); }

  applyOpenResult(result: { tabs: Tab[]; activeTab: number }): void {
    inheritGroupNames(result.tabs);
    selectionOperations.applyOpenResult(this, result);
  }

  setActiveTab(index: number): void { tabOperations.setActiveTab(this, index); }

  moveTab(dir: -1 | 1): void { tabOperations.moveTab(this, dir); }

  setDock(index: number, dock: 'left' | 'right' | null): void { tabOperations.setDock(this, index, dock); }

  arrangeTab(label: string, change: TabArrangement): boolean { return arrangeTab(this, label, change); }

  moveTabToOtherPane(index: number): void { tabOperations.moveTabToOtherPane(this, index); }

  reorderTab(dir: -1 | 1): void { tabOperations.reorderTab(this, dir); }

  reorderTabTo(from: number, to: number): void; reorderTabTo(parentIdentity: string, sourceIdentity: string, destinationIdentity: string): void; reorderTabTo(...args: [number, number] | [string, string, string]): void { const [first, second, third] = args; if (typeof first === 'string' && typeof second === 'string' && typeof third === 'string') tabOperations.reorderTabToSibling(this, first, second, third); else if (typeof first === 'number' && typeof second === 'number') tabOperations.reorderTabTo(this, first, second); }

  closeTab(index: number): Promise<void> | undefined { return tabOperations.closeTab(this, index); }

  userCloseTab(index: number): Promise<void> | undefined { return userCloseTab(this, index); }

  renameTab(index: number, title: string): string | undefined { return tabOperations.renameTab(this, index, title); }

  insertTabInGroup(tab: Tab): void {
    inheritGroupNames([...this.tabs, tab]);
    tabOperations.insertTab(this, tab);
  }

  retargetEditorTab(oldAbsPath: string, newAbsPath: string): void {
    retargetEditorTabOp(
      this.tabs, oldAbsPath, newAbsPath,
      (reference, filePath) => this.replaceFile(reference, filePath),
      (label, filePath) => this.managers.editorWatch.watch(label, filePath),
    );
  }

  shorten(p: string): string {
    return abbreviateDisplayPath(p, { root: this.rootDir });
  }

  registerFile(absPath: string): string {
    return this.fileRegistry.register(absPath);
  }

  // Starts a terminal on behalf of a plugin tab's payload factory. The label is deliberately not a
  // tab's: none exists yet, so the caller adopts the id onto the label `addPluginTab` mints. A
  // workspace in the options is confined exactly as that tab's own shell is, and the plugin never
  // learns how. The body lives in `plugin-terminals.ts`, which also holds the bound on `cwd`.
  spawnTerminal(options: TabPluginTerminalOptions): TabPluginTerminal {
    return spawnPluginTerminal(this.managers.pty, this.launchDir, options, this.zshStartup);
  }

  remoteWorkspaceOf(label: string): { dir: string; offline: boolean } | undefined {
    const dir = this.managers.remote?.workspaceOf?.(label);
    if (dir === undefined) return undefined;
    const tab = this.byLabel(label);
    return { dir, offline: tab?.offline ?? false };
  }

  spawnRemoteTerminal(label: string, options: TabPluginTerminalOptions, recordedPtyId?: string): TabPluginTerminal {
    return spawnRemotePluginTerminal(this.managers.pty, label, this.managers.remote.get(label), options, recordedPtyId);
  }

  adoptTerminal(ptyId: string, label: string): void {
    this.managers.pty.adopt(ptyId, label);
  }

  // Start recording this terminal, now that it belongs to the named tab. Whether it is recorded at
  // all is the owning plugin's declared business, asked of its declaration rather than of its id —
  // the same question `buildTabViews` asks, through the same list — so a plugin that asked cannot be
  // left believing it is recorded when it is not, and one that did not cannot have its terminal
  // written to disk because of a name appearing here. Whether `logEnabled` lets it record is the
  // runtime manager's gate, which withholds the runtime; the tab itself was already marked as not
  // recording when `openPluginTab` minted it. The text transcript follows `logEnabled` too, so with
  // it off neither is written.
  recordTerminal(ptyId: string, label: string, pluginId: string): void {
    if (!this.recordsTerminals(pluginId)) return;
    this.managers.terminalRuntime.registerShellObservers(ptyId, label);
    if (getConfig().logEnabled) this.managers.shellTranscript.install(ptyId, label);
  }

  killTerminal(ptyId: string): void {
    this.managers.pty.kill(ptyId);
  }

  replaceFile(reference: string, absPath: string): string {
    return this.fileRegistry.replace(reference, absPath);
  }

  openFilePath(id: string): string | undefined {
    return this.fileRegistry.get(id);
  }

  view(connectionsFor: (label: string) => ConnectionView[], acpLabel: (label: string) => string | undefined, scheduleView: (label: string) => ScheduleView[]): TabView[] {
    return viewOperations.managerView({ tabs: this.tabs, managers: this.managers, shorten: (p: string) => this.shorten(p) }, connectionsFor, acpLabel, scheduleView);
  }

  tabView(label: string, connectionsFor: (label: string) => ConnectionView[], acpLabel: (label: string) => string | undefined, scheduleView: (label: string) => ScheduleView[]): TabView | undefined {
    return viewOperations.managerTabView({ tabs: this.tabs, managers: this.managers, shorten: (p: string) => this.shorten(p) }, label, connectionsFor, acpLabel, scheduleView);
  }
}
