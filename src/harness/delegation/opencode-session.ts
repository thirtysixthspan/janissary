import { execFileSync } from 'node:child_process';
import type { Managers } from '../../managers.js';
import { invalidLaunch, type LaunchRefusal } from './admission.js';

const OPEN_CODE_API_TIMEOUT_MS = 10_000;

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

// The adapter for one delegated child. It resolves the terminal attached to the child's tab first,
// then the tab's working directory, and only then discovers the private session: a tab with no
// running terminal has no session to select into.
export function openCodeSessionFor(
  managers: Pick<Managers, 'pty' | 'tab'>,
  label: string,
  run: OpenCodeApiRunner = runOpenCodeApi,
): OpenCodeSession | undefined {
  if (managers.pty.terminalIdFor(label) === undefined) return undefined;
  const cwd = managers.tab.cwdOf(label);
  if (cwd === undefined) return undefined;
  const sessionId = discoverSessionId(run, cwd);
  if (sessionId === undefined) return undefined;
  return {
    variantsFor: (model) => variantsFor(run, cwd, model),
    apply: (model, variant) => applyModel(run, cwd, sessionId, model, variant),
    measured: () => measuredModel(run, cwd, sessionId),
  };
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
// newest top-level session created in that directory is the one its TUI opened.
function discoverSessionId(run: OpenCodeApiRunner, cwd: string): string | undefined {
  const result = run(['session.list'], cwd);
  if (!result.ok) return undefined;
  const sessions = records(record(result.data)?.data)
    .filter((session) => text(record(session.location)?.directory) === cwd)
    .toSorted((left, right) => created(right) - created(left));
  return text(sessions[0]?.id);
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
