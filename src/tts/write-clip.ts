import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { atomicWriteFile } from '../atomic-write.js';
import { runFileOperation } from '../file-navigator/file-operation-result.js';
import { createRequestedTargetCheck } from '../file-read/policy.js';
import { mutationFailureLine } from '../file-write/outcome.js';
import type { TtsCommand } from './command.js';
import type { TtsFormat } from './format.js';
import { defaultTtsOutput, resolveTtsOutput } from './output-path.js';

export type TtsClipWrite = { path: string } | { error: string };

type TargetCheck = () => TtsClipWrite;

type Target = { check: TargetCheck; shown: string };

function outputTarget(root: string, output: string): Target {
  return { check: () => resolveTtsOutput(root, output), shown: output };
}

function defaultTarget(root: string, target: string): Target {
  const relative = path.relative(root, target);
  const check = (): TtsClipWrite => {
    const reason = createRequestedTargetCheck(root)(relative);
    return reason === undefined ? { path: target } : { error: mutationFailureLine(reason, relative) };
  };
  return { check, shown: relative };
}

function clipTarget(root: string, command: TtsCommand, format: TtsFormat, now: Date): Target {
  return command.output === undefined
    ? defaultTarget(root, defaultTtsOutput(root, format, now))
    : outputTarget(root, command.output);
}

function failedOperation(operation: () => void, shown: string): TtsClipWrite | undefined {
  const result = runFileOperation(operation);
  return result.ok ? undefined : { error: mutationFailureLine(result.reason, shown) };
}

export function writeTtsClip(
  root: string,
  command: TtsCommand,
  format: TtsFormat,
  now: Date,
  bytes: Uint8Array,
): TtsClipWrite {
  const { check, shown } = clipTarget(root, command, format, now);
  const planned = check();
  if ('error' in planned) return planned;
  const created = failedOperation(() => mkdirSync(path.dirname(planned.path), { recursive: true }), shown);
  if (created !== undefined) return created;
  const confirmed = check();
  if ('error' in confirmed) return confirmed;
  return failedOperation(() => { atomicWriteFile(confirmed.path, bytes); }, shown) ?? confirmed;
}
