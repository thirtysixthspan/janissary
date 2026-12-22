import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { TTS_DEFAULT_PROVIDER } from '../tts/command.js';
import { TTS_FORMATS } from '../tts/format.js';
import { TTS_STARTUP_SENTENCE } from './instructions.js';
import {
  TTS_DESCRIPTION,
  TTS_PATH_REQUIRED,
  TTS_TEXT_REQUIRED,
  TTS_TOOL,
  TTS_VOICE_CONFLICT,
  ttsInputSchema,
  validateTtsArgs,
} from './tts-tool.js';

type TtsSchema = {
  type?: string;
  additionalProperties?: boolean;
  required?: string[];
  properties: Record<string, { description?: string; enum?: string[] }>;
};

const advertised = (): TtsSchema => z.toJSONSchema(ttsInputSchema) as TtsSchema;

const validated = (call: Record<string, unknown>) => validateTtsArgs(ttsInputSchema.parse(call));

const WORKED_CALL = 'text example: {"action":"text","text":"Welcome to the demo.","format":"mp3","output":"narration/intro.mp3"}';

describe('tts tool name and description', () => {
  it('names the tool tts', () => {
    expect(TTS_TOOL).toBe('tts');
  });

  it('has three description lines opening with the tts startup sentence and ending with one worked text call', () => {
    const lines = TTS_DESCRIPTION.split('\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe(TTS_STARTUP_SENTENCE);
    expect(lines[2]).toBe(WORKED_CALL);
  });

  it('says action file reads a UTF-8 text file in the workspace and that there is no play field', () => {
    expect(TTS_DESCRIPTION).toContain('UTF-8 text file in your workspace');
    expect(TTS_DESCRIPTION).toContain('no play field');
  });

  it('says the tool writes a WAV or MP3 file, answers with the path and duration, and never plays audio', () => {
    expect(TTS_DESCRIPTION).toContain('WAV or MP3 file');
    expect(TTS_DESCRIPTION).toContain('path and duration');
    expect(TTS_DESCRIPTION).toContain('never plays audio');
  });

  it('describes a worked call the schema accepts', () => {
    const call: unknown = JSON.parse(WORKED_CALL.slice('text example: '.length));
    expect(ttsInputSchema.safeParse(call).success).toBe(true);
  });
});

describe('tts tool schema accepts', () => {
  it('parses a minimal text call', () => {
    expect(ttsInputSchema.parse({ action: 'text', text: 'Hello' })).toEqual({ action: 'text', text: 'Hello' });
  });

  it('parses a minimal file call', () => {
    expect(ttsInputSchema.parse({ action: 'file', path: 'notes/a.txt' })).toEqual({ action: 'file', path: 'notes/a.txt' });
  });

  it('parses a full text call', () => {
    const call = { action: 'text', text: 'Hi', provider: 'elevenlabs', model: 'eleven_v3', voiceName: 'George', format: 'mp3', output: 'a.mp3' };
    expect(ttsInputSchema.parse(call)).toEqual(call);
  });

  it('parses a full file call', () => {
    const call = { action: 'file', path: 'a.txt', provider: 'auto', model: 'eleven_v3', voiceId: 'abc', format: 'wav', output: 'a.wav' };
    expect(ttsInputSchema.parse(call)).toEqual(call);
  });

  it.each(TTS_FORMATS)('accepts the format %s', (format) => {
    expect(ttsInputSchema.safeParse({ action: 'text', text: 'Hi', format }).success).toBe(true);
  });
});

describe('tts tool schema refuses', () => {
  it.each([
    { action: 'text', text: 'Hi', format: 'ogg' },
    { action: 'text', text: 'Hi', format: 'MP3' },
    { action: 'text', text: 'Hi', provider: '' },
    { action: 'text', text: 'Hi', model: '' },
    { action: 'text', text: 'Hi', voiceName: '' },
    { action: 'text', text: 'Hi', voiceId: '' },
    { action: 'text', text: 'Hi', output: '' },
    { action: 'text', text: 42 },
    { action: 'file', path: 'a.txt', model: 7 },
    { text: 'Hi' },
    { action: 'speak', text: 'Hi' },
    { action: 'TEXT', text: 'Hi' },
  ])('refuses the call %j', (call) => {
    expect(ttsInputSchema.safeParse(call).success).toBe(false);
  });

  it('refuses both voice fields with the voice conflict message', () => {
    const parsed = ttsInputSchema.safeParse({ action: 'text', text: 'Hi', voiceName: 'George', voiceId: 'abc' });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues.map((issue) => issue.message)).toContain(TTS_VOICE_CONFLICT);
  });

  it.each([
    { action: 'text', text: 'Hi', path: 'a.txt' },
    { action: 'file', path: 'a.txt', text: 'Hi' },
  ])('refuses the other action field in %j', (call) => {
    const parsed = ttsInputSchema.safeParse(call);
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues.map((issue) => issue.message)).toContain('Fields belonging to the other action are not allowed.');
  });

  it.each([
    { action: 'text', text: 'Hi', play: true },
    { action: 'text', text: 'Hi', play: false },
    { action: 'file', path: 'a.txt', surprise: 1 },
  ])('refuses the unknown field in %j', (call) => {
    expect(ttsInputSchema.safeParse(call).success).toBe(false);
  });
});

describe('tts tool validator refusals', () => {
  it.each([{ action: 'text' }, { action: 'text', text: '' }, { action: 'text', text: ' \n\t ' }])('refuses %j for missing text', (call) => {
    expect(validated(call)).toStrictEqual({ error: TTS_TEXT_REQUIRED });
  });

  it.each([{ action: 'file' }, { action: 'file', path: '' }, { action: 'file', path: ' '.repeat(3) }])('refuses %j for a missing path', (call) => {
    expect(validated(call)).toStrictEqual({ error: TTS_PATH_REQUIRED });
  });

  it('refuses both voice fields when called without the schema', () => {
    expect(validateTtsArgs({ action: 'text', text: 'Hi', voiceName: 'George', voiceId: 'abc' })).toStrictEqual({ error: TTS_VOICE_CONFLICT });
    expect(validateTtsArgs({ action: 'file', path: 'a.txt', voiceName: 'George', voiceId: 'abc' })).toStrictEqual({ error: TTS_VOICE_CONFLICT });
  });
});

describe('tts tool mapped command', () => {
  it('maps a minimal text call with the default provider and no playback', () => {
    expect(validated({ action: 'text', text: 'Hello' })).toStrictEqual({ kind: 'text', text: 'Hello', provider: TTS_DEFAULT_PROVIDER, play: false });
  });

  it('maps a minimal file call', () => {
    expect(validated({ action: 'file', path: 'notes/a.txt' })).toStrictEqual({ kind: 'file', path: 'notes/a.txt', provider: 'auto', play: false });
  });

  it('maps voiceName to a voice name', () => {
    expect(validated({ action: 'file', path: 'notes/a.txt', voiceName: 'George' })).toStrictEqual({
      kind: 'file',
      path: 'notes/a.txt',
      provider: 'auto',
      voice: { name: 'George' },
      play: false,
    });
  });

  it('maps voiceId to a voice id', () => {
    expect(validated({ action: 'text', text: 'Hi', voiceId: 'abc' })).toStrictEqual({
      kind: 'text',
      text: 'Hi',
      provider: 'auto',
      voice: { id: 'abc' },
      play: false,
    });
  });

  it('copies a given provider, model, format, and output', () => {
    const call = { action: 'text', text: 'Hi', provider: 'elevenlabs', model: 'eleven_v3', format: 'mp3', output: 'out/a.mp3' };
    expect(validated(call)).toStrictEqual({
      kind: 'text',
      text: 'Hi',
      provider: 'elevenlabs',
      model: 'eleven_v3',
      format: 'mp3',
      output: 'out/a.mp3',
      play: false,
    });
  });

  it('keeps text with surrounding spaces and newlines exactly as given', () => {
    expect(validated({ action: 'text', text: '  Two\n\nlines ' })).toStrictEqual({ kind: 'text', text: '  Two\n\nlines ', provider: 'auto', play: false });
  });

  it('keeps a path exactly as given', () => {
    expect(validated({ action: 'file', path: ' notes/a b.txt ' })).toStrictEqual({ kind: 'file', path: ' notes/a b.txt ', provider: 'auto', play: false });
  });
});

describe('tts tool advertised schema', () => {
  it('is an object closed to unknown keys', () => {
    expect(advertised().type).toBe('object');
    expect(advertised().additionalProperties).toBe(false);
  });

  it('requires only action', () => {
    expect(advertised().required).toEqual(['action']);
  });

  it('describes all nine properties', () => {
    const { properties } = advertised();
    expect(Object.keys(properties)).toHaveLength(9);
    for (const [field, property] of Object.entries(properties)) {
      expect(property.description, `${field} description`).toBeTruthy();
    }
  });

  it('advertises exactly the tts formats', () => {
    expect(advertised().properties.format?.enum).toEqual([...TTS_FORMATS]);
  });
});
