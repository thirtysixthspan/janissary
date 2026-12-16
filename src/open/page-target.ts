import { statSync } from 'node:fs';
import path from 'node:path';
import { carriesUrlScheme } from '../commands/open.js';

function isRegularFile(file: string): boolean {
  try {
    return statSync(file).isFile();
  } catch {
    return false;
  }
}

export function resolvePageTarget(target: string, cwd: string): { target: string } | { error: string } {
  if (carriesUrlScheme(target)) return { target };
  const file = path.isAbsolute(target) ? target : path.resolve(cwd, target);
  if (isRegularFile(file)) return { target: file };
  if (path.isAbsolute(target)) return { error: `open: ${target}: no such file` };
  return { target };
}
