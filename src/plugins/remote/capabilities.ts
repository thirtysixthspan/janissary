import type { Managers } from '../../managers.js';
import { materializeRemoteFile } from '../../file-navigator/remote/file-cache.js';
import { remoteCacheOwner } from '../../remote/attach.js';
import type { TabPluginDeclaration, TabPluginServerCapabilities } from '../api/index.js';
import type { SearchRequest } from '../../protocol.js';
import type { PluginRemoteResources } from './resources.js';

export function remoteCapabilities(input: {
  managers: Managers;
  originLabel: string;
  answeringLabel?: string;
  declaration: TabPluginDeclaration;
  remoteResources: PluginRemoteResources;
  isEnabled: () => boolean;
}): Pick<TabPluginServerCapabilities,
  'readWorkspaceChangeSet' | 'materializeRemoteFile' | 'remoteWorkspaceFileList' | 'readRemoteWorkspaceFile'
  | 'remoteWorkspaceSearch'> {
  const { managers, originLabel, answeringLabel, declaration, remoteResources, isEnabled } = input;
  // The tab the call came from, which is the tab riding the channel: an intent on a diff tab names
  // that tab, and a command names the tab it was typed in.
  const label = answeringLabel ?? originLabel;
  const ride = (root?: string) => {
    if (!isEnabled()) return;
    const resource = remoteResources.get(managers, label, root);
    const entry = managers.remote?.entryOf(label);
    const owner = entry && remoteCacheOwner(entry);
    return resource && owner
      ? { resource, port: resource.port, root: root ?? owner.workspaceRoot, owner }
      : undefined;
  };
  // The plugin's own open tab, named by its instance key rather than by the call's tab: a scan
  // outlives the call that started it, and that call may have come from another tab entirely.
  const rideOwn = (instanceKey: string) => {
    if (!isEnabled()) return;
    const tab = managers.tab.pluginTabByInstanceKey(declaration.id, instanceKey);
    if (!tab) return;
    const resource = remoteResources.get(managers, tab.label);
    const root = managers.remote?.entryOf(tab.label)?.workspaceDir;
    return resource && root ? { resource, port: resource.port, root, label: tab.label } : undefined;
  };
  return {
    remoteWorkspaceFileList: async (instanceKey) => {
      const own = rideOwn(instanceKey);
      if (!own) return null;
      return { root: own.root, paths: await own.port.search(own.root) };
    },
    readRemoteWorkspaceFile: async (instanceKey, relPath, maxBytes) => {
      const own = rideOwn(instanceKey);
      if (!own) return null;
      try {
        const stats = await own.port.statRows(own.root, [relPath]);
        const stat = stats[relPath];
        if (!stat || stat.size > maxBytes) return null;
        const content = await own.port.readFile(own.root, relPath);
        if (!remoteResources.isLive(managers, own.label, own.resource)) return null;
        return new TextDecoder().decode(content);
      } catch {
        return null;
      }
    },
    remoteWorkspaceSearch: async (instanceKey, request: SearchRequest) => {
      const own = rideOwn(instanceKey);
      if (!own) return null;
      return own.port.searchText(own.root, request);
    },
    // A tab riding no channel is answered with nothing rather than an error: the question is about a
    // directory that is not on another machine, and the caller decides what that means.
    readWorkspaceChangeSet: (fullFiles, source = 'all', root?: string) => {
      const channel = ride(root);
      return channel ? channel.port.changeSet(channel.root, fullFiles, source) : null;
    },
    materializeRemoteFile: async (relPath, root?: string) => {
      const channel = ride(root);
      if (!channel) return null;
      // The local path a remote file has been materialized to, through the same cache a remote
      // navigator's row opens through. The record it leaves names this port, so a save from an editor
      // opened out of a diff tab writes back to the workspace for as long as that tab holds the
      // channel — the same record a navigator's own rows leave.
      try {
        const content = await channel.port.readFile(channel.root, relPath);
        if (!remoteResources.isLive(managers, label, channel.resource)) return null;
        return materializeRemoteFile(channel.owner, relPath, content,
          { filesystem: channel.port, root: channel.root, relPath, label },
        );
      } catch {
        return null;
      }
    },
  };
}
