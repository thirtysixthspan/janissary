import path from 'node:path';
import type { Managers } from '../managers.js';
import { notify } from '../notifications/index.js';
import { errorText } from '../error-text.js';
import {
  rekeyRemoteFileRecord, remoteFileFor, updateRemoteFileRelPath,
} from '../file-navigator/remote/file-cache.js';

// A pending rename settles on the remote path the source host left in place: the new name when it
// confirms, the original name for every refusal. Saves wait on it so an in-flight rename cannot
// strand a write at a name the source host has not established.
const pendingRenames = new Map<string, Promise<string>>();

export function pendingRemoteRename(file: string): Promise<string> | undefined {
  return pendingRenames.get(path.resolve(file));
}

// A cached remote file renamed in its editor keeps writing back to the remote: its local cache key
// follows the new name immediately, while the remote path advances only once the source host
// confirms. A refusal or failure leaves the remote file unchanged, with the existing notification.
export function retargetRemoteFile(managers: Managers, oldPath: string, newPath: string): void {
  const previous = remoteFileFor(oldPath);
  if (!previous) return;
  const name = path.basename(newPath);
  const original = previous.relPath;
  rekeyRemoteFileRecord(oldPath, newPath);
  const earlier = pendingRenames.get(path.resolve(oldPath));
  pendingRenames.delete(path.resolve(oldPath));
  const report = (source: string, reason: string): void => {
    notify(managers, 'file-operation', previous.label, `Could not rename remote file ${source} to ${name}: ${reason}`);
  };
  const pending = (async (): Promise<string> => {
    const source = earlier ? await earlier : original;
    const renamed = path.posix.join(path.posix.dirname(source), name);
    let result;
    try {
      result = await previous.filesystem.rename(previous.root, source, name);
    } catch (error) {
      report(source, errorText(error));
      return source;
    }
    if ('conflict' in result) {
      report(source, 'a file with that name already exists');
      return source;
    }
    if (!result.ok) {
      report(source, result.reason);
      return source;
    }
    updateRemoteFileRelPath(newPath, renamed);
    return renamed;
  })();
  pendingRenames.set(path.resolve(newPath), pending);
  void pending.then(() => {
    if (pendingRenames.get(path.resolve(newPath)) === pending) pendingRenames.delete(path.resolve(newPath));
  });
}
