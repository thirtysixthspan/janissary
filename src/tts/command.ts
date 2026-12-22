import { flagValue } from '../web/flag-scan.js';
import { TTS_FORMATS, type TtsFormat } from './format.js';
import type { TtsVoice } from './providers/contract.js';

type TtsSource = { kind: 'text'; text: string } | { kind: 'file'; path: string };

type TtsOptions = {
  provider: string;
  model?: string;
  voice?: TtsVoice;
  format?: TtsFormat;
  output?: string;
  play: boolean;
};

export type TtsCommand = TtsSource & TtsOptions;

export const TTS_DEFAULT_PROVIDER = 'auto';

const TTS_FLAGS_USAGE =
  '[--provider <name>] [--model <id>] [--voice-name <name> | --voice-id <id>] [--format wav|mp3] [--output <path>] [--play]';

export const TTS_TEXT_USAGE = `Usage: tts text <text> ${TTS_FLAGS_USAGE}`;

export const TTS_FILE_USAGE = `Usage: tts file <path> ${TTS_FLAGS_USAGE}`;

export const TTS_USAGE = `${TTS_TEXT_USAGE}\n${TTS_FILE_USAGE}`;

export const TTS_AGENT_PLAY_REFUSAL = 'TTS: --play is not available to agents.';

type ScannedOptions = Partial<TtsOptions>;

type WordField = 'provider' | 'model' | 'output';

function scanWord(scanned: ScannedOptions, field: WordField, value: string | undefined): number | undefined {
  const word = flagValue(value);
  if (word === undefined || scanned[field] !== undefined) return undefined;
  scanned[field] = word;
  return 2;
}

function scanFormat(scanned: ScannedOptions, value: string | undefined): number | undefined {
  const typed = flagValue(value)?.toLowerCase();
  const format = TTS_FORMATS.find((candidate) => candidate === typed);
  if (format === undefined || scanned.format !== undefined) return undefined;
  scanned.format = format;
  return 2;
}

function scanVoiceId(scanned: ScannedOptions, value: string | undefined): number | undefined {
  const id = flagValue(value);
  if (id === undefined || scanned.voice !== undefined) return undefined;
  scanned.voice = { id };
  return 2;
}

function scanVoiceName(scanned: ScannedOptions, following: string[]): number | undefined {
  const end = following.findIndex((word) => word.startsWith('--'));
  const nameWords = end === -1 ? following : following.slice(0, end);
  if (nameWords.length === 0 || scanned.voice !== undefined) return undefined;
  scanned.voice = { name: nameWords.join(' ') };
  return nameWords.length + 1;
}

function scanPlay(scanned: ScannedOptions): number | undefined {
  if (scanned.play !== undefined) return undefined;
  scanned.play = true;
  return 1;
}

function scanFlag(scanned: ScannedOptions, words: string[], index: number): number | undefined {
  const value = words.at(index + 1);
  switch (words[index]) {
    case '--provider': {
      return scanWord(scanned, 'provider', value);
    }
    case '--model': {
      return scanWord(scanned, 'model', value);
    }
    case '--output': {
      return scanWord(scanned, 'output', value);
    }
    case '--format': {
      return scanFormat(scanned, value);
    }
    case '--voice-id': {
      return scanVoiceId(scanned, value);
    }
    case '--voice-name': {
      return scanVoiceName(scanned, words.slice(index + 1));
    }
    case '--play': {
      return scanPlay(scanned);
    }
    default: {
      return undefined;
    }
  }
}

function scanOptions(words: string[]): TtsOptions | undefined {
  const scanned: ScannedOptions = {};
  let index = 0;
  while (index < words.length) {
    if (!words[index].startsWith('--')) return undefined;
    const consumed = scanFlag(scanned, words, index);
    if (consumed === undefined) return undefined;
    index += consumed;
  }
  const { provider, play, ...rest } = scanned;
  return { provider: provider ?? TTS_DEFAULT_PROVIDER, ...rest, play: play ?? false };
}

function parseText(words: string[]): TtsCommand | { error: string } {
  const flagStart = words.findIndex((word) => word.startsWith('--'));
  const textWords = flagStart === -1 ? words : words.slice(0, flagStart);
  if (textWords.length === 0) return { error: TTS_TEXT_USAGE };
  const options = scanOptions(words.slice(textWords.length));
  if (options === undefined) return { error: TTS_TEXT_USAGE };
  return { kind: 'text', text: textWords.join(' '), ...options };
}

function parseFile(words: string[]): TtsCommand | { error: string } {
  const path = words.at(0);
  if (path === undefined || path.startsWith('--')) return { error: TTS_FILE_USAGE };
  const options = scanOptions(words.slice(1));
  if (options === undefined) return { error: TTS_FILE_USAGE };
  return { kind: 'file', path, ...options };
}

export function parseTts(input: string): TtsCommand | { error: string } {
  const [command, subcommand, ...rest] = input.trim().split(/\s+/);
  if (command.toLowerCase() !== 'tts') return { error: TTS_USAGE };
  switch (subcommand?.toLowerCase()) {
    case 'text': {
      return parseText(rest);
    }
    case 'file': {
      return parseFile(rest);
    }
    default: {
      return { error: TTS_USAGE };
    }
  }
}

export function isTtsCommandLine(line: string): boolean {
  return /^tts(\s|$)/i.test(line);
}

export function isTtsReplyLine(line: string): boolean {
  return /^tts\s+(text|file)(\s|$)/.test(line);
}
