import type { Managers } from '../../managers.js';
import type { RemoteChannel } from '../../remote/channel/index.js';
import { RemoteFileSystemPort } from '../../file-navigator/remote/port/index.js';
import { forgetRemoteFilesOf } from '../../file-navigator/remote/file-cache.js';

type PluginRemoteResource = {
  channel: RemoteChannel;
  port: RemoteFileSystemPort;
  // The far-side directory this port's session serves, when it is not the entry workspace: a
  // delegated child's run clone, read through its caller's channel.
  sessionRoot?: string;
};

export class PluginRemoteResources {
  private readonly resources = new Map<string, PluginRemoteResource>();

  get(managers: Managers, label: string, sessionRoot?: string): PluginRemoteResource | undefined {
    const tab = managers.tab.byLabel(label);
    const channel = managers.remote?.get(label);
    if (!tab || tab.runtime?.closing || !channel) return undefined;
    const existing = this.resources.get(label);
    if (existing?.channel === channel && (sessionRoot === undefined || existing.sessionRoot === sessionRoot)) return existing;
    this.release(label);
    const ready = managers.remote?.readyOf(label);
    const root = managers.remote?.workspaceOf(label);
    if (!ready || !root) return undefined;
    const created: PluginRemoteResource = {
      channel,
      port: new RemoteFileSystemPort(channel, label, ready, sessionRoot),
      ...(sessionRoot !== undefined && { sessionRoot }),
    };
    this.resources.set(label, created);
    return created;
  }

  isLive(managers: Managers, label: string, resource: PluginRemoteResource): boolean {
    const tab = managers.tab.byLabel(label);
    return this.resources.get(label) === resource && tab !== undefined && !tab.runtime?.closing
      && managers.remote?.get(label) === resource.channel;
  }

  release(label: string): void {
    const resource = this.resources.get(label);
    if (!resource) return;
    this.resources.delete(label);
    forgetRemoteFilesOf(resource.port);
    resource.port.dispose();
  }

  releaseAll(): void {
    for (const label of this.resources.keys()) this.release(label);
  }
}
