import type { SpawnTabOptions } from '../../harness/spawn-options.js';
import type { Managers } from '../../managers.js';
import { distinctColor } from '../../tab/colors.js';
import { centerPane, isCenterActionTab } from '../../tab/placement.js';
import type { Tab } from '../../tab/types.js';
import type { RemoteEntry } from '../attach.js';
import type { ChildCreatedFrame } from '../frame/decode/child.js';

// The spawn options a projected delegated child tab is created from: its far-side launch facts
// (harness, model, effort, role, and the five launch flags) adopted over the caller's existing
// channel, so no workspace is provisioned again and the tab shows the flags the far launch carried.
export function projectedChildOptions(
  managers: Managers, entry: RemoteEntry, frame: ChildCreatedFrame, label: string, caller: Tab,
  directory?: string, parentIncarnation?: string,
): SpawnTabOptions {
  return {
    name: frame.harness, label,
    cwd: directory ?? managers.tab.cwdOf(caller.label) ?? managers.tab.launchDir,
    workspaceDir: undefined, offline: false,
    group: caller.group, groupColor: caller.groupColor,
    dotColor: distinctColor(managers.tab.tabs.map((tab) => tab.dotColor)),
    autoApprove: frame.autoApprove ?? false, autoResume: frame.autoResume ?? false, browser: frame.browser ?? false,
    ...(frame.mcp !== undefined && { mcp: frame.mcp }),
    ...(frame.memory !== undefined && { memory: frame.memory }),
    ...(frame.model !== undefined && { model: frame.model }),
    ...(frame.effort !== undefined && { effort: frame.effort }),
    ...(frame.keepAlive !== undefined && { keepAlive: frame.keepAlive }),
    ...(frame.role !== undefined && { role: frame.role }),
    remote: entry.address,
    ...(parentIncarnation !== undefined && { parentIncarnation }),
    ...(parentIncarnation !== undefined && isCenterActionTab(caller) && { pane: centerPane(caller) }),
    projection: { channel: entry.channel, processId: frame.id },
    background: { report: () => {} },
  };
}
