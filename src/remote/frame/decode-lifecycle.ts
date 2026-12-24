import { decodeCloned, decodeOrigin } from './decode-root.js';
import {
  malformed, nonEmptyString, optionalNonEmptyString, positiveInteger, type DecodeResult,
} from './decode-shared.js';
import { isShellMarkerNonce } from '../../value-guards.js';
import { optionalModelAndEffort } from '../../harness/identity-env.js';
import { isKeepAliveSetting, type KeepAliveSetting } from '../../harness/keep-alive-setting.js';

// The decoders for the frames that run and end one remote session's process — attach, spawn, the
// addressed data and resize in between, the two ways it stops, and the workspace outcome it reports.
// In their own module the way the other `decode-*.ts` families are, so `decode.ts` is
// left holding only the dispatcher and the frames that have no family of their own.

function decodeLaunch(value: unknown): undefined | false | { shell?: string; args?: string[] } {
  if (value === undefined) return undefined;
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  const launch: { shell?: string; args?: string[] } = {};
  if (record.shell !== undefined) {
    if (typeof record.shell !== 'string') return false;
    launch.shell = record.shell;
  }
  if (record.args !== undefined) {
    if (!Array.isArray(record.args)) return false;
    const args: string[] = [];
    for (const argument of record.args) {
      if (typeof argument !== 'string') return false;
      args.push(argument);
    }
    launch.args = args;
  }
  return launch;
}

function decodeKeepAliveSetting(value: unknown): KeepAliveSetting | undefined | false {
  if (value === undefined) return undefined;
  if (!isKeepAliveSetting(value)) return false;
  return {
    minutes: value.minutes,
    ...(value.limitMinutes !== undefined && { limitMinutes: value.limitMinutes }),
  };
}

function decodeEnv(value: unknown): Record<string, string> | undefined | false {
  if (value === undefined) return undefined;
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const env = Object.create(null) as Record<string, string>;
  for (const [key, item] of Object.entries(value)) {
    if (typeof item !== 'string') return false;
    env[key] = item;
  }
  return env;
}

export function decodeAttach(record: Record<string, unknown>): DecodeResult {
  const { session, restore, terminate } = record;
  const origin = decodeOrigin(record.origin);
  if (typeof session !== 'string' || !/^[a-f\d-]{36}$/.test(session)
    || !(restore === undefined || typeof restore === 'boolean') || origin === false
    || !(terminate === undefined || terminate === true)) return malformed('attach');
  return {
    type: 'attach', session,
    ...(restore !== undefined && { restore }),
    ...(origin !== undefined && { origin }),
    ...(terminate && { terminate }),
  };
}

export function decodeAttachResult(record: Record<string, unknown>): DecodeResult {
  const { accepted, truncated, mcpPending } = record;
  if (typeof accepted !== 'boolean') return malformed('attach-result');
  if (truncated !== undefined && typeof truncated !== 'boolean') return malformed('attach-result');
  if (mcpPending !== undefined && (!Array.isArray(mcpPending) || !mcpPending.every(nonEmptyString))) {
    return malformed('attach-result');
  }
  return {
    type: 'attach-result', accepted,
    ...(truncated !== undefined && { truncated }),
    ...(mcpPending !== undefined && { mcpPending }),
  };
}

function mcpFieldsValid(mcp: unknown, scope: unknown): boolean {
  return (mcp === undefined || typeof mcp === 'boolean') && optionalNonEmptyString(scope);
}

function optionalBooleansValid(...values: unknown[]): boolean {
  return values.every((value) => value === undefined || typeof value === 'boolean');
}

function shellNonceOf(shell: unknown): unknown {
  const shellRecord = typeof shell === 'object' && shell !== null && !Array.isArray(shell)
    ? shell as Record<string, unknown> : undefined;
  return shellRecord?.nonce;
}

// A shell marker, a launch override, and an env map each belong to a PTY session only.
function ptyOnlyFieldsValid(mode: unknown, shell: unknown, shellNonce: unknown, launch: unknown, env: unknown): boolean {
  if (shell !== undefined && !isShellMarkerNonce(shellNonce)) return false;
  return mode === 'pty' || (shell === undefined && launch === undefined && env === undefined);
}

export function decodeSpawn(record: Record<string, unknown>): DecodeResult {
  const { id, program, command, mode, harness, model, effort, cols, rows, offline, agentName, browser, autoApprove, autoResume, mcp, mcpScope, memory, shell, cwd } = record;
  const keepAlive = decodeKeepAliveSetting(record.keepAlive);
  const launch = decodeLaunch(record.launch);
  const env = decodeEnv(record.env);
  const shellNonce = shellNonceOf(shell);
  if (!nonEmptyString(id) || !nonEmptyString(program) || !nonEmptyString(command)
    || !(mode === 'pty' || mode === 'pipe') || !optionalNonEmptyString(harness)
    || !optionalNonEmptyString(model) || !optionalNonEmptyString(effort)
    || !positiveInteger(cols) || !positiveInteger(rows)
    || !optionalBooleansValid(offline, browser, autoApprove, autoResume)
    || keepAlive === false
    || !mcpFieldsValid(mcp, mcpScope)
    || !(memory === undefined || typeof memory === 'boolean')
    || !optionalNonEmptyString(cwd) || launch === false || env === false
    || !ptyOnlyFieldsValid(mode, shell, shellNonce, launch, env)
    || !optionalNonEmptyString(agentName)) return malformed('spawn');
  return {
    type: 'spawn', id, program, command, mode, cols, rows,
    ...(harness !== undefined && { harness }),
    ...optionalModelAndEffort(model, effort),
    ...(offline !== undefined && { offline: offline as boolean }),
    ...(browser !== undefined && { browser: browser as boolean }),
    ...(autoApprove !== undefined && { autoApprove: autoApprove as boolean }),
    ...(autoResume !== undefined && { autoResume: autoResume as boolean }),
    ...(keepAlive !== undefined && { keepAlive }),
    ...(mcp !== undefined && { mcp: mcp as boolean }),
    ...(mcpScope !== undefined && { mcpScope: mcpScope as string }),
    ...(memory !== undefined && { memory }),
    ...(shell !== undefined && { shell: { nonce: shellNonce as string } }),
    ...(cwd !== undefined && { cwd }),
    ...(launch !== undefined && { launch }),
    ...(env !== undefined && { env }),
    ...(agentName !== undefined && { agentName }),
  };
}

export function decodeAddressedData(type: 'input' | 'output', record: Record<string, unknown>): DecodeResult {
  if (!nonEmptyString(record.id) || typeof record.data !== 'string') return malformed(type);
  return { type, id: record.id, data: Buffer.from(record.data, 'base64').toString('utf8') };
}

export function decodeResize(record: Record<string, unknown>): DecodeResult {
  if (!nonEmptyString(record.id) || !positiveInteger(record.cols) || !positiveInteger(record.rows)) {
    return malformed('resize');
  }
  return { type: 'resize', id: record.id, cols: record.cols, rows: record.rows };
}

export function decodeKill(record: Record<string, unknown>): DecodeResult {
  return nonEmptyString(record.id) ? { type: 'kill', id: record.id } : malformed('kill');
}

export function decodeBrowserExited(record: Record<string, unknown>): DecodeResult {
  if (!nonEmptyString(record.id) || !optionalNonEmptyString(record.message)) return malformed('browser-exited');
  return record.message === undefined
    ? { type: 'browser-exited', id: record.id }
    : { type: 'browser-exited', id: record.id, message: record.message };
}

export function decodeBrowserStarted(record: Record<string, unknown>): DecodeResult {
  return nonEmptyString(record.id) ? { type: 'browser-started', id: record.id } : malformed('browser-started');
}

// How long the host took to provision the workspace, when it says: a finite, non-negative count of
// milliseconds. A host running an older janus sends none.
function optionalDuration(value: unknown): value is number | undefined {
  return value === undefined || (typeof value === 'number' && Number.isFinite(value) && value >= 0);
}

export function decodeWorkspaceReady(record: Record<string, unknown>): DecodeResult {
  const { dir, home, notice, cleaned, elapsedMs } = record;
  const cloned = decodeCloned(record.cloned);
  if (!nonEmptyString(dir) || !optionalNonEmptyString(home) || !optionalNonEmptyString(notice) || !optionalNonEmptyString(cleaned)
    || cloned === false || !optionalDuration(elapsedMs)) return malformed('workspace-ready');
  return {
    type: 'workspace-ready', dir,
    ...(home !== undefined && { home }),
    ...(notice !== undefined && { notice }),
    ...(cleaned !== undefined && { cleaned }),
    ...(cloned !== undefined && { cloned }),
    ...(elapsedMs !== undefined && { elapsedMs }),
  };
}

export function decodeWorkspaceFailed(record: Record<string, unknown>): DecodeResult {
  return nonEmptyString(record.message)
    ? { type: 'workspace-failed', message: record.message }
    : malformed('workspace-failed');
}

// `path` and `reason` travel together or not at all: one without the other describes neither a
// running label nor a failed removal.
export function decodeNameInUse(record: Record<string, unknown>): DecodeResult {
  const { label, path, reason } = record;
  if (!nonEmptyString(label) || !optionalNonEmptyString(path) || !optionalNonEmptyString(reason)
    || (path === undefined) !== (reason === undefined)) return malformed('name-in-use');
  return path === undefined || reason === undefined
    ? { type: 'name-in-use', label }
    : { type: 'name-in-use', label, path, reason };
}

export function decodeExit(record: Record<string, unknown>): DecodeResult {
  if (!nonEmptyString(record.id) || typeof record.exitCode !== 'number' || !Number.isSafeInteger(record.exitCode)) {
    return malformed('exit');
  }
  return { type: 'exit', id: record.id, exitCode: record.exitCode };
}

export function decodeTranscript(record: Record<string, unknown>): DecodeResult {
  if (!Array.isArray(record.blocks) || record.blocks.some((block) => typeof block !== 'string')
    || (record.error !== undefined && typeof record.error !== 'string')
    || !optionalNonEmptyString(record.id)) {
    return malformed('transcript');
  }
  return {
    type: 'transcript',
    blocks: record.blocks.map((block) => Buffer.from(block, 'base64').toString('utf8')),
    ...(optionalNonEmptyString(record.id) && { id: record.id }),
    ...(typeof record.error === 'string' && { error: record.error }),
  };
}
