import type { Managers } from '../managers.js';
import type { RemoteChannel } from '../remote/channel/index.js';
import { remoteCacheOwner } from '../remote/attach.js';
import type { RemoteFileCacheOwner } from '../file-navigator/remote/file-cache.js';
import { RemoteFileSystemPort } from '../file-navigator/remote/port.js';

export type RemoteFileToolPort = {
  channel: RemoteChannel;
  session: string;
  port: RemoteFileSystemPort;
  root: string;
  owner: RemoteFileCacheOwner;
};

// One port per live remote channel, kept after the read: the cache record a file-tool editor leaves
// points at this port, so later saves and renames ride the same session. A channel that ends still
// answers through it with the connection's own reason, the way a navigator port does.
const ports = new Map<string, RemoteFileToolPort>();

function forgetPort(label: string): RemoteFileToolPort | undefined {
  const existing = ports.get(label);
  if (existing) ports.delete(label);
  return existing;
}

export function releaseRemoteFileToolPort(label: string): void {
  forgetPort(label)?.port.dispose();
}

export function releaseRemoteFileToolPortOnClose(label: string): void {
  const existing = ports.get(label);
  if (!existing || existing.channel.attached) return;
  ports.delete(label);
  existing.channel.detachNavigator(existing.session);
  existing.port.dispose();
}

export function remoteFileToolPort(managers: Managers, label: string): RemoteFileToolPort | undefined {
  const tab = managers.tab.byLabel(label);
  const entry = managers.remote.entryOf(label);
  if (!tab?.remote || tab.workspaceDir || !entry || entry.closed) return undefined;
  const channel = managers.remote.get(label);
  const ready = managers.remote.readyOf(label);
  const child = managers.remote.projectedChildOf(label);
  // A projected child runs in its own run clone, never in the caller's workspace the entry serves.
  const root = child === undefined
    ? entry.workspaceDir ?? managers.remote.workspaceOf(label)
    : child.directory;
  const owner = remoteCacheOwner(entry);
  if (!channel || !ready || !root || !owner) return undefined;
  const existing = ports.get(label);
  if (existing?.channel === channel && existing.root === root) return existing;
  if (existing) releaseRemoteFileToolPort(label);
  const session = `mcp-${label}`;
  const port = new RemoteFileSystemPort(channel, session, ready);
  const created = { channel, session, port, root, owner };
  ports.set(label, created);
  return created;
}
