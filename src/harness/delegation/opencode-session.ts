import { execFileSync } from 'node:child_process';
import type { Managers } from '../../managers.js';
import { invalidLaunch, type LaunchRefusal } from './admission.js';

const OPEN_CODE_API_TIMEOUT_MS = 10_000;
const OPEN_CODE_SESSION_WAIT_MS = 10_000;
const OPEN_CODE_SESSION_POLL_MS = 100;

// What the private session reports back: the selected model and, when one was selected, its
// variant. The variant is OpenCode's own name for the effort level.
export type OpenCodeSessionSnapshot = Readonly<{ model: string; variant?: string }>;

// The private session surface this adapter needs. `variantsFor` answers undefined when the
// installed OpenCode cannot enumerate a model's variants at all, which is the missing-capability
// case; an empty list is a supported model with no variants.
export type OpenCodeSession = Readonly<{
  variantsFor: (model: string) => readonly string[] | undefined;
  apply: (model: string, variant: string | undefined) => boolean;
  measured: () => OpenCodeSessionSnapshot | undefined;
}>;

export type OpenCodeSelection = Readonly<{ model: string; variant?: string }>;

export type OpenCodeSelectionOutcome =
  | Readonly<{ selection: OpenCodeSelection }>
  | Readonly<{ refusal: LaunchRefusal }>;

// The one decision every OpenCode model selection goes through: the capability must exist, the
// requested effort must be one of the model's variants, the application must be accepted, and the
// session itself must report the requested combination back. Janissary's own launch record is not
// evidence that the provider took it.
export function selectOpenCodeSession(
  session: OpenCodeSession,
  model: string,
  effort: string | undefined,
): OpenCodeSelectionOutcome {
  const variants = session.variantsFor(model);
  if (variants === undefined) {
    return { refusal: invalidLaunch(`The installed OpenCode cannot enumerate variants for "${model}".`) };
  }
  if (effort !== undefined && !variants.includes(effort)) {
    return { refusal: invalidLaunch(`Unsupported variant "${effort}" for model "${model}".`) };
  }
  if (!session.apply(model, effort)) {
    return { refusal: invalidLaunch(`OpenCode refused model "${model}".`) };
  }
  const measured = session.measured();
  if (measured === undefined || measured.model !== model || (effort !== undefined && measured.variant !== effort)) {
    return { refusal: invalidLaunch('OpenCode did not apply the requested model and effort.') };
  }
  return { selection: { model, ...(effort !== undefined && { variant: effort }) } };
}

export type OpenCodeApiResult = Readonly<{ ok: boolean; data?: unknown }>;

// One request to the private server, run from the child's own directory so the installed CLI finds
// the lock of the server that child started. Tests inject a fake instead of starting OpenCode.
export type OpenCodeApiRunner = (args: readonly string[], cwd: string) => OpenCodeApiResult;

export function runOpenCodeApi(args: readonly string[], cwd: string): OpenCodeApiResult {
  try {
    const output = execFileSync('opencode', ['api', '--standalone', ...args], {
      cwd, encoding: 'utf8', timeout: OPEN_CODE_API_TIMEOUT_MS, stdio: ['ignore', 'pipe', 'ignore'],
    });
    const text = output.trim();
    return { ok: true, ...(text !== '' && { data: JSON.parse(text) as unknown }) };
  } catch {
    return { ok: false };
  }
}

// The wait around session discovery. The child's TUI creates its private session shortly after
// the PTY starts, so an empty first probe is ordinary. The run's abort signal and the child
// terminal's lifetime end the wait early, and a bounded deadline keeps a TUI that never creates a
// session from hanging the run. Tests inject the clock and sleep to drive both deterministically.
export type OpenCodeSessionWait = Readonly<{
  signal?: AbortSignal;
  settled?: () => boolean;
  since?: number;
  now?: () => number;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  deadlineMs?: number;
  intervalMs?: number;
}>;

// The adapter for one delegated child. It resolves the terminal attached to the child's tab first,
// then the tab's working directory, and only then waits for the private session: a tab with no
// running terminal has no session to select into.
export async function openCodeSessionFor(
  managers: Pick<Managers, 'pty' | 'tab'>,
  label: string,
  run: OpenCodeApiRunner = runOpenCodeApi,
  wait: OpenCodeSessionWait = {},
): Promise<OpenCodeSession | undefined> {
  if (managers.pty.terminalIdFor(label) === undefined) return undefined;
  const cwd = managers.tab.cwdOf(label);
  if (cwd === undefined) return undefined;
  const sessionId = await discoverSessionId(managers, label, run, cwd, wait);
  if (sessionId === undefined) return undefined;
  return {
    variantsFor: (model) => variantsFor(run, cwd, model),
    apply: (model, variant) => applyModel(run, cwd, sessionId, model, variant),
    measured: () => measuredModel(run, cwd, sessionId),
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
  managers: Pick<Managers, 'pty'>,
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
    if (managers.pty.terminalIdFor(label) === undefined) return undefined;
    if (wait.signal?.aborted === true || wait.settled?.() === true) return undefined;
    const sessionId = discoverSessionIdOnce(run, cwd, since);
    if (sessionId !== undefined) return sessionId;
    if (now() >= deadline) return undefined;
    await sleep(wait.intervalMs ?? OPEN_CODE_SESSION_POLL_MS, wait.signal);
  }
}

function discoverSessionIdOnce(run: OpenCodeApiRunner, cwd: string, since: number): string | undefined {
  const result = run(['session.list'], cwd);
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

function variantsFor(run: OpenCodeApiRunner, cwd: string, model: string): readonly string[] | undefined {
  const result = run(['model.list'], cwd);
  if (!result.ok) return undefined;
  const match = records(record(result.data)?.data).find((entry) => modelRef(entry) === model);
  if (match === undefined) return undefined;
  if (!Array.isArray(match.variants)) return undefined;
  return records(match.variants).flatMap((variant) => {
    const id = text(variant.id);
    return id === undefined ? [] : [id];
  });
}

function applyModel(
  run: OpenCodeApiRunner,
  cwd: string,
  sessionId: string,
  model: string,
  variant: string | undefined,
): boolean {
  const parts = splitModel(model);
  if (parts === undefined) return false;
  const body = JSON.stringify({ model: { ...parts, ...(variant !== undefined && { variant }) } });
  return run(['session.switchModel', '--param', `sessionID=${sessionId}`, '--data', body], cwd).ok;
}

function measuredModel(run: OpenCodeApiRunner, cwd: string, sessionId: string): OpenCodeSessionSnapshot | undefined {
  const result = run(['session.get', '--param', `sessionID=${sessionId}`], cwd);
  if (!result.ok) return undefined;
  const model = record(record(record(result.data)?.data)?.model);
  const ref = modelRef(model);
  if (ref === undefined) return undefined;
  const variant = text(model?.variant);
  return { model: ref, ...(variant !== undefined && { variant }) };
}
