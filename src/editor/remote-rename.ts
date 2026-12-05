import path from 'node:path';
import type { Managers } from '../managers.js';
import { notify } from '../notifications/index.js';
import { errorText } from '../error-text.js';
import { remoteFileFor, retargetRemoteFileRecord } from '../file-navigator/remote/file-cache.js';

// A cached remote file renamed in its editor keeps writing back to the remote: the record follows
// the new name only once the source host confirms the rename. A refusal or failure leaves both the
// cache record and the remote file where they were, with the existing refusal notification.
export function retargetRemoteFile(managers: Managers, oldPath: string, newPath: string): void {
  const previous = remoteFileFor(oldPath);
  if (!previous) return;
  const name = path.basename(newPath);
  const report = (reason: string): void => {
    notify(managers, 'file-operation', previous.label, `Could not rename remote file ${previous.relPath} to ${name}: ${reason}`);
  };
  void (async () => {
    try {
      const result = await previous.filesystem.rename(previous.root, previous.relPath, name);
      if ('conflict' in result) {
        report('a file with that name already exists');
      } else if (result.ok) {
        retargetRemoteFileRecord(oldPath, newPath);
      } else {
        report(result.reason);
      }
    } catch (error) {
      report(errorText(error));
    }
  })();
}
