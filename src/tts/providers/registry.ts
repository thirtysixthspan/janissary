import type { ProjectTokens } from '../../project/tokens.js';
import { createAttemptGuards } from '../../web/providers/attempt-guards.js';
import type { AttemptFailure, ReportDisabled } from '../../web/providers/attempt-guards.js';
import type { WebSearchCapability } from '../../web/providers/contract.js';
import type { TtsFormat } from '../format.js';
import { TTS_PROVIDER_API_VERSION } from './contract.js';
import type { TtsProvider, TtsProviderManifest, TtsSynthesisRequest } from './contract.js';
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
    capability: WebSearchCapability,
    reportDisabled?: ReportDisabled,
  ) => Promise<TtsAttemptOutcome>;
};

type SynthesizingProvider = TtsProvider & Required<Pick<TtsProvider, 'synthesize'>>;

type Loaded = AttemptFailure | { kind: 'loaded'; provider: SynthesizingProvider };

function synthesizes(provider: TtsProvider | undefined): provider is SynthesizingProvider {
  return typeof provider?.synthesize === 'function';
}

async function loadProvider(
  manifest: TtsProviderManifest,
): Promise<SynthesizingProvider | undefined> {
  const module = await manifest.activate();
  const { provider } = module;
  return synthesizes(provider) ? provider : undefined;
}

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

  async function activateTtsProvider(
    manifest: TtsProviderManifest,
    capability: WebSearchCapability,
    reportDisabled?: ReportDisabled,
  ): Promise<Loaded> {
    if (manifest.apiVersion !== TTS_PROVIDER_API_VERSION) {
      return guards.disable(
        manifest,
        `requires provider API ${String(manifest.apiVersion)}`,
        reportDisabled,
      );
    }
    let provider: SynthesizingProvider | undefined;
    try {
      provider = await loadProvider(manifest);
    } catch (error) {
      return guards.classifyActivationFailure(manifest, error, capability, reportDisabled);
    }
    if (provider === undefined) {
      if (capability.signal?.aborted === true) {
        return { kind: 'aborted', error: capability.signal.reason };
      }
      return guards.disable(manifest, 'provider failed: module has no synthesize', reportDisabled);
    }
    return { kind: 'loaded', provider };
  }

  async function runAttempt(
    manifest: TtsProviderManifest,
    request: TtsSynthesisRequest,
    capability: WebSearchCapability,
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
