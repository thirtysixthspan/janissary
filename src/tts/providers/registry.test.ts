import { describe, expect, it, vi, type Mock } from 'vitest';
import type { ProjectTokens } from '../../project/tokens.js';
import { ProviderRequestError } from '../../web/providers/contract.js';
import type { WebSearchCapability } from '../../web/providers/contract.js';
import { TTS_PROVIDER_API_VERSION } from './contract.js';
import type {
  TtsProvider,
  TtsProviderManifest,
  TtsProviderModule,
  TtsSynthesisRequest,
} from './contract.js';
import { createTtsProviderRegistry } from './registry.js';
import type { TtsAttemptOutcome } from './registry.js';
import type { TtsAttemptResolution } from './resolution.js';

const REQUEST: TtsSynthesisRequest = { text: 'hello', format: 'wav' };

const TOKENS: ProjectTokens = { elevenlabs: 'eleven-key', tavily: 'second-key' };

function capability(signal?: AbortSignal): WebSearchCapability {
  const fetchStub: typeof fetch = async () => Response.json({});
  return signal
    ? { apiKey: 'test-key', fetch: fetchStub, signal }
    : { apiKey: 'test-key', fetch: fetchStub };
}

function abortedSignal(reason: unknown): AbortSignal {
  const controller = new AbortController();
  controller.abort(reason);
  return controller.signal;
}

function moduleFor(synthesize: TtsProvider['synthesize']): TtsProviderModule {
  return { provider: { synthesize } };
}

function returning(value: unknown): TtsProviderModule {
  return { provider: { synthesize: async () => value as Uint8Array } };
}

type FakeManifestOptions = {
  apiVersion?: number;
  module?: TtsProviderModule;
  activate?: () => Promise<TtsProviderModule>;
};

type FakeManifest = TtsProviderManifest & {
  activate: Mock<() => Promise<TtsProviderModule>>;
};

function fakeManifest(id: 'elevenlabs' | 'second', options: FakeManifestOptions = {}): FakeManifest {
  const module = options.module ?? moduleFor(async () => new Uint8Array([1, 2, 3]));
  const activate = options.activate ?? (async () => module);
  return {
    id,
    apiVersion: options.apiVersion ?? TTS_PROVIDER_API_VERSION,
    token: id === 'elevenlabs' ? 'elevenlabs' : 'tavily',
    formats: ['wav', 'mp3'],
    activate: vi.fn(activate),
  };
}

function throwing(error: unknown): TtsProviderModule {
  return moduleFor(async () => {
    throw error;
  });
}

function ids(resolution: TtsAttemptResolution): string[] {
  if (resolution.kind !== 'attempts') throw new Error('expected attempts');
  return resolution.manifests.map((manifest) => manifest.id);
}

function line(resolution: TtsAttemptResolution): string {
  if (resolution.kind !== 'line') throw new Error('expected a line');
  return resolution.line;
}

function bytesOf(outcome: TtsAttemptOutcome): Uint8Array {
  if (outcome.kind !== 'audio') throw new Error('expected audio');
  return outcome.bytes;
}

describe('createTtsProviderRegistry', () => {
  it('lists provider names in the given order, disabled ones included', async () => {
    const elevenlabs = fakeManifest('elevenlabs', { module: throwing(new Error('boom.')) });
    const registry = createTtsProviderRegistry([fakeManifest('second'), elevenlabs]);

    expect(registry.providerNames()).toEqual(['second', 'elevenlabs']);
    await registry.runAttempt(elevenlabs, REQUEST, capability());
    expect(registry.providerNames()).toEqual(['second', 'elevenlabs']);
  });

  it('returns the synthesized bytes unchanged', async () => {
    const bytes = new Uint8Array([9, 8, 7]);
    const manifest = fakeManifest('elevenlabs', { module: returning(bytes) });
    const registry = createTtsProviderRegistry([manifest]);

    const outcome = await registry.runAttempt(manifest, REQUEST, capability());

    expect(outcome).toEqual({ kind: 'audio', bytes });
    expect(bytesOf(outcome)).toBe(bytes);
  });

  it('returns an empty byte array unchanged', async () => {
    const bytes = new Uint8Array(0);
    const manifest = fakeManifest('elevenlabs', { module: returning(bytes) });
    const registry = createTtsProviderRegistry([manifest]);

    expect(bytesOf(await registry.runAttempt(manifest, REQUEST, capability()))).toBe(bytes);
  });

  it('accepts a Buffer as bytes', async () => {
    const bytes = Buffer.from([1, 2]);
    const manifest = fakeManifest('elevenlabs', { module: returning(bytes) });
    const registry = createTtsProviderRegistry([manifest]);

    expect(bytesOf(await registry.runAttempt(manifest, REQUEST, capability()))).toBe(bytes);
  });

  it('returns audio even when the signal is already aborted', async () => {
    const bytes = new Uint8Array([4]);
    const manifest = fakeManifest('elevenlabs', { module: returning(bytes) });
    const registry = createTtsProviderRegistry([manifest]);

    const outcome = await registry.runAttempt(manifest, REQUEST, capability(abortedSignal('stop')));

    expect(outcome).toEqual({ kind: 'audio', bytes });
  });

  it('passes the request and capability to synthesize', async () => {
    const synthesize = vi.fn(async () => new Uint8Array([1]));
    const manifest = fakeManifest('elevenlabs', { module: moduleFor(synthesize) });
    const registry = createTtsProviderRegistry([manifest]);
    const given = capability();

    await registry.runAttempt(manifest, REQUEST, given);

    expect(synthesize).toHaveBeenCalledWith(REQUEST, given);
  });

  it('reports a ProviderRequestError as failed without disabling', async () => {
    const manifest = fakeManifest('elevenlabs', {
      module: throwing(new ProviderRequestError('HTTP 429 Too Many Requests')),
    });
    const registry = createTtsProviderRegistry([manifest]);
    const report = vi.fn();

    const outcome = await registry.runAttempt(manifest, REQUEST, capability(), report);

    expect(outcome).toEqual({ kind: 'failed', reason: 'HTTP 429 Too Many Requests' });
    expect(report).not.toHaveBeenCalled();
    expect(ids(registry.resolveAttempts('auto', 'wav', TOKENS))).toEqual(['elevenlabs']);
  });

  it('disables a provider whose synthesize throws, reporting once and keeping the first reason', async () => {
    let call = 0;
    const elevenlabs = fakeManifest('elevenlabs', {
      module: moduleFor(async () => {
        call += 1;
        throw new Error(call === 1 ? 'boom.' : 'second failure');
      }),
    });
    const second = fakeManifest('second');
    const registry = createTtsProviderRegistry([elevenlabs, second]);
    const report = vi.fn();

    const first = await registry.runAttempt(elevenlabs, REQUEST, capability(), report);
    const again = await registry.runAttempt(elevenlabs, REQUEST, capability(), report);

    expect(first).toEqual({ kind: 'plugin-failed', reason: 'provider failed: boom' });
    expect(again).toEqual({ kind: 'plugin-failed', reason: 'provider failed: second failure' });
    expect(report).toHaveBeenCalledOnce();
    expect(report).toHaveBeenCalledWith('elevenlabs', 'provider failed: boom');
    expect(ids(registry.resolveAttempts('auto', 'wav', TOKENS))).toEqual(['second']);
    expect(line(registry.resolveAttempts('elevenlabs', 'wav', TOKENS)))
      .toBe('TTS failed (elevenlabs): provider failed: boom.');
  });

  it('disables a provider whose activate throws a ProviderRequestError', async () => {
    const manifest = fakeManifest('elevenlabs', {
      activate: async () => {
        throw new ProviderRequestError('HTTP 500 Internal Server Error');
      },
    });
    const registry = createTtsProviderRegistry([manifest]);
    const report = vi.fn();

    const outcome = await registry.runAttempt(manifest, REQUEST, capability(), report);

    expect(outcome).toEqual({
      kind: 'plugin-failed',
      reason: 'provider failed: HTTP 500 Internal Server Error',
    });
    expect(report).toHaveBeenCalledWith('elevenlabs', 'provider failed: HTTP 500 Internal Server Error');
    expect(line(registry.resolveAttempts('elevenlabs', 'wav', TOKENS)))
      .toBe('TTS failed (elevenlabs): provider failed: HTTP 500 Internal Server Error.');
  });

  it('keeps only the first line of a multi-line activation failure', async () => {
    const manifest = fakeManifest('elevenlabs', {
      activate: async () => {
        throw new Error('cannot load module.\n    at somewhere');
      },
    });
    const registry = createTtsProviderRegistry([manifest]);

    expect(await registry.runAttempt(manifest, REQUEST, capability()))
      .toEqual({ kind: 'plugin-failed', reason: 'provider failed: cannot load module' });
  });

  it('disables a module whose provider has no synthesize, reporting once', async () => {
    const manifest = fakeManifest('elevenlabs', { module: { provider: {} } });
    const registry = createTtsProviderRegistry([manifest]);
    const report = vi.fn();
    const expected = { kind: 'plugin-failed', reason: 'provider failed: module has no synthesize' };

    const first = await registry.runAttempt(manifest, REQUEST, capability(), report);
    const again = await registry.runAttempt(manifest, REQUEST, capability(), report);

    expect(first).toEqual(expected);
    expect(again).toEqual(expected);
    expect(report).toHaveBeenCalledOnce();
    expect(report).toHaveBeenCalledWith('elevenlabs', 'provider failed: module has no synthesize');
    expect(line(registry.resolveAttempts('elevenlabs', 'wav', TOKENS)))
      .toBe('TTS failed (elevenlabs): provider failed: module has no synthesize.');
  });

  it('refuses a different provider API version without activating, reporting once', async () => {
    const manifest = fakeManifest('elevenlabs', { apiVersion: 2 });
    const registry = createTtsProviderRegistry([manifest]);
    const report = vi.fn();
    const expected = { kind: 'plugin-failed', reason: 'requires provider API 2' };

    const first = await registry.runAttempt(manifest, REQUEST, capability(), report);
    const again = await registry.runAttempt(manifest, REQUEST, capability(), report);

    expect(first).toEqual(expected);
    expect(again).toEqual(expected);
    expect(manifest.activate).not.toHaveBeenCalled();
    expect(report).toHaveBeenCalledOnce();
    expect(report).toHaveBeenCalledWith('elevenlabs', 'requires provider API 2');
    expect(line(registry.resolveAttempts('elevenlabs', 'wav', TOKENS)))
      .toBe('TTS failed (elevenlabs): requires provider API 2.');
  });

  it.each([
    ['a string', 'not bytes'],
    ['a plain array', [1, 2, 3]],
  ])('disables a provider whose synthesize resolves to %s, reporting once', async (_label, value) => {
    const manifest = fakeManifest('elevenlabs', { module: returning(value) });
    const registry = createTtsProviderRegistry([manifest]);
    const report = vi.fn();
    const expected = { kind: 'plugin-failed', reason: 'provider failed: synthesize did not return bytes' };

    const first = await registry.runAttempt(manifest, REQUEST, capability(), report);
    const again = await registry.runAttempt(manifest, REQUEST, capability(), report);

    expect(first).toEqual(expected);
    expect(again).toEqual(expected);
    expect(report).toHaveBeenCalledOnce();
    expect(report).toHaveBeenCalledWith('elevenlabs', 'provider failed: synthesize did not return bytes');
    expect(line(registry.resolveAttempts('elevenlabs', 'wav', TOKENS)))
      .toBe('TTS failed (elevenlabs): provider failed: synthesize did not return bytes.');
  });

  it('disables without a reporter', async () => {
    const manifest = fakeManifest('elevenlabs', { module: throwing(new Error('boom')) });
    const registry = createTtsProviderRegistry([manifest]);

    await registry.runAttempt(manifest, REQUEST, capability());

    expect(line(registry.resolveAttempts('elevenlabs', 'wav', TOKENS)))
      .toBe('TTS failed (elevenlabs): provider failed: boom.');
  });

  describe('with an aborted signal', () => {
    const reason = new Error('cancelled');

    async function expectAbortedWithout(
      manifest: FakeManifest,
      expected: unknown,
    ): Promise<void> {
      const registry = createTtsProviderRegistry([manifest]);
      const report = vi.fn();

      const outcome = await registry.runAttempt(
        manifest,
        REQUEST,
        capability(abortedSignal(reason)),
        report,
      );

      expect(outcome.kind).toBe('aborted');
      expect(outcome.kind === 'aborted' ? outcome.error : undefined).toBe(expected);
      expect(report).not.toHaveBeenCalled();
      expect(ids(registry.resolveAttempts('auto', 'wav', TOKENS))).toEqual(['elevenlabs']);
      expect(ids(registry.resolveAttempts('elevenlabs', 'wav', TOKENS))).toEqual(['elevenlabs']);
    }

    it('returns the error a synthesize throws', async () => {
      const thrown = new Error('aborted fetch');
      await expectAbortedWithout(fakeManifest('elevenlabs', { module: throwing(thrown) }), thrown);
    });

    it('returns the error an activate throws', async () => {
      const thrown = new Error('aborted import');
      const manifest = fakeManifest('elevenlabs', {
        activate: async () => {
          throw thrown;
        },
      });
      await expectAbortedWithout(manifest, thrown);
    });

    it('returns the signal reason for a missing synthesize', async () => {
      await expectAbortedWithout(fakeManifest('elevenlabs', { module: { provider: {} } }), reason);
    });

    it('returns the signal reason for a result that is not bytes', async () => {
      await expectAbortedWithout(fakeManifest('elevenlabs', { module: returning('text') }), reason);
    });
  });

  it('keeps a separate disabled set for each registry', async () => {
    const manifest = fakeManifest('elevenlabs', { module: throwing(new Error('boom')) });
    const broken = createTtsProviderRegistry([manifest]);
    const other = createTtsProviderRegistry([manifest]);

    await broken.runAttempt(manifest, REQUEST, capability());

    expect(line(broken.resolveAttempts('elevenlabs', 'wav', TOKENS)))
      .toBe('TTS failed (elevenlabs): provider failed: boom.');
    expect(ids(other.resolveAttempts('elevenlabs', 'wav', TOKENS))).toEqual(['elevenlabs']);
    expect(ids(other.resolveAttempts('auto', 'wav', TOKENS))).toEqual(['elevenlabs']);
  });
});
