import type { CompletionCursor, CompletionResult } from './types.js';
import { completeWord } from './helpers.js';
import { unchanged } from './candidates.js';
import { ALL_ENABLED_POLICY, type CompletionPolicy } from './command-policy.js';
import { completePathArgument } from './file-read.js';
import { completeUnusedFlag } from './web.js';
import { ttsProviderRegistry } from '../tts/providers/default-registry.js';
import { TTS_FORMATS } from '../tts/format.js';

const TTS_SUBCOMMANDS = ['text', 'file'];
const TTS_FLAGS = ['--provider', '--model', '--voice-name', '--voice-id', '--format', '--output', '--play'];
const UNCOMPLETED_VALUE_FLAGS = new Set(['--model', '--voice-id', '--voice-name']);

function availableFlags(preceding: string[]): string[] {
  const words = preceding.slice(2);
  if (words.includes('--voice-name')) return TTS_FLAGS.filter((flag) => flag !== '--voice-id');
  if (words.includes('--voice-id')) return TTS_FLAGS.filter((flag) => flag !== '--voice-name');
  return TTS_FLAGS;
}

function completeTtsArgument(cursor: CompletionCursor, root: string | undefined): CompletionResult {
  const previous = cursor.preceding.at(-1) ?? '';
  if (previous === '--provider') return completeWord(cursor, ['auto', ...ttsProviderRegistry.providerNames()]);
  if (previous === '--format') return completeWord(cursor, TTS_FORMATS);
  if (previous === '--output') return completePathArgument(cursor, root);
  if (UNCOMPLETED_VALUE_FLAGS.has(previous)) return unchanged(cursor);
  return completeUnusedFlag(cursor, availableFlags(cursor.preceding));
}

export function completeTtsCommand(
  cursor: CompletionCursor,
  root: string | undefined,
  policy: CompletionPolicy = ALL_ENABLED_POLICY,
): CompletionResult | null {
  const { command, argumentIndex, preceding } = cursor;
  if (command !== 'tts') return null;
  if (argumentIndex === 1) {
    return completeWord(cursor, TTS_SUBCOMMANDS.filter((word) => policy.allows(`tts ${word}`)));
  }
  const subcommand = preceding[1]?.toLowerCase() ?? '';
  if (!TTS_SUBCOMMANDS.includes(subcommand) || !policy.allows(`tts ${subcommand}`)) return unchanged(cursor);
  if (subcommand === 'file' && argumentIndex === 2) return completePathArgument(cursor, root);
  return completeTtsArgument(cursor, root);
}
