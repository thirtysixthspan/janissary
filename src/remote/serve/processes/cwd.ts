import path from 'node:path';
import { containedAbsolute } from '../../../path-containment.js';

// Where a shell spawn starts and which clone confines it: a requested directory inside the entry
// workspace is the entry clone; one inside a sibling clone under the workspace base — a delegated
// child's run clone, which sits beside the entry clone — is that clone; anything else, including
// the base itself, is the entry workspace.
export function processShellPlace(
  workspaceDir: string, workspaceBase: string, requested: string | undefined,
): { cwd: string; workspaceDir: string } {
  const cwd = path.resolve(workspaceDir, requested ?? '.');
  if (containedAbsolute(workspaceDir, cwd)) return { cwd, workspaceDir };
  const base = path.resolve(workspaceBase);
  if (cwd !== base && containedAbsolute(base, cwd)) {
    const first = path.relative(base, cwd).split(path.sep)[0] ?? '';
    return { cwd, workspaceDir: path.join(base, first) };
  }
  return { cwd: workspaceDir, workspaceDir };
}
