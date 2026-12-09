import { waitForCallerAnswer } from '../harness/delegation/caller-question.js';
import type { RunCaller, RunRecord } from '../harness/delegation/run-record.js';
import { runResourceResult } from '../harness/delegation/run-action.js';
import { RunLink } from '../harness/delegation/run-link.js';
import { REMOTE_CALLER_DISCONNECTED_REASON } from '../harness/delegation/refusals.js';
import type { OpenCodeApiRunner } from '../harness/delegation/opencode-api.js';
import { RunService } from '../harness/delegation/run-service.js';
import { createHarnessExecutor } from '../harness/delegation/tool.js';
import type { CatalogReader } from '../mcp/catalog-resource.js';
import type { IncarnationResolver, RunResourceReader } from '../mcp/handler.js';
import type { QuestionArgs } from '../mcp/question-tool.js';
import type { ToolExecutor, ToolIdentity, ToolResult } from '../mcp/tools.js';
import { knownModel, readCatalog, type ModelCatalog } from '../models/catalog-file.js';
import { copyModelCatalog } from '../models/manager-catalog.js';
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
  // The OpenCode API runner the far-side private-session selection reaches. Tests inject a fake;
  // production uses the child's installed CLI.
  openCodeApi?: OpenCodeApiRunner;
  now?: () => string;
  newRunId?: () => string;
}>;

// The identity a remote harness's scoped bearer resolves to. On this host the process id is the
// stable, never-reused identity: one bearer per spawned process, revoked with it. A label alone is
// display data, so an identity without its incarnation resolves no caller at all.
export function remoteCaller(identity?: ToolIdentity): RunCaller | undefined {
  if (identity?.sourceId === undefined || identity.incarnation === undefined) return undefined;
  return { label: identity.sourceId, incarnation: identity.incarnation };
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
  let held: RunRecord | undefined;
  const outcome = await waitForCallerAnswer(service, asker, request, signal, (record, prompt) => {
    announceState(send, record, 'blocked');
    held = record;
    if (remoteTerminal(processes, record.caller.label) === undefined) return false;
    service.callerWrites.for(record.caller, callerTerminalDeps(processes, record.caller)).enqueue(prompt);
    return true;
  });
  if (held !== undefined) announceState(send, held, 'resumed');
  if ('error' in outcome) return { text: outcome.error, isError: true };
  return { text: formatQuestionAnswer(outcome.answer), isError: false };
}

// The run service on the far host, beside the process table and the run-clone lease owner. It is
// the same host-independent service the local server uses; only its launch and terminal adapters
// are the remote ones. Its executor set joins the far-side MCP endpoint, so `harness`, the run
// resource, and caller-targeted questions are answered on the host that owns the run.
export class RemoteDelegation implements ProcessDelegation {
  readonly harness: ToolExecutor;
  readonly callerQuestion: ToolExecutor;
  readonly readRun: RunResourceReader;
  readonly readCatalog: CatalogReader = () => copyModelCatalog(this.catalog);
  readonly incarnationOf: IncarnationResolver = (id) => id;
  readonly questions: PendingQuestions;
  private readonly catalog: ModelCatalog;
  private readonly service: RunService;
  private readonly launch: RemoteRunLaunch;
  private readonly link: RunLink;

  constructor(options: RemoteDelegationOptions) {
    this.questions = options.processes.questions;
    this.catalog = copyModelCatalog(readCatalog(options.projectDir ?? process.cwd()).catalog);
    this.link = new RunLink({
      expire: () => { this.service.cancelAll(REMOTE_CALLER_DISCONNECTED_REASON); },
      pause: () => { this.service.callerWrites.pause(); },
      resume: () => { this.service.callerWrites.resume(); },
    });
    this.service = new RunService({
      ...(options.now !== undefined && { now: options.now }),
      ...(options.newRunId !== undefined && { newRunId: options.newRunId }),
      capabilities: {
        isKnownModel: (harness, model) => knownModel(this.catalog, harness, model),
        // An OpenCode effort is a model variant. This stays empty exactly as the local executor
        // keeps it, so both hosts refuse the effort instead of validating it against half a catalog.
        variantsFor: () => {},
      },
      startRun: (record, launch) => { this.launch.start(record, launch); },
      link: this.link,
    });
    this.launch = new RemoteRunLaunch(this.service, options);
    this.harness = createHarnessExecutor(this.service, remoteCaller);
    this.callerQuestion = (_name, args, signal, identity) =>
      askCaller(this.service, options.processes, options.send, remoteCaller(identity), args as QuestionArgs, signal);
    this.readRun = (runId, identity) => runResourceResult(this.service, remoteCaller(identity), runId);
  }

  processFinished(id: string): void { this.launch.processFinished(id); }

  processClosed(id: string): void { this.launch.processClosed(id); }

  // The process table's link state, which a lost transport and a Detach both report the same way.
  linkChanged(disconnectedAt: number | undefined): void { this.link.changed(disconnectedAt); }

  dispose(): void {
    this.link.dispose();
    this.launch.dispose();
    this.service.dispose();
  }
}
