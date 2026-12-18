import type { Managers } from '../managers.js';
import { openRemoteTabPort } from '../file-read/remote-tab-port.js';
import type { DirectoryListing } from './fs.js';

export async function readRemoteDirectory(
  managers: Managers,
  label: string,
  dir: string,
): Promise<DirectoryListing | undefined> {
  const opened = openRemoteTabPort(managers, label, 'complete');
  if (!opened) return;
  try {
    const entries = await opened.port.readDirectory(opened.workspace, dir);
    const directories = new Set(entries.filter((entry) => entry.dir).map((entry) => entry.name));
    return { names: entries.map((entry) => entry.name), isDirectory: (name) => directories.has(name) };
  } catch {
    return;
  } finally {
    opened.port.dispose();
  }
}
