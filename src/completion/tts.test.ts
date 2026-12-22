import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { completeTtsCommand } from './tts.js';
import { readCompletionCursor } from './cursor.js';
import { completionPolicy, type CompletionPolicy } from './command-policy.js';
import { listApplicationCommands } from '../application-commands.js';
import { ttsProviderCatalog } from '../tts/providers/catalog.js';
import { TTS_FORMATS } from '../tts/format.js';

const at = (line: string) => readCompletionCursor(line, line.length);

const ALL_FLAGS = ['--format', '--model', '--output', '--play', '--provider', '--voice-id', '--voice-name'];

let root: string;

beforeAll(() => {
  root = mkdtempSync(path.join(tmpdir(), 'tts-completion-'));
  mkdirSync(path.join(root, 'notes'));
  writeFileSync(path.join(root, 'notes', 'intro.txt'), '');
  writeFileSync(path.join(root, 'notes.txt'), '');
  writeFileSync(path.join(root, '-intro.txt'), '');
});

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

function expectNothingAt(line: string, base: string | undefined, policy?: CompletionPolicy): void {
  const result = completeTtsCommand(at(line), base, policy);
  expect(result?.matches).toEqual([]);
  expect(result?.newInput).toBe(line);
}

function expectNothing(line: string, policy?: CompletionPolicy): void {
  expectNothingAt(line, root, policy);
}

describe('completeTtsCommand', () => {
  it('completes the subcommands', () => {
    expect(completeTtsCommand(at('tts '), root)?.matches).toEqual(['file', 'text']);
    expect(completeTtsCommand(at('tts t'), root)?.newInput).toBe('tts text ');
  });

  it('returns null for another command', () => {
    expect(completeTtsCommand(at('web s'), root)).toBeNull();
  });

  it('hides tts text and its arguments when the policy disallows it', () => {
    const policy: CompletionPolicy = { allows: (input) => input !== 'tts text', names: [] };

    expect(completeTtsCommand(at('tts '), root, policy)?.matches).toEqual(['file']);
    expectNothing('tts text Hi -', policy);
    expect(completeTtsCommand(at('tts file a.txt -'), root, policy)?.matches).toEqual(ALL_FLAGS);
  });

  it('hides tts file and its arguments when the policy disallows it', () => {
    const policy: CompletionPolicy = { allows: (input) => input !== 'tts file', names: [] };

    expect(completeTtsCommand(at('tts '), root, policy)?.matches).toEqual(['text']);
    expectNothing('tts file a.txt -', policy);
    expectNothing('tts file no', policy);
    expect(completeTtsCommand(at('tts text Hi -'), root, policy)?.matches).toEqual(ALL_FLAGS);
  });

  it('hides a disabled tts text row\'s subcommand and arguments with the real command rows', () => {
    const rows = listApplicationCommands();
    expect(rows.find((row) => row.name === 'tts text')).toMatchObject({ kind: 'native', parent: 'tts' });
    const commands = rows.map((row) => ({
      ...row,
      enabled: true,
      agentAccess: true,
      effectiveEnabled: row.name !== 'tts text',
      effectiveAgentAccess: row.name !== 'tts text',
    }));
    const policy = completionPolicy({ commands, source: 'default', path: '' });

    expect(completeTtsCommand(at('tts '), undefined, policy)?.matches).toEqual(['file']);
    expectNothingAt('tts text Hi -', undefined, policy);
    expect(completeTtsCommand(at('tts file a.txt -'), undefined, policy)?.matches).toEqual(ALL_FLAGS);
  });

  it('offers every flag after the text or the path', () => {
    expect(completeTtsCommand(at('tts text Hello -'), root)?.matches).toEqual(ALL_FLAGS);
    expect(completeTtsCommand(at('tts file notes.txt -'), root)?.matches).toEqual(ALL_FLAGS);
    expect(completeTtsCommand(at('tts text Hello --pl'), root)?.newInput).toBe('tts text Hello --play ');
  });

  it('offers no flags directly after tts text', () => {
    expectNothing('tts text -');
  });

  it('drops a used flag', () => {
    expect(completeTtsCommand(at('tts text Hi --format wav -'), root)?.matches)
      .toEqual(ALL_FLAGS.filter((flag) => flag !== '--format'));
  });

  it('treats --play as a flag with no value', () => {
    expect(completeTtsCommand(at('tts text Hi --play -'), root)?.matches)
      .toEqual(ALL_FLAGS.filter((flag) => flag !== '--play'));
    expectNothing('tts text Hi --play x');
  });

  it('offers neither voice flag once one is used', () => {
    const withoutVoices = ALL_FLAGS.filter((flag) => flag !== '--voice-id' && flag !== '--voice-name');
    for (const line of [
      'tts text Hi --voice-name George -',
      'tts text Hi --voice-name Brian Cox -',
      'tts text Hi --voice-id abc -',
    ]) {
      expect(completeTtsCommand(at(line), root)?.matches).toEqual(withoutVoices);
    }
  });

  it('completes auto and every provider name without activating a provider', () => {
    const spies = ttsProviderCatalog.map((manifest) => vi.spyOn(manifest, 'activate'));

    expect(completeTtsCommand(at('tts text Hi --provider '), root)?.matches).toEqual(['auto', 'elevenlabs']);

    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    for (const spy of spies) spy.mockRestore();
  });

  it('completes the format values', () => {
    expect(completeTtsCommand(at('tts text Hi --format '), root)?.matches)
      .toEqual(TTS_FORMATS.toSorted((a, b) => a.localeCompare(b)));
    expect(completeTtsCommand(at('tts text Hi --format m'), root)?.newInput).toBe('tts text Hi --format mp3 ');
  });

  it('completes the file path and the output value against the root', () => {
    expect(completeTtsCommand(at('tts file no'), root)?.matches.toSorted((a, b) => a.localeCompare(b))).toEqual(['notes', 'notes.txt']);
    expect(completeTtsCommand(at('tts text Hi --output notes/'), root)?.newInput)
      .toBe('tts text Hi --output notes/intro.txt ');
  });

  it('completes a file path that starts with a dash as a path', () => {
    const result = completeTtsCommand(at('tts file -'), root);

    expect(result?.matches).toEqual(['-intro.txt']);
    expect(result?.newInput).toBe('tts file -intro.txt ');
  });

  it('offers no paths without a root', () => {
    expectNothingAt('tts file no', undefined);
    expectNothingAt('tts text Hi --output notes/', undefined);
    expect(completeTtsCommand(at('tts text Hi -'), undefined)?.matches).toEqual(ALL_FLAGS);
  });

  it('offers nothing for the text and the model, voice id, and voice name values', () => {
    for (const line of [
      'tts text Hel',
      'tts text Hi --model ',
      'tts text Hi --voice-id ',
      'tts text Hi --voice-name ',
      'tts text Hi --voice-name Brian C',
    ]) {
      expectNothing(line);
    }
  });

  it('reads the subcommand case-insensitively', () => {
    expect(completeTtsCommand(at('TTS TEXT Hi -'), root)?.matches).toEqual(ALL_FLAGS);
  });

  it('offers nothing under another subcommand', () => {
    expectNothing('tts speak x');
    expect(completeTtsCommand(at('tts speak x'), root)).not.toBeNull();
  });
});
