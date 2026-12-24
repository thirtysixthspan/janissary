import { isMemoryStoreId } from '../../memory/directory.js';
import type { RoleEntry } from '../../plugins/roles/shared.js';
import { HARNESS_COMMANDS } from '../index.js';
import { checkKeepAliveSetting, type KeepAliveSetting } from '../keep-alive-setting.js';
import { REMOTE_CALLER_DISCONNECTED_REASON, refusal, type Refusal } from './refusals.js';
import type { RunStatus } from './run-record.js';

// A launch may ask for at most a day. The deadline's start, default, and pause behavior live in
// run-service.ts and run-lifecycle.ts; admission only rejects a value outside this range.
export const MAX_LAUNCH_TIMEOUT_MS = 24 * 60 * 60 * 1000;

export type LaunchRefusal = Refusal;

// The raw launch arguments. Optional fields that a caller omits stay absent rather than blank.
export type LaunchRequest = Readonly<{
  harness?: string;
  role?: string;
  command: string;
  context?: string;
  model?: string;
  effort?: string;
  memoryId?: string;
  timeoutMs?: number;
  requestId?: string;
  events?: boolean;
  keepAlive?: number;
  keepAliveLimit?: number;
}>;

// The checked launch. Every optional field is present only when the caller supplied it, so the
// same object can feed validation, the retry fingerprint, and the launch call.
export type NormalizedLaunch = Readonly<{
  harness?: string;
  role?: string;
  command: string;
  context?: string;
  model?: string;
  effort?: string;
  memoryId?: string;
  timeoutMs?: number;
  requestId?: string;
  events?: boolean;
  keepAlive?: KeepAliveSetting;
}>;

export type LaunchReceipt = Readonly<{ runId: string; status: RunStatus }>;

// The resolved role beside an admitted role launch: the role's stored spelling together with its
// catalog-enabled entries in file order. It travels beside the launch, never inside it, so the
// retry fingerprint covers only the supplied arguments.
export type RoleSnapshot = Readonly<{
  name: string;
  entries: RoleEntry[];
}>;

export type RoleResolution = RoleSnapshot | LaunchRefusal;

// The harness capabilities a delegated launch is checked against before a record exists. The model
// catalog answers which models a harness knows; it is supplied by the launch surface that owns it.
export type LaunchCapabilities = Readonly<{
  isKnownModel: (harness: string, model: string) => boolean;
  resolveRole?: (role: string) => RoleResolution;
}>;

// The remote caller's link state as admission reads it. The local service has no link, so its
// launches are never refused here; a remote launch during a reconnect window is refused before
// any record exists.
export type LaunchLink = Readonly<{ disconnected: boolean }>;

export type LaunchAdmission =
  | Readonly<{ launch: NormalizedLaunch; snapshot?: RoleSnapshot }>
  | Readonly<{ refusal: LaunchRefusal }>;

export type LaunchOutcome = Readonly<{ receipt: LaunchReceipt }> | Readonly<{ refusal: LaunchRefusal }>;

export function invalidLaunch(reason?: string): LaunchRefusal {
  return refusal('invalid_request', reason);
}

function checkHarness(harness: string | undefined): LaunchRefusal | undefined {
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

function checkKeepAlive(keepAlive: number | undefined, keepAliveLimit: number | undefined): LaunchRefusal | undefined {
  const failure = checkKeepAliveSetting(keepAlive, keepAliveLimit);
  if (failure === 'bad-interval') return invalidLaunch('keepAlive must be a whole number of minutes, 1 or more.');
  if (failure === 'bad-limit') return invalidLaunch('keepAliveLimit must be a whole number of minutes, 1 or more.');
  if (failure === 'limit-without-interval') return invalidLaunch('keepAliveLimit requires keepAlive.');
  if (failure === 'limit-too-short') return invalidLaunch('keepAliveLimit must be at least the keepAlive interval.');
  return undefined;
}

// Effort is Janissary's own setting. Claude and Codex translate any effort level into their own
// flag. OpenCode has no effort flag, so the launch converts its effort into the requested model's
// variant, the same way an interactive launch does; with no model there is nothing to attach it to.
// The variant is not checked against the model's list: OpenCode decides what an unknown one means.
const EFFORT_FLAG_HARNESSES = new Set(['claude', 'codex']);

function checkModel(
  harness: string | undefined,
  model: string | undefined,
  capabilities: LaunchCapabilities | undefined,
): LaunchRefusal | undefined {
  if (model === undefined) return undefined;
  if (typeof model !== 'string' || model.trim() === '') return invalidLaunch('model must not be blank.');
  if (capabilities === undefined) {
    return invalidLaunch('Cannot validate the requested model without harness capabilities.');
  }
  return capabilities.isKnownModel(harness ?? '', model)
    ? undefined
    : invalidLaunch(`Unknown model for harness "${harness ?? ''}".`);
}

function checkEffort(harness: string | undefined, model: string | undefined, effort: string | undefined): LaunchRefusal | undefined {
  if (effort === undefined) return undefined;
  if (typeof effort !== 'string' || effort.trim() === '') return invalidLaunch('effort must not be blank.');
  if (harness !== undefined && EFFORT_FLAG_HARNESSES.has(harness) || model !== undefined) return undefined;
  return invalidLaunch('OpenCode effort is a model variant and requires a model.');
}

function checkRole(role: string): LaunchRefusal | undefined {
  return typeof role === 'string' && role.trim() !== ''
    ? undefined
    : invalidLaunch('role must not be blank.');
}

function normalizeLaunch(request: LaunchRequest): NormalizedLaunch {
  return {
    ...(request.harness !== undefined && { harness: request.harness }),
    ...(request.role !== undefined && { role: request.role }),
    command: request.command,
    ...(request.context !== undefined && { context: request.context }),
    ...(request.model !== undefined && { model: request.model }),
    ...(request.effort !== undefined && { effort: request.effort }),
    ...(request.memoryId !== undefined && { memoryId: request.memoryId }),
    ...(request.timeoutMs !== undefined && { timeoutMs: request.timeoutMs }),
    ...(request.requestId !== undefined && { requestId: request.requestId }),
    ...(request.events === false && { events: false }),
    ...(request.keepAlive !== undefined && {
      keepAlive: {
        minutes: request.keepAlive,
        ...(request.keepAliveLimit !== undefined && { limitMinutes: request.keepAliveLimit }),
      },
    }),
  };
}

// A pure check of one launch. It returns the normalized launch or a refusal; it never creates a
// record, starts a child, or asks for a workspace. A launch that names a model is refused when
// capabilities are absent, so model validation is never silently skipped.
export function admitLaunch(request: LaunchRequest, capabilities?: LaunchCapabilities, link?: LaunchLink): LaunchAdmission {
  if (link?.disconnected === true) {
    return { refusal: refusal('invalid_state', REMOTE_CALLER_DISCONNECTED_REASON) };
  }
  if (request.role !== undefined) {
    if (request.harness !== undefined || request.model !== undefined || request.effort !== undefined) {
      return { refusal: invalidLaunch() };
    }
    const roleRefusal =
      checkRole(request.role) ??
      checkCommand(request.command) ??
      checkContext(request.context) ??
      checkMemoryId(request.memoryId) ??
      checkTimeout(request.timeoutMs) ??
      checkRequestId(request.requestId) ??
      checkEvents(request.events) ??
      checkKeepAlive(request.keepAlive, request.keepAliveLimit);
    if (roleRefusal !== undefined) return { refusal: roleRefusal };
    if (capabilities?.resolveRole === undefined) {
      return { refusal: invalidLaunch('Cannot validate the requested role without harness capabilities.') };
    }
    const resolution = capabilities.resolveRole(request.role);
    if ('error' in resolution) return { refusal: resolution };
    if (resolution.entries.length === 0) {
      return { refusal: invalidLaunch(`Role "${resolution.name}" lists no models.`) };
    }
    return { launch: normalizeLaunch(request), snapshot: resolution };
  }
  const firstRefusal =
    checkHarness(request.harness) ??
    checkCommand(request.command) ??
    checkContext(request.context) ??
    checkMemoryId(request.memoryId) ??
    checkTimeout(request.timeoutMs) ??
    checkRequestId(request.requestId) ??
    checkEvents(request.events) ??
    checkKeepAlive(request.keepAlive, request.keepAliveLimit) ??
    checkModel(request.harness, request.model, capabilities) ??
    checkEffort(request.harness, request.model, request.effort);
  if (firstRefusal !== undefined) return { refusal: firstRefusal };
  return { launch: normalizeLaunch(request) };
}
