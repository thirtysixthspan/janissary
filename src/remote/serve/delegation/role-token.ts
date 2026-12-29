import {
  createRoleAttemptReporter,
  type RoleAttemptReporter,
} from '../../../harness/delegation/run/advance.js';
import type { RunRecord } from '../../../harness/delegation/run/record.js';

// One attempt's transport identity on the far host. The generation guard names which far child an
// edge belongs to, so a stale child's later edges are dropped before reporting to the walker.
export type RemoteRoleAttemptToken = {
  generation: number;
  reporter: RoleAttemptReporter;
  spawned: boolean;
  finishedObserved: boolean;
  firstPromptShifted: boolean;
  ended: boolean;
  sequencing: boolean;
  finished: Promise<void>;
  resolveFinished: () => void;
};

export function createRemoteRoleAttemptToken(
  record: RunRecord,
  generation: number,
  onLimit: (token: RemoteRoleAttemptToken) => void,
): RemoteRoleAttemptToken {
  const finished = Promise.withResolvers<void>();
  const token: RemoteRoleAttemptToken = {
    generation,
    reporter: createRoleAttemptReporter(record),
    spawned: false,
    finishedObserved: false,
    firstPromptShifted: false,
    ended: false,
    sequencing: false,
    finished: finished.promise,
    resolveFinished: finished.resolve,
  };
  token.reporter.bindLimit(() => {
    onLimit(token);
  });
  return token;
}
