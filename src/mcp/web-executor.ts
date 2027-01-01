import { errorFirstLine } from '../error-text.js';
import type { ProjectTokens } from '../project/tokens.js';
import { webProviderRegistry } from '../web/providers/default-registry.js';
import type { ProviderRegistry } from '../web/providers/registry.js';
import { createFetchCache } from '../web/fetch/cache.js';
import type { FetchCache } from '../web/fetch/cache.js';
import { runWebFetch } from '../web/fetch/fetch.js';
import {
  isPublicFetchDestination,
  isPublicFetchRefusal,
  PUBLIC_FETCH_REFUSAL,
} from '../web/fetch/public/destination.js';
import { createPublicFetchRegistry } from '../web/fetch/public/registry.js';
import { runWebSearch } from '../web/search/search.js';
import type { TypedToolExecutor } from './tools.js';
import type { WebRequest } from './web-tool.js';

export const WEB_CANCELLED = 'Web call cancelled.';

export function createWebExecutor(tokens: ProjectTokens): TypedToolExecutor<WebRequest> {
  const cache: FetchCache = createFetchCache();
  const guarded: ProviderRegistry = createPublicFetchRegistry(webProviderRegistry);
  return async (_name, request, signal) => {
    if (signal.aborted) return { text: WEB_CANCELLED, isError: true };
    if (request.action === 'fetch') {
      let isPublic: boolean;
      try {
        isPublic = await isPublicFetchDestination(request.url);
      } catch (error) {
        return { text: errorFirstLine(error, 'provider request failed'), isError: true };
      }
      if (!isPublic) return { text: PUBLIC_FETCH_REFUSAL, isError: true };
    }
    const deps = { tokens, fetch: globalThis.fetch, signal };
    try {
      if (request.action === 'search') {
        const outcome = await runWebSearch(webProviderRegistry, request, deps);
        return { text: outcome.text, isError: outcome.kind === 'failure' };
      }
      const outcome = await runWebFetch(guarded, cache, request, deps);
      return {
        text: outcome.kind === 'failure' && isPublicFetchRefusal(outcome.text) ? PUBLIC_FETCH_REFUSAL : outcome.text,
        isError: outcome.kind === 'failure',
      };
    } catch (error) {
      if (signal.aborted) return { text: WEB_CANCELLED, isError: true };
      throw error;
    }
  };
}
