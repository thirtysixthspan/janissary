import {
  CALLER_QUESTION_ENDED,
  CALLER_QUESTION_NO_RUN,
  CALLER_QUESTION_UNREACHABLE,
  beginClarification,
  callerQuestionPrompt,
  endClarification,
} from '../harness/delegation/caller-question.js';
import type { RunCaller, RunRecord } from '../harness/delegation/run-record.js';
import { runResourceResult } from '../harness/delegation/run-action.js';
import { RunService } from '../harness/delegation/run-service.js';
import { createHarnessExecutor } from '../harness/delegation/tool.js';
import type { IncarnationResolver, RunResourceReader } from '../mcp/handler.js';
import type { QuestionArgs } from '../mcp/question-tool.js';
import type { ToolExecutor, ToolIdentity, ToolResult } from '../mcp/tools.js';
import { knownModel, readCatalog } from '../models/catalog-file.js';
import { QUESTION_CANCELLED, type QuestionAnswer } from '../questions.js';
import { formatQuestionAnswer } from '../shared/question-choice.js';
import { RemoteRunLaunch, type RunCloneLeaseOwner } from './serve-delegation-launch.js';
import { callerTerminalDeps, remoteTerminal } from './serve-delegation-terminal.js';
import type { PendingQuestions } from './serve-pending-questions.js';
import type { ServerFrame } from './protocol-frames.js';
import type { ProcessDelegation } from './serve-processes-types.js';
import type { RemoteProcesses } from './serve-processes.js';

export type RemoteDelegationOptions = Readonly<{
  processes: RemoteProcesses;
  runClones: RunCloneLeaseOwner;
  send: (frame: ServerFrame) => void;
  // The far host's project directory, whose `.janissary/known-models.json` override applies here.
  // Defaults like `ModelCatalogManager` does when no directory is supplied.
  projectDir?: string;
  now?: () => string;
  newRunId?: () => string;
}>;

// The identity a remote harness's scoped bearer resolves to. On this host the process id is the
// stable, never-reused identity: one bearer per spawned process, revoked with it.
export function remoteCaller(identity?: ToolIdentity): RunCaller | undefined {
  if (identity?.sourceId === undefined) return undefined;
  return { label: identity.sourceId, incarnation: identity.incarnation ?? identity.sourceId };
}

// One lifecycle edge for the projected child tab on the caller's side. The run's authoritative
// state never travels with them.
function announceState(send: (frame: ServerFrame) => void, record: RunRecord, state: 'blocked' | 'resumed'): void {
  const id = record.childProcessId;
  if (id === undefined || record.terminalStatus !== undefined) return;
  send({ type: 'child-state', id, runId: record.runId, state });
}

// The far-side answer to a caller-targeted question: hold the question on the run, write its
// prompt into the caller's own terminal on this host, and wait for the caller's `answer` action to
// release it. Ordinary questions never reach here; they keep the existing relay.
async function askCaller(
  service: RunService,
  processes: RemoteProcesses,
  send: (frame: ServerFrame) => void,
  asker: RunCaller | undefined,
  request: QuestionArgs,
  signal: AbortSignal,
): Promise<ToolResult> {
  if (asker === undefined) return { text: CALLER_QUESTION_NO_RUN, isError: true };
  const record = service.clarificationTarget(asker);
  if (record === undefined) return { text: CALLER_QUESTION_NO_RUN, isError: true };
  if (signal.aborted) return { text: formatQuestionAnswer(QUESTION_CANCELLED), isError: false };
  let settle: (answer: QuestionAnswer) => void = () => {};
  // Promise.withResolvers is not in the configured TypeScript library target.
  // eslint-disable-next-line unicorn/prefer-promise-with-resolvers
  const answer = new Promise<QuestionAnswer>((resolve) => { settle = resolve; });
  const questionId = await beginClarification(record, request, settle, signal);
  if (questionId === undefined) {
    if (signal.aborted) return { text: formatQuestionAnswer(QUESTION_CANCELLED), isError: false };
    const text = record.terminalStatus === undefined ? CALLER_QUESTION_UNREACHABLE : CALLER_QUESTION_ENDED;
    return { text, isError: true };
  }
  announceState(send, record, 'blocked');
  if (remoteTerminal(processes, record.caller.label) === undefined) {
    endClarification(record, questionId);
    announceState(send, record, 'resumed');
    return { text: CALLER_QUESTION_UNREACHABLE, isError: true };
  }
  service.callerWrites.for(record.caller, callerTerminalDeps(processes, record.caller))
    .enqueue(callerQuestionPrompt(record, questionId, request));
  if (signal.aborted) {
    endClarification(record, questionId);
    announceState(send, record, 'resumed');
    return { text: formatQuestionAnswer(QUESTION_CANCELLED), isError: false };
  }
  const onAbort = (): void => { endClarification(record, questionId); };
  signal.addEventListener('abort', onAbort, { once: true });
  try {
    return { text: formatQuestionAnswer(await answer), isError: false };
  } finally {
    signal.removeEventListener('abort', onAbort);
    announceState(send, record, 'resumed');
  }
}

// The run service on the far host, beside the process table and the run-clone lease owner. It is
// the same host-independent service the local server uses; only its launch and terminal adapters
// are the remote ones. Its executor set joins the far-side MCP endpoint, so `harness`, the run
// resource, and caller-targeted questions are answered on the host that owns the run.
export class RemoteDelegation implements ProcessDelegation {
  readonly harness: ToolExecutor;
  readonly callerQuestion: ToolExecutor;
  readonly readRun: RunResourceReader;
  readonly incarnationOf: IncarnationResolver = (id) => id;
  readonly questions: PendingQuestions;
  private readonly service: RunService;
  private readonly launch: RemoteRunLaunch;

  constructor(options: RemoteDelegationOptions) {
    this.questions = options.processes.questions;
    const catalog = readCatalog(options.projectDir ?? process.cwd()).catalog;
    this.service = new RunService({
      ...(options.now !== undefined && { now: options.now }),
      ...(options.newRunId !== undefined && { newRunId: options.newRunId }),
      capabilities: {
        isKnownModel: (harness, model) => knownModel(catalog, harness, model),
        // An OpenCode effort is a model variant. This stays empty exactly as the local executor
        // keeps it, so both hosts refuse the effort instead of validating it against half a catalog.
        variantsFor: () => {},
      },
      startRun: (record, launch) => { this.launch.start(record, launch); },
    });
    this.launch = new RemoteRunLaunch(this.service, options);
    this.harness = createHarnessExecutor(this.service, remoteCaller);
    this.callerQuestion = (_name, args, signal, identity) =>
      askCaller(this.service, options.processes, options.send, remoteCaller(identity), args as QuestionArgs, signal);
    this.readRun = (runId, identity) => runResourceResult(this.service, remoteCaller(identity), runId);
  }

  processFinished(id: string): void { this.launch.processFinished(id); }

  dispose(): void {
    this.launch.dispose();
    this.service.dispose();
  }
}
