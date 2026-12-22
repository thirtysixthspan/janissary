import { afterEach, describe, expect, it, vi } from 'vitest';
import * as projectTokens from '../project/tokens.js';
import { parseTts, TTS_TEXT_USAGE, TTS_USAGE } from './command.js';
import { runWorkspaceTtsCommand } from './workspace-run.js';

const mocks = vi.hoisted(() => ({ runTts: vi.fn() }));
vi.mock('./run.js', () => ({ runTts: mocks.runTts }));

afterEach(() => {
  vi.restoreAllMocks();
  mocks.runTts.mockReset();
});

describe('runWorkspaceTtsCommand', () => {
  it('runs the parsed line in the directory with the given dependencies and returns the ok text', async () => {
    mocks.runTts.mockResolvedValue({ kind: 'ok', text: 'Wrote /dir/a.wav (1.00 s).', path: '/dir/a.wav' });
    const tokens = { elevenlabs: 'key' };
    const fetch = vi.fn<typeof globalThis.fetch>();
    const reportDisabled = vi.fn();
    const signal = new AbortController().signal;
    const line = 'tts text hi --output a.wav';

    await expect(runWorkspaceTtsCommand('/dir', line, signal, { tokens, fetch, reportDisabled }))
      .resolves.toBe('Wrote /dir/a.wav (1.00 s).');

    expect(mocks.runTts).toHaveBeenCalledExactlyOnceWith('/dir', parseTts(line), { tokens, fetch, signal, reportDisabled });
  });

  it('returns the failure text', async () => {
    mocks.runTts.mockResolvedValue({ kind: 'failure', text: 'TTS failed.' });

    await expect(runWorkspaceTtsCommand('/dir', 'tts file notes.txt', undefined, {})).resolves.toBe('TTS failed.');
  });

  it('defaults to the project tokens and the host fetch with no reporter key', async () => {
    mocks.runTts.mockResolvedValue({ kind: 'failure', text: 'TTS failed.' });
    const tokens = { elevenlabs: 'local' };
    vi.spyOn(projectTokens, 'getProjectTokens').mockReturnValue(tokens);

    await runWorkspaceTtsCommand('/dir', 'tts text hi', undefined, {});

    const deps = mocks.runTts.mock.calls[0]?.[2] as Record<string, unknown>;
    expect(deps).toStrictEqual({ tokens, fetch: globalThis.fetch, signal: undefined });
    expect('reportDisabled' in deps).toBe(false);
  });

  it('refuses --play without running a provider', () => {
    expect(runWorkspaceTtsCommand('/dir', 'tts text hi --play', undefined, {}))
      .toBe('TTS: --play is not available to agents.');
    expect(mocks.runTts).not.toHaveBeenCalled();
  });

  it.each([
    ['tts text', TTS_TEXT_USAGE],
    ['tts speak', TTS_USAGE],
  ])('returns usage for %s synchronously without running a provider', (line, usage) => {
    expect(runWorkspaceTtsCommand('/dir', line, undefined, {})).toBe(usage);
    expect(mocks.runTts).not.toHaveBeenCalled();
  });

  it('propagates a rejection unchanged', async () => {
    const error = new DOMException('aborted', 'AbortError');
    mocks.runTts.mockRejectedValue(error);

    await expect(runWorkspaceTtsCommand('/dir', 'tts text hi', undefined, {})).rejects.toBe(error);
  });
});
