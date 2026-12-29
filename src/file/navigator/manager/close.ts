import { closeTabState } from './profile.js';
import type { Managers } from '../../../managers.js';
import type { Tab } from '../../../tab/types.js';

function closeNavigator(managers: Managers, tab: Tab): void {
  const remote = tab.runtime?.filesState?.remote;
  closeTabState(tab);
  if (remote) managers.remote.release(tab.label);
}

// A remote navigator is tied to the source tab that opened it. Close and release its state inline,
// then remove the visible tab on the next turn so source-tab cleanup is not re-entered.
export function closeFileNavigatorTabs(managers: Managers, label: string): void {
  const closing = managers.tab.byLabel(label);
  if (closing) closeNavigator(managers, closing);
  for (const tab of managers.tab.tabs) {
    if (tab.runtime?.filesState?.ownerLabel !== label) continue;
    closeNavigator(managers, tab);
    const navigatorLabel = tab.label;
    setTimeout(() => {
      const index = managers.tab.findIndex(navigatorLabel);
      if (index !== -1) managers.tab.closeTab(index);
    }, 0);
  }
}
