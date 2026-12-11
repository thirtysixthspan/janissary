import { invalidLaunch, type LaunchRefusal } from './admission.js';
import { runOpenCodeApi, type OpenCodeApiRunner } from './opencode-api.js';

const OPEN_CODE_SESSION_WAIT_MS = 10_000;
const OPEN_CODE_SESSION_POLL_MS = 100;

// What the private session reports back: the selected model and, when one was selected, its
// variant. The variant is OpenCode's own name for the effort level.
export type OpenCodeSessionSnapshot = Readonly<{ model: string; variant?: string }>;

// The private session surface this adapter needs: apply a model selection to the session and
// read the session's effective model back. There is no variant enumeration to consult; the
// installed OpenCode answers its model list empty against a live standalone session, so the
// switch and the read-back are the only evidence selection can rely on.
export type OpenCodeSession = Readonly<{
  apply: (model: string, variant: string | undefined) => Promise<boolean>;
  measured: () => Promise<OpenCodeSessionSnapshot | undefined>;
}>;

export type OpenCodeSelection = Readonly<{ model: string; variant?: string }>;

export type OpenCodeSelectionOutcome =
  | Readonly<{ selection: OpenCodeSelection }>
  | Readonly<{ refusal: LaunchRefusal }>;

// The one decision every OpenCode model selection goes through: the application must be
// accepted, and the session itself must report the requested model back. Janissary's own launch
// record is not evidence that the provider took it. A requested effort is applied as the model's
// variant but neither checked against a variant list nor read back: like an interactive launch,
// OpenCode decides what a variant it does not offer means. The switch answers only success or
// failure, so a refused switch names every value it was given.
export async function selectOpenCodeSession(
  session: OpenCodeSession,
  model: string,
  effort: string | undefined,
): Promise<OpenCodeSelectionOutcome> {
  if (!(await session.apply(model, effort))) {
    const withEffort = effort === undefined ? '' : ` with effort "${effort}"`;
    return { refusal: invalidLaunch(`OpenCode refused model "${model}"${withEffort}.`) };
  }
  const measured = await session.measured();
  if (measured === undefined || measured.model !== model) {
    return { refusal: invalidLaunch(`OpenCode did not apply the requested model "${model}".`) };
  }
  return { selection: { model, ...(effort !== undefined && { variant: effort }) } };
}

// The wait around session discovery. The child's TUI creates its private session shortly after
// the PTY starts, so an empty first probe is ordinary. The run's abort signal and the child
// terminal's lifetime end the wait early, and a bounded deadline keeps a TUI that never creates a
// session from hanging the run. Tests inject the clock and sleep to drive both deterministically.
export type OpenCodeSessionWait = Readonly<{
  signal?: AbortSignal;
  settled?: () => boolean;
  // The session created for this launch before the child spawned. When given, selection
  // addresses it directly instead of discovering the child's session.
  sessionId?: string;
  since?: number;
  now?: () => number;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  deadlineMs?: number;
  intervalMs?: number;
}>;

// What session discovery needs from the child's host: the live terminal that hosts its private
// session and the directory its harness runs in. The local launch reads both from the child's tab
// and PTY; the far host reads them from its process table and the run clone.
export type OpenCodeSessionHost = Readonly<{
  terminalIdFor: (label: string) => string | undefined;
  cwdOf: (label: string) => string | undefined;
}>;

// Create the child's session before its TUI spawns. The TUI persists a session only when the
// first prompt is submitted, so a launch that must select before delivering that prompt creates
// the session itself and launches the TUI attached to it (`-s <id>`); selection then addresses
// the known id instead of waiting for a session no prompt has created yet.
export async function createOpenCodeSession(
  run: OpenCodeApiRunner,
  cwd: string,
  signal?: AbortSignal,
): Promise<string | undefined> {
  const result = await run(['session.create', '--data', '{}'], cwd, signal);
  if (!result.ok) return undefined;
  return text(record(record(result.data)?.data)?.id);
}

// Create the session only when the launch needs one for selection, answering undefined when it
// does not or when creation fails, so callers fall back to discovering the child's session.
export async function createOpenCodeSessionIf(
  run: OpenCodeApiRunner,
  cwd: string,
  needed: boolean,
  signal?: AbortSignal,
): Promise<string | undefined> {
  if (!needed) return undefined;
  try {
    return await createOpenCodeSession(run, cwd, signal);
  } catch {
    return undefined;
  }
}

// The adapter for one delegated child. It resolves the child's live terminal first, then its
// working directory, and only then waits for the private session: a child with no running
// terminal has no session to select into.
export async function openCodeSessionFor(
  host: OpenCodeSessionHost,
  label: string,
  run: OpenCodeApiRunner = runOpenCodeApi,
  wait: OpenCodeSessionWait = {},
): Promise<OpenCodeSession | undefined> {
  if (host.terminalIdFor(label) === undefined) return undefined;
  const cwd = host.cwdOf(label);
  if (cwd === undefined) return undefined;
  const sessionId = wait.sessionId ?? await discoverSessionId(host, label, run, cwd, wait);
  if (sessionId === undefined) return undefined;
  return {
    apply: (model, variant) => applyModel(run, cwd, sessionId, model, variant, wait.signal),
    measured: () => measuredModel(run, cwd, sessionId, wait.signal),
  };
}

// A short pause that ends early when the run's signal aborts, so a cancelled run stops probing at
// once rather than at the next interval.
function abortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted === true) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(finish, ms);
    function finish(): void {
      clearTimeout(timer);
      signal?.removeEventListener('abort', finish);
      resolve();
    }
    signal?.addEventListener('abort', finish, { once: true });
  });
}

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

function records(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.flatMap((entry) => {
      const item = record(entry);
      return item === undefined ? [] : [item];
    })
    : [];
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined;
}

function modelRef(value: Record<string, unknown> | undefined): string | undefined {
  const provider = text(value?.providerID);
  const id = text(value?.id);
  return provider === undefined || id === undefined ? undefined : `${provider}/${id}`;
}

// A Janissary OpenCode model id is `provider/model`, which is exactly the pair the session API
// takes apart.
function splitModel(model: string): { providerID: string; id: string } | undefined {
  const slash = model.indexOf('/');
  if (slash <= 0 || slash === model.length - 1) return undefined;
  return { providerID: model.slice(0, slash), id: model.slice(slash + 1) };
}

// The child's own session, not a sibling's: a delegated child gets a fresh workspace, so the
// newest top-level session created in that directory since the run started is the one its TUI
// opened. The bounds match OpencodePoller.resolve: a top-level session only, created at or after
// the run's start instant, newest first.
async function discoverSessionId(
  host: OpenCodeSessionHost,
  label: string,
  run: OpenCodeApiRunner,
  cwd: string,
  wait: OpenCodeSessionWait,
): Promise<string | undefined> {
  const now = wait.now ?? Date.now;
  const deadline = now() + (wait.deadlineMs ?? OPEN_CODE_SESSION_WAIT_MS);
  const since = wait.since ?? now();
  const sleep = wait.sleep ?? abortableSleep;
  for (;;) {
    if (host.terminalIdFor(label) === undefined) return undefined;
    if (wait.signal?.aborted === true || wait.settled?.() === true) return undefined;
    const sessionId = await discoverSessionIdOnce(run, cwd, since, wait.signal);
    if (sessionId !== undefined) return sessionId;
    if (now() >= deadline) return undefined;
    await sleep(wait.intervalMs ?? OPEN_CODE_SESSION_POLL_MS, wait.signal);
  }
}

async function discoverSessionIdOnce(
  run: OpenCodeApiRunner,
  cwd: string,
  since: number,
  signal: AbortSignal | undefined,
): Promise<string | undefined> {
  const result = await run(['session.list'], cwd, signal);
  if (!result.ok) return undefined;
  const sessions = records(record(result.data)?.data)
    .filter((session) => text(record(session.location)?.directory) === cwd)
    .filter((session) => !hasParent(session))
    .filter((session) => created(session) >= since)
    .toSorted((left, right) => created(right) - created(left));
  return text(sessions[0]?.id);
}

// The session API marks a subagent's session with its parent's id; an absent or empty value is
// top-level, the same bound the transcript poller applies to SQLite's parent_id column.
function hasParent(session: Record<string, unknown>): boolean {
  const parent = session.parentID;
  return parent !== undefined && parent !== null && parent !== '';
}

function created(session: Record<string, unknown>): number {
  const value = record(session.time)?.created;
  return typeof value === 'number' ? value : 0;
}

async function applyModel(
  run: OpenCodeApiRunner,
  cwd: string,
  sessionId: string,
  model: string,
  variant: string | undefined,
  signal: AbortSignal | undefined,
): Promise<boolean> {
  const parts = splitModel(model);
  if (parts === undefined) return false;
  const body = JSON.stringify({ model: { ...parts, ...(variant !== undefined && { variant }) } });
  const result = await run(['session.switchModel', '--param', `sessionID=${sessionId}`, '--data', body], cwd, signal);
  return result.ok;
}

async function measuredModel(
  run: OpenCodeApiRunner,
  cwd: string,
  sessionId: string,
  signal: AbortSignal | undefined,
): Promise<OpenCodeSessionSnapshot | undefined> {
  const result = await run(['session.get', '--param', `sessionID=${sessionId}`], cwd, signal);
  if (!result.ok) return undefined;
  const model = record(record(record(result.data)?.data)?.model);
  const ref = modelRef(model);
  if (ref === undefined) return undefined;
  const variant = text(model?.variant);
  return { model: ref, ...(variant !== undefined && { variant }) };
}
