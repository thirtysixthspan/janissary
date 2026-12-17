import { createRequire } from 'node:module';
import { getSystemErrorName } from 'node:util';

type DirectoryConfinement = {
  probe(): number;
  open(root: number, relative: string): Promise<number>;
  rootFlags: number;
};

let confinement: DirectoryConfinement | null | undefined;

export function confinedOpenError(errno: number): NodeJS.ErrnoException {
  const code = getSystemErrorName(errno);
  return Object.assign(new Error(`Confined directory open failed: ${code}`), { code });
}

export function directoryConfinement(): DirectoryConfinement | null {
  if (confinement !== undefined) return confinement;
  if (process.platform !== 'darwin' && process.platform !== 'linux') return (confinement = null);

  let addon: DirectoryConfinement;
  try {
    const require = createRequire(import.meta.url);
    addon = require('../../native/directory-open/dist/directory-open.node') as DirectoryConfinement;
  } catch (error) {
    if (error instanceof Error && 'code' in error &&
        (error.code === 'MODULE_NOT_FOUND' || error.code === 'ERR_DLOPEN_FAILED')) return (confinement = null);
    throw error;
  }
  const support = addon.probe();
  if (support < 0) throw confinedOpenError(support);
  confinement = support === 1 ? addon : null;
  return confinement;
}
