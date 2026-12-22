import type { Managers } from '../../managers.js';
import type { QuestionArgs } from '../../mcp/question-tool.js';
import { QUESTION_CANCELLED, type QuestionAnswer } from '../../questions.js';
import { validateBatchAnswer, type BatchQuestion } from '../../shared/question-batch.js';
import { refusesQuestionAnswer } from '../../shared/question-choice.js';
import { tabIncarnation } from '../../tab/runtime.js';
import { callerTerminal, callerTerminalGone } from './local-delivery.js';
import type { RunCaller, RunRecord } from './run-record.js';
import type { RunService } from './run-service.js';
import { releaseRunClarification, setRunClarification, transitionRun } from './run-settlement.js';

export const CALLER_QUESTION_NO_RUN = 'audience caller needs a delegated child tab.';
export const CALLER_QUESTION_ENDED = 'The delegated run has ended.';
export const CALLER_QUESTION_UNREACHABLE = 'The delegated caller is not reachable.';

export type CallerQuestionOutcome =
  | Readonly<{ answer: QuestionAnswer }>
  | Readonly<{ error: string }>;

let clarificationSeq = 0;

type Clock = () => string;

function systemClock(): string {
  return new Date().toISOString();
}

// Hold the child's pending question on its run and return the server-generated question ID. A
// second caller-routed question waits for the first to settle, matching the panel's per-tab queue.
export async function beginClarification(
  record: RunRecord,
  request: QuestionArgs,
  resolve: (answer: QuestionAnswer) => void,
  signal: AbortSignal,
  now: Clock = systemClock,
  onRegistered?: (questionId: string) => void,
): Promise<string | undefined> {
  while (record.pendingClarification !== undefined && record.terminalStatus === undefined && !signal.aborted) {
    await new Promise<void>((wake) => {
      const waiters = record.clarificationWaiters ?? new Set<() => void>();
      record.clarificationWaiters = waiters;
      const done = (): void => {
        waiters.delete(done);
        signal.removeEventListener('abort', done);
        wake();
      };
      waiters.add(done);
      signal.addEventListener('abort', done, { once: true });
    });
  }
  if (record.pendingClarification !== undefined || record.terminalStatus !== undefined || signal.aborted) {
    return undefined;
  }
  const questionId = `question-${++clarificationSeq}`;
  const held = setRunClarification(record, {
    questionId,
    question: request.kind === 'batch'
      ? request.questions.map((item) => item.question).join(' / ')
      : request.question,
    arguments: request,
    resolve,
  }, now());
  if (!held) return undefined;
  record.roleWalk?.report({ kind: 'clarification' });
  // A pending caller question is the run's waiting_for_input state: delivery stays blocked even
  // when the child's screen looks idle.
  transitionRun(record, { status: 'waiting_for_input', now: now() }, () => {
    onRegistered?.(questionId);
  });
  return questionId;
}

// Leaving the pending state returns the run to running; a settled run keeps its outcome.
function resumeAfterClarification(record: RunRecord, now: Clock): void {
  if (record.status === 'waiting_for_input') transitionRun(record, { status: 'running', now: now() });
}

// Clear the pending entry and release its waiting call. The answer path passes the validated
// answer; an abort, a failed delivery, or an ended run leaves the default cancellation.
export function endClarification(
  record: RunRecord,
  questionId: string,
  answer: QuestionAnswer = QUESTION_CANCELLED,
  now: Clock = systemClock,
): void {
  if (record.pendingClarification?.questionId !== questionId) return;
  releaseRunClarification(record, answer, now());
  resumeAfterClarification(record, now);
}

function stringList(value: unknown[]): value is string[] {
  return value.every((item) => typeof item === 'string');
}

// A batch answer is the JSON text of the id-keyed object the panel submits, so the same
// validateBatchAnswer check applies before anything settles.
function batchAnswer(questions: BatchQuestion[], answer: string): Record<string, string | string[]> | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(answer);
  } catch {
    return undefined;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return undefined;
  const answers = Object.create(null) as Record<string, string | string[]>;
  for (const [id, value] of Object.entries(parsed)) {
    if (typeof value === 'string' || (Array.isArray(value) && stringList(value))) answers[id] = value;
    else return undefined;
  }
  return validateBatchAnswer(questions, answers) ? answers : undefined;
}

// The caller's answer to the one pending question: the ID must match, and the value must pass the
// same per-kind or batch check the panel applies before anything settles.
export function answerClarification(
  record: RunRecord,
  questionId: string,
  answer: string,
  now: Clock = systemClock,
): boolean {
  const pending = record.pendingClarification;
  if (pending === undefined || pending.questionId !== questionId) return false;
  const request = pending.arguments;
  let validated: QuestionAnswer | undefined;
  if (request.kind === 'batch') {
    validated = batchAnswer(request.questions, answer);
  } else {
    const refused = refusesQuestionAnswer(request.kind, request.options, request.choices ?? [], request.max, answer);
    validated = refused ? undefined : answer;
  }
  if (validated === undefined) return false;
  if (!releaseRunClarification(record, validated, now())) return false;
  resumeAfterClarification(record, now);
  return true;
}

// The fields the caller needs to answer with the existing `answer` action. The tab is left out:
// the caller already knows which child asked, and the run ID names it.
function questionFields(request: QuestionArgs): Record<string, unknown> {
  if (request.kind === 'batch') return { kind: 'batch', questions: request.questions };
  return {
    kind: request.kind,
    question: request.question,
    ...(request.options !== undefined && { options: request.options }),
    ...(request.choices !== undefined && { choices: request.choices }),
    ...(request.defaultOption !== undefined && { defaultOption: request.defaultOption }),
    ...(request.defaultOptions !== undefined && { defaultOptions: request.defaultOptions }),
    ...(request.max !== undefined && { max: request.max }),
  };
}

// One structured prompt carrying everything the caller's answer needs: the run and question IDs,
// the kind, the question text, and the option fields.
export function callerQuestionPrompt(record: RunRecord, questionId: string, request: QuestionArgs): string {
  return [
    `Delegated question ${questionId} from ${record.childLabel ?? 'a child'} (run ${record.runId}):`,
    JSON.stringify(questionFields(request)),
    `Answer with the harness tool: {"action":"answer","runId":"${record.runId}","questionId":"${questionId}","answer":"<your answer>"}`,
  ].join('\n');
}

// Deliver into the caller's own terminal through the caller terminal's shared write queue, so the
// question never shares a paste-and-submit with an event from any run of that caller. The recorded
// incarnation must still own the tab, so a reused label never receives a question meant for an
// ended session.
function deliver(
  managers: Managers, service: RunService, caller: RunCaller, text: string, onFailure: () => void,
): boolean {
  const tab = managers.tab.byLabel(caller.label);
  if (tab === undefined || tabIncarnation(tab) !== caller.incarnation) return false;
  const ptyId = managers.pty.terminalIdFor(tab.label);
  if (ptyId === undefined) return false;
  service.callerWrites.for(caller, {
    pty: managers.pty,
    terminal: () => callerTerminal(caller, managers),
    gone: () => callerTerminalGone(caller, managers),
  }).enqueue(text, onFailure);
  return true;
}

export type CallerDeliver = (record: RunRecord, prompt: string, onFailure: () => void) => boolean;

// The wait shared by the local and far-side adapters: find the asking child's run, hold its
// question, deliver the prompt through the adapter, and resolve with the answer, the cancellation,
// or the reason it could not be asked. An abort that lands while the prompt is being delivered
// still clears the pending question before the wait resolves.
export async function waitForCallerAnswer(
  service: RunService,
  asker: RunCaller | undefined,
  request: QuestionArgs,
  signal: AbortSignal,
  deliverPrompt: CallerDeliver,
): Promise<CallerQuestionOutcome> {
  const record = asker === undefined ? undefined : service.clarificationTarget(asker);
  if (record === undefined) return { error: CALLER_QUESTION_NO_RUN };
  if (signal.aborted) return { answer: QUESTION_CANCELLED };
  let settle: (outcome: CallerQuestionOutcome) => void = () => {};
  // The web project typechecks this shared module with an ES2023 library, which predates
  // Promise.withResolvers.
  // eslint-disable-next-line unicorn/prefer-promise-with-resolvers
  const outcome = new Promise<CallerQuestionOutcome>((resolve) => { settle = resolve; });
  const questionId = await beginClarification(record, request, (answer) => {
    settle({ answer });
  }, signal, undefined, (id) => {
    const fail = (): void => {
      if (record.pendingClarification?.questionId !== id) return;
      if (!signal.aborted) settle({ error: CALLER_QUESTION_UNREACHABLE });
      endClarification(record, id);
    };
    if (!deliverPrompt(record, callerQuestionPrompt(record, id, request), fail)) fail();
  });
  if (questionId === undefined) {
    if (signal.aborted) return { answer: QUESTION_CANCELLED };
    return { error: record.terminalStatus === undefined ? CALLER_QUESTION_UNREACHABLE : CALLER_QUESTION_ENDED };
  }
  const onAbort = (): void => { endClarification(record, questionId); };
  if (signal.aborted) onAbort();
  else signal.addEventListener('abort', onAbort, { once: true });
  try {
    return await outcome;
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
}

// Route one child's question to its immediate caller and wait for the answer. The child's own tab
// is not involved, so no panel opens; the pending entry lives on the run and its resolver is
// released by an answer, an abort, or the run ending.
export async function askCaller(
  managers: Managers,
  service: RunService,
  asker: RunCaller,
  request: QuestionArgs,
  signal: AbortSignal,
): Promise<CallerQuestionOutcome> {
  return waitForCallerAnswer(service, asker, request, signal,
    (record, prompt, onFailure) => deliver(managers, service, record.caller, prompt, onFailure));
}
