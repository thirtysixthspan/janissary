import { z } from 'zod';
import { TTS_DEFAULT_PROVIDER } from '../tts/command.js';
import type { TtsCommand } from '../tts/command.js';
import { TTS_FORMATS } from '../tts/format.js';

export const TTS_TOOL = 'tts';

export const TTS_DESCRIPTION = [
  "Speak text into a WAV or MP3 file in your workspace with action text (the text to speak) or file (a UTF-8 text file in your workspace to read aloud); it answers with the written file's path and duration.",
  'It never plays audio and has no play field.',
  'text example: {"action":"text","text":"Welcome to the demo.","format":"mp3","output":"narration/intro.mp3"}',
].join('\n');

export const TTS_TEXT_REQUIRED = 'text must be a non-empty string for action text.';

export const TTS_PATH_REQUIRED = 'path must be a non-empty string for action file.';

export const TTS_VOICE_CONFLICT = 'Pass voiceName or voiceId, not both.';

const TEXT_ONLY_FIELDS = ['text'];
const FILE_ONLY_FIELDS = ['path'];

function hasAnyField(args: Record<string, unknown>, fields: readonly string[]): boolean {
  return fields.some((field) => Object.hasOwn(args, field));
}

function hasBothVoices(args: Record<string, unknown>): boolean {
  return Object.hasOwn(args, 'voiceName') && Object.hasOwn(args, 'voiceId');
}

export const ttsInputSchema = z.strictObject({
  action: z.enum(['text', 'file']).describe(
    'Required. Use text with the text field, or file with the path field.',
  ),
  text: z.string().optional().describe(
    'For text only, the text to speak, exactly as given.',
  ),
  path: z.string().optional().describe(
    'For file only, a UTF-8 text file in your workspace to read aloud.',
  ),
  provider: z.string().min(1).optional().describe(
    `A provider name or auto. Defaults to ${TTS_DEFAULT_PROVIDER}.`,
  ),
  model: z.string().min(1).optional().describe(
    'A provider model ID. Defaults to the provider default.',
  ),
  voiceName: z.string().min(1).optional().describe(
    'A voice display name, matched case-insensitively. Not with voiceId.',
  ),
  voiceId: z.string().min(1).optional().describe(
    'A provider voice ID. Not with voiceName.',
  ),
  format: z.enum(TTS_FORMATS).optional().describe(
    'wav or mp3. When omitted, inferred from output, otherwise wav.',
  ),
  output: z.string().min(1).optional().describe(
    "A workspace-relative file path ending in the format's extension. Defaults to a new file under .janissary/tts/.",
  ),
}).refine(
  (args) => args.action === 'text' ? !hasAnyField(args, FILE_ONLY_FIELDS) : !hasAnyField(args, TEXT_ONLY_FIELDS),
  { message: 'Fields belonging to the other action are not allowed.' },
).refine(
  (args) => !hasBothVoices(args),
  { message: TTS_VOICE_CONFLICT },
);

export type TtsRequest = z.infer<typeof ttsInputSchema>;

type Args = Record<string, unknown>;
type Refusal = { error: string };

function givenString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function nonBlankString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
}

function ttsOptions(args: Args): Omit<TtsCommand, 'kind' | 'text' | 'path'> {
  const model = givenString(args.model);
  const voiceName = givenString(args.voiceName);
  const voiceId = givenString(args.voiceId);
  const format = TTS_FORMATS.find((candidate) => candidate === args.format);
  const output = givenString(args.output);
  return {
    provider: givenString(args.provider) ?? TTS_DEFAULT_PROVIDER,
    ...(model !== undefined && { model }),
    ...(voiceName !== undefined && { voice: { name: voiceName } }),
    ...(voiceId !== undefined && { voice: { id: voiceId } }),
    ...(format !== undefined && { format }),
    ...(output !== undefined && { output }),
    play: false,
  };
}

export function validateTtsArgs(args: Args): TtsCommand | Refusal {
  if (args.action === 'text') {
    const text = nonBlankString(args.text);
    if (text === undefined) return { error: TTS_TEXT_REQUIRED };
    if (hasBothVoices(args)) return { error: TTS_VOICE_CONFLICT };
    return { kind: 'text', text, ...ttsOptions(args) };
  }
  const path = nonBlankString(args.path);
  if (path === undefined) return { error: TTS_PATH_REQUIRED };
  if (hasBothVoices(args)) return { error: TTS_VOICE_CONFLICT };
  return { kind: 'file', path, ...ttsOptions(args) };
}
