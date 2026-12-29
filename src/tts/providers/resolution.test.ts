import { describe, expect, it, vi, type Mock } from 'vitest';
import type { ProjectTokenName, ProjectTokens } from '../../project/tokens.js';
import { formatFailures } from '../../provider-attempts/failure-lines.js';
import type { DisabledReason } from '../../provider-attempts/attempt-guards.js';
import type { TtsFormat } from '../format.js';
import type { TtsProviderManifest, TtsProviderModule } from './contract.js';
import { TTS_PROVIDER_API_VERSION } from './contract.js';
import type { TtsAttemptResolution } from './resolution.js';
import { resolveTtsAttempts, TTS_FAILURE_HEADINGS } from './resolution.js';

const TOKENS: ProjectTokens = { elevenlabs: 'eleven-key', tavily: 'second-key' };

type FakeManifest = TtsProviderManifest & {
  activate: Mock<() => Promise<TtsProviderModule>>;
};

function fakeManifest(
  id: string,
  token: ProjectTokenName | undefined,
  formats: readonly TtsFormat[] = ['wav', 'mp3'],
): FakeManifest {
  return {
    id,
    apiVersion: TTS_PROVIDER_API_VERSION,
    ...(token !== undefined && { token }),
    formats,
    activate: vi.fn(async () => ({ provider: {} })),
  };
}

function pair(): FakeManifest[] {
  return [fakeManifest('elevenlabs', 'elevenlabs'), fakeManifest('second', 'tavily', ['mp3'])];
}

function disabled(entries: readonly (readonly [string, string])[] = []): DisabledReason {
  const map = new Map(entries);
  return (id) => map.get(id);
}

const none = disabled();

function ids(resolution: TtsAttemptResolution): string[] {
  if (resolution.kind !== 'attempts') throw new Error(`expected attempts, got ${resolution.line}`);
  return resolution.manifests.map((manifest) => manifest.id);
}

function line(resolution: TtsAttemptResolution): string {
  if (resolution.kind !== 'line') throw new Error('expected a line');
  return resolution.line;
}

describe('resolveTtsAttempts provider names', () => {
  it('resolves an explicit name case-insensitively to that provider alone', () => {
    const manifests = pair();
    const resolution = resolveTtsAttempts(manifests, none, TOKENS, 'ElevenLabs', 'mp3');
    expect(resolution).toEqual({ kind: 'attempts', manifests: [manifests[0]] });
  });

  it('treats AUTO and Auto as auto', () => {
    expect(ids(resolveTtsAttempts(pair(), none, TOKENS, 'AUTO', 'mp3'))).toEqual([
      'elevenlabs',
      'second',
    ]);
    expect(ids(resolveTtsAttempts(pair(), none, TOKENS, 'Auto', 'mp3'))).toEqual([
      'elevenlabs',
      'second',
    ]);
  });

  it('names an unknown provider as typed and lists auto then every id in order', () => {
    expect(line(resolveTtsAttempts(pair(), none, TOKENS, 'Polly', 'wav'))).toBe(
      'TTS: unknown provider "Polly" (available: auto, elevenlabs, second).',
    );
    const single = [fakeManifest('elevenlabs', 'elevenlabs')];
    expect(line(resolveTtsAttempts(single, none, { elevenlabs: 'k' }, 'polly', 'wav'))).toBe(
      'TTS: unknown provider "polly" (available: auto, elevenlabs).',
    );
  });
});

describe('resolveTtsAttempts refusal lines', () => {
  it('gives no provider configured for auto when nothing has a token', () => {
    expect(line(resolveTtsAttempts(pair(), none, {}, 'auto', 'wav'))).toBe(
      'TTS: no provider configured.',
    );
  });

  it('refuses an explicit provider with a missing or empty token', () => {
    const single = [fakeManifest('elevenlabs', 'elevenlabs')];
    const expected = 'TTS: provider "elevenlabs" is not configured.';
    expect(line(resolveTtsAttempts(single, none, {}, 'ElevenLabs', 'wav'))).toBe(expected);
    expect(line(resolveTtsAttempts(single, none, { elevenlabs: '' }, 'elevenlabs', 'wav'))).toBe(
      expected,
    );
  });

  it('refuses an explicit provider that does not serve the format', () => {
    expect(line(resolveTtsAttempts(pair(), none, TOKENS, 'second', 'wav'))).toBe(
      'TTS: provider "second" does not serve wav.',
    );
  });

  it('gives no configured provider serves for auto when none serves the format', () => {
    const wavOnly = [fakeManifest('elevenlabs', 'elevenlabs', ['wav'])];
    expect(line(resolveTtsAttempts(wavOnly, none, { elevenlabs: 'k' }, 'auto', 'mp3'))).toBe(
      'TTS: no configured provider serves mp3.',
    );
  });
});

describe('resolveTtsAttempts auto order', () => {
  it('keeps configured providers serving the format in manifest order', () => {
    expect(ids(resolveTtsAttempts(pair(), none, TOKENS, 'auto', 'wav'))).toEqual(['elevenlabs']);
    expect(ids(resolveTtsAttempts(pair(), none, TOKENS, 'auto', 'mp3'))).toEqual([
      'elevenlabs',
      'second',
    ]);
  });

  it('counts a tokenless provider as configured with empty tokens', () => {
    const manifests = [fakeManifest('elevenlabs', 'elevenlabs'), fakeManifest('local', undefined)];
    expect(ids(resolveTtsAttempts(manifests, none, {}, 'auto', 'wav'))).toEqual(['local']);
  });

  it('leaves out an unconfigured provider while keeping the rest in order', () => {
    expect(ids(resolveTtsAttempts(pair(), none, { tavily: 'k' }, 'auto', 'mp3'))).toEqual([
      'second',
    ]);
  });
});

describe('resolveTtsAttempts disabled providers', () => {
  it('skips a disabled provider in auto while the others remain', () => {
    const reasons = disabled([['elevenlabs', 'provider failed: boom']]);
    expect(ids(resolveTtsAttempts(pair(), reasons, TOKENS, 'auto', 'mp3'))).toEqual(['second']);
  });

  it('gives the single stored line when the only serving provider is disabled', () => {
    const reasons = disabled([['elevenlabs', 'provider failed: boom']]);
    expect(line(resolveTtsAttempts(pair(), reasons, TOKENS, 'auto', 'wav'))).toBe(
      'TTS failed (elevenlabs): provider failed: boom.',
    );
  });

  it('gives the every-provider block in order when every serving provider is disabled', () => {
    const manifests = [fakeManifest('elevenlabs', 'elevenlabs'), fakeManifest('second', 'tavily')];
    const reasons = disabled([
      ['second', 'provider failed: bang'],
      ['elevenlabs', 'provider failed: boom'],
    ]);
    expect(line(resolveTtsAttempts(manifests, reasons, TOKENS, 'auto', 'wav'))).toBe(
      [
        'TTS: every provider failed.',
        '- elevenlabs: provider failed: boom',
        '- second: provider failed: bang',
      ].join('\n'),
    );
  });

  it('leaves a disabled provider that is unconfigured or not serving out of the block', () => {
    const reasons = disabled([
      ['elevenlabs', 'provider failed: boom'],
      ['second', 'provider failed: bang'],
    ]);
    expect(line(resolveTtsAttempts(pair(), reasons, { elevenlabs: 'k' }, 'auto', 'mp3'))).toBe(
      'TTS failed (elevenlabs): provider failed: boom.',
    );
    expect(line(resolveTtsAttempts(pair(), reasons, {}, 'auto', 'mp3'))).toBe(
      'TTS: no provider configured.',
    );
    const mp3Only = [fakeManifest('second', 'tavily', ['mp3'])];
    expect(line(resolveTtsAttempts(mp3Only, reasons, TOKENS, 'auto', 'wav'))).toBe(
      'TTS: no configured provider serves wav.',
    );
  });

  it('gives an explicit disabled provider its stored line before other refusals', () => {
    const reasons = disabled([['second', 'provider failed: bang']]);
    const stored = 'TTS failed (second): provider failed: bang.';
    expect(line(resolveTtsAttempts(pair(), reasons, TOKENS, 'Second', 'mp3'))).toBe(stored);
    expect(line(resolveTtsAttempts(pair(), reasons, {}, 'second', 'wav'))).toBe(stored);
  });

  it('reports not configured before format not served for an explicit provider', () => {
    expect(line(resolveTtsAttempts(pair(), none, {}, 'second', 'wav'))).toBe(
      'TTS: provider "second" is not configured.',
    );
  });
});

describe('resolveTtsAttempts side effects', () => {
  it('never activates a manifest, explicit or auto', () => {
    const manifests = pair();
    const reasons = disabled([['second', 'provider failed: bang']]);
    resolveTtsAttempts(manifests, none, TOKENS, 'auto', 'mp3');
    resolveTtsAttempts(manifests, reasons, TOKENS, 'auto', 'mp3');
    resolveTtsAttempts(manifests, none, TOKENS, 'elevenlabs', 'wav');
    resolveTtsAttempts(manifests, reasons, TOKENS, 'second', 'mp3');
    resolveTtsAttempts(manifests, none, {}, 'unknown', 'wav');
    for (const manifest of manifests) expect(manifest.activate).not.toHaveBeenCalled();
  });
});

describe('TTS_FAILURE_HEADINGS', () => {
  it('formats one failure and several failures with the TTS headings', () => {
    expect(formatFailures([{ name: 'elevenlabs', reason: 'HTTP 401' }], TTS_FAILURE_HEADINGS)).toBe(
      'TTS failed (elevenlabs): HTTP 401.',
    );
    expect(
      formatFailures(
        [
          { name: 'elevenlabs', reason: 'HTTP 401' },
          { name: 'second', reason: 'timeout' },
        ],
        TTS_FAILURE_HEADINGS,
      ),
    ).toBe(['TTS: every provider failed.', '- elevenlabs: HTTP 401', '- second: timeout'].join('\n'));
  });
});
