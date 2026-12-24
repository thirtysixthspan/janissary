import { malformed, nonEmptyString, optionalNonEmptyString, type DecodeResult } from './decode-shared.js';
import { isKeepAliveSetting, type KeepAliveSetting } from '../../harness/keep-alive-setting.js';

// The decoders for the delegated-child projection family. Three narrow frames carry a child's tab
// from its execution host to the caller's side: the identity that creates it, one lifecycle edge at
// a time, and the terminal status that closes it. Progress text, question text, and the run's answer
// stay on the execution host with the authoritative run record, so nothing here can carry them.
//
// `id` on every child frame is the far-side process id. It is the key the caller's `SessionRouter`
// already routes terminal frames by and holds during an attach, so a child frame shares its
// terminal's transport key instead of needing a second run-id lookup.

export const CHILD_STATE_EDGES = ['started', 'blocked', 'resumed'] as const;

export type RemoteChildState = (typeof CHILD_STATE_EDGES)[number];

export const CHILD_TERMINAL_STATUSES = ['completed', 'failed', 'cancelled', 'timed_out'] as const;

export type RemoteChildTerminalStatus = (typeof CHILD_TERMINAL_STATUSES)[number];

export type ChildCreatedFrame = Readonly<{
  type: 'child-created'; id: string; runId: string; title: string; harness: string; caller: string;
  model?: string; effort?: string; role?: string; directory?: string;
  autoApprove?: boolean; autoResume?: boolean; keepAlive?: KeepAliveSetting;
  browser?: boolean; mcp?: boolean; memory?: boolean;
}>;

export type ChildStateFrame = Readonly<{
  type: 'child-state'; id: string; runId: string; state: RemoteChildState;
}>;

export type ChildClosedFrame = Readonly<{
  type: 'child-closed'; id: string; runId: string; status: RemoteChildTerminalStatus;
}>;

export type RemoteChildFrame = ChildCreatedFrame | ChildStateFrame | ChildClosedFrame;

function isChildState(value: unknown): value is RemoteChildState {
  return typeof value === 'string' && (CHILD_STATE_EDGES as readonly string[]).includes(value);
}

function isTerminalStatus(value: unknown): value is RemoteChildTerminalStatus {
  return typeof value === 'string' && (CHILD_TERMINAL_STATUSES as readonly string[]).includes(value);
}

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

export function decodeChildCreated(record: Record<string, unknown>): DecodeResult {
  const { id, runId, title, harness, caller, model, effort, role, directory, autoApprove, autoResume, browser, mcp, memory } = record;
  const keepAlive = decodeKeepAliveSetting(record.keepAlive);
  if (!nonEmptyString(id) || !nonEmptyString(runId) || !nonEmptyString(title)
    || !nonEmptyString(harness) || !nonEmptyString(caller)
    || !optionalNonEmptyString(model) || !optionalNonEmptyString(effort)
    || !optionalNonEmptyString(role) || !optionalNonEmptyString(directory)
    || !optionalBooleansValid(autoApprove, autoResume, browser, mcp, memory)
    || keepAlive === false) return malformed('child-created');
  return {
    type: 'child-created', id, runId, title, harness, caller,
    ...(model !== undefined && { model }), ...(effort !== undefined && { effort }),
    ...(role !== undefined && { role }), ...(directory !== undefined && { directory }),
    ...(autoApprove !== undefined && { autoApprove: autoApprove as boolean }),
    ...(autoResume !== undefined && { autoResume: autoResume as boolean }),
    ...(keepAlive !== undefined && { keepAlive }),
    ...(browser !== undefined && { browser: browser as boolean }),
    ...(mcp !== undefined && { mcp: mcp as boolean }),
    ...(memory !== undefined && { memory: memory as boolean }),
  };
}

export function decodeChildState(record: Record<string, unknown>): DecodeResult {
  const { id, runId, state } = record;
  if (!nonEmptyString(id) || !nonEmptyString(runId) || !isChildState(state)) return malformed('child-state');
  return { type: 'child-state', id, runId, state };
}

export function decodeChildClosed(record: Record<string, unknown>): DecodeResult {
  const { id, runId, status } = record;
  if (!nonEmptyString(id) || !nonEmptyString(runId) || !isTerminalStatus(status)) return malformed('child-closed');
  return { type: 'child-closed', id, runId, status };
}
