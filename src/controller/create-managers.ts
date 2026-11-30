import { HarnessManager } from '../harness/manager.js';
import { ShellTranscriptManager } from '../shell/transcript/manager.js';
import { SshManager } from '../ssh-manager.js';
import { RemoteManager } from '../remote/manager.js';
import { DatabaseManager } from '../database/manager.js';
import { AcpManager } from '../acp/manager.js';
import { AcpSessionRecords } from '../acp-records/manager.js';
import { ShellManager } from '../shell/manager.js';
import { WorkspaceManager } from '../workspace/manager.js';
import { workspaceReadyMessage } from '../workspace/ready-notice.js';
import { GitSync } from '../git/sync.js';
import { refreshLaunchDirBranch } from '../open/launch-dir-branch.js';
import { PseudoterminalManager } from '../pseudoterminal-manager.js';
import { ScheduleManager } from '../schedule/manager.js';
import { ProfileManager } from '../profile/manager.js';
import { ConnectionManager } from '../connection/manager.js';
import { OpenFileManager } from '../open/file-manager.js';
import { FileNavigatorManager } from '../file-navigator/manager.js';
import { EditorWatchManager } from '../editor/watch-manager.js';
import { BrowserManager } from '../browser/tab.js';
import { CommandManager } from '../command/manager.js';
import { MonitorManager } from '../monitor/manager.js';
import { TabManager } from '../tab/manager.js';
import type { Managers } from '../managers.js';
import { Questions } from '../questions.js';
import { McpManager } from '../mcp/manager.js';
import { messageBus } from '../bus.js';
import { notify } from '../notifications/index.js';
import { TabPluginHost } from '../plugins/host.js';
import { ConversationsManager } from '../conversations/manager.js';
import { ModelCatalogManager } from '../models/manager.js';
import { SessionsManager } from '../sessions/manager.js';
import { NotificationQueue } from '../notifications/queue.js';
import { AgentRunManager } from '../agent/manager.js';
import { SystemShellManager } from '../system-shell.js';
import { SystemScheduleManager } from '../schedule/system/manager.js';
import { TerminalRuntimeManager } from '../terminal-runtime/manager.js';
import { NativeCommandSettingsManager } from '../native-commands/manager.js';

// Populates every manager onto an already-allocated (empty) `Managers` object, in construction
// order (later managers may reference earlier ones via `this.managers` at call time, not
// construction time, so the object need not be fully populated yet). Split out of the Controller
// constructor purely to keep controller.ts under the file-size guideline; this has no state of its
// own, mirroring `controller/events.ts`.
//
// This order no longer decides teardown. `Controller.shutdown` used to reverse `Object.keys` over
// the populated object, which made the sequence below the dependency graph by accident — so
// reordering two lines here silently reordered dispose. Teardown is stated by
// `MANAGER_DISPOSE_ORDER` in `../managers.ts`; change that when a teardown dependency changes.
export function createManagers(managers: Managers, projectDir?: string): void {
  managers.nativeCommandSettings = new NativeCommandSettingsManager(projectDir);
  managers.nativeCommandSettings.subscribe(() => { messageBus.emit('state', { type: 'dirty' }); });
  managers.acpRecords = new AcpSessionRecords({ projectDir });
  managers.agent = new AgentRunManager(managers);
  // First: it takes no other manager, and `TabManager` below can already reach it when a feed is
  // opened.
  managers.notifications = new NotificationQueue();
  managers.database = new DatabaseManager();
  managers.tab = new TabManager(managers, projectDir);
  managers.questions = new Questions((label, pending, reason) => {
    messageBus.emit('state', { type: 'dirty' });
    if (reason === 'draft') return;
    const visible = pending !== undefined || managers.questions.pendingBatchFor(label) !== undefined;
    if (visible && managers.tab.cur().label !== label) {
      managers.tab.markUnreadQuestion(label);
      notify(managers, 'question', label, undefined, { openTab: label });
    }
  });
  managers.mcp = new McpManager(managers, projectDir);
  managers.conversations = new ConversationsManager(managers, { projectDir });
  managers.models = new ModelCatalogManager(managers, { projectDir });
  managers.sessions = new SessionsManager(managers);
  managers.plugins = new TabPluginHost(managers);
  managers.workspace = new WorkspaceManager(
    projectDir,
    (label, message) => { notify(managers, 'manual', label, message); },
    (label, dir, elapsedMs) => { notify(managers, 'workspace-ready', label, workspaceReadyMessage(dir, elapsedMs)); },
  );
  managers.gitSync = new GitSync(managers.workspace);
  void refreshLaunchDirBranch(managers.tab.launchDir);
  managers.browser = new BrowserManager(managers);
  managers.acp = new AcpManager(managers);
  managers.openFile = new OpenFileManager(managers);
  managers.fileNavigator = new FileNavigatorManager(managers);
  managers.editorWatch = new EditorWatchManager(managers);
  managers.pty = new PseudoterminalManager(managers);
  managers.systemShell = new SystemShellManager(managers);
  managers.schedule = new ScheduleManager(managers);
  managers.systemSchedule = new SystemScheduleManager(managers);
  managers.shell = new ShellManager(managers);
  managers.terminalRuntime = new TerminalRuntimeManager(managers);
  managers.harness = new HarnessManager(managers);
  managers.shellTranscript = new ShellTranscriptManager(managers);
  managers.ssh = new SshManager(managers);
  managers.remote = new RemoteManager(managers);
  managers.profile = new ProfileManager(managers);
  managers.connection = new ConnectionManager(managers);
  managers.command = new CommandManager(managers);
  managers.monitor = new MonitorManager(managers);
}
