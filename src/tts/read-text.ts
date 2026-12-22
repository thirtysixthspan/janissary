import { readWorkspaceText } from '../file-read/read.js';
import type { TtsCommand } from './command.js';

export type TtsTextResult = { text: string } | { error: string };

export function ttsText(root: string, command: TtsCommand): TtsTextResult {
  if (command.kind === 'text') return { text: command.text };
  const read = readWorkspaceText(root, command.path);
  if ('error' in read) return read;
  if (read.text.trim() === '') return { error: `TTS: nothing to speak in ${command.path}.` };
  return { text: read.text };
}
