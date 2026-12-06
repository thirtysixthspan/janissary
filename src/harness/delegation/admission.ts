import { isMemoryStoreId } from '../../memory/directory.js';
import { HARNESS_COMMANDS } from '../index.js';
import type { RunStatus } from './run-record.js';

// A launch may ask for at most a day. The deadline's start, default, and pause behavior belong to
// the deadline subplan; admission only rejects a value outside this range.
export const MAX_LAUNCH_TIMEOUT_MS = 24 * 60 * 60 * 1000;

export type LaunchRefusalCode = 'invalid_request' | 'request_conflict';

export type LaunchRefusal = Readonly<{
  error: LaunchRefusalCode;
  message: string;
  reason?: string;
}>;

// The raw launch arguments. Optional fields that a caller omits stay absent rather than blank.
export type LaunchRequest = Readonly<{
  harness: string;
  command: string;
  context?: string;
  model?: string;
  effort?: string;
  memoryId?: string;
  timeoutMs?: number;
  requestId?: string;
}>;

// The checked launch. Every optional field is present only when the caller supplied it, so the
// same object can feed validation, the retry fingerprint, and the launch call.
export type NormalizedLaunch = Readonly<{
  harness: string;
  command: string;
  context?: string;
  model?: string;
  effort?: string;
  memoryId?: string;
  timeoutMs?: number;
  requestId?: string;
}>;

export type LaunchReceipt = Readonly<{ runId: string; status: RunStatus }>;

// The harness capabilities a delegated launch is checked against before a record exists. The model
// catalog answers which models a harness knows, and the OpenCode adapter answers which variants the
// requested model supports; both are supplied by the launch surface that owns them.
export type LaunchCapabilities = Readonly<{
  isKnownModel: (harness: string, model: string) => boolean;
  variantsFor: (harness: string, model: string) => readonly string[] | undefined;
}>;

export type LaunchAdmission = Readonly<{ launch: NormalizedLaunch }> | Readonly<{ refusal: LaunchRefusal }>;

export type LaunchOutcome = Readonly<{ receipt: LaunchReceipt }> | Readonly<{ refusal: LaunchRefusal }>;

const INVALID_REQUEST_MESSAGE = 'Invalid harness request.';
const REQUEST_CONFLICT_MESSAGE = 'Harness launch request conflicts with an earlier request.';

export function invalidLaunch(reason?: string): LaunchRefusal {
  return {
    error: 'invalid_request',
    message: INVALID_REQUEST_MESSAGE,
    ...(reason !== undefined && { reason }),
  };
}

export function conflictingLaunch(): LaunchRefusal {
  return {
    error: 'request_conflict',
    message: REQUEST_CONFLICT_MESSAGE,
    reason: 'The same requestId was used with different launch arguments.',
  };
}

function checkHarness(harness: string): LaunchRefusal | undefined {
  return typeof harness === 'string' && Object.hasOwn(HARNESS_COMMANDS, harness)
    ? undefined
    : invalidLaunch('Unknown harness.');
}

function checkCommand(command: string): LaunchRefusal | undefined {
  return typeof command === 'string' && command.trim() !== ''
    ? undefined
    : invalidLaunch('command must not be blank.');
}

function checkContext(context: string | undefined): LaunchRefusal | undefined {
  return context === undefined || typeof context === 'string'
    ? undefined
    : invalidLaunch('context must be a string.');
}

function checkMemoryId(memoryId: string | undefined): LaunchRefusal | undefined {
  return memoryId === undefined || isMemoryStoreId(memoryId)
    ? undefined
    : invalidLaunch('memoryId must be a lowercase UUID.');
}

function isLaunchTimeout(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0 && value <= MAX_LAUNCH_TIMEOUT_MS;
}

function checkTimeout(timeoutMs: number | undefined): LaunchRefusal | undefined {
  return timeoutMs === undefined || isLaunchTimeout(timeoutMs)
    ? undefined
    : invalidLaunch(`timeoutMs must be a whole number from 0 to ${MAX_LAUNCH_TIMEOUT_MS}.`);
}

function checkRequestId(requestId: string | undefined): LaunchRefusal | undefined {
  return requestId === undefined || (typeof requestId === 'string' && requestId.trim() !== '')
    ? undefined
    : invalidLaunch('requestId must not be blank.');
}

// Claude and Codex translate any effort level into their own flag. OpenCode has no effort flag, so
// its effort is only expressible as a variant of a requested model.
const EFFORT_FLAG_HARNESSES = new Set(['claude', 'codex']);

function checkModel(
  harness: string,
  model: string | undefined,
  capabilities: LaunchCapabilities | undefined,
): LaunchRefusal | undefined {
  if (model === undefined) return undefined;
  if (typeof model !== 'string' || model.trim() === '') return invalidLaunch('model must not be blank.');
  if (capabilities === undefined) {
    return invalidLaunch(`Cannot validate model "${model}" without harness capabilities.`);
  }
  return capabilities.isKnownModel(harness, model)
    ? undefined
    : invalidLaunch(`Unknown model "${model}" for harness "${harness}".`);
}

function checkEffort(
  harness: string,
  model: string | undefined,
  effort: string | undefined,
  capabilities: LaunchCapabilities | undefined,
): LaunchRefusal | undefined {
  if (effort === undefined) return undefined;
  if (typeof effort !== 'string' || effort.trim() === '') return invalidLaunch('effort must not be blank.');
  if (EFFORT_FLAG_HARNESSES.has(harness)) return undefined;
  if (model === undefined) return invalidLaunch('OpenCode effort is a model variant and requires a model.');
  if (capabilities === undefined) {
    return invalidLaunch(`Cannot validate variant "${effort}" without harness capabilities.`);
  }
  const variants = capabilities.variantsFor(harness, model);
  if (variants === undefined) return invalidLaunch(`The installed ${harness} cannot enumerate variants for "${model}".`);
  return variants.includes(effort)
    ? undefined
    : invalidLaunch(`Unsupported variant "${effort}" for model "${model}".`);
}

function normalizeLaunch(request: LaunchRequest): NormalizedLaunch {
  return {
    harness: request.harness,
    command: request.command,
    ...(request.context !== undefined && { context: request.context }),
    ...(request.model !== undefined && { model: request.model }),
    ...(request.effort !== undefined && { effort: request.effort }),
    ...(request.memoryId !== undefined && { memoryId: request.memoryId }),
    ...(request.timeoutMs !== undefined && { timeoutMs: request.timeoutMs }),
    ...(request.requestId !== undefined && { requestId: request.requestId }),
  };
}

// A pure check of one launch. It returns the normalized launch or a refusal; it never creates a
// record, starts a child, or asks for a workspace. A launch that names a model, or an effort that
// needs the harness's variant list, is refused when capabilities are absent, so validation is
// never silently skipped.
export function admitLaunch(request: LaunchRequest, capabilities?: LaunchCapabilities): LaunchAdmission {
  const refusal =
    checkHarness(request.harness) ??
    checkCommand(request.command) ??
    checkContext(request.context) ??
    checkMemoryId(request.memoryId) ??
    checkTimeout(request.timeoutMs) ??
    checkRequestId(request.requestId) ??
    checkModel(request.harness, request.model, capabilities) ??
    checkEffort(request.harness, request.model, request.effort, capabilities);
  if (refusal !== undefined) return { refusal };
  return { launch: normalizeLaunch(request) };
}
