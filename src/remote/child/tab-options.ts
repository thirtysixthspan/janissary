import type { SpawnTabOptions } from '../../harness/spawn-options.js';
import type { Managers } from '../../managers.js';
import { distinctColor } from '../../tab/colors.js';
import { centerPane, isCenterActionTab } from '../../tab/placement.js';
import type { Tab } from '../../tab/types.js';
import type { RemoteEntry } from '../attach.js';
import type { ChildCreatedFrame } from '../frame/decode/child.js';
import { childOptionFields } from './descriptor.js';

// The spawn options a projected delegated child tab is created from: its far-side launch facts
// (harness, model, effort, role, and the five launch flags) adopted over the caller's existing
// channel, so no workspace is provisioned again and the tab shows the flags the far launch carried.
export function projectedChildOptions(
  managers: Managers, entry: RemoteEntry, frame: ChildCreatedFrame, label: string, caller: Tab,
  parentIncarnation?: string,
): SpawnTabOptions {
  const { directory, ...options } = childOptionFields(frame);
  return {
    name: frame.harness, label,
    cwd: directory ?? managers.tab.cwdOf(caller.label) ?? managers.tab.launchDir,
    workspaceDir: undefined, offline: false,
    group: caller.group, groupColor: caller.groupColor,
    dotColor: distinctColor(managers.tab.tabs.map((tab) => tab.dotColor)),
    ...options,
    autoApprove: options.autoApprove ?? false, autoResume: options.autoResume ?? false, browser: options.browser ?? false,
    remote: entry.address,
    ...(parentIncarnation !== undefined && { parentIncarnation }),
    ...(parentIncarnation !== undefined && isCenterActionTab(caller) && { pane: centerPane(caller) }),
    projection: { channel: entry.channel, processId: frame.id },
    background: { report: () => {} },
  };
}
