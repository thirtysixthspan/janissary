import { refusalValueFor } from '../../../../remote/filesystem/refusal.js';
import { decodeFilesystemResult, type RemoteFilesystemOperationResult } from '../../../../remote/filesystem/operations.js';
import { PendingRequests, type Settlement } from '../../../../remote/channel/pending-requests.js';
import { GIT_COMMAND_TIMEOUT_MS, GIT_READ_TIMEOUT_MS } from '../../../../git/timeouts.js';
import type {
  RemoteFilesystemArguments, RemoteFilesystemOperation, RemoteFilesystemOperationRequest,
  RemoteFilesystemOperationRequestFor,
} from '../../../../remote/protocol-frames.js';

// One remote session's outstanding filesystem requests, and how each one is settled when no answer
// is coming. Split out of `RemoteFileSystemPort` to keep it under the file-size limit — see
// `ai/guidelines/code-guidelines.md`.
//
// The settlement rule is the `FileSystemPort` contract's, not this module's: an operation whose
// result type can express failure is answered with the per-path report a local tree produces for the
// same action, so the navigator renders it rather than the client receiving a bare error carrying no
// result at all. An operation returning raw data with nowhere to put a reason has only rejection.
//
// The paths such a report echoes are the ones the request carried, in remote form — the same route a
// server-side containment refusal travels, so each port method's own result mapping translates them
// back unchanged.

export const CLOSED_REASON = 'The remote file navigator is closed.';
export const ENDED_REASON = 'The remote connection ended.';
export const TIMED_OUT_REASON = 'The remote machine did not answer in time.';

// How long a request may wait for its reply before it is settled as unanswered. A reply can be lost
// without the channel ever closing: the transport dies with the request in it and the session comes
// back, or the detached peer's bounded replay buffer evicts the reply before reattach. Nothing else
// would ever settle such a request — a pull would stay `pulling` and block every later pull and
// commit, a listing would never load. The deadline is not failed early on a reconnect, because the
// peer replays what it queued and a reply still in that queue arrives after reattach.
//
// Generous on purpose: a spurious timeout reports a failure for work that may still land, so the
// deadline only has to bound a lost reply, not a slow one. Operations that do real work on the far
// side — git, search, bulk moves and pastes, history replay, whole-file transfers, text edits, web
// searches and fetches and patches, and text-to-speech renders — get far longer.
export const REQUEST_DEADLINE_MS = GIT_READ_TIMEOUT_MS;
export const LONG_REQUEST_DEADLINE_MS = GIT_COMMAND_TIMEOUT_MS;

const LONG_RUNNING: ReadonlySet<RemoteFilesystemOperation> = new Set([
  'git-pull', 'git-commit', 'search', 'search-text', 'move-many', 'delete-many', 'paste', 'replay', 'read-file', 'write-file', 'edit-file', 'web-search', 'web-fetch', 'apply-patch', 'tts',
]);

export function requestDeadline(operation: RemoteFilesystemOperation): number {
  return LONG_RUNNING.has(operation) ? LONG_REQUEST_DEADLINE_MS : REQUEST_DEADLINE_MS;
}

// The operation and arguments travel with the settlement because that is what naming a failure shape
// requires; the request id alone cannot say which shape an unanswered request needs.
export class RemotePortRequests {
  private pending = new PendingRequests<unknown, RemoteFilesystemOperationRequest>();

  constructor(private deadline: (operation: RemoteFilesystemOperation) => number = requestDeadline) {}

  add<K extends RemoteFilesystemOperation>(request: string, operationRequest: RemoteFilesystemOperationRequestFor<K>): Promise<unknown> {
    return this.pending.open(request, operationRequest as RemoteFilesystemOperationRequest, {
      deadlineMs: this.deadline(operationRequest.operation),
      onTimeout: (id, meta) => { this.settleRefusal(id, meta, TIMED_OUT_REASON); },
    });
  }

  // A reply arrived. `undefined` error means success; anything else is a far-side failure, which for
  // a value-returning operation is still a value rather than a transport error. A reply to a request
  // already settled — expired, or failed by a close — finds nothing and is dropped.
  answer(request: string, result: unknown, error: string | undefined): void {
    if (error === undefined) { this.pending.settle(request, result); return; }
    const meta = this.pending.meta(request);
    if (meta) this.settleRefusal(request, meta, error);
  }

  // Settle everything still waiting. The primitive empties its map before any settlement runs, so a
  // second close or a `dispose` after one finds nothing left to settle twice.
  failAll(reason: string): void {
    this.pending.settleAll((_id, meta) => refusalSettlement(meta, reason));
  }

  private settleRefusal(id: string, meta: RemoteFilesystemOperationRequest, reason: string): void {
    const settlement = refusalSettlement(meta, reason);
    if ('reason' in settlement) this.pending.fail(id, settlement.reason);
    else this.pending.settle(id, settlement.value);
  }
}

// A request that was never sent, because the session was already gone. Same rule, expressed as a
// return value rather than a callback: a value-returning operation gets its report, and the rest
// throw, which is what their half of the contract says.
export function unavailableResult<K extends RemoteFilesystemOperation>(
  operation: K, args: RemoteFilesystemArguments<K>, reason: string,
): RemoteFilesystemOperationResult<K> {
  const refusal = refusalValueFor({ operation, args }, reason);
  if (!refusal.classified) throw new Error(reason);
  return decodeFilesystemResult(operation, refusal.value);
}

function refusalSettlement(meta: RemoteFilesystemOperationRequest, reason: string): Settlement<unknown> {
  const refusal = refusalValueFor(meta, reason);
  if (!refusal.classified) return { reason: new Error(reason) };
  try { return { value: decodeFilesystemResult(meta.operation, refusal.value) }; }
  catch (error) { return { reason: error instanceof Error ? error : new Error(String(error)) }; }
}
