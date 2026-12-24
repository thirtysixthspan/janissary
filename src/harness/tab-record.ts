import { makeHarnessTab } from '../tab/index.js';
import type { HarnessView } from '../tab/harness-view.js';
import type { Tab } from '../tab/types.js';
import { getConfig } from '../config.js';
import { HARNESS_COMMANDS } from './index.js';
import type { SpawnTabOptions } from './spawn-options.js';

// The tab record a harness launch opens with: its harness view (program, provisioning status, and
// whichever of model, effort, and role the launch named) and its launch flags, built before the
// spawn's credential minting so the minting still follows the tab's creation. `tabCount` is the
// tab manager's current count, from which the new tab's number is derived.
export function newHarnessTabRecord(options: SpawnTabOptions, tabCount: number): Tab {
  const { name, label, workspaceDir, offline, group, groupName, groupColor, dotColor, autoApprove, autoResume, model, effort, keepAlive, role, remote } = options;
  const provisioning = options.ready !== undefined || remote !== undefined;
  const harness: HarnessView = { name, program: HARNESS_COMMANDS[name], ptyId: '', status: provisioning ? 'provisioning' : 'running' };
  if (model !== undefined) harness.model = model;
  if (effort !== undefined) harness.effort = effort;
  if (role !== undefined) harness.role = role;
  if (keepAlive !== undefined) harness.keepAlive = { setting: { minutes: keepAlive.minutes, ...(keepAlive.limitMinutes !== undefined && { limitMinutes: keepAlive.limitMinutes }) }, state: 'waiting' };
  const tab = makeHarnessTab(label, dotColor, tabCount + 1, group, groupColor, harness, workspaceDir, groupName);
  if (!getConfig().logEnabled) tab.recordingOff = true;
  tab.workspaceCancel = options.workspaceCancel;
  tab.offline = offline;
  tab.autoApprove = autoApprove;
  tab.autoResume = autoResume;
  tab.browser = options.browser;
  if (options.parentIncarnation !== undefined) tab.parentIncarnation = options.parentIncarnation;
  return tab;
}
