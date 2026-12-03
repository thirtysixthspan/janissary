import { beforeEach, describe, expect, it, vi } from 'vitest';
import { webProviderRegistry } from '../web/providers/default-registry.js';
import type { WebFetchCommand } from '../web/fetch/command.js';
import type { WebFetchDeps } from '../web/fetch/fetch.js';
import { PUBLIC_FETCH_REFUSAL } from '../web/fetch/public-destination.js';
import type { WebSearchCommand } from '../web/search/command.js';
import type { WebSearchDeps } from '../web/search/search.js';
import type * as DestinationModule from '../web/fetch/public-destination.js';
import type * as FetchModule from '../web/fetch/fetch.js';
import type * as SearchModule from '../web/search/search.js';
import { createWebExecutor, WEB_CANCELLED } from './web-executor.js';

const mocks = vi.hoisted(() => ({
  runWebFetch: vi.fn(),
  runWebSearch: vi.fn(),
  isPublicFetchDestination: vi.fn<(value: string) => Promise<boolean>>(),
  realDestination: null as ((value: string) => Promise<boolean>) | null,
}));

vi.mock('../web/fetch/public-destination.js', async (importOriginal) => {
  const original = await importOriginal<typeof DestinationModule>();
  mocks.realDestination = original.isPublicFetchDestination;
  return {
    ...original,
    isPublicFetchDestination: (value: string) => mocks.isPublicFetchDestination(value),
  };
});

vi.mock('../web/fetch/fetch.js', async (importOriginal) => {
  const original = await importOriginal<typeof FetchModule>();
  return { ...original, runWebFetch: mocks.runWebFetch };
});

vi.mock('../web/search/search.js', async (importOriginal) => {
  const original = await importOriginal<typeof SearchModule>();
  return { ...original, runWebSearch: mocks.runWebSearch };
});

const TOKENS = { tavily: 'tavily-key' };

const SEARCH = {
  action: 'search',
  query: 'IANA example domains',
  numResults: 3,
  maxChars: 10_000,
  depth: 'basic',
  provider: 'auto',
} as WebSearchCommand & { action: 'search' };

const FETCH = {
  action: 'fetch',
  url: 'http://8.8.8.8/page',
  format: 'markdown',
  timeoutSeconds: 30,
  maxChars: 10_000,
  offset: 0,
  provider: 'auto',
} as WebFetchCommand & { action: 'fetch' };

const signal = new AbortController().signal;

function searchDeps(call = 0): WebSearchDeps {
  return mocks.runWebSearch.mock.calls[call]?.[2] as WebSearchDeps;
}

function fetchDeps(call = 0): WebFetchDeps {
  return mocks.runWebFetch.mock.calls[call]?.[3] as WebFetchDeps;
}

function fetchRegistry(call = 0): unknown {
  return mocks.runWebFetch.mock.calls[call]?.[0];
}

function fetchCache(call = 0): unknown {
  return mocks.runWebFetch.mock.calls[call]?.[1];
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.runWebSearch.mockResolvedValue({ kind: 'ok', text: 'search text' });
  mocks.runWebFetch.mockResolvedValue({ kind: 'ok', text: 'fetch text' });
  mocks.isPublicFetchDestination.mockImplementation((value) => mocks.realDestination!(value));
});

describe('createWebExecutor', () => {
  it('maps a typed search success to a non-error result with its text', async () => {
    const result = await createWebExecutor(TOKENS)('web', SEARCH, signal);

    expect(result).toEqual({ text: 'search text', isError: false });
  });

  it('maps a typed fetch success to a non-error result with its text', async () => {
    const result = await createWebExecutor(TOKENS)('web', FETCH, signal);

    expect(result).toEqual({ text: 'fetch text', isError: false });
  });

  it('maps a typed search failure to an error result with its text', async () => {
    mocks.runWebSearch.mockResolvedValue({ kind: 'failure', text: 'Web search failed.' });

    const result = await createWebExecutor(TOKENS)('web', SEARCH, signal);

    expect(result).toEqual({ text: 'Web search failed.', isError: true });
  });

  it('maps a typed fetch failure to an error result with its text', async () => {
    mocks.runWebFetch.mockResolvedValue({ kind: 'failure', text: 'Web fetch failed (local): no page.' });

    const result = await createWebExecutor(TOKENS)('web', FETCH, signal);

    expect(result).toEqual({ text: 'Web fetch failed (local): no page.', isError: true });
  });

  it('returns the refusal constant verbatim for a wrapped fetch refusal text', async () => {
    mocks.runWebFetch.mockResolvedValue({
      kind: 'failure', text: `Web fetch failed (local): ${PUBLIC_FETCH_REFUSAL}`,
    });

    const result = await createWebExecutor(TOKENS)('web', FETCH, signal);

    expect(result).toEqual({ text: PUBLIC_FETCH_REFUSAL, isError: true });
  });

  it('keeps an ordinary provider failure line for a fetch failure', async () => {
    mocks.runWebFetch.mockResolvedValue({ kind: 'failure', text: 'Web fetch failed (local): timeout.' });

    const result = await createWebExecutor(TOKENS)('web', FETCH, signal);

    expect(result).toEqual({ text: 'Web fetch failed (local): timeout.', isError: true });
  });

  it('refuses a private IP literal before calling the fetch runner', async () => {
    const result = await createWebExecutor(TOKENS)('web', {
      ...FETCH, url: 'http://127.0.0.1/',
    }, signal);

    expect(result).toEqual({ text: PUBLIC_FETCH_REFUSAL, isError: true });
    expect(mocks.runWebFetch).not.toHaveBeenCalled();
  });

  it('returns a typed failure when the destination resolver rejects', async () => {
    mocks.isPublicFetchDestination.mockRejectedValueOnce(
      new Error('getaddrinfo ENOTFOUND bad.example.\nlookup failed'),
    );

    const result = await createWebExecutor(TOKENS)('web', {
      ...FETCH, url: 'https://bad.example/page',
    }, signal);

    expect(result).toEqual({ text: 'getaddrinfo ENOTFOUND bad.example', isError: true });
    expect(mocks.runWebFetch).not.toHaveBeenCalled();
  });

  it('reuses one cache within a factory and allocates a different one in another factory', async () => {
    const execute = createWebExecutor(TOKENS);
    await execute('web', FETCH, signal);
    await execute('web', FETCH, signal);
    await createWebExecutor(TOKENS)('web', FETCH, signal);

    expect(fetchCache(1)).toBe(fetchCache(0));
    expect(fetchCache(2)).not.toBe(fetchCache(0));
  });

  it('passes the tokens the factory was given to the runner deps', async () => {
    await createWebExecutor(TOKENS)('web', SEARCH, signal);
    await createWebExecutor({})('web', FETCH, signal);

    expect(searchDeps().tokens).toBe(TOKENS);
    expect(fetchDeps().tokens).toEqual({});
  });

  it('passes global fetch rather than the guarded transport in the deps', async () => {
    await createWebExecutor(TOKENS)('web', SEARCH, signal);
    await createWebExecutor(TOKENS)('web', FETCH, signal);

    expect(searchDeps(0).fetch).toBe(globalThis.fetch);
    expect(fetchDeps().fetch).toBe(globalThis.fetch);
  });

  it('gives the fetch runner the guarded registry and the search runner the process registry', async () => {
    await createWebExecutor(TOKENS)('web', SEARCH, signal);
    await createWebExecutor(TOKENS)('web', FETCH, signal);

    expect(mocks.runWebSearch.mock.calls[0]?.[0]).toBe(webProviderRegistry);
    expect(fetchRegistry()).not.toBe(webProviderRegistry);
    expect(fetchRegistry()).toEqual(expect.objectContaining({
      searchProviderNames: expect.any(Function),
      resolveAttempts: expect.any(Function),
      fetchProviderNames: expect.any(Function),
      resolveFetchAttempts: expect.any(Function),
      runAttempt: expect.any(Function),
      runFetchAttempt: expect.any(Function),
    }));
  });

  it('passes the dispatcher signal through to the runner deps', async () => {
    await createWebExecutor(TOKENS)('web', FETCH, signal);

    expect(fetchDeps().signal).toBe(signal);
  });

  it('returns the cancelled result for an already-aborted signal without calling a runner', async () => {
    const controller = new AbortController();
    controller.abort();

    const result = await createWebExecutor(TOKENS)('web', SEARCH, controller.signal);

    expect(result).toEqual({ text: WEB_CANCELLED, isError: true });
    expect(mocks.runWebSearch).not.toHaveBeenCalled();
    expect(mocks.runWebFetch).not.toHaveBeenCalled();
  });

  it('returns the cancelled result when a runner rethrows an abort', async () => {
    const controller = new AbortController();
    mocks.runWebSearch.mockImplementation(async (_registry: unknown, _request: unknown, deps: WebSearchDeps) => {
      controller.abort();
      throw deps.signal?.reason;
    });

    const result = await createWebExecutor(TOKENS)('web', SEARCH, controller.signal);

    expect(result).toEqual({ text: WEB_CANCELLED, isError: true });
  });

  it('lets a runner rejection for another reason through', async () => {
    const failure = new Error('provider exploded');
    mocks.runWebFetch.mockRejectedValue(failure);

    await expect(createWebExecutor(TOKENS)('web', FETCH, signal)).rejects.toBe(failure);
  });
});
