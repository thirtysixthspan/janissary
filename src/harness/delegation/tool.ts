import type { ToolExecutor, ToolIdentity, ToolResult } from '../../mcp/tools.js';
import type { LaunchOutcome, LaunchReceipt, LaunchRequest } from './admission.js';
import { refusal, refusalText, type Refusal } from './refusals.js';
import type { RunCaller, RunRecord, RunStatus } from './run-record.js';
import type { RunService } from './run-service.js';
import { isTerminalRunStatus, projectRunStatus, runLink, type RunStatusView } from './run-status.js';
import { isResultWaitMs, MAX_RESULT_WAIT_MS } from './run-wait.js';

export const HARNESS_TOOL = 'harness';

export const HARNESS_ACTIONS = [
  'launch', 'list', 'status', 'result', 'send', 'answer', 'cancel', 'progress', 'complete',
] as const;

export type HarnessAction = (typeof HARNESS_ACTIONS)[number];

const ACTIONS = HARNESS_ACTIONS.join(', ');

export const HARNESS_DESCRIPTION = [
  'Launch and manage a delegated harness child.',
  `action is one of ${ACTIONS}.`,
  'launch starts a child from harness, command, and optional context, model, effort, memoryId, and timeoutMs.',
  'list returns the runs you own; every other action addresses one run by runId.',
  'status and result read a run, send and progress take message, answer takes questionId and answer, and complete takes answer.',
  `result accepts waitMs, a whole number from 0 to ${MAX_RESULT_WAIT_MS}, to wait briefly for settlement.`,
  'launch example: {"action":"launch","harness":"claude","command":"fix the failing tests","context":"The suite is red."}',
  'result example: {"action":"result","runId":"3f1c2a9e-...","waitMs":30000}',
].join('\n');

export type HarnessRequest =
  | Readonly<{ action: 'launch'; launch: LaunchRequest }>
  | Readonly<{ action: 'list' }>
  | Readonly<{ action: 'status' | 'result' | 'cancel'; runId: string; waitMs?: number }>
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

function readLaunch(args: Args): HarnessRequest | ArgsRefusal {
  if (!nonblank(args.harness) || !nonblank(args.command)) return invalidArgs(HARNESS_ERROR.launch);
  const strings = ['context', 'model', 'effort', 'memoryId'] as const;
  if (strings.some((field) => args[field] !== undefined && typeof args[field] !== 'string')) {
    return invalidArgs(HARNESS_ERROR.launch);
  }
  if (args.timeoutMs !== undefined && typeof args.timeoutMs !== 'number') return invalidArgs(HARNESS_ERROR.launch);
  return {
    action: 'launch',
    launch: {
      harness: args.harness,
      command: args.command,
      ...(args.context !== undefined && { context: args.context as string }),
      ...(args.model !== undefined && { model: args.model as string }),
      ...(args.effort !== undefined && { effort: args.effort as string }),
      ...(args.memoryId !== undefined && { memoryId: args.memoryId as string }),
      ...(args.timeoutMs !== undefined && { timeoutMs: args.timeoutMs }),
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
  return {
    action,
    runId: args.runId,
    ...(args.waitMs !== undefined && { waitMs: args.waitMs as number }),
  };
}

export function validateHarnessArgs(args: Args): HarnessRequest | ArgsRefusal {
  const action = args.action;
  if (typeof action !== 'string' || !(HARNESS_ACTIONS as readonly string[]).includes(action)) {
    return invalidArgs(HARNESS_ERROR.action);
  }
  if (args.waitMs !== undefined && !isResultWaitMs(args.waitMs as number)) return invalidArgs(HARNESS_ERROR.waitMs);
  if (action === 'launch') return readLaunch(args);
  if (action === 'list') return { action: 'list' };
  return readRun(args, action as Exclude<HarnessAction, 'launch' | 'list'>);
}

export type HarnessReceipt = Readonly<{ runId: string; status: RunStatus }>;

export type HarnessAcknowledgement = Readonly<{
  runId: string;
  message?: string;
  questionId?: string;
  answer?: string;
}>;

export type HarnessRunEvent = 'started' | 'blocked' | 'resumed' | 'progress' | 'clarification' | 'terminal';

export type HarnessEventView = RunStatusView & Readonly<{
  event: HarnessRunEvent;
  progress?: string;
  questionId?: string;
  question?: string;
  answer?: string;
  runLink?: string;
}>;

export function projectLaunchReceipt(receipt: LaunchReceipt): HarnessReceipt {
  return { runId: receipt.runId, status: receipt.status };
}

export function projectHarnessAcknowledgement(
  record: RunRecord,
  fields: Readonly<{ message?: string; questionId?: string; answer?: string }>,
): HarnessAcknowledgement {
  return {
    runId: record.runId,
    ...(fields.message !== undefined && { message: fields.message }),
    ...(fields.questionId !== undefined && { questionId: fields.questionId }),
    ...(fields.answer !== undefined && { answer: fields.answer }),
  };
}

export function projectRunEvent(record: RunRecord, event: HarnessRunEvent): HarnessEventView {
  const terminal = isTerminalRunStatus(record.status);
  return {
    ...projectRunStatus(record),
    event,
    ...(record.progress !== undefined && { progress: record.progress }),
    ...(record.pendingClarification !== undefined && {
      questionId: record.pendingClarification.questionId,
      question: record.pendingClarification.question,
    }),
    ...(terminal && record.answer !== undefined && { answer: record.answer }),
    ...(terminal && { runLink: runLink(record.runId) }),
  };
}

export type HarnessCallerResolver = (identity?: ToolIdentity) => RunCaller | undefined;

function errorResult(text: string): ToolResult {
  return { text, isError: true };
}

function projection(value: Record<string, unknown>): ToolResult {
  return { text: JSON.stringify(value), isError: false, structuredContent: value };
}

function refusalResult(value: Refusal): ToolResult {
  return errorResult(refusalText(value));
}

function launchResult(outcome: LaunchOutcome): ToolResult {
  return 'refusal' in outcome ? refusalResult(outcome.refusal) : projection({ ...projectLaunchReceipt(outcome.receipt) });
}

function statusResult(record: RunRecord | undefined): ToolResult {
  return record === undefined
    ? refusalResult(refusal('run_not_found'))
    : projection({ ...projectRunStatus(record) });
}

// Without a resolved caller incarnation there is no delegation access at all. A launch or list has
// no run to name, so it is an unavailable action; every run-addressed action uses the same
// run_not_found an unknown ID gets, so the refusal never reveals whether a run exists.
function identityRefusal(action: HarnessAction): ToolResult {
  return refusalResult(refusal(action === 'launch' || action === 'list' ? 'invalid_state' : 'run_not_found'));
}

export function createHarnessExecutor(service: RunService, callerOf: HarnessCallerResolver): ToolExecutor {
  return async (_name, args, signal, identity) => {
    const request = args as unknown as HarnessRequest;
    const caller = callerOf(identity);
    if (caller === undefined) return identityRefusal(request.action);
    switch (request.action) {
      case 'launch': {
        return launchResult(service.launch(caller, request.launch));
      }
      case 'list': {
        return projection({ ...service.list(caller) });
      }
      case 'status': {
        return statusResult(service.get(request.runId));
      }
      case 'result': {
        const outcome = await service.result(request.runId, request.waitMs ?? 0, signal);
        if (outcome === undefined) return refusalResult(refusal('run_not_found'));
        return 'refusal' in outcome ? refusalResult(outcome.refusal) : projection({ ...outcome.result });
      }
      case 'cancel': {
        if (service.cancel(request.runId) === undefined) return refusalResult(refusal('run_not_found'));
        return statusResult(service.get(request.runId));
      }
      case 'send':
      case 'answer':
      case 'progress':
      case 'complete': {
        return refusalResult(refusal('invalid_state'));
      }
    }
  };
}
