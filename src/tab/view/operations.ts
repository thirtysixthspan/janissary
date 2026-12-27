import type { Managers } from '../../managers.js';
import type { Tab } from '../types.js';
import type { ConnectionView, ScheduleView, TabView } from '../../protocol.js';
import { queueEntryLine } from '../../command-queue/entry.js';
import { buildTabView } from './index.js';

type Viewport = {
  tabs: Tab[];
  managers: Managers;
  shorten(path: string): string;
};

type ManagedTabViewContext = {
  managers: Managers;
  connectionsFor: (label: string) => ConnectionView[];
  acpLabel: (label: string) => string | undefined;
  scheduleView: (label: string) => ScheduleView[];
  shorten: (path: string) => string;
};

export function buildTabViews(tabs: Tab[], context: ManagedTabViewContext): TabView[] {
  return tabs.map((tab) => buildManagedTabView(tab, context));
}

// One tab's wire view with everything the managers contribute, shared by the full snapshot and the
// single-tab update so the two can never disagree about what a tab looks like.
export function buildManagedTabView(
  tab: Tab,
  { managers, connectionsFor, acpLabel, scheduleView, shorten }: ManagedTabViewContext,
): TabView {
  const view = buildTabView(tab, {
    busy: tab.runtime?.busy ?? false,
    cwd: managers.tab.workingDirOf(tab.label),
    acp: acpLabel(tab.label),
    connections: connectionsFor(tab.label),
    schedule: scheduleView(tab.label),
    commandQueue: tab.runtime?.queue.map((entry) => queueEntryLine(entry)) ?? [],
    shorten,
    pendingQuestion: managers.questions.pendingFor(tab.label),
    workspaceOf: (label) => managers.remote.workspaceOf(label),
    projectedWorkspaceOf: (label) => managers.remote.projectedChildOf(label)?.directory,
    reconnectingOf: (label) => managers.remote.reconnectingOf(label),
    remoteConnectedOf: (label) => managers.remote.connectedOf(label),
    workspaceProvisioning: (dir) => managers.workspace.provisioning(dir),
    memoryOpenable: tab.memoryStoreId === undefined ? undefined : true,
    declarationOf: (pluginId) => managers.plugins.declarations.find((declaration) => declaration.id === pluginId),
  });
  const run = tab.plugin?.agentRunId ? managers.agent.runs.get(tab.plugin.agentRunId) : undefined;
  return { ...view, ...(run && { agentRun: run.view() }) };
}

// The manager-facing piece of the view lifecycle: the broadcast view built from the port.
export function managerView(
  port: Viewport,
  connectionsFor: (label: string) => ConnectionView[],
  acpLabel: (label: string) => string | undefined,
  scheduleView: (label: string) => ScheduleView[],
): TabView[] {
  return buildTabViews(port.tabs, {
    managers: port.managers,
    connectionsFor,
    acpLabel,
    scheduleView,
    shorten: (path) => port.shorten(path),
  });
}

// One tab's view, or undefined when the label no longer names a tab.
export function managerTabView(
  port: Viewport,
  label: string,
  connectionsFor: (label: string) => ConnectionView[],
  acpLabel: (label: string) => string | undefined,
  scheduleView: (label: string) => ScheduleView[],
): TabView | undefined {
  const tab = port.tabs.find((t) => t.label === label);
  if (!tab) return undefined;
  return buildManagedTabView(tab, {
    managers: port.managers,
    connectionsFor,
    acpLabel,
    scheduleView,
    shorten: (path) => port.shorten(path),
  });
}
