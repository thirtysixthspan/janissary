import type { Managers } from '../../managers.js';
import { openCodeSessionFor, selectOpenCodeSession } from './opencode-session.js';
import { runOpenCodeApi } from './opencode-api.js';
import type { RunRecord } from './run-record.js';
import type { RunLaunchOutcomeOptions } from './run-launch-outcome.js';

// OpenCode has no effort flag, so its model variant is applied to the private session the child's
// own standalone server owns, before any first prompt. The TUI creates that session shortly after
// the PTY starts, so discovery waits for it, bounded by the run's deadline and abort signal. A
// session that never appears, a missing capability, or a measured effort that disagrees with the
// request fails the startup through the caller's fail callback.
export async function selectOpenCodeSessionForRun(args: Readonly<{
  managers: Managers;
  record: RunRecord;
  options: RunLaunchOutcomeOptions;
  label: string;
  sessionId?: string;
  settled: () => boolean;
  fail: (reason: string) => void;
}>): Promise<void> {
  const { managers, record, options, label, settled, fail } = args;
  const model = options.model;
  if (options.harness !== 'opencode' || model === undefined) return;
  const provider = options.openCodeSession;
  const session = provider === undefined
    ? await openCodeSessionFor({
      terminalIdFor: (childLabel) => managers.pty.terminalIdFor(childLabel),
      cwdOf: (childLabel) => managers.tab.cwdOf(childLabel),
    }, label, runOpenCodeApi, {
      signal: record.abortController.signal,
      settled: () => record.terminalStatus !== undefined,
      since: Date.parse(record.updatedAt),
      ...(args.sessionId !== undefined && { sessionId: args.sessionId }),
    })
    : provider(label, args.sessionId);
  if (settled()) return;
  if (session === undefined) {
    fail('The OpenCode session for the child is unavailable.');
    return;
  }
  const outcome = await selectOpenCodeSession(session, model, options.effort);
  if (settled()) return;
  if ('refusal' in outcome) fail(outcome.refusal.reason ?? outcome.refusal.message);
}
