import { requireString, stringValue } from './argument-checks.js';
import { descriptorFor } from './operation-types.js';
import { resultDecoders } from './result-decoders.js';
import { nonEmptyString } from '../frame/decode-shared.js';
import { isRecord } from '../../value-guards.js';
import { TTS_FORMATS, type TtsFormat } from '../../tts/format.js';
import type { TtsVoice } from '../../tts/providers/contract.js';

const INVALID_ARGUMENTS = 'Invalid remote filesystem operation arguments.';

type TtsSource = { kind: 'text'; text: string } | { kind: 'file'; path: string };

function optional(value: unknown, check: (value: unknown) => boolean): boolean {
  return value === undefined || check(value);
}

function sourceValue(args: Record<string, unknown>): boolean {
  return (args.kind === 'text' && nonEmptyString(args.text)) || (args.kind === 'file' && nonEmptyString(args.path));
}

function requireSource(args: Record<string, unknown>): TtsSource {
  if (args.kind === 'text' && nonEmptyString(args.text)) return { kind: 'text', text: args.text };
  if (args.kind === 'file' && nonEmptyString(args.path)) return { kind: 'file', path: args.path };
  throw new Error(INVALID_ARGUMENTS);
}

function voiceValue(value: unknown): value is TtsVoice {
  if (!isRecord(value)) return false;
  const keys = Object.keys(value);
  const [key] = keys;
  return keys.length === 1 && (key === 'id' || key === 'name') && nonEmptyString(value[key]);
}

function requireVoice(value: unknown): TtsVoice {
  if (!voiceValue(value)) throw new Error(INVALID_ARGUMENTS);
  return 'id' in value ? { id: value.id } : { name: value.name };
}

function formatValue(value: unknown): value is TtsFormat {
  return typeof value === 'string' && (TTS_FORMATS as readonly string[]).includes(value);
}

function requireFormat(value: unknown): TtsFormat {
  if (!formatValue(value)) throw new Error(INVALID_ARGUMENTS);
  return value;
}

export const ttsOperation = descriptorFor<'tts'>()({
  valid: (args) => sourceValue(args) && stringValue(args.provider)
    && optional(args.model, stringValue) && optional(args.voice, voiceValue)
    && optional(args.format, formatValue) && optional(args.output, stringValue)
    && args.play === false,
  decode: (args) => {
    if (args.play !== false) throw new Error(INVALID_ARGUMENTS);
    return {
      ...requireSource(args),
      provider: requireString(args.provider),
      ...(args.model !== undefined && { model: requireString(args.model) }),
      ...(args.voice !== undefined && { voice: requireVoice(args.voice) }),
      ...(args.format !== undefined && { format: requireFormat(args.format) }),
      ...(args.output !== undefined && { output: requireString(args.output) }),
      play: false,
    };
  },
  paths: () => [],
  decodeResult: resultDecoders.tts,
  run: async (context, args) => {
    // Loaded on first use: `runTts` reaches `file-write/outcome.ts`, which imports the port's
    // request reasons, so a static import would close a cycle through this table.
    const { runTts } = await import('../../tts/run.js');
    const outcome = await runTts(context.root, args, { tokens: context.tokens, fetch });
    return { text: outcome.text, ok: outcome.kind === 'ok' };
  },
});
