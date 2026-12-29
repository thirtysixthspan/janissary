import { describe, expect, it, vi } from 'vitest';
import { tavilyManifest } from '../../web/providers/catalog.js';
import { WEB_PROVIDER_API_VERSION } from '../../web/providers/contract.js';
import type { ProviderCapability } from '../../provider-attempts/contract.js';
import type { WebSearchProviderManifest } from '../../web/providers/contract.js';
import { webProviderRegistry } from '../../web/providers/default-registry.js';
import { elevenlabsManifest } from './catalog.js';
import { TTS_PROVIDER_API_VERSION } from './contract.js';
import type { TtsProviderManifest } from './contract.js';
import { ttsProviderRegistry } from './default-registry.js';

function capability(): ProviderCapability {
  return { apiKey: 'k', fetch: async () => Response.json({}) };
}

describe('ttsProviderRegistry', () => {
  it('lists the catalog providers', () => {
    expect(ttsProviderRegistry.providerNames()).toEqual(['elevenlabs']);
  });

  it('is one instance shared by every importer', async () => {
    const reimported = await import('./default-registry.js');

    expect(reimported.ttsProviderRegistry).toBe(ttsProviderRegistry);
  });

  it('never disables a web provider that shares a TTS provider id', async () => {
    const brokenTts: TtsProviderManifest = {
      id: 'tavily',
      apiVersion: TTS_PROVIDER_API_VERSION,
      formats: ['wav'],
      activate: async () => ({ provider: {} }),
    };
    const report = vi.fn();

    const outcome = await ttsProviderRegistry.runAttempt(
      brokenTts,
      { text: 'hello', format: 'wav' },
      capability(),
      report,
    );

    expect(outcome).toEqual({ kind: 'plugin-failed', reason: 'provider failed: module has no synthesize' });
    expect(report).toHaveBeenCalledOnce();
    expect(webProviderRegistry.resolveAttempts('tavily', { tavily: 'k' }))
      .toEqual({ kind: 'attempts', manifests: [tavilyManifest] });
  });

  it('never disables a TTS provider that shares a web provider id', async () => {
    const brokenWeb: WebSearchProviderManifest = {
      id: 'elevenlabs',
      apiVersion: WEB_PROVIDER_API_VERSION,
      search: true,
      activate: async () => ({
        provider: {
          search: async () => {
            throw new Error('boom');
          },
        },
      }),
    };
    const report = vi.fn();

    const outcome = await webProviderRegistry.runAttempt(
      brokenWeb,
      { query: 'node.js', numResults: 1, depth: 'basic' },
      capability(),
      report,
    );

    expect(outcome).toEqual({ kind: 'plugin-failed', reason: 'provider failed: boom' });
    expect(report).toHaveBeenCalledOnce();
    expect(ttsProviderRegistry.resolveAttempts('elevenlabs', 'wav', { elevenlabs: 'k' }))
      .toEqual({ kind: 'attempts', manifests: [elevenlabsManifest] });
  });
});
