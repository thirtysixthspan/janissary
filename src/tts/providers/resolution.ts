import type { ProjectTokens } from '../../project/tokens.js';
import type { FailureHeadings, ProviderFailure } from '../../provider-attempts/failure-lines.js';
import { formatFailures } from '../../provider-attempts/failure-lines.js';
import type { DisabledReason } from '../../provider-attempts/attempt-guards.js';
import type { TtsFormat } from '../format.js';
import { ttsProviderConfigured } from './configured.js';
import type { TtsProviderManifest } from './contract.js';

export const TTS_FAILURE_HEADINGS: FailureHeadings = {
  failed: 'TTS failed',
  everyFailed: 'TTS: every provider failed.',
};

export type TtsAttemptResolution =
  | { kind: 'attempts'; manifests: TtsProviderManifest[] }
  | { kind: 'line'; line: string };

function lineResult(line: string): TtsAttemptResolution {
  return { kind: 'line', line };
}

function storedFailures(
  manifests: readonly TtsProviderManifest[],
  disabledReason: DisabledReason,
): ProviderFailure[] {
  return manifests.flatMap((manifest) => {
    const reason = disabledReason(manifest.id);
    return reason === undefined ? [] : [{ name: manifest.id, reason }];
  });
}

function autoAttempts(
  manifests: readonly TtsProviderManifest[],
  disabledReason: DisabledReason,
  tokens: ProjectTokens,
  format: TtsFormat,
): TtsAttemptResolution {
  const configured = manifests.filter((manifest) => ttsProviderConfigured(manifest, tokens));
  if (configured.length === 0) return lineResult('TTS: no provider configured.');
  const serving = configured.filter((manifest) => manifest.formats.includes(format));
  if (serving.length === 0) return lineResult(`TTS: no configured provider serves ${format}.`);
  const stored = storedFailures(serving, disabledReason);
  if (stored.length === serving.length) {
    return lineResult(formatFailures(stored, TTS_FAILURE_HEADINGS));
  }
  const enabled = serving.filter((manifest) => disabledReason(manifest.id) === undefined);
  return { kind: 'attempts', manifests: enabled };
}

function explicitAttempts(
  manifests: readonly TtsProviderManifest[],
  disabledReason: DisabledReason,
  tokens: ProjectTokens,
  requested: string,
  typedName: string,
  format: TtsFormat,
): TtsAttemptResolution {
  const manifest = manifests.find((candidate) => candidate.id === requested);
  if (manifest === undefined) {
    const available = ['auto', ...manifests.map((candidate) => candidate.id)].join(', ');
    return lineResult(`TTS: unknown provider "${typedName}" (available: ${available}).`);
  }
  const stored = storedFailures([manifest], disabledReason);
  if (stored.length > 0) return lineResult(formatFailures(stored, TTS_FAILURE_HEADINGS));
  if (!ttsProviderConfigured(manifest, tokens)) {
    return lineResult(`TTS: provider "${manifest.id}" is not configured.`);
  }
  if (!manifest.formats.includes(format)) {
    return lineResult(`TTS: provider "${manifest.id}" does not serve ${format}.`);
  }
  return { kind: 'attempts', manifests: [manifest] };
}

export function resolveTtsAttempts(
  manifests: readonly TtsProviderManifest[],
  disabledReason: DisabledReason,
  tokens: ProjectTokens,
  name: string,
  format: TtsFormat,
): TtsAttemptResolution {
  const requested = name.toLowerCase();
  if (requested === 'auto') return autoAttempts(manifests, disabledReason, tokens, format);
  return explicitAttempts(manifests, disabledReason, tokens, requested, name, format);
}
