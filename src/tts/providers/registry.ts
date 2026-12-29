import type { ProjectTokens } from '../../project/tokens.js';
import { activate } from '../../provider-attempts/activation.js';
import { createAttemptGuards } from '../../provider-attempts/attempt-guards.js';
import type { AttemptFailure, ReportDisabled } from '../../provider-attempts/attempt-guards.js';
import type { ProviderCapability } from '../../provider-attempts/contract.js';
import type { TtsFormat } from '../format.js';
import { TTS_PROVIDER_API_VERSION } from './contract.js';
import type { TtsProviderManifest, TtsSynthesisRequest } from './contract.js';
import { resolveTtsAttempts } from './resolution.js';
import type { TtsAttemptResolution } from './resolution.js';

export type TtsAttemptOutcome =
  | AttemptFailure
  | { kind: 'audio'; bytes: Uint8Array };

export type TtsProviderRegistry = {
  providerNames: () => string[];
  resolveAttempts: (name: string, format: TtsFormat, tokens: ProjectTokens) => TtsAttemptResolution;
  runAttempt: (
    manifest: TtsProviderManifest,
    request: TtsSynthesisRequest,
    capability: ProviderCapability,
    reportDisabled?: ReportDisabled,
  ) => Promise<TtsAttemptOutcome>;
};

export function createTtsProviderRegistry(
  manifests: readonly TtsProviderManifest[],
): TtsProviderRegistry {
  const disabled = new Map<string, string>();
  const guards = createAttemptGuards(disabled);

  function providerNames(): string[] {
    return manifests.map((manifest) => manifest.id);
  }

  function resolveAttempts(
    name: string,
    format: TtsFormat,
    tokens: ProjectTokens,
  ): TtsAttemptResolution {
    return resolveTtsAttempts(manifests, (id) => disabled.get(id), tokens, name, format);
  }

  function activateTtsProvider(
    manifest: TtsProviderManifest,
    capability: ProviderCapability,
    reportDisabled?: ReportDisabled,
  ) {
    return activate(manifest, {
      apiVersion: TTS_PROVIDER_API_VERSION,
      operation: 'synthesize',
      missingReason: 'provider failed: module has no synthesize',
      guards,
      capability,
      reportDisabled,
    });
  }

  async function runAttempt(
    manifest: TtsProviderManifest,
    request: TtsSynthesisRequest,
    capability: ProviderCapability,
    reportDisabled?: ReportDisabled,
  ): Promise<TtsAttemptOutcome> {
    const activated = await activateTtsProvider(manifest, capability, reportDisabled);
    if (activated.kind !== 'loaded') return activated;
    let bytes: unknown;
    try {
      bytes = await activated.provider.synthesize(request, capability);
    } catch (error) {
      return guards.classifyCallFailure(manifest, error, capability, reportDisabled);
    }
    if (!(bytes instanceof Uint8Array)) {
      if (capability.signal?.aborted === true) {
        return { kind: 'aborted', error: capability.signal.reason };
      }
      return guards.disable(
        manifest,
        'provider failed: synthesize did not return bytes',
        reportDisabled,
      );
    }
    return { kind: 'audio', bytes };
  }

  return { providerNames, resolveAttempts, runAttempt };
}
