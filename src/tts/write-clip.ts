import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { atomicWriteFile } from '../atomic-write.js';
import { createRequestedTargetCheck } from '../file-read/policy.js';
import { mutationFailureLine } from '../file-write/outcome.js';
import type { TtsCommand } from './command.js';
import type { TtsFormat } from './format.js';
import { defaultTtsOutput, resolveTtsOutput } from './output-path.js';

export type TtsClipWrite = { path: string } | { error: string };

type TargetCheck = () => TtsClipWrite;

function outputCheck(root: string, output: string): TargetCheck {
  return () => resolveTtsOutput(root, output);
}

function defaultCheck(root: string, target: string): TargetCheck {
  const relative = path.relative(root, target);
  return () => {
    const reason = createRequestedTargetCheck(root)(relative);
    return reason === undefined ? { path: target } : { error: mutationFailureLine(reason, relative) };
  };
}

function targetCheck(root: string, command: TtsCommand, format: TtsFormat, now: Date): TargetCheck {
  return command.output === undefined
    ? defaultCheck(root, defaultTtsOutput(root, format, now))
    : outputCheck(root, command.output);
}

export function writeTtsClip(
  root: string,
  command: TtsCommand,
  format: TtsFormat,
  now: Date,
  bytes: Uint8Array,
): TtsClipWrite {
  const check = targetCheck(root, command, format, now);
  const planned = check();
  if ('error' in planned) return planned;
  mkdirSync(path.dirname(planned.path), { recursive: true });
  const confirmed = check();
  if ('error' in confirmed) return confirmed;
  atomicWriteFile(confirmed.path, bytes);
  return confirmed;
}
