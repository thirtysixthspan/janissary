import type { ProjectTokens } from '../../project/tokens.js';
import type { TtsProviderManifest } from './contract.js';

export function ttsProviderApiKey(manifest: TtsProviderManifest, tokens: ProjectTokens): string {
  return manifest.token === undefined ? '' : (tokens[manifest.token] ?? '');
}

export function ttsProviderConfigured(
  manifest: TtsProviderManifest,
  tokens: ProjectTokens,
): boolean {
  return manifest.token === undefined || ttsProviderApiKey(manifest, tokens) !== '';
}
