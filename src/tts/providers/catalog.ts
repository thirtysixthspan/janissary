import { TTS_PROVIDER_API_VERSION } from './contract.js';
import type { TtsProviderManifest } from './contract.js';

export const elevenlabsManifest = {
  id: 'elevenlabs',
  apiVersion: TTS_PROVIDER_API_VERSION,
  token: 'elevenlabs',
  formats: ['wav', 'mp3'],
  activate: () => import('./elevenlabs.js'),
} as const satisfies TtsProviderManifest;

export const ttsProviderCatalog = [elevenlabsManifest] as const satisfies readonly TtsProviderManifest[];
