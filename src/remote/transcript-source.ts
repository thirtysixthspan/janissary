import type { TranscriptSource } from '../harness/transcript/source.js';

// The local half of a remote tab's transcript. `harness transcript` is the one observer whose
// source is not the streamed terminal bytes but the harness binary's own session record — which
// lives in the remote's dot directory. The remote runs the ordinary `createTranscriptSource` and
// pushes each poll's blocks or terminal error. This adapter drains what has arrived.
export type RemoteTranscriptSource = TranscriptSource & {
  push: (blocks: string[], error?: string) => void;
};

export function createRemoteTranscriptSource(): RemoteTranscriptSource {
  let pending: string[] = [];
  let seen = false;
  let failure: string | undefined;
  return {
    push: (blocks, error) => {
      if (failure !== undefined) return;
      failure = error;
      if (blocks.length === 0) return;
      seen = true;
      pending = [...pending, ...blocks];
    },
    poll: () => {
      const drained = pending;
      pending = [];
      return failure === undefined ? drained : { error: failure, blocks: drained };
    },
    resolved: () => seen,
  };
}
