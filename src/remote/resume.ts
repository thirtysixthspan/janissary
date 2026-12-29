import type { Managers } from '../managers.js';
import { settleEntryReady, terminateRemoteEntry, type RemoteEntry } from './attach.js';
import type { ServerFrame } from './protocol-frames.js';

// A launch that is really an attach. The workspace already exists on the far side, so this side
// brings the session id and the directory the record remembers rather than asking for a new clone,
// and the peer's answer is what decides whether there was anything to come back to.

export type RemoteResume = {
  session: string;
  // The stable workspace identity is separate from the temporary tab used to answer SSH prompts.
  workspaceLabel?: string;
  workspaceDir: string;
  home?: string;
  mcpPtyId?: string;
  // Told which way the peer answered. Accepted means "now ask what is still running there"; refused
  // establishes that the session is over and the record describes nothing.
  onResult: (accepted: boolean) => void;
  // The launch never got as far as an answer: an unreachable host, a failed authentication, a
  // `janus` missing from the remote PATH. It establishes nothing about the session, so the record
  // survives and the row keeps its attach button.
  onFailed?: (message: string) => void;
  // Set only by a sessions-tab terminate: its attach asks the far side to end the session, not to
  // bring it back, which is what lets the relay reach a peer parked under another protocol version.
  terminate?: true;
};

/**
 * Settle the placeholder tab of an accepted attach. An attach answers no `workspace-ready` — the
 * clone was made by the launch this is resuming — so the recorded directory is what resolves the
 * promise the tab is waiting on, through the very path a fresh provision resolves it. Without this
 * the tab would sit as a placeholder until its own deadline and then close, with a working session
 * behind it.
 */
function settleResume(entry: RemoteEntry, resume: RemoteResume, label: string): void {
  settleEntryReady(entry, { workspaceDir: resume.workspaceDir, home: resume.home });
  const onReady = entry.handlers.get(label)?.onReady;
  if (resume.home === undefined) onReady?.(resume.workspaceDir);
  else onReady?.(resume.workspaceDir, undefined, undefined, undefined, resume.home);
  resume.onResult(true);
}

// Cleared by the first answer, so a later transport loss runs the ordinary reconnect path rather
// than re-entering the resume one.
export type ResumeState = { resuming: boolean };

/**
 * The peer's answer to an attach, whichever kind of attach it was. A reconnect after a lost
 * transport and a resume from a record are the same exchange, which is the point: one connection
 * routine serves both, and this is the one place their answers diverge — a resume also has a
 * placeholder tab waiting and a caller waiting to be told.
 *
 * A refusal establishes termination: the peer is there and says that session is over, so the entry
 * is terminated rather than retried.
 */
export function handleAttachResult(
  managers: Managers,
  entry: RemoteEntry,
  frame: Extract<ServerFrame, { type: 'attach-result' }>,
  label: string,
  resume: RemoteResume | undefined,
  state: ResumeState,
  onTruncated: () => void,
): void {
  if (frame.accepted) {
    entry.attach.accepted();
    if (frame.truncated) onTruncated();
    if (state.resuming && resume) {
      state.resuming = false;
      settleResume(entry, resume, label);
      return;
    }
    // An automatic reconnect, not a resume: its tabs were already open when the transport went, so
    // the replay went straight to their listeners and there is no restore pass coming to close the
    // hold window — the channel is ordinary again the moment the attach is accepted.
    if (!entry.closed) entry.channel.discardUnclaimed();
    return;
  }
  if (state.resuming && resume) {
    // A pressed attach from a record: the sessions tab's reporter owns the narration (`<what> on
    // <host> ended.`), so the generic announcement stays quiet here.
    state.resuming = false;
    resume.onResult(false);
    terminateRemoteEntry(managers, entry, false);
    return;
  }
  // An automatic reconnect's refusal is a session that ended on its own — nobody narrated it, so
  // the generic announcement stands, exactly as it always read.
  terminateRemoteEntry(managers, entry);
}
