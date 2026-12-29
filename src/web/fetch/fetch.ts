import type { ProjectTokens } from '../../project/tokens.js';
import { providerApiKey } from '../providers/capabilities.js';
import type { WebFetchRequest } from '../providers/contract.js';
import type { ProviderCapability } from '../../provider-attempts/contract.js';
import { webProviderRegistry } from '../providers/default-registry.js';
import { formatFailures, type ProviderFailure } from '../../provider-attempts/failure-lines.js';
import { WEB_FETCH_FAILURE_HEADINGS } from '../providers/failure-headings.js';
import type { ProviderRegistry } from '../providers/registry.js';
import { createFetchCache, fetchCacheKey } from './cache.js';
import type { FetchCache } from './cache.js';
import type { WebFetchCommand } from './command.js';
import type { FetchedPage } from './render.js';
import { renderFetched, renderRedirect } from './render.js';

export type WebFetchDeps = {
  tokens: ProjectTokens;
  fetch: typeof fetch;
  signal?: AbortSignal;
  reportDisabled?: (name: string, reason: string) => void;
  now?: () => number;
};

export type WebFetchOutcome =
  | { kind: 'ok'; text: string }
  | { kind: 'failure'; text: string };

const fetchCache = createFetchCache();

function cachedPage(
  cache: FetchCache,
  key: string,
  request: WebFetchCommand,
  now: () => number,
): FetchedPage | undefined {
  if (request.offset === 0) return undefined;
  return cache.get(key, now());
}

export function webFetchProviderNames(): string[] {
  return webProviderRegistry.fetchProviderNames();
}

export async function runWebFetch(
  registry: ProviderRegistry,
  cache: FetchCache,
  request: WebFetchCommand,
  deps: WebFetchDeps,
): Promise<WebFetchOutcome> {
  const now = deps.now ?? Date.now;
  deps.signal?.throwIfAborted();
  const key = fetchCacheKey(request.url, request.format, request.provider);
  const hit = cachedPage(cache, key, request, now);
  if (hit !== undefined) {
    return { kind: 'ok', text: renderFetched(hit, request.offset, request.maxChars) };
  }
  const resolution = registry.resolveFetchAttempts(request.provider, request.format, deps.tokens);
  if (resolution.kind === 'line') return { kind: 'failure', text: resolution.line };
  const failures: ProviderFailure[] = [];
  for (const manifest of resolution.manifests) {
    deps.signal?.throwIfAborted();
    const fetchRequest: WebFetchRequest = {
      url: request.url,
      format: request.format,
      timeoutMs: request.timeoutSeconds * 1000,
    };
    const capability: ProviderCapability = {
      apiKey: providerApiKey(manifest, deps.tokens),
      fetch: deps.fetch,
      signal: deps.signal,
    };
    const outcome = await registry.runFetchAttempt(
      manifest,
      fetchRequest,
      capability,
      deps.reportDisabled,
    );
    if (outcome.kind === 'fetched') {
      deps.signal?.throwIfAborted();
      const page: FetchedPage = {
        url: outcome.url,
        source: manifest.id,
        content: outcome.content,
      };
      cache.set(key, page, now());
      return { kind: 'ok', text: renderFetched(page, request.offset, request.maxChars) };
    }
    if (outcome.kind === 'redirected') {
      deps.signal?.throwIfAborted();
      return { kind: 'ok', text: renderRedirect(outcome.url) };
    }
    if (outcome.kind === 'aborted') throw outcome.error;
    failures.push({ name: manifest.id, reason: outcome.reason });
  }
  deps.signal?.throwIfAborted();
  return {
    kind: 'failure',
    text: formatFailures(failures, WEB_FETCH_FAILURE_HEADINGS),
  };
}

export async function webFetch(
  request: WebFetchCommand,
  deps: WebFetchDeps,
): Promise<string> {
  const outcome = await runWebFetch(webProviderRegistry, fetchCache, request, deps);
  return outcome.text;
}
