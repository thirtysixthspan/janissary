import { describe, expect, it, vi } from 'vitest';
import type { WebSearchCapability } from '../../../web/providers/contract.js';
import { TTS_PROVIDER_API_VERSION } from '../contract.js';
import type { TtsProviderManifest, TtsProviderModule, TtsSynthesisRequest } from '../contract.js';
import { createTtsProviderRegistry } from '../registry.js';
import { fixtureV1Manifest } from './manifest.js';

const REQUEST: TtsSynthesisRequest = { text: 'hello', format: 'wav' };

const TOKENS = { elevenlabs: 'k' };

function capability(): WebSearchCapability {
  return { apiKey: 'k', fetch: async () => Response.json({}) };
}

function withActivate(activate: () => Promise<TtsProviderModule>): TtsProviderManifest {
  return { ...fixtureV1Manifest, activate };
}

describe('TTS provider API v1 compatibility', () => {
  it('registers the frozen fixture manifest', () => {
    expect(TTS_PROVIDER_API_VERSION).toBe(1);
    expect(fixtureV1Manifest.apiVersion).toBe(1);

    const registry = createTtsProviderRegistry([fixtureV1Manifest]);

    expect(registry.providerNames()).toEqual(['fixture-v1']);
    expect(registry.resolveAttempts('fixture-v1', 'wav', TOKENS))
      .toEqual({ kind: 'attempts', manifests: [fixtureV1Manifest] });
  });

  it('round-trips a representative synthesis through the frozen fixture', async () => {
    const controller = new AbortController();
    let receivedUrl: URL | undefined;
    let receivedInit: RequestInit | undefined;
    const fetcher = vi.fn<typeof fetch>(async (input, init) => {
      receivedUrl = new URL(String(input));
      receivedInit = init;
      return Response.json({ ignored: true });
    });
    const given: WebSearchCapability = { apiKey: 'k', fetch: fetcher, signal: controller.signal };
    const registry = createTtsProviderRegistry([fixtureV1Manifest]);

    const outcome = await registry.runAttempt(fixtureV1Manifest, REQUEST, given);

    expect(outcome).toEqual({ kind: 'audio', bytes: new Uint8Array([1, 2, 3, 4]) });
    expect(fetcher).toHaveBeenCalledOnce();
    expect(receivedUrl?.href).toBe('https://fixture-v1.invalid/speak?text=hello');
    expect(new Headers(receivedInit?.headers).get('xi-api-key')).toBe('k');
    expect(receivedInit?.signal).toBe(controller.signal);
  });

  it('refuses a version mismatch without activating', async () => {
    const activate = vi.fn(fixtureV1Manifest.activate);
    const manifest: TtsProviderManifest = { ...fixtureV1Manifest, apiVersion: 2, activate };
    const registry = createTtsProviderRegistry([manifest]);
    const report = vi.fn();

    const outcome = await registry.runAttempt(manifest, REQUEST, capability(), report);

    expect(outcome).toEqual({ kind: 'plugin-failed', reason: 'requires provider API 2' });
    expect(activate).not.toHaveBeenCalled();
    expect(report).toHaveBeenCalledOnce();
    expect(report).toHaveBeenCalledWith('fixture-v1', 'requires provider API 2');
  });

  it('contains an activation failure', async () => {
    const manifest = withActivate(async () => {
      throw new Error('boom.');
    });
    const registry = createTtsProviderRegistry([manifest]);

    const outcome = await registry.runAttempt(manifest, REQUEST, capability());

    expect(outcome).toEqual({ kind: 'plugin-failed', reason: 'provider failed: boom' });
    expect(registry.resolveAttempts('fixture-v1', 'wav', TOKENS))
      .toEqual({ kind: 'line', line: 'TTS failed (fixture-v1): provider failed: boom.' });
  });

  it('refuses a module with no synthesize', async () => {
    const manifest = withActivate(async () => ({ provider: {} }));
    const registry = createTtsProviderRegistry([manifest]);

    const outcome = await registry.runAttempt(manifest, REQUEST, capability());

    expect(outcome).toEqual({
      kind: 'plugin-failed',
      reason: 'provider failed: module has no synthesize',
    });
  });
});
