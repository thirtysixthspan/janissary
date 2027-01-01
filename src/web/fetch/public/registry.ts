import { errorFirstLine } from '../../../error-text.js';
import type { ProjectTokens } from '../../../project/tokens.js';
import type { ReportDisabled } from '../../../provider-attempts/attempt-guards.js';
import type {
  WebFetchFormat,
  WebFetchRequest,
  WebSearchProviderManifest,
  WebSearchRequest,
} from '../../providers/contract.js';
import type { ProviderCapability } from '../../../provider-attempts/contract.js';
import type { AttemptOutcome, FetchAttemptOutcome, ProviderRegistry } from '../../providers/registry.js';
import type { AttemptResolution } from '../../providers/resolution.js';
import {
  isPublicFetchDestination,
  PUBLIC_FETCH_REFUSAL,
  resolveHostAddresses,
  type DestinationResolver,
} from './destination.js';
import { createPublicFetch, type PublicRequest } from './transport.js';

export type PublicRegistryDeps = {
  resolve?: DestinationResolver;
  request?: PublicRequest;
};

export function createPublicFetchRegistry(
  registry: ProviderRegistry,
  deps: PublicRegistryDeps = {},
): ProviderRegistry {
  const resolve = deps.resolve ?? resolveHostAddresses;
  const guardedFetch = createPublicFetch({ resolve, request: deps.request });

  async function runFetchAttempt(
    manifest: WebSearchProviderManifest,
    request: WebFetchRequest,
    capability: ProviderCapability,
    reportDisabled?: ReportDisabled,
  ): Promise<FetchAttemptOutcome> {
    const guarded = manifest.id === 'local' ? { ...capability, fetch: guardedFetch } : capability;
    const outcome = await registry.runFetchAttempt(manifest, request, guarded, reportDisabled);
    if (outcome.kind !== 'fetched' && outcome.kind !== 'redirected') return outcome;
    try {
      if (await isPublicFetchDestination(outcome.url, resolve)) return outcome;
    } catch (error) {
      return { kind: 'failed', reason: errorFirstLine(error, 'provider request failed') };
    }
    return { kind: 'failed', reason: PUBLIC_FETCH_REFUSAL };
  }

  function resolveAttempts(name: string, tokens: ProjectTokens): AttemptResolution {
    return registry.resolveAttempts(name, tokens);
  }

  function resolveFetch(
    name: string,
    format: WebFetchFormat,
    tokens: ProjectTokens,
  ): AttemptResolution {
    return registry.resolveFetchAttempts(name, format, tokens);
  }

  function runAttempt(
    manifest: WebSearchProviderManifest,
    request: WebSearchRequest,
    capability: ProviderCapability,
    reportDisabled?: ReportDisabled,
  ): Promise<AttemptOutcome> {
    return registry.runAttempt(manifest, request, capability, reportDisabled);
  }

  return {
    searchProviderNames: () => registry.searchProviderNames(),
    resolveAttempts,
    fetchProviderNames: () => registry.fetchProviderNames(),
    resolveFetchAttempts: resolveFetch,
    runAttempt,
    runFetchAttempt,
  };
}
