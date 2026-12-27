import type { Managers } from '../managers.js';
import { RemoteFileSystemPort } from '../file-navigator/remote/port/index.js';

export const REMOTE_UNAVAILABLE = 'Remote connection unavailable.';

let sessionNumber = 0;

export function openRemoteTabPort(
  managers: Managers,
  label: string,
  prefix: string,
): { port: RemoteFileSystemPort; workspace: string } | undefined {
  const channel = managers.remote?.get(label);
  const ready = managers.remote?.readyOf(label);
  const workspace = managers.remote?.workspaceOf(label);
  if (!channel || !ready || !workspace) return;
  sessionNumber += 1;
  return { port: new RemoteFileSystemPort(channel, `${prefix}-${String(sessionNumber)}`, ready), workspace };
}

export async function withRemoteTabPort(
  managers: Managers,
  label: string,
  prefix: string,
  run: (port: RemoteFileSystemPort, workspace: string) => Promise<string>,
): Promise<string> {
  const opened = openRemoteTabPort(managers, label, prefix);
  if (!opened) return REMOTE_UNAVAILABLE;
  try {
    return await run(opened.port, opened.workspace);
  } finally {
    opened.port.dispose();
  }
}
