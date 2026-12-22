import { afterEach, describe, expect, it, vi } from 'vitest';
import * as projectTokens from '../project/tokens.js';
import { providerWorkspaceDeps } from './workspace-deps.js';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('providerWorkspaceDeps', () => {
  it('defaults to the project tokens and the host fetch with no reporter key', () => {
    const tokens = { elevenlabs: 'local' };
    vi.spyOn(projectTokens, 'getProjectTokens').mockReturnValue(tokens);

    const deps = providerWorkspaceDeps(undefined, {});

    expect(deps).toStrictEqual({ tokens, fetch: globalThis.fetch, signal: undefined });
    expect('reportDisabled' in deps).toBe(false);
  });

  it('forwards the given tokens, fetch, reporter, and signal without reading project tokens', () => {
    const localTokens = vi.spyOn(projectTokens, 'getProjectTokens');
    const tokens = { tavily: 'key' };
    const fetch = vi.fn<typeof globalThis.fetch>();
    const reportDisabled = vi.fn();
    const signal = new AbortController().signal;

    expect(providerWorkspaceDeps(signal, { tokens, fetch, reportDisabled }))
      .toStrictEqual({ tokens, fetch, signal, reportDisabled });
    expect(localTokens).not.toHaveBeenCalled();
  });

  it('leaves the reporter key out when the reporter is explicitly undefined', () => {
    const deps = providerWorkspaceDeps(undefined, { tokens: {}, reportDisabled: undefined });

    expect('reportDisabled' in deps).toBe(false);
  });
});
