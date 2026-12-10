import type { Managers } from '../managers.js';
import { openNotificationsTab } from '../notifications/tab.js';
import { isCenterActionTab } from '../tab/placement.js';
import { releasePluginReceipts } from '../command-queue/receipts.js';
import { errorFirstLine } from '../error-text.js';
import { reportPluginFailure, type PluginFailureOrigin } from './failure.js';
import { disposePluginRecord } from './host-dispose.js';
import type { PluginRecord } from './status.js';

// A disabled plugin owns no tabs. Closes every open tab belonging to one plugin and returns their
// labels so the host can keep answering for them: a client whose tab has just been closed still has
// requests in flight, and those deserve the recorded reason rather than "tab not found".
// Highest index first, so closing one tab never shifts the index of another still to be closed.
export function closePluginTabs(managers: Managers, pluginId: string): string[] {
  const ownedTabs = managers.tab.tabs.filter((tab) => tab.plugin?.id === pluginId);
  for (const tab of ownedTabs) {
    if (tab.runtime) releasePluginReceipts(tab.runtime, pluginId);
  }
  const needsRecoveryTab = ownedTabs.length > 0 && managers.tab.tabs.every(
    (tab) => !isCenterActionTab(tab) || tab.systemShell === true || tab.plugin?.id === pluginId,
  );
  const recoveryTab = needsRecoveryTab ? openNotificationsTab(managers) : undefined;
  const owned = managers.tab.tabs
    .map((tab, index) => ({ label: tab.label, index, id: tab.plugin?.id }))
    .filter((entry) => entry.id === pluginId);
  const highestIndexFirst = [...owned].toSorted((a, b) => b.index - a.index);
  for (const { index } of highestIndexFirst) managers.tab.closeTab(index);
  if (recoveryTab) managers.tab.setActiveTab(managers.tab.findIndex(recoveryTab.label));
  return owned.map((entry) => entry.label);
}

export function disablePluginRecord(
  managers: Managers, record: PluginRecord, error: unknown, origin: PluginFailureOrigin,
  disabledTabPlugins: Map<string, string>,
): string {
  const { id } = record.declaration;
  if (record.state === 'disabled') return reportPluginFailure(managers, id, record.reason, origin);
  record.state = 'disabled';
  record.reason = errorFirstLine(error);
  const message = reportPluginFailure(managers, id, error, origin);
  for (const label of closePluginTabs(managers, id)) disabledTabPlugins.set(label, id);
  disposePluginRecord(record);
  return message;
}
