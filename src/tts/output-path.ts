import { existsSync } from 'node:fs';
import path from 'node:path';
import { mutationFailureLine } from '../file-write/outcome.js';
import { resolveMutationTarget } from '../file-write/target.js';
import type { TtsCommand } from './command.js';
import type { TtsFormat } from './format.js';

export const TTS_OUTPUT_DIRECTORY = path.join('.janissary', 'tts');

type OutputOptions = Pick<TtsCommand, 'format' | 'output'>;

type TtsOutputResolution = { path: string } | { error: string };

function endsWithExtension(output: string, format: TtsFormat): boolean {
  return output.toLowerCase().endsWith(`.${format}`);
}

export function ttsOutputFormat(command: OutputOptions): TtsFormat {
  if (command.format !== undefined) return command.format;
  return command.output !== undefined && endsWithExtension(command.output, 'mp3') ? 'mp3' : 'wav';
}

export function ttsOutputRefusal(command: OutputOptions, format: TtsFormat): string | undefined {
  if (command.output === undefined || endsWithExtension(command.output, format)) return undefined;
  return command.format === undefined
    ? 'TTS: --output must name a .wav or .mp3 file.'
    : `TTS: --output must name a .${format} file.`;
}

export function resolveTtsOutput(root: string, output: string): TtsOutputResolution {
  const target = resolveMutationTarget(root, output);
  return target.ok ? { path: target.value.realPath } : { error: mutationFailureLine(target.reason, output) };
}

function pad(value: number, width = 2): string {
  return String(value).padStart(width, '0');
}

function localStamp(now: Date): string {
  const date = `${pad(now.getFullYear(), 4)}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  return `${date}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

export function defaultTtsOutput(root: string, format: TtsFormat, now: Date): string {
  const directory = path.join(root, TTS_OUTPUT_DIRECTORY);
  const stem = `tts-${localStamp(now)}`;
  let candidate = path.join(directory, `${stem}.${format}`);
  for (let suffix = 2; existsSync(candidate); suffix += 1) {
    candidate = path.join(directory, `${stem}-${suffix}.${format}`);
  }
  return candidate;
}
