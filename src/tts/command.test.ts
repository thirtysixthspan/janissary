import { describe, it, expect } from 'vitest';
import {
  TTS_DEFAULT_PROVIDER,
  TTS_FILE_USAGE,
  TTS_TEXT_USAGE,
  TTS_USAGE,
  isTtsCommandLine,
  isTtsReplyLine,
  parseTts,
} from './command.js';

const textUsage = { error: TTS_TEXT_USAGE };

const fileUsage = { error: TTS_FILE_USAGE };

const bothUsage = { error: TTS_USAGE };

describe('exported usage and defaults', () => {
  it('pins the exact usage lines', () => {
    expect(TTS_TEXT_USAGE).toBe(
      'Usage: tts text <text> [--provider <name>] [--model <id>] [--voice-name <name> | --voice-id <id>] [--format wav|mp3] [--output <path>] [--play]',
    );
    expect(TTS_FILE_USAGE).toBe(
      'Usage: tts file <path> [--provider <name>] [--model <id>] [--voice-name <name> | --voice-id <id>] [--format wav|mp3] [--output <path>] [--play]',
    );
  });

  it('joins the two usage lines with one newline', () => {
    expect(TTS_USAGE).toBe(`${TTS_TEXT_USAGE}\n${TTS_FILE_USAGE}`);
  });

  it('defaults the provider to auto', () => {
    expect(TTS_DEFAULT_PROVIDER).toBe('auto');
  });
});

describe('parseTts text grammar', () => {
  it('collapses whitespace and keeps quotes and case', () => {
    expect(parseTts('  tts text  Welcome to   "Janissary".  ')).toStrictEqual({
      kind: 'text',
      text: 'Welcome to "Janissary".',
      provider: 'auto',
      play: false,
    });
  });

  it('treats a single-dash word as a text word', () => {
    expect(parseTts('tts text count -1 to -5')).toStrictEqual({
      kind: 'text',
      text: 'count -1 to -5',
      provider: 'auto',
      play: false,
    });
  });

  it('ends the text at the first double-dash word', () => {
    expect(parseTts('tts text  Welcome to   "Janissary". --voice-name Brian Cox --play')).toStrictEqual({
      kind: 'text',
      text: 'Welcome to "Janissary".',
      provider: 'auto',
      voice: { name: 'Brian Cox' },
      play: true,
    });
  });

  it('omits every option that was not given', () => {
    const parsed = parseTts('tts text hi');
    expect(parsed).toStrictEqual({ kind: 'text', text: 'hi', provider: 'auto', play: false });
    expect(Object.keys(parsed)).toStrictEqual(['kind', 'text', 'provider', 'play']);
  });
});

describe('parseTts file grammar', () => {
  it('takes one path word kept as typed', () => {
    expect(parseTts('tts file Notes/Intro.TXT')).toStrictEqual({
      kind: 'file',
      path: 'Notes/Intro.TXT',
      provider: 'auto',
      play: false,
    });
  });

  it('refuses a second word after the path', () => {
    expect(parseTts('tts file a.txt b.txt')).toStrictEqual(fileUsage);
  });
});

describe('parseTts flags', () => {
  it('parses all seven flags on a text command in either order', () => {
    const expected = {
      kind: 'text',
      text: 'hi',
      provider: 'elevenlabs',
      model: 'eleven_v3',
      voice: { name: 'George' },
      format: 'mp3',
      output: 'out/hi.mp3',
      play: true,
    };
    expect(
      parseTts('tts text hi --provider elevenlabs --model eleven_v3 --voice-name George --format mp3 --output out/hi.mp3 --play'),
    ).toStrictEqual(expected);
    expect(
      parseTts('tts text hi --play --output out/hi.mp3 --format mp3 --voice-name George --model eleven_v3 --provider elevenlabs'),
    ).toStrictEqual(expected);
  });

  it('parses all seven flags on a file command in either order', () => {
    const expected = {
      kind: 'file',
      path: 'notes/intro.txt',
      provider: 'elevenlabs',
      model: 'eleven_v3',
      voice: { id: 'JBFqnCBsd6RMkjVDRZzb' },
      format: 'wav',
      output: 'narration/intro.wav',
      play: true,
    };
    expect(
      parseTts(
        'tts file notes/intro.txt --voice-id JBFqnCBsd6RMkjVDRZzb --play --format wav --provider elevenlabs --output narration/intro.wav --model eleven_v3',
      ),
    ).toStrictEqual(expected);
    expect(
      parseTts(
        'tts file notes/intro.txt --model eleven_v3 --output narration/intro.wav --provider elevenlabs --format wav --play --voice-id JBFqnCBsd6RMkjVDRZzb',
      ),
    ).toStrictEqual(expected);
  });

  it('stores the format lowercase and refuses other formats', () => {
    expect(parseTts('tts file notes/intro.txt --format MP3 --output narration/intro.mp3')).toStrictEqual({
      kind: 'file',
      path: 'notes/intro.txt',
      provider: 'auto',
      format: 'mp3',
      output: 'narration/intro.mp3',
      play: false,
    });
    expect(parseTts('tts text hi --format WAV')).toMatchObject({ format: 'wav' });
    expect(parseTts('tts text hi --format Mp3')).toMatchObject({ format: 'mp3' });
    expect(parseTts('tts text hi --format ogg')).toStrictEqual(textUsage);
  });

  it('takes no value for --play and refuses a word after it', () => {
    expect(parseTts('tts text hi --play')).toMatchObject({ play: true });
    expect(parseTts('tts text hi --play now')).toStrictEqual(textUsage);
    expect(parseTts('tts file a.txt --play now')).toStrictEqual(fileUsage);
  });

  it('takes a multi-word voice name up to the next flag or the end of the line', () => {
    expect(parseTts('tts text hi --voice-name Brian Cox --play')).toMatchObject({ voice: { name: 'Brian Cox' }, play: true });
    expect(parseTts('tts text hi --voice-name  Brian   Cox')).toMatchObject({ voice: { name: 'Brian Cox' } });
  });

  it('keeps the typed case of values', () => {
    expect(parseTts('TTS Text hi --provider ElevenLabs --model eleven_v3 --voice-id JBFqnCBsd6RMkjVDRZzb')).toStrictEqual({
      kind: 'text',
      text: 'hi',
      provider: 'ElevenLabs',
      model: 'eleven_v3',
      voice: { id: 'JBFqnCBsd6RMkjVDRZzb' },
      play: false,
    });
  });
});

describe('parseTts malformed commands', () => {
  it('refuses --voice-name with no value', () => {
    expect(parseTts('tts text hi --voice-name')).toStrictEqual(textUsage);
    expect(parseTts('tts text hi --voice-name --play')).toStrictEqual(textUsage);
  });

  it('refuses both voice flags in either order', () => {
    expect(parseTts('tts text Hi --voice-id abc --voice-name George')).toStrictEqual(textUsage);
    expect(parseTts('tts file a.txt --voice-name George --voice-id abc')).toStrictEqual(fileUsage);
  });

  it('refuses a repeated flag', () => {
    expect(parseTts('tts text hi --provider a --provider b')).toStrictEqual(textUsage);
    expect(parseTts('tts file a.txt --play --play')).toStrictEqual(fileUsage);
    expect(parseTts('tts text hi --voice-id a --voice-id b')).toStrictEqual(textUsage);
  });

  it('refuses an unknown flag', () => {
    expect(parseTts('tts text hi --speed 2')).toStrictEqual(textUsage);
    expect(parseTts('tts file a.txt --speed 2')).toStrictEqual(fileUsage);
  });

  it('refuses a valued flag at the end of the line', () => {
    expect(parseTts('tts text hi --model')).toStrictEqual(textUsage);
    expect(parseTts('tts file a.txt --output')).toStrictEqual(fileUsage);
  });

  it('refuses a valued flag followed by a double-dash word', () => {
    expect(parseTts('tts text hi --provider --play')).toStrictEqual(textUsage);
    expect(parseTts('tts file a.txt --format --play')).toStrictEqual(fileUsage);
  });

  it('refuses a text command with no text', () => {
    expect(parseTts('tts text')).toStrictEqual(textUsage);
    expect(parseTts('tts text   ')).toStrictEqual(textUsage);
    expect(parseTts('tts text --play')).toStrictEqual(textUsage);
  });

  it('refuses a file command with no path', () => {
    expect(parseTts('tts file')).toStrictEqual(fileUsage);
    expect(parseTts('tts file --play')).toStrictEqual(fileUsage);
  });
});

describe('parseTts subcommand dispatch', () => {
  it('returns both usage lines for bare tts, an unknown subcommand, or an empty line', () => {
    expect(parseTts('tts')).toStrictEqual(bothUsage);
    expect(parseTts('tts speak')).toStrictEqual(bothUsage);
    expect(parseTts('')).toStrictEqual(bothUsage);
  });

  it('returns both usage lines for a line that is not a tts command', () => {
    expect(parseTts('web search hi')).toStrictEqual(bothUsage);
  });

  it('matches the command and subcommand case-insensitively', () => {
    expect(parseTts('TTS TEXT hi')).toStrictEqual({ kind: 'text', text: 'hi', provider: 'auto', play: false });
    expect(parseTts('tts File a.txt')).toStrictEqual({ kind: 'file', path: 'a.txt', provider: 'auto', play: false });
  });
});

describe('isTtsCommandLine', () => {
  it('accepts a line whose first word is tts in any case', () => {
    expect(isTtsCommandLine('tts')).toBe(true);
    expect(isTtsCommandLine('TTS text')).toBe(true);
    expect(isTtsCommandLine('tts\tfile a')).toBe(true);
  });

  it('refuses a line whose first word is not tts', () => {
    expect(isTtsCommandLine('ttsx')).toBe(false);
    expect(isTtsCommandLine('text')).toBe(false);
  });
});

describe('isTtsReplyLine', () => {
  it('accepts a lowercase tts text or tts file line', () => {
    expect(isTtsReplyLine('tts text hi')).toBe(true);
    expect(isTtsReplyLine('tts  text')).toBe(true);
    expect(isTtsReplyLine('tts\tfile a.txt')).toBe(true);
    expect(isTtsReplyLine('tts text')).toBe(true);
  });

  it('refuses other casing, bare tts, and other words', () => {
    expect(isTtsReplyLine('TTS text hi')).toBe(false);
    expect(isTtsReplyLine('tts Text hi')).toBe(false);
    expect(isTtsReplyLine('tts')).toBe(false);
    expect(isTtsReplyLine('tts texts')).toBe(false);
    expect(isTtsReplyLine('tts voices')).toBe(false);
  });
});
