import { isMemoryStoreId } from '../../memory/directory.js';
import { HARNESS_COMMANDS } from '../index.js';
import { REMOTE_CALLER_DISCONNECTED_REASON, refusal, type Refusal } from './refusals.js';
import type { RunStatus } from './run-record.js';

// A launch may ask for at most a day. The deadline's start, default, and pause behavior live in
// run-service.ts and run-lifecycle.ts; admission only rejects a value outside this range.
export const MAX_LAUNCH_TIMEOUT_MS = 24 * 60 * 60 * 1000;

export type LaunchRefusal = Refusal;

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
  events?: boolean;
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
  events?: boolean;
}>;

export type LaunchReceipt = Readonly<{ runId: string; status: RunStatus }>;

// The harness capabilities a delegated launch is checked against before a record exists. The model
// catalog answers which models a harness knows, and the OpenCode adapter answers which variants the
// requested model supports; both are supplied by the launch surface that owns them.
export type LaunchCapabilities = Readonly<{
  isKnownModel: (harness: string, model: string) => boolean;
  variantsFor: (harness: string, model: string) => readonly string[] | undefined;
}>;

// The remote caller's link state as admission reads it. The local service has no link, so its
// launches are never refused here; a remote launch during a reconnect window is refused before
// any record exists.
export type LaunchLink = Readonly<{ disconnected: boolean }>;

export type LaunchAdmission = Readonly<{ launch: NormalizedLaunch }> | Readonly<{ refusal: LaunchRefusal }>;

export type LaunchOutcome = Readonly<{ receipt: LaunchReceipt }> | Readonly<{ refusal: LaunchRefusal }>;

export function invalidLaunch(reason?: string): LaunchRefusal {
  return refusal('invalid_request', reason);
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

function checkEvents(events: boolean | undefined): LaunchRefusal | undefined {
  return events === undefined || typeof events === 'boolean'
    ? undefined
    : invalidLaunch();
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
    return invalidLaunch('Cannot validate the requested model without harness capabilities.');
  }
  return capabilities.isKnownModel(harness, model)
    ? undefined
    : invalidLaunch(`Unknown model for harness "${harness}".`);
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
    return invalidLaunch('Cannot validate the requested variant without harness capabilities.');
  }
  const variants = capabilities.variantsFor(harness, model);
  if (variants === undefined) return invalidLaunch(`The installed ${harness} cannot enumerate variants.`);
  return variants.includes(effort)
    ? undefined
    : invalidLaunch('Unsupported variant for the requested model.');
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
    ...(request.events === false && { events: false }),
  };
}

// A pure check of one launch. It returns the normalized launch or a refusal; it never creates a
// record, starts a child, or asks for a workspace. A launch that names a model, or an effort that
// needs the harness's variant list, is refused when capabilities are absent, so validation is
// never silently skipped.
export function admitLaunch(request: LaunchRequest, capabilities?: LaunchCapabilities, link?: LaunchLink): LaunchAdmission {
  if (link?.disconnected === true) {
    return { refusal: refusal('invalid_state', REMOTE_CALLER_DISCONNECTED_REASON) };
  }
  const firstRefusal =
    checkHarness(request.harness) ??
    checkCommand(request.command) ??
    checkContext(request.context) ??
    checkMemoryId(request.memoryId) ??
    checkTimeout(request.timeoutMs) ??
    checkRequestId(request.requestId) ??
    checkEvents(request.events) ??
    checkModel(request.harness, request.model, capabilities) ??
    checkEffort(request.harness, request.model, request.effort, capabilities);
  if (firstRefusal !== undefined) return { refusal: firstRefusal };
  return { launch: normalizeLaunch(request) };
}
