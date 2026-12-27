import type { Managers } from '../managers.js';
import type { TabGroup } from '../tab/groups.js';

export function openAgentMonitorTab(
  runId: string,
  taskName: string,
  label: string,
  group: TabGroup | undefined,
  managers: Managers,
): void {
  const monitorPlugin = managers.plugins.declarations.find((declaration) => declaration.agentMonitor === true);
  if (!monitorPlugin) throw new Error('Agent: no monitoring plugin is available.');
  managers.tab.openPluginTab({
    pluginId: monitorPlugin.id,
    labelPrefix: monitorPlugin.tabLabelPrefix,
    instanceKey: runId,
    schemaVersion: monitorPlugin.payloadSchemaVersion,
    sourceLabel: label,
    factory: () => ({
      title: `Agent: ${taskName}`,
      payload: { runId },
    }),
    ...(group && { preset: { group: group.name } }),
  });
  const monitor = managers.tab.pluginTabByInstanceKey(monitorPlugin.id, runId);
  if (!monitor) throw new Error('Agent: could not open monitoring tab.');
  monitor.plugin.agentRunId = runId;
  managers.agent.attachMonitor(runId, monitor.label);
}
