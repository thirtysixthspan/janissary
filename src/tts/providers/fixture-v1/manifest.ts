import type { TtsProviderManifest } from '../contract.js';

export const fixtureV1Manifest = {
  id: 'fixture-v1',
  apiVersion: 1,
  token: 'elevenlabs',
  formats: ['wav'],
  activate: () => import('./provider.js'),
} as const satisfies TtsProviderManifest;
