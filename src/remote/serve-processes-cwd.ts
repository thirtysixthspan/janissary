import path from 'node:path';
import { containedAbsolute } from '../path-containment.js';

export function processShellCwd(workspaceDir: string, requested: string | undefined): string {
  const cwd = path.resolve(workspaceDir, requested ?? '.');
  return containedAbsolute(workspaceDir, cwd) ? cwd : workspaceDir;
}
