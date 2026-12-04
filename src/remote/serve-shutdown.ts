import type { WorkspaceManager } from '../workspace/manager.js';
import { releaseAllSqlStores } from './serve-sql.js';

export type ShutdownTargets = {
  cancelOffer: () => void;
  disposePeer: () => void;
  destroyRelay: () => void;
  disposeTranscripts: () => void;
  disposeFiles: () => void;
  killProcesses: () => void;
  stopRunClones: () => void | Promise<void>;
  disposeAcp: () => boolean | Promise<boolean>;
};

export function tearDownTargets(
  targets: ShutdownTargets,
  code: number,
  workspaces: WorkspaceManager | undefined,
  exit: (code: number) => void,
): Promise<void> {
  targets.cancelOffer();
  targets.disposePeer();
  targets.destroyRelay();
  targets.disposeTranscripts();
  targets.disposeFiles();
  targets.killProcesses();
  const finish = (released: boolean) => finishShutdown(code, released, workspaces, exit);
  // Before the clone goes, so it is never removed out from under a live agent. Drain pending run
  // clones through the same owner, then await both before the guarded removeAll.
  const drained = targets.stopRunClones();
  const disposed = targets.disposeAcp();
  if (typeof disposed === 'boolean' && drained === undefined) {
    finish(disposed);
    return Promise.resolve();
  }
  return (async () => {
    const released = await disposed;
    await drained;
    finish(released);
  })();
}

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
