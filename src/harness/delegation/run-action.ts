import type { ToolResult } from '../../mcp/tools.js';
import { refusal } from './refusals.js';
import type { RunCaller, RunRecord } from './run-record.js';
import type { RunService } from './run-service.js';
import { projectRunResult, projectRunStatus } from './run-status.js';
import { projection, refusalResult } from './tool-result.js';

// The run-addressed half of the harness tool. The caller identity is already resolved at this
// point, and each action has exactly one owner, so every read starts from the owned lookup.
export type RunRequest =
  | Readonly<{ action: 'status' | 'cancel'; runId: string }>
  | Readonly<{ action: 'result'; runId: string; waitMs?: number }>
  | Readonly<{ action: 'send' | 'progress'; runId: string; message: string }>
  | Readonly<{ action: 'answer'; runId: string; questionId: string; answer: string }>
  | Readonly<{ action: 'complete'; runId: string; answer: string }>;

export type HarnessAcknowledgement = Readonly<{
  runId: string;
  message?: string;
  questionId?: string;
  answer?: string;
}>;

function projectHarnessAcknowledgement(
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

function statusResult(record: RunRecord | undefined): ToolResult {
  return record === undefined
    ? refusalResult(refusal('run_not_found'))
    : projection({ ...projectRunStatus(record) });
}

async function resultAction(
  service: RunService,
  caller: RunCaller,
  request: Readonly<{ runId: string; waitMs?: number }>,
  signal: AbortSignal,
): Promise<ToolResult> {
  const owned = () => service.owned(request.runId, caller, 'result');
  if (owned() === undefined) return refusalResult(refusal('run_not_found'));
  const outcome = await service.result(request.runId, request.waitMs ?? 0, signal);
  // The wait may outlive the record: recheck ownership before exposing anything.
  if (owned() === undefined) return refusalResult(refusal('run_not_found'));
  if (outcome === undefined) return refusalResult(refusal('run_not_found'));
  return 'refusal' in outcome ? refusalResult(outcome.refusal) : projection({ ...outcome.result });
}

export async function runActionResult(
  service: RunService,
  caller: RunCaller,
  request: RunRequest,
  signal: AbortSignal,
): Promise<ToolResult> {
  switch (request.action) {
    case 'status': {
      return statusResult(service.owned(request.runId, caller, 'status'));
    }
    case 'result': {
      return resultAction(service, caller, request, signal);
    }
    case 'cancel': {
      if (service.owned(request.runId, caller, 'cancel') === undefined) {
        return refusalResult(refusal('run_not_found'));
      }
      service.cancel(request.runId);
      return statusResult(service.owned(request.runId, caller, 'cancel'));
    }
    case 'send': {
      const outcome = service.send(request.runId, caller, request.message);
      return 'refusal' in outcome
        ? refusalResult(outcome.refusal)
        : projection({ ...projectHarnessAcknowledgement(outcome.record, { message: request.message }) });
    }
    case 'answer': {
      const outcome = service.answer(request.runId, caller, request.questionId, request.answer);
      return 'refusal' in outcome
        ? refusalResult(outcome.refusal)
        : projection({
          ...projectHarnessAcknowledgement(outcome.record, {
            questionId: request.questionId,
            answer: request.answer,
          }),
        });
    }
    case 'progress': {
      const outcome = service.progress(request.runId, caller, request.message);
      return 'refusal' in outcome
        ? refusalResult(outcome.refusal)
        : projection({ ...projectHarnessAcknowledgement(outcome.record, { message: request.message }) });
    }
    case 'complete': {
      const outcome = service.complete(request.runId, caller, request.answer);
      return 'refusal' in outcome
        ? refusalResult(outcome.refusal)
        : projection({ ...projectRunResult(outcome.record) });
    }
  }
}

// The run resource's read: the result action's ownership lookup and projection with no wait, so the
// MCP resource and the tool surface cannot disagree. A missing caller, an unknown run, and a run
// owned by another incarnation all produce the same refusal.
export function runResourceResult(service: RunService, caller: RunCaller | undefined, runId: string): ToolResult {
  const record = caller === undefined ? undefined : service.owned(runId, caller, 'result');
  return record === undefined
    ? refusalResult(refusal('run_not_found'))
    : projection({ ...projectRunResult(record) });
}
