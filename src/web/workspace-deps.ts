import { getProjectTokens } from '../project/tokens.js';
import type { ProviderTabDeps } from './tab-route.js';

export type ProviderWorkspaceOptions = Partial<Pick<ProviderTabDeps, 'tokens' | 'fetch' | 'reportDisabled'>>;

export function providerWorkspaceDeps(
  signal: AbortSignal | undefined, options: ProviderWorkspaceOptions,
): ProviderTabDeps {
  const { reportDisabled } = options;
  return {
    tokens: options.tokens ?? getProjectTokens(),
    fetch: options.fetch ?? globalThis.fetch,
    signal,
    ...(reportDisabled !== undefined && { reportDisabled }),
  };
}
