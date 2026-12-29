import type { ProjectTokens } from '../../project/tokens.js';
import { activate } from '../../provider-attempts/activation.js';
import { createAttemptGuards } from '../../provider-attempts/attempt-guards.js';
import type { AttemptFailure, ReportDisabled } from '../../provider-attempts/attempt-guards.js';
import type { ProviderCapability } from '../../provider-attempts/contract.js';
import { fetchesWeb, searchesWeb } from './capabilities.js';
import { WEB_PROVIDER_API_VERSION } from './contract.js';
import type {
  WebFetchFormat,
  WebFetchRequest,
  WebSearchProviderManifest,
  WebSearchRequest,
  WebSearchResult,
} from './contract.js';
import { decodeFetchResult } from './fetch-result.js';
import type { FetchAnswer } from './fetch-result.js';
import { resolveFetchAttempts } from './fetch-resolution.js';
import type { AttemptResolution } from './resolution.js';
import { resolveSearchAttempts } from './search-resolution.js';

export type AttemptOutcome =
  | AttemptFailure
  | { kind: 'results'; results: WebSearchResult[] };

export type FetchAttemptOutcome = FetchAnswer | AttemptFailure;

export type ProviderRegistry = {
  searchProviderNames: () => string[];
  resolveAttempts: (name: string, tokens: ProjectTokens) => AttemptResolution;
  fetchProviderNames: () => string[];
  resolveFetchAttempts: (
    name: string,
    format: WebFetchFormat,
    tokens: ProjectTokens,
  ) => AttemptResolution;
  runAttempt: (
    manifest: WebSearchProviderManifest,
    request: WebSearchRequest,
    capability: ProviderCapability,
    reportDisabled?: ReportDisabled,
  ) => Promise<AttemptOutcome>;
  runFetchAttempt: (
    manifest: WebSearchProviderManifest,
    request: WebFetchRequest,
    capability: ProviderCapability,
    reportDisabled?: ReportDisabled,
  ) => Promise<FetchAttemptOutcome>;
};

type ProviderOperation = 'search' | 'fetch';

const MISSING_FUNCTION_REASONS: Record<ProviderOperation, string> = {
  search: 'provider failed: module has no provider',
  fetch: 'provider failed: module has no fetch',
};

export function createProviderRegistry(
  manifests: readonly WebSearchProviderManifest[],
): ProviderRegistry {
  const disabled = new Map<string, string>();
  const guards = createAttemptGuards(disabled);

  function searchProviderNames(): string[] {
    return manifests
      .filter((manifest) => searchesWeb(manifest))
      .map((manifest) => manifest.id);
  }

  function fetchProviderNames(): string[] {
    return manifests
      .filter((manifest) => fetchesWeb(manifest))
      .map((manifest) => manifest.id);
  }

  function resolveAttempts(name: string, tokens: ProjectTokens): AttemptResolution {
    return resolveSearchAttempts(manifests, (id) => disabled.get(id), tokens, name);
  }

  function resolveFetch(
    name: string,
    format: WebFetchFormat,
    tokens: ProjectTokens,
  ): AttemptResolution {
    return resolveFetchAttempts(manifests, (id) => disabled.get(id), tokens, name, format);
  }

  function activateProvider<Operation extends ProviderOperation>(
    manifest: WebSearchProviderManifest,
    operation: Operation,
    capability: ProviderCapability,
    reportDisabled?: ReportDisabled,
  ) {
    return activate(manifest, {
      apiVersion: WEB_PROVIDER_API_VERSION,
      operation,
      missingReason: MISSING_FUNCTION_REASONS[operation],
      guards,
      capability,
      reportDisabled,
    });
  }

  async function runAttempt(
    manifest: WebSearchProviderManifest,
    request: WebSearchRequest,
    capability: ProviderCapability,
    reportDisabled?: ReportDisabled,
  ): Promise<AttemptOutcome> {
    const activated = await activateProvider(manifest, 'search', capability, reportDisabled);
    if (activated.kind !== 'loaded') return activated;
    const { provider } = activated;
    try {
      const results: WebSearchResult[] = await provider.search(request, capability);
      if (!Array.isArray(results)) {
        if (capability.signal?.aborted === true) {
          return { kind: 'aborted', error: capability.signal.reason };
        }
        return guards.disable(manifest, 'provider failed: search did not return an array', reportDisabled);
      }
      return { kind: 'results', results };
    } catch (error) {
      return guards.classifyCallFailure(manifest, error, capability, reportDisabled);
    }
  }

  async function runFetchAttempt(
    manifest: WebSearchProviderManifest,
    request: WebFetchRequest,
    capability: ProviderCapability,
    reportDisabled?: ReportDisabled,
  ): Promise<FetchAttemptOutcome> {
    const activated = await activateProvider(manifest, 'fetch', capability, reportDisabled);
    if (activated.kind !== 'loaded') return activated;
    const { provider } = activated;
    try {
      const answer = decodeFetchResult(await provider.fetch(request, capability));
      if (answer === undefined) {
        if (capability.signal?.aborted === true) {
          return { kind: 'aborted', error: capability.signal.reason };
        }
        return guards.disable(manifest, 'provider failed: fetch did not return a page', reportDisabled);
      }
      return answer;
    } catch (error) {
      return guards.classifyCallFailure(manifest, error, capability, reportDisabled);
    }
  }

  return {
    searchProviderNames,
    resolveAttempts,
    resolveFetchAttempts: resolveFetch,
    fetchProviderNames,
    runAttempt,
    runFetchAttempt,
  };
}
