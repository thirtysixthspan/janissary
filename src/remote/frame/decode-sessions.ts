import type { RemoteProcessState } from '../protocol-frames.js';
import {
  malformed, nonEmptyString, optionalNonEmptyString, type DecodeResult,
} from './decode-shared.js';
import { isShellMarkerNonce } from '../../value-guards.js';
import { isKeepAliveSetting, type KeepAliveSetting } from '../../harness/keep-alive-setting.js';

// The `session-state-result` decoder, in its own module for the same reason the filesystem frames
// have one: `decode.ts` is the dispatcher, and a frame carrying a list of records is more
// validation than a dispatcher arm should hold.

function decodeKeepAliveSetting(value: unknown): KeepAliveSetting | undefined | false {
  if (value === undefined) return undefined;
  if (!isKeepAliveSetting(value)) return false;
  return {
    minutes: value.minutes,
    ...(value.limitMinutes !== undefined && { limitMinutes: value.limitMinutes }),
  };
}

function optionalBooleansValid(...values: unknown[]): boolean {
  return values.every((value) => value === undefined || typeof value === 'boolean');
}

function flagFields(record: Record<string, unknown>) {
  const { harness, autoApprove, autoResume, browser, mcp, mcpScope, memory, store } = record as Partial<Pick<RemoteProcessState, 'harness' | 'autoApprove' | 'autoResume' | 'browser' | 'mcp' | 'mcpScope' | 'memory' | 'store'>>;
  return {
    ...(harness !== undefined && { harness }),
    ...(autoApprove !== undefined && { autoApprove }),
    ...(autoResume !== undefined && { autoResume }),
    ...(browser !== undefined && { browser }),
    ...(mcp !== undefined && { mcp }),
    ...(mcpScope !== undefined && { mcpScope }),
    ...(memory !== undefined && { memory }),
    ...(store !== undefined && { store }),
  };
}

function decodeProcessState(value: unknown): RemoteProcessState | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return;
  const record = value as Record<string, unknown>;
  const { id, program, mode, harness, model, effort, autoApprove, autoResume, browser, mcp, mcpScope, memory, store, agentName, shell, offline, cwd, runId, title, caller, role } = record;
  const keepAlive = decodeKeepAliveSetting(record.keepAlive);
  const shellRecord = typeof shell === 'object' && shell !== null && !Array.isArray(shell)
    ? shell as Record<string, unknown> : undefined;
  const shellNonce = shellRecord?.nonce;
  if (!nonEmptyString(id) || !nonEmptyString(program) || !(mode === 'pty' || mode === 'pipe')
    || !optionalNonEmptyString(harness) || !optionalNonEmptyString(model) || !optionalNonEmptyString(effort)
    || !optionalBooleansValid(autoApprove, autoResume, browser, mcp, memory, offline)
    || keepAlive === false
    || !optionalNonEmptyString(mcpScope)
    || !optionalNonEmptyString(store)
    || !(shell === undefined || isShellMarkerNonce(shellNonce))
    || !optionalNonEmptyString(cwd)
    || !optionalNonEmptyString(agentName)
    || !optionalNonEmptyString(runId) || !optionalNonEmptyString(title) || !optionalNonEmptyString(caller)
    || !optionalNonEmptyString(role)) return;
  return {
    id, program, mode,
    ...flagFields(record),
    ...(model !== undefined && { model }),
    ...(keepAlive !== undefined && { keepAlive }),
    ...(effort !== undefined && { effort }),
    ...(agentName !== undefined && { agentName }),
    ...(shell !== undefined && { shell: { nonce: shellNonce as string } }),
    ...(offline !== undefined && { offline: offline as boolean }),
    ...(cwd !== undefined && { cwd }),
    ...(runId !== undefined && { runId }),
    ...(title !== undefined && { title }),
    ...(caller !== undefined && { caller }),
    ...(role !== undefined && { role }),
  };
}

/**
 * Every entry is checked before any is kept, so a peer describing one malformed process makes the
 * whole answer malformed rather than silently shortening the list an attach then builds tabs from —
 * a short list would look exactly like a process that had exited, and the session would be ended for
 * being empty.
 */
export function decodeSessionStateResult(record: Record<string, unknown>): DecodeResult {
  if (!Array.isArray(record.processes)) return malformed('session-state-result');
  const processes: RemoteProcessState[] = [];
  for (const entry of record.processes) {
    const decoded = decodeProcessState(entry);
    if (!decoded) return malformed('session-state-result');
    processes.push(decoded);
  }
  return { type: 'session-state-result', processes };
}
