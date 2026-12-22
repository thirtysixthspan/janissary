import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProjectTokens } from '../project/tokens.js';
import type { WebSearchCapability } from '../web/providers/contract.js';
import { ProviderRequestError } from '../web/providers/contract.js';
import { buildMp3Frames, buildWav } from './audio.test.fixture.js';
import type { TtsCommand } from './command.js';
import type { TtsFormat } from './format.js';
import { TTS_PROVIDER_API_VERSION } from './providers/contract.js';
import type { TtsProviderManifest, TtsSynthesisRequest } from './providers/contract.js';
import { createTtsProviderRegistry } from './providers/registry.js';
import { runTts } from './run.js';
import type { TtsRunDeps } from './run.js';

let root: string;
let outside: string;

beforeEach(() => {
  root = realpathSync(mkdtempSync(path.join(tmpdir(), 'janus-tts-run-')));
  outside = realpathSync(mkdtempSync(path.join(tmpdir(), 'janus-tts-run-outside-')));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  rmSync(outside, { recursive: true, force: true });
});

const NOW = new Date(2026, 11, 21, 14, 30, 5);

const DEFAULT_NAME = 'tts-20261221-143005.wav';

const WAV = buildWav();

type Synthesize = (request: TtsSynthesisRequest, capability: WebSearchCapability) => Promise<Uint8Array>;

type ManifestOptions = { token?: 'elevenlabs'; formats?: readonly TtsFormat[] };

function fakeProvider(id: string, synthesize: Synthesize = async () => WAV, options: ManifestOptions = {}) {
  const synthesizeSpy = vi.fn(synthesize);
  const activate = vi.fn(async () => ({ provider: { synthesize: synthesizeSpy } }));
  const manifest: TtsProviderManifest = {
    id,
    apiVersion: TTS_PROVIDER_API_VERSION,
    formats: options.formats ?? ['wav', 'mp3'],
    activate,
    ...(options.token !== undefined && { token: options.token }),
  };
  return { manifest, activate, synthesize: synthesizeSpy };
}

function failing(reason: string): Synthesize {
  return async () => {
    throw new ProviderRequestError(reason);
  };
}

function deps(providers: { manifest: TtsProviderManifest }[], overrides: Partial<TtsRunDeps> = {}): TtsRunDeps {
  return {
    tokens: {},
    fetch: vi.fn<typeof fetch>(),
    now: () => NOW,
    registry: createTtsProviderRegistry(providers.map(({ manifest }) => manifest)),
    ...overrides,
  };
}

type TextCommand = Extract<TtsCommand, { kind: 'text' }>;

function text(overrides: Partial<Omit<TextCommand, 'kind'>> = {}): TtsCommand {
  return { kind: 'text', text: 'Hi', provider: 'auto', play: false, ...overrides };
}

function file(relative: string): TtsCommand {
  return { kind: 'file', path: relative, provider: 'auto', play: false };
}

function defaultFile(name = DEFAULT_NAME): string {
  return path.join(root, '.janissary', 'tts', name);
}

function defaultDirectory(): string {
  return path.join(root, '.janissary');
}

describe('runTts success', () => {
  it('writes the default file named from now and answers the Wrote line', async () => {
    const outcome = await runTts(root, text(), deps([fakeProvider('first')]));

    expect(outcome).toStrictEqual({
      kind: 'ok',
      text: `Wrote ${defaultFile()} (1.00 s).`,
      path: defaultFile(),
    });
    expect(readFileSync(defaultFile())).toStrictEqual(Buffer.from(WAV));
  });

  it('writes MP3 bytes for --format mp3', async () => {
    const mp3 = buildMp3Frames({ frames: 100 });
    const provider = fakeProvider('first', async () => mp3);

    const outcome = await runTts(root, text({ format: 'mp3' }), deps([provider]));

    const target = defaultFile('tts-20261221-143005.mp3');
    expect(outcome).toStrictEqual({ kind: 'ok', text: `Wrote ${target} (2.61 s).`, path: target });
    expect(readFileSync(target)).toStrictEqual(Buffer.from(mp3));
  });

  it('sends the command\'s text, format, model, and voice with the token\'s key and the caller\'s signal', async () => {
    const provider = fakeProvider('elevenlabs', async () => WAV, { token: 'elevenlabs' });
    const controller = new AbortController();
    const tokens: ProjectTokens = { elevenlabs: 'eleven-key' };

    await runTts(
      root,
      text({ text: 'Good morning', model: 'm1', voice: { name: 'George' } }),
      deps([provider], { tokens, signal: controller.signal }),
    );

    const [request, capability] = provider.synthesize.mock.calls[0];
    expect(request).toStrictEqual({ text: 'Good morning', format: 'wav', model: 'm1', voice: { name: 'George' } });
    expect(capability.apiKey).toBe('eleven-key');
    expect(capability.signal).toBe(controller.signal);
  });

  it('leaves model and voice out of the request when the command has none', async () => {
    const provider = fakeProvider('first');

    await runTts(root, text(), deps([provider]));

    expect(provider.synthesize.mock.calls[0][0]).toStrictEqual({ text: 'Hi', format: 'wav' });
  });

  it('sends a tts file run the file\'s text', async () => {
    writeFileSync(path.join(root, 'notes.txt'), 'Read this.\n');
    const provider = fakeProvider('first');

    await runTts(root, file('notes.txt'), deps([provider]));

    expect(provider.synthesize.mock.calls[0][0].text).toBe('Read this.\n');
  });

  it('creates a nested missing --output directory', async () => {
    const outcome = await runTts(root, text({ output: 'clips/day/hi.wav' }), deps([fakeProvider('first')]));

    const target = path.join(root, 'clips', 'day', 'hi.wav');
    expect(outcome).toStrictEqual({ kind: 'ok', text: `Wrote ${target} (1.00 s).`, path: target });
    expect(readFileSync(target)).toStrictEqual(Buffer.from(WAV));
  });

  it('overwrites an existing --output file', async () => {
    const target = path.join(root, 'hi.wav');
    writeFileSync(target, 'old');

    const outcome = await runTts(root, text({ output: 'hi.wav' }), deps([fakeProvider('first')]));

    expect(outcome.kind).toBe('ok');
    expect(readFileSync(target)).toStrictEqual(Buffer.from(WAV));
  });
});

describe('runTts provider walk', () => {
  it('falls back under auto and prints only the success', async () => {
    const first = fakeProvider('first', failing('HTTP 500 Internal Server Error'));
    const second = fakeProvider('second');

    const outcome = await runTts(root, text(), deps([first, second]));

    expect(outcome.text).toBe(`Wrote ${defaultFile()} (1.00 s).`);
    expect(second.synthesize).toHaveBeenCalledOnce();
  });

  it('tries an explicit provider alone', async () => {
    const first = fakeProvider('first', failing('HTTP 500 Internal Server Error'));
    const second = fakeProvider('second');

    const outcome = await runTts(root, text({ provider: 'first' }), deps([first, second]));

    expect(outcome).toStrictEqual({ kind: 'failure', text: 'TTS failed (first): HTTP 500 Internal Server Error.' });
    expect(second.activate).not.toHaveBeenCalled();
  });

  it('prints every failure in attempt order when all providers fail', async () => {
    const first = fakeProvider('first', failing('HTTP 500 Internal Server Error'));
    const second = fakeProvider('second', async () => Uint8Array.of(1, 2, 3));

    const outcome = await runTts(root, text(), deps([first, second]));

    expect(outcome).toStrictEqual({
      kind: 'failure',
      text: 'TTS: every provider failed.\n- first: HTTP 500 Internal Server Error\n- second: invalid response',
    });
  });

  it('fails bytes that are not the requested format with invalid response and writes nothing', async () => {
    const outcome = await runTts(root, text(), deps([fakeProvider('elevenlabs', async () => Uint8Array.of(9, 9))]));

    expect(outcome).toStrictEqual({ kind: 'failure', text: 'TTS failed (elevenlabs): invalid response.' });
    expect(existsSync(defaultDirectory())).toBe(false);
  });

  it('fails WAV bytes when MP3 was requested', async () => {
    const outcome = await runTts(root, text({ format: 'mp3' }), deps([fakeProvider('first')]));

    expect(outcome.text).toBe('TTS failed (first): invalid response.');
    expect(existsSync(defaultDirectory())).toBe(false);
  });

  it('falls back to the next provider after invalid bytes', async () => {
    const first = fakeProvider('first', async () => Uint8Array.of(9, 9));
    const second = fakeProvider('second');

    const outcome = await runTts(root, text(), deps([first, second]));

    expect(outcome.text).toBe(`Wrote ${defaultFile()} (1.00 s).`);
  });

  it('falls back to the next provider after a zero-second clip', async () => {
    const first = fakeProvider('first', async () => buildWav({ dataLength: 0 }));
    const second = fakeProvider('second');

    const outcome = await runTts(root, text(), deps([first, second]));

    expect(outcome.text).toBe(`Wrote ${defaultFile()} (1.00 s).`);
    expect(second.synthesize).toHaveBeenCalledOnce();
  });

  it('fails a zero-second clip from the only provider with invalid response and writes nothing', async () => {
    const provider = fakeProvider('elevenlabs', async () => buildWav({ dataLength: 0 }));

    const outcome = await runTts(root, text(), deps([provider]));

    expect(outcome).toStrictEqual({ kind: 'failure', text: 'TTS failed (elevenlabs): invalid response.' });
    expect(existsSync(defaultDirectory())).toBe(false);
  });

  it('calls the reporter once when a provider throws a non-request error', async () => {
    const reportDisabled = vi.fn();
    const first = fakeProvider('first', async () => {
      throw new Error('boom.');
    });

    const outcome = await runTts(root, text(), deps([first, fakeProvider('second')], { reportDisabled }));

    expect(reportDisabled).toHaveBeenCalledOnce();
    expect(reportDisabled).toHaveBeenCalledWith('first', 'provider failed: boom');
    expect(outcome.kind).toBe('ok');
  });
});

describe('runTts early refusals', () => {
  it('returns a resolution line without activating a provider', async () => {
    const provider = fakeProvider('elevenlabs', async () => WAV, { token: 'elevenlabs' });

    const outcome = await runTts(root, text(), deps([provider]));

    expect(outcome).toStrictEqual({ kind: 'failure', text: 'TTS: no provider configured.' });
    expect(provider.activate).not.toHaveBeenCalled();
  });

  it.each([
    ['an --output extension that does not match --format', text({ format: 'mp3', output: 'hi.wav' }), 'TTS: --output must name a .mp3 file.'],
    ['an --output outside the root', text({ output: '../hi.wav' }), 'Outside the workspace: ../hi.wav.'],
    ['a tts file outside the root', file('../notes.txt'), 'Outside the workspace: ../notes.txt.'],
    ['a missing tts file', file('missing.txt'), 'File not found: missing.txt.'],
  ])('refuses %s before resolving a provider', async (_name, command, line) => {
    const provider = fakeProvider('elevenlabs', async () => WAV, { token: 'elevenlabs' });

    const outcome = await runTts(root, command, deps([provider]));

    expect(outcome).toStrictEqual({ kind: 'failure', text: line });
    expect(provider.activate).not.toHaveBeenCalled();
    expect(existsSync(defaultDirectory())).toBe(false);
  });

  it('refuses an empty tts file before resolving a provider', async () => {
    writeFileSync(path.join(root, 'empty.txt'), '  \n');
    const provider = fakeProvider('elevenlabs', async () => WAV, { token: 'elevenlabs' });

    const outcome = await runTts(root, file('empty.txt'), deps([provider]));

    expect(outcome).toStrictEqual({ kind: 'failure', text: 'TTS: nothing to speak in empty.txt.' });
    expect(provider.activate).not.toHaveBeenCalled();
  });
});

describe('runTts cancellation', () => {
  it('rejects before anything runs when the signal already aborted', async () => {
    const controller = new AbortController();
    const abortError = new Error('cancelled before the run');
    controller.abort(abortError);
    const provider = fakeProvider('first');

    await expect(runTts(root, text(), deps([provider], { signal: controller.signal }))).rejects.toBe(abortError);
    expect(provider.activate).not.toHaveBeenCalled();
    expect(existsSync(defaultDirectory())).toBe(false);
  });

  it('rejects and starts no second attempt when the first attempt aborts', async () => {
    const controller = new AbortController();
    const abortError = new Error('cancelled during the first attempt');
    const first = fakeProvider('first', async () => {
      controller.abort(abortError);
      throw abortError;
    });
    const second = fakeProvider('second');

    await expect(runTts(root, text(), deps([first, second], { signal: controller.signal }))).rejects.toBe(abortError);
    expect(second.activate).not.toHaveBeenCalled();
    expect(existsSync(defaultDirectory())).toBe(false);
  });

  it('rejects and writes nothing when a valid response arrives after the abort', async () => {
    const controller = new AbortController();
    const abortError = new Error('cancelled as the clip arrived');
    const provider = fakeProvider('first', async () => {
      controller.abort(abortError);
      return WAV;
    });

    await expect(runTts(root, text(), deps([provider], { signal: controller.signal }))).rejects.toBe(abortError);
    expect(existsSync(defaultDirectory())).toBe(false);
  });

  it('rejects when the only provider fails as the signal aborts', async () => {
    const controller = new AbortController();
    const abortError = new Error('cancelled on the final failure');
    const provider = fakeProvider('first', async () => {
      throw new Error('boom.');
    });
    const reportDisabled = vi.fn(() => {
      controller.abort(abortError);
    });

    await expect(runTts(root, text(), deps([provider], { signal: controller.signal, reportDisabled })))
      .rejects.toBe(abortError);
    expect(reportDisabled).toHaveBeenCalledWith('first', 'provider failed: boom');
    expect(existsSync(defaultDirectory())).toBe(false);
  });
});

describe('runTts write-time confinement', () => {
  it('refuses an --output whose parent became an outside symlink during the call', async () => {
    const link = path.join(root, 'link');
    mkdirSync(link);
    const provider = fakeProvider('first', async () => {
      rmSync(link, { recursive: true });
      symlinkSync(outside, link);
      return WAV;
    });

    const outcome = await runTts(root, text({ output: 'link/hi.wav' }), deps([provider]));

    expect(outcome).toStrictEqual({ kind: 'failure', text: 'Outside the workspace: link/hi.wav.' });
    expect(readdirSync(outside)).toStrictEqual([]);
    expect(readdirSync(root)).toStrictEqual(['link']);
  });

  it('refuses a default target whose .janissary/tts became an outside symlink during the call', async () => {
    const directory = path.join(root, '.janissary', 'tts');
    mkdirSync(directory, { recursive: true });
    const provider = fakeProvider('first', async () => {
      rmSync(directory, { recursive: true });
      symlinkSync(outside, directory);
      return WAV;
    });

    const outcome = await runTts(root, text(), deps([provider]));

    expect(outcome).toStrictEqual({
      kind: 'failure',
      text: `Outside the workspace: ${path.join('.janissary', 'tts', DEFAULT_NAME)}.`,
    });
    expect(readdirSync(outside)).toStrictEqual([]);
    expect(readdirSync(path.join(root, '.janissary'))).toStrictEqual(['tts']);
  });
});

describe('runTts write failures', () => {
  it('resolves a failure when the default target\'s .janissary is a regular file', async () => {
    writeFileSync(defaultDirectory(), '');
    const provider = fakeProvider('first');

    const outcome = await runTts(root, text(), deps([provider]));

    expect(provider.synthesize).toHaveBeenCalledOnce();
    expect(outcome).toStrictEqual({
      kind: 'failure',
      text: `Filesystem error ENOTDIR; check the item and destination, then try again: ${path.join('.janissary', 'tts', DEFAULT_NAME)}.`,
    });
  });
});
