import type { RemoteEntry } from './attach.js';
import type { RemoteProcessState } from './protocol-frames.js';

// How long a peer that has already accepted the attach has to answer what is running in its
// workspace. The ssh connection is up and the handshake is done by this point, so what is being
// waited on is one frame from a local process on the far host. Deliberately looser than the
// reconnect backoff's 15-second connect deadline: a peer under load answering slowly is not a dead
// one, and calling it dead would park a session that was about to come back.
export const SESSION_STATE_TIMEOUT_MS = 30_000;

/**
 * Ask the peer what is still running in its workspace. The local side knows what it once started;
 * only the far side knows what survived, and an attach has to open one tab per surviving process
 * rather than a single representative one.
 *
 * Resolves `undefined` when no answer comes — the deadline passes, or the entry stops being able to
 * answer. That is deliberately distinguishable from an empty list: an empty list is the peer saying
 * its workspace is empty, which ends the session, while no answer establishes nothing and leaves the
 * row parked with its attach button. A peer can accept an attach and then never answer this —
 * most concretely when a remote `janus` was upgraded while the session sat detached, since the
 * handshake is answered by the relaying process rather than by the parked peer behind it.
 */
export function askSessionState(entry: RemoteEntry): Promise<RemoteProcessState[] | undefined> {
  return new Promise((resolve) => {
    const deadline = setTimeout(() => { entry.sessionState = undefined; resolve(undefined); },
      SESSION_STATE_TIMEOUT_MS);
    entry.sessionState = (processes) => { clearTimeout(deadline); resolve(processes); };
    entry.channel.send({ type: 'session-state' });
  });
}

export function answerSessionState(entry: RemoteEntry, processes: RemoteProcessState[]): void {
  const resolve = entry.sessionState;
  entry.sessionState = undefined;
  resolve?.(processes);
}

// The entry can no longer answer — it was terminated or detached — so a waiter is released now
// rather than left to wait out a deadline for something that can never arrive.
export function cancelSessionState(entry: RemoteEntry): void {
  const resolve = entry.sessionState;
  entry.sessionState = undefined;
  resolve?.(undefined);
}
