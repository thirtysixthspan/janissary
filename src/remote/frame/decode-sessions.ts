import type { RemoteProcessState } from '../protocol-frames.js';
import {
  malformed, nonEmptyString, optionalNonEmptyString, type DecodeResult,
} from './decode-shared.js';
import { isShellMarkerNonce } from '../../value-guards.js';

// The `session-state-result` decoder, in its own module for the same reason the filesystem frames
// have one: `decode.ts` is the dispatcher, and a frame carrying a list of records is more
// validation than a dispatcher arm should hold.

function decodeProcessState(value: unknown): RemoteProcessState | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return;
  const { id, program, mode, harness, autoApprove, autoResume, mcp, mcpScope, memory, store, agentName, shell, offline, cwd, runId, title, caller } = value as Record<string, unknown>;
  const shellRecord = typeof shell === 'object' && shell !== null && !Array.isArray(shell)
    ? shell as Record<string, unknown> : undefined;
  const shellNonce = shellRecord?.nonce;
  if (!nonEmptyString(id) || !nonEmptyString(program) || !(mode === 'pty' || mode === 'pipe')
    || !optionalNonEmptyString(harness)
    || !(autoApprove === undefined || typeof autoApprove === 'boolean')
    || !(autoResume === undefined || typeof autoResume === 'boolean')
    || !(mcp === undefined || typeof mcp === 'boolean')
    || !optionalNonEmptyString(mcpScope)
    || !(memory === undefined || typeof memory === 'boolean')
    || !optionalNonEmptyString(store)
    || !(shell === undefined || isShellMarkerNonce(shellNonce))
    || !(offline === undefined || typeof offline === 'boolean') || !(cwd === undefined || nonEmptyString(cwd))
    || !optionalNonEmptyString(agentName)
    || !optionalNonEmptyString(runId) || !optionalNonEmptyString(title) || !optionalNonEmptyString(caller)) return;
  return {
    id, program, mode,
    ...(harness !== undefined && { harness }),
    ...(autoApprove !== undefined && { autoApprove }),
    ...(autoResume !== undefined && { autoResume }),
    ...(mcp !== undefined && { mcp }),
    ...(mcpScope !== undefined && { mcpScope }),
    ...(memory !== undefined && { memory }),
    ...(store !== undefined && { store }),
    ...(agentName !== undefined && { agentName }),
    ...(shell !== undefined && { shell: { nonce: shellNonce as string } }),
    ...(offline !== undefined && { offline }),
    ...(cwd !== undefined && { cwd }),
    ...(runId !== undefined && { runId }),
    ...(title !== undefined && { title }),
    ...(caller !== undefined && { caller }),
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
