import type { Managers } from '../managers.js';
import type { RemoteChannel } from '../remote/channel/index.js';
import { remoteCacheOwner } from '../remote/attach.js';
import type { RemoteFileCacheOwner } from '../file/navigator/remote/file-cache.js';
import { RemoteFileSystemPort } from '../file/navigator/remote/port/index.js';

export type RemoteFileToolPort = {
  channel: RemoteChannel;
  session: string;
  port: RemoteFileSystemPort;
  root: string;
  owner: RemoteFileCacheOwner;
};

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
  const session = `mcp-${label}`;
  const ports = entry.fileToolPorts ??= new Map<string, RemoteFileToolPort>();
  const existing = ports.get(session);
  if (existing?.channel === channel && existing.root === root) return existing;
  existing?.port.dispose();
  const port = new RemoteFileSystemPort(channel, session, ready);
  const created = { channel, session, port, root, owner };
  ports.set(session, created);
  return created;
}
