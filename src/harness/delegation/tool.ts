import type { ToolIdentity, ToolResult, TypedToolExecutor } from '../../mcp/tools.js';
import type { LaunchOutcome, LaunchReceipt, LaunchRequest } from './admission.js';
import { refusal, refusalText } from './refusals.js';
import { runActionResult } from './run/action.js';
import type { HarnessRunEvent, RunCaller, RunRecord, RunStatus } from './run/record.js';
import type { RunService } from './run/service.js';
import { isTerminalRunStatus, projectRunStatus, runLink, type RunStatusView } from './run/status.js';
import { isResultWaitMs, MAX_RESULT_WAIT_MS } from './run/wait.js';
import { projection, refusalResult } from './tool-result.js';

export const HARNESS_TOOL = 'harness';

export const HARNESS_ACTIONS = [
  'launch', 'list', 'status', 'result', 'send', 'answer', 'cancel', 'progress', 'complete',
] as const;

export type HarnessAction = (typeof HARNESS_ACTIONS)[number];

const ACTIONS = HARNESS_ACTIONS.join(', ');

export const HARNESS_DESCRIPTION = [
  'Launch and manage a delegated harness child.',
  `action is one of ${ACTIONS}.`,
  'launch starts a child from harness or role, command, and optional context, model, effort, memoryId, timeoutMs, requestId, events, keepAlive, and keepAliveLimit.',
  'Your own harness, model, and effort are in JANISSARY_HARNESS, JANISSARY_MODEL, and JANISSARY_EFFORT; pass them as harness, model, and effort, omitting any that is unset.',
  'list returns the runs you own; every other action addresses one run by runId.',
  'status and result read a run, send and progress take message, answer takes questionId and answer, and complete takes answer.',
  `result accepts waitMs, a whole number from 0 to ${MAX_RESULT_WAIT_MS}, to wait briefly for settlement.`,
  'launch example: {"action":"launch","harness":"claude","command":"fix the failing tests","context":"The suite is red."}',
  'result example: {"action":"result","runId":"3f1c2a9e-...","waitMs":30000}',
].join('\n');

export type HarnessRequest =
  | Readonly<{ action: 'launch'; launch: LaunchRequest }>
  | Readonly<{ action: 'list' }>
  | Readonly<{ action: 'status' | 'cancel'; runId: string }>
  | Readonly<{ action: 'result'; runId: string; waitMs?: number }>
  | Readonly<{ action: 'send' | 'progress'; runId: string; message: string }>
  | Readonly<{ action: 'answer'; runId: string; questionId: string; answer: string }>
  | Readonly<{ action: 'complete'; runId: string; answer: string }>;

export const HARNESS_ERROR = {
  action: `action must be one of ${ACTIONS}.`,
  launch: 'launch requires a harness name, a nonblank command, and typed optional fields.',
  runId: 'runId is required for this action.',
  message: 'message is required for this action.',
  answer: 'answer requires questionId and answer.',
  waitMs: `waitMs must be a whole number from 0 to ${MAX_RESULT_WAIT_MS}.`,
} as const;

type Args = Record<string, unknown>;
type ArgsRefusal = { error: string };

const nonblank = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';

function invalidArgs(reason: string): ArgsRefusal {
  return { error: refusalText(refusal('invalid_request', reason)) };
}

function roleLaunchConflict(args: Args): boolean {
  return args.harness !== undefined || args.model !== undefined || args.effort !== undefined;
}

// readLaunch() casts the launch fields on the strength of these checks, so the compiler won't notice
// one that goes missing.
function launchRefusalReason(args: Args): string | undefined {
  const sourceInvalid = args.role === undefined ? !nonblank(args.harness) : roleLaunchConflict(args);
  if (sourceInvalid || !nonblank(args.command)) return HARNESS_ERROR.launch;
  const strings = ['context', 'model', 'effort', 'memoryId', 'requestId', 'role'] as const;
  if (strings.some((field) => args[field] !== undefined && typeof args[field] !== 'string')) {
    return HARNESS_ERROR.launch;
  }
  if (args.timeoutMs !== undefined && typeof args.timeoutMs !== 'number') return HARNESS_ERROR.launch;
  if (args.events !== undefined && typeof args.events !== 'boolean') return HARNESS_ERROR.launch;
  if (args.keepAlive !== undefined && typeof args.keepAlive !== 'number') {
    return 'keepAlive must be a whole number of minutes, 1 or more.';
  }
  if (args.keepAliveLimit !== undefined && typeof args.keepAliveLimit !== 'number') {
    return 'keepAliveLimit must be a whole number of minutes, 1 or more.';
  }
  return undefined;
}

function readLaunch(args: Args): HarnessRequest | ArgsRefusal {
  const reason = launchRefusalReason(args);
  if (reason !== undefined) return invalidArgs(reason);
  const hasRole = args.role !== undefined;
  return {
    action: 'launch',
    launch: {
      ...(hasRole ? { role: args.role as string } : { harness: args.harness as string }),
      command: args.command as string,
      ...(args.context !== undefined && { context: args.context as string }),
      ...(args.model !== undefined && { model: args.model as string }),
      ...(args.effort !== undefined && { effort: args.effort as string }),
      ...(args.memoryId !== undefined && { memoryId: args.memoryId as string }),
      ...(args.timeoutMs !== undefined && { timeoutMs: args.timeoutMs as number }),
      ...(args.requestId !== undefined && { requestId: args.requestId as string }),
      ...(args.events !== undefined && { events: args.events as boolean }),
      ...(args.keepAlive !== undefined && { keepAlive: args.keepAlive as number }),
      ...(args.keepAliveLimit !== undefined && { keepAliveLimit: args.keepAliveLimit as number }),
    },
  };
}

function readRun(args: Args, action: 'status' | 'result' | 'cancel' | 'send' | 'answer' | 'progress' | 'complete'): HarnessRequest | ArgsRefusal {
  if (!nonblank(args.runId)) return invalidArgs(HARNESS_ERROR.runId);
  if (action === 'send' || action === 'progress') {
    if (typeof args.message !== 'string') return invalidArgs(HARNESS_ERROR.message);
    return { action, runId: args.runId, message: args.message };
  }
  if (action === 'answer') {
    if (typeof args.questionId !== 'string' || typeof args.answer !== 'string') {
      return invalidArgs(HARNESS_ERROR.answer);
    }
    return { action, runId: args.runId, questionId: args.questionId, answer: args.answer };
  }
  if (action === 'complete') {
    if (typeof args.answer !== 'string') return invalidArgs(HARNESS_ERROR.answer);
    return { action, runId: args.runId, answer: args.answer };
  }
  if (action === 'result') {
    if (args.waitMs !== undefined && !isResultWaitMs(args.waitMs as number)) return invalidArgs(HARNESS_ERROR.waitMs);
    return { action, runId: args.runId, ...(args.waitMs !== undefined && { waitMs: args.waitMs as number }) };
  }
  return { action, runId: args.runId };
}

export function validateHarnessArgs(args: Args): HarnessRequest | ArgsRefusal {
  const action = args.action;
  if (typeof action !== 'string' || !(HARNESS_ACTIONS as readonly string[]).includes(action)) {
    return invalidArgs(HARNESS_ERROR.action);
  }
  if (action === 'launch') return readLaunch(args);
  if (action === 'list') return { action: 'list' };
  return readRun(args, action as Exclude<HarnessAction, 'launch' | 'list'>);
}

export type HarnessReceipt = Readonly<{ runId: string; status: RunStatus }>;

export type HarnessEventView = RunStatusView & Readonly<{
  event: HarnessRunEvent;
  answer?: string;
  runLink?: string;
}>;

export function projectLaunchReceipt(receipt: LaunchReceipt): HarnessReceipt {
  return { runId: receipt.runId, status: receipt.status };
}

export function projectRunEvent(record: RunRecord, event: HarnessRunEvent): HarnessEventView {
  const terminal = isTerminalRunStatus(record.status);
  return {
    ...projectRunStatus(record),
    event,
    ...(terminal && record.answer !== undefined && { answer: record.answer }),
    ...(terminal && { runLink: runLink(record.runId) }),
  };
}

export type HarnessCallerResolver = (identity?: ToolIdentity) => RunCaller | undefined;

export function launchResult(outcome: LaunchOutcome): ToolResult {
  return 'refusal' in outcome ? refusalResult(outcome.refusal) : projection({ ...projectLaunchReceipt(outcome.receipt) });
}

// Without a resolved caller incarnation there is no delegation access at all. A launch or list has
// no run to name, so it is an unavailable action; every run-addressed action uses the same
// run_not_found an unknown ID gets, so the refusal never reveals whether a run exists.
export function identityRefusal(action: HarnessAction): ToolResult {
  return refusalResult(refusal(action === 'launch' || action === 'list' ? 'invalid_state' : 'run_not_found'));
}

export function createHarnessExecutor(service: RunService, callerOf: HarnessCallerResolver): TypedToolExecutor<HarnessRequest> {
  return async (_name, request, signal, identity) => {
    const caller = callerOf(identity);
    if (caller === undefined) return identityRefusal(request.action);
    switch (request.action) {
      case 'launch': {
        const parent = service.callerRun(caller);
        return launchResult(service.launch(caller, request.launch, parent === undefined ? {} : { callerRunId: parent.runId }));
      }
      case 'list': {
        return projection({ ...service.list(caller) });
      }
      default: {
        return runActionResult(service, caller, request, signal);
      }
    }
  };
}
