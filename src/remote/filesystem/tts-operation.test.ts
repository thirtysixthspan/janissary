import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ttsOperation } from './tts-operation.js';
import type { OperationContext } from './operation-types.js';
import { runTts } from '../../tts/run.js';

vi.mock('../../tts/run.js', () => ({ runTts: vi.fn() }));

const minimal = { kind: 'text', text: 'Hello', provider: 'auto', play: false };

const full = {
  kind: 'file', path: 'notes/a.txt', provider: 'elevenlabs', model: 'eleven_multilingual_v2',
  voice: { name: 'George' }, format: 'mp3', output: 'clips/a.mp3', play: false,
};

describe('ttsOperation', () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'janus-tts-operation-'));
    vi.mocked(runTts).mockReset();
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  function context(): OperationContext {
    return { root, tokens: { elevenlabs: 'xi-key' } } as unknown as OperationContext;
  }

  it('accepts a minimal text command', () => {
    expect(ttsOperation.valid(minimal)).toBe(true);
  });

  it('accepts a file command with every optional field', () => {
    expect(ttsOperation.valid(full)).toBe(true);
    expect(ttsOperation.valid({ ...full, voice: { id: 'JBFqnCBsd6RMkjVDRZzb' }, format: 'wav' })).toBe(true);
  });

  it.each([
    ['a missing kind', { text: 'Hello', provider: 'auto', play: false }],
    ['a kind of speak', { ...minimal, kind: 'speak' }],
    ['an empty text', { ...minimal, text: '' }],
    ['an empty path', { kind: 'file', path: '', provider: 'auto', play: false }],
    ['a text kind carrying only a path', { kind: 'text', path: 'a.txt', provider: 'auto', play: false }],
    ['a non-string provider', { ...minimal, provider: 3 }],
    ['a non-string model', { ...minimal, model: 3 }],
    ['a non-string output', { ...minimal, output: false }],
    ['a voice with both keys', { ...minimal, voice: { id: 'a', name: 'b' } }],
    ['a voice with an empty name', { ...minimal, voice: { name: '' } }],
    ['a voice with an unknown key', { ...minimal, voice: { label: 'George' } }],
    ['a voice that is a string', { ...minimal, voice: 'George' }],
    ['a format of ogg', { ...minimal, format: 'ogg' }],
    ['play true', { ...minimal, play: true }],
    ['a missing play', { kind: 'text', text: 'Hello', provider: 'auto' }],
  ])('refuses tts arguments with %s', (_name, args) => {
    expect(ttsOperation.valid(args)).toBe(false);
  });

  it('drops an unknown key and omits absent optional fields', () => {
    const decoded = ttsOperation.decode({ ...minimal, extra: 'sneaky' });

    expect(decoded).toEqual(minimal);
    expect(Object.keys(decoded).toSorted((a, b) => a.localeCompare(b))).toEqual(['kind', 'play', 'provider', 'text']);
  });

  it('decodes a full command to exactly its keys and rebuilds the voice', () => {
    const voice = { name: 'George' };
    const decoded = ttsOperation.decode({ ...full, voice });

    expect(decoded).toEqual(full);
    expect(decoded.voice).toEqual(voice);
    expect(decoded.voice).not.toBe(voice);
  });

  it.each([
    ['a missing source', { provider: 'auto', play: false }],
    ['a two-key voice', { ...minimal, voice: { id: 'a', name: 'b' } }],
    ['an unknown format', { ...minimal, format: 'ogg' }],
    ['a numeric model', { ...minimal, model: 3 }],
    ['play true', { ...minimal, play: true }],
  ])('throws on %s when decoded without its validator', (_name, args) => {
    expect(() => ttsOperation.decode(args)).toThrow('Invalid remote filesystem operation arguments.');
  });

  it('names no paths, even for a file outside the workspace', () => {
    expect(ttsOperation.paths({ kind: 'file', path: '../a.txt', provider: 'auto', play: false })).toEqual([]);
    expect(ttsOperation.refusal).toBeUndefined();
    expect(ttsOperation.rootDestination).toBeUndefined();
  });

  it('runs runTts once against the root and tokens and answers an ok outcome', async () => {
    const line = `Wrote ${path.join(root, '.janissary', 'tts', 'a.wav')} (1.42 s).`;
    vi.mocked(runTts).mockResolvedValue({ kind: 'ok', text: line, path: path.join(root, '.janissary', 'tts', 'a.wav') });
    const operationContext = context();
    const command = ttsOperation.decode(minimal);

    await expect(ttsOperation.run(operationContext, command)).resolves.toEqual({ text: line, ok: true });
    expect(runTts).toHaveBeenCalledOnce();
    expect(runTts).toHaveBeenCalledWith(root, command, { tokens: operationContext.tokens, fetch: globalThis.fetch });
    const deps = vi.mocked(runTts).mock.calls[0][2];
    expect(Object.hasOwn(deps, 'signal')).toBe(false);
    expect(Object.hasOwn(deps, 'reportDisabled')).toBe(false);
  });

  it('answers a failure outcome with ok false', async () => {
    vi.mocked(runTts).mockResolvedValue({ kind: 'failure', text: 'Outside the workspace: ../a.txt.' });

    await expect(ttsOperation.run(context(), { kind: 'file', path: '../a.txt', provider: 'auto', play: false }))
      .resolves.toEqual({ text: 'Outside the workspace: ../a.txt.', ok: false });
  });

  it('rejects with the error runTts rejects with', async () => {
    vi.mocked(runTts).mockRejectedValue(new Error('EACCES: permission denied'));

    await expect(ttsOperation.run(context(), ttsOperation.decode(minimal))).rejects.toThrow('EACCES: permission denied');
  });
});
