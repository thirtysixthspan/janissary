import { describe, expect, it } from 'vitest';
import { elevenlabsManifest, ttsProviderCatalog } from './catalog.js';
import { TTS_PROVIDER_API_VERSION } from './contract.js';

describe('the real TTS provider catalog', () => {
  it('lists ElevenLabs alone with a lowercase id that is not auto', () => {
    const providerIds = ttsProviderCatalog.map((manifest) => manifest.id);

    expect(providerIds).toEqual(['elevenlabs']);
    expect(new Set(providerIds).size).toBe(providerIds.length);
    for (const id of providerIds) {
      expect(id).toBe(id.toLowerCase());
      expect(id).not.toBe('auto');
    }
  });

  it('declares the ElevenLabs token, formats, and API version', () => {
    expect(elevenlabsManifest.token).toBe('elevenlabs');
    expect(elevenlabsManifest.formats).toEqual(['wav', 'mp3']);
    expect(elevenlabsManifest.apiVersion).toBe(TTS_PROVIDER_API_VERSION);
  });

  it('activates a module whose provider can synthesize', async () => {
    const module = await elevenlabsManifest.activate();

    expect(typeof module.provider.synthesize).toBe('function');
  });
});
