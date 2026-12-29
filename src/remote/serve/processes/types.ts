import type { HarnessDetection, ResumeHandlers } from './detect.js';
import type { ClientFrame } from '../../protocol-frames.js';
import type { CatalogReader } from '../../../mcp/catalog-resource.js';
import type { HarnessRequest } from '../../../harness/delegation/tool.js';
import type { IncarnationResolver, RunResourceReader } from '../../../mcp/handler.js';
import type { QuestionArgs } from '../../../mcp/question-tool.js';
import type { ToolExecutor, TypedToolExecutor } from '../../../mcp/tools.js';
import type { PendingQuestions } from '../pending-questions.js';

// The remote server's process table. Every remote harness tab, every remote tab's persistent
// shell, every PTY takeover, and every inline terminal card is one entry here — there is no second
// frame family, so there is no second table either.
//
// `pty` mode runs the program in a pseudo-terminal, exactly as the local server does. `pipe` mode
// runs a shell tab's persistent shell with plain pipes: that shell's protocol is sentinel-delimited
// text, and a tty's echo would feed each written command straight back into the reader's buffer and
// match the sentinel before the command had run.
//
// The spawn frame is kept beside the kill so the table can describe itself. An attaching janissary
// knows what it once started but not what survived, and only this side does — so `states()` reads
// the entries that are still here, which is the same fact `kill` and `finish` maintain rather than a
// second record that could disagree with them.
export type ProcessResources = {
  kill: () => void;
  writer: (data: string) => void | false;
  resizer?: (cols: number, rows: number) => void;
  detection?: HarnessDetection;
  browser?: BrowserHandle;
};
export type SpawnFrame = Extract<ClientFrame, { type: 'spawn' }>;
// A delegated child's identity beside its spawn frame: the run it belongs to, the title its
// caller-side tab is projected under, the caller label whose group receives it, and the role
// it was launched with when the run came from a role launch.
export type RemoteChildProcess = { runId: string; title: string; caller: string; role?: string };
export type Entry = ProcessResources & { frame: SpawnFrame; store?: string; child?: RemoteChildProcess };

// The e2e browser a `-b` spawn started on this host, if any. Closing it stops the guard, kills the
// confined Chromium, and removes the browser's scratch workspace — so a harness that exits on its
// own leaves nothing running, exactly as a killed one does.
export type BrowserHandle = { close: () => void } | undefined;

export type McpResultFrame = Extract<ClientFrame, { type: 'mcp-result' }>;

// What the far-side MCP endpoint needs from the run host: the `harness` tool, the
// caller-targeted question handler, the run-resource read, the never-reused incarnation a
// process-scoped bearer resolves to on this host, and the process table's in-flight question
// marks so a waiting harness reports as needing input.
export type FarSideDelegation = Readonly<{
  harness: TypedToolExecutor<HarnessRequest>;
  callerQuestion: TypedToolExecutor<QuestionArgs>;
  readRun: RunResourceReader;
  readCatalog: CatalogReader;
  incarnationOf: IncarnationResolver;
  questions: PendingQuestions;
  // The endpoint owns the roles relay and hands it to the delegation when it is built, since the
  // delegation is constructed before any endpoint exists. Absent on a delegation with no endpoint.
  bindRolesRelay?: (relay: ToolExecutor) => void;
}>;

// The run host's own edges into the process table beside the endpoint wiring: a process that
// finished, a link that came or went, and the whole table going away.
export type ProcessDelegation = FarSideDelegation & Readonly<{
  isOutstanding: (id: string) => boolean;
  processFinished: (id: string) => void;
  processClosed: (id: string) => void;
  linkChanged: (disconnectedAt: number | undefined) => void;
  dispose: () => void;
}>;

// Extra decisions for a process the far side starts itself, as a delegated child: the clone
// directory it runs in, the harness label it identifies as, the memory store it uses, and the
// run continuation that owns its usage-limit resume on this host.
export type RemoteSpawnOptions = Readonly<{
  workspaceDir?: string;
  label?: string;
  memoryId?: string;
  // Set when the process is a delegated child, so the Attach inventory can name it.
  child?: RemoteChildProcess;
  // Redirects the auto-resumer's resume from the client frames to the far-side run continuation.
  resume?: ResumeHandlers;
}>;
