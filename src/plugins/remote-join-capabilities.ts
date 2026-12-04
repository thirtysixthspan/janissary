import type { Managers } from '../managers.js';
import type { TabPluginDeclaration, TabPluginServerCapabilities } from './api.js';
import { releasePluginRemoteResource } from './remote-capabilities.js';

export function remoteJoinCapabilities(input: {
  managers: Managers;
  declaration: TabPluginDeclaration;
  isEnabled: () => boolean;
}): Pick<TabPluginServerCapabilities, 'joinRemoteWorkspace' | 'releaseRemoteWorkspace'> {
  const { managers, declaration, isEnabled } = input;
  const ownTab = (instanceKey: string) =>
    isEnabled() ? managers.tab.pluginTabByInstanceKey(declaration.id, instanceKey) : undefined;
  return {
    joinRemoteWorkspace: (instanceKey, sourceLabel) => {
      const tab = ownTab(instanceKey);
      if (!tab) return false;
      const source = managers.tab.byLabel(sourceLabel);
      if (!source?.remote || !managers.remote.get(sourceLabel)) return false;
      if (managers.remote.reconnectingOf(sourceLabel)) return false;
      if (!managers.remote.attach(tab.label, sourceLabel)) return false;
      managers.remote.setRemoteTarget(tab, { address: source.remote.address, host: source.remote.host });
      const session = managers.remote.entryOf(sourceLabel)?.channel.sessionId;
      if (session !== undefined && source.harness?.ptyId !== undefined) {
        tab.memorySqlSource = { session, process: source.harness.ptyId, key: instanceKey };
      }
      return true;
    },
    releaseRemoteWorkspace: (instanceKey) => {
      const tab = ownTab(instanceKey);
      if (!tab || (!managers.remote.entryOf(tab.label) && !tab.remote)) return;
      managers.remote.release(tab.label);
      managers.remote.clearRemoteTarget(tab);
      delete tab.memorySqlSource;
      releasePluginRemoteResource(tab.label);
    },
  };
}
