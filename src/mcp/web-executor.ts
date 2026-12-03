import { firstLine } from '../models/providers/result.js';
import type { ProjectTokens } from '../project/tokens.js';
import { webProviderRegistry } from '../web/providers/default-registry.js';
import type { ProviderRegistry } from '../web/providers/registry.js';
import { createFetchCache } from '../web/fetch/cache.js';
import type { FetchCache } from '../web/fetch/cache.js';
import type { WebFetchCommand } from '../web/fetch/command.js';
import { runWebFetch } from '../web/fetch/fetch.js';
import {
  isPublicFetchDestination,
  isPublicFetchRefusal,
  PUBLIC_FETCH_REFUSAL,
} from '../web/fetch/public-destination.js';
import { createPublicFetchRegistry } from '../web/fetch/public-registry.js';
import type { WebSearchCommand } from '../web/search/command.js';
import { runWebSearch } from '../web/search/search.js';
import type { ToolExecutor } from './tools.js';

export const WEB_CANCELLED = 'Web call cancelled.';

type WebRequest =
  | ({ action: 'search' } & WebSearchCommand)
  | ({ action: 'fetch' } & WebFetchCommand);

export function createWebExecutor(tokens: ProjectTokens): ToolExecutor {
  const cache: FetchCache = createFetchCache();
  const guarded: ProviderRegistry = createPublicFetchRegistry(webProviderRegistry);
  return async (_name, args, signal) => {
    if (signal.aborted) return { text: WEB_CANCELLED, isError: true };
    const request = args as WebRequest;
    if (request.action === 'fetch') {
      let isPublic: boolean;
      try {
        isPublic = await isPublicFetchDestination(request.url);
      } catch (error) {
        return { text: firstLine(error), isError: true };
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
