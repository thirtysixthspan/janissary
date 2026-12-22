import { describe, expect, it } from 'vitest';
import type { ProjectTokenName } from '../../project/tokens.js';
import { ttsProviderApiKey, ttsProviderConfigured } from './configured.js';
import type { TtsProviderManifest } from './contract.js';
import { TTS_PROVIDER_API_VERSION } from './contract.js';

function manifest(token?: ProjectTokenName): TtsProviderManifest {
  return {
    id: 'fake',
    apiVersion: TTS_PROVIDER_API_VERSION,
    ...(token !== undefined && { token }),
    formats: ['wav'],
    activate: async () => ({ provider: {} }),
  };
}

describe('ttsProviderConfigured and ttsProviderApiKey', () => {
  it('treats a tokenless manifest as configured with an empty key', () => {
    expect(ttsProviderConfigured(manifest(), {})).toBe(true);
    expect(ttsProviderApiKey(manifest(), { elevenlabs: 'k' })).toBe('');
  });

  it('returns a present token as the key and counts the manifest as configured', () => {
    const tokens = { elevenlabs: 'eleven-key' };
    expect(ttsProviderConfigured(manifest('elevenlabs'), tokens)).toBe(true);
    expect(ttsProviderApiKey(manifest('elevenlabs'), tokens)).toBe('eleven-key');
  });

  it('treats a missing token as unconfigured with an empty key', () => {
    expect(ttsProviderConfigured(manifest('elevenlabs'), { tavily: 'other' })).toBe(false);
    expect(ttsProviderApiKey(manifest('elevenlabs'), { tavily: 'other' })).toBe('');
  });

  it('treats an empty-string token as unconfigured with an empty key', () => {
    expect(ttsProviderConfigured(manifest('elevenlabs'), { elevenlabs: '' })).toBe(false);
    expect(ttsProviderApiKey(manifest('elevenlabs'), { elevenlabs: '' })).toBe('');
  });
});
