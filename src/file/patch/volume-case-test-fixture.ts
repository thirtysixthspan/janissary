import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

// Whether the volume holding the temporary directory treats names that differ only in case as the
// same file, for tests that need one that does. It asks the file system directly rather than through
// `volumeIgnoresCase`, which some of those tests check.
export function temporaryVolumeIgnoresCase(): boolean {
  const directory = mkdtempSync(path.join(tmpdir(), 'janus-volume-case-'));
  try {
    writeFileSync(path.join(directory, 'probe'), '');
    return existsSync(path.join(directory, 'PROBE'));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
