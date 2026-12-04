import type { WorkspaceManager } from '../workspace/manager.js';
import { releaseAllSqlStores } from './serve-sql.js';

export function finishShutdown(
  code: number,
  released: boolean,
  workspaces: WorkspaceManager | undefined,
  exit: (code: number) => void,
): void {
  releaseAllSqlStores();
  if (released) workspaces?.removeAll();
  exit(code);
}
