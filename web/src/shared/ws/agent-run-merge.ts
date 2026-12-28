import { AGENT_MONITOR_PLUGIN_ID, isAgentMonitorPayload } from '@shared/plugins/agent-monitor/shared';
import type { ServerEvent, StateEvent } from '@shared/protocol';

type AgentRunUpdatedEvent = Extract<ServerEvent, { t: 'agent-run-updated' }>;

export function mergeAgentRunRevision(current: StateEvent, event: AgentRunUpdatedEvent): StateEvent | undefined {
  const index = current.tabs.findIndex((tab) =>
    tab.label === event.tab && tab.plugin?.id === AGENT_MONITOR_PLUGIN_ID
    && isAgentMonitorPayload(tab.plugin.payload)
    && tab.plugin.payload.runId === event.view.id
    && (tab.agentRun?.id !== event.view.id || tab.agentRun.revision < event.view.revision));
  if (index === -1) return undefined;

  const tabs = [...current.tabs];
  tabs[index] = { ...tabs[index], agentRun: event.view };
  return { ...current, tabs };
}
