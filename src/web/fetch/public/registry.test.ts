import { describe, expect, it, vi } from 'vitest';
import type { ProjectTokens } from '../../../project/tokens.js';
import { localManifest } from '../../providers/catalog.js';
import { WEB_PROVIDER_API_VERSION } from '../../providers/contract.js';
import type {
  WebFetchRequest,
  WebFetchResult,
  WebSearchProviderManifest,
  WebSearchProviderModule,
} from '../../providers/contract.js';
import type { ProviderCapability } from '../../../provider-attempts/contract.js';
import { createProviderRegistry } from '../../providers/registry.js';
import type { ProviderRegistry } from '../../providers/registry.js';
import { createFetchCache, fetchCacheKey } from '../cache.js';
import { isPublicFetchRefusal } from './destination.js';
import { createPublicFetchRegistry } from './registry.js';
import { runWebFetch, webFetch } from '../fetch.js';
import type { WebFetchCommand as Command } from '../command.js';

const TOKENS: ProjectTokens = { tavily: 'tavily-key', tinyfish: 'tinyfish-key' };
const PUBLIC_ANSWERS = ['93.184.216.34'];
const FETCH_REQUEST: WebFetchRequest = {
  url: 'https://example.com/page',
  format: 'markdown',
  timeoutMs: 30_000,
};

type FetchFn = (
  request: WebFetchRequest,
  capability: ProviderCapability,
) => Promise<WebFetchResult>;

function fakeManifest(
  id: 'tavily' | 'tinyfish' | 'local',
  fetch: FetchFn = async () => ({ url: 'https://example.com/', content: 'ok' }),
) {
  const fetchSpy = vi.fn(fetch);
  const module: WebSearchProviderModule = { provider: { fetch: fetchSpy } };
  const token = id === 'local' ? undefined : id;
  const manifest = {
    id,
    apiVersion: WEB_PROVIDER_API_VERSION,
    ...(token !== undefined && { token }),
    fetchFormats: ['markdown', 'text', 'html'],
    activate: vi.fn(async () => module),
  } satisfies WebSearchProviderManifest;
  return { manifest, fetch: fetchSpy };
}

function transport(): typeof fetch {
  return vi.fn<typeof fetch>(async () => Response.json({}));
}

function deps(fetcher: typeof fetch = transport()) {
  return { tokens: TOKENS, fetch: fetcher };
}

function command(overrides: Partial<Command> = {}): Command {
  return {
    url: 'https://example.com/page',
    format: 'markdown',
    timeoutSeconds: 30,
    maxChars: 10_000,
    offset: 0,
    provider: 'local',
    ...overrides,
  };
}

function guardedRegistry(registry: ProviderRegistry): ProviderRegistry {
  return createPublicFetchRegistry(registry, { resolve: async () => PUBLIC_ANSWERS });
}

describe('createPublicFetchRegistry', () => {
  it('substitutes the guarded transport only for the local manifest', async () => {
    const seen: { id: string; fetch: typeof fetch }[] = [];
    const tavily = fakeManifest('tavily', async (_request, capability) => {
      seen.push({ id: 'tavily', fetch: capability.fetch });
      return { url: 'https://example.com/', content: 'ok' };
    });
    const local = fakeManifest('local', async (_request, capability) => {
      seen.push({ id: 'local', fetch: capability.fetch });
      return { url: 'https://example.com/', content: 'ok' };
    });
    const guarded = guardedRegistry(createProviderRegistry([tavily.manifest, local.manifest]));
    const ordinary = transport();

    await guarded.runFetchAttempt(tavily.manifest, FETCH_REQUEST, { apiKey: 'key', fetch: ordinary });
    await guarded.runFetchAttempt(local.manifest, FETCH_REQUEST, { apiKey: '', fetch: ordinary });

    expect(seen[0]?.fetch).toBe(ordinary);
    expect(seen[1]?.fetch).not.toBe(ordinary);
  });

  it('refuses a reported nonpublic page URL before it can be cached', async () => {
    const page = fakeManifest('local', async () => ({ url: 'http://127.0.0.1/secret', content: 'secret' }));
    const registry = createProviderRegistry([page.manifest]);
    const cache = createFetchCache();
    const request = command();

    const outcome = await runWebFetch(guardedRegistry(registry), cache, request, deps());

    expect(outcome.kind).toBe('failure');
    expect(isPublicFetchRefusal(outcome.text)).toBe(true);
    expect(cache.get(fetchCacheKey(request.url, request.format, request.provider), Date.now())).toBeUndefined();
    expect(registry.resolveFetchAttempts('local', 'markdown', TOKENS).kind).toBe('attempts');
  });

  it('refuses a reported nonpublic redirect URL before it can be rendered', async () => {
    const redirect = fakeManifest('local', async () => ({ redirectedTo: 'ftp://example.com/x' }));
    const registry = createProviderRegistry([redirect.manifest]);
    const cache = createFetchCache();
    const request = command();

    const outcome = await runWebFetch(guardedRegistry(registry), cache, request, deps());

    expect(outcome.kind).toBe('failure');
    expect(isPublicFetchRefusal(outcome.text)).toBe(true);
    expect(cache.get(fetchCacheKey(request.url, request.format, request.provider), Date.now())).toBeUndefined();
  });

  it('refuses a hosted answer that reports a nonpublic URL', async () => {
    const hosted = fakeManifest('tavily', async () => ({ url: 'http://192.168.1.10/secret', content: 'secret' }));

    const outcome = await runWebFetch(
      guardedRegistry(createProviderRegistry([hosted.manifest])),
      createFetchCache(),
      command({ provider: 'tavily' }),
      deps(),
    );

    expect(outcome.kind).toBe('failure');
    expect(isPublicFetchRefusal(outcome.text)).toBe(true);
  });

  it('leaves every provider enabled after a blocked destination', async () => {
    const registry = createProviderRegistry([localManifest]);
    const request = command({ url: 'http://127.0.0.1/' });

    const outcome = await runWebFetch(guardedRegistry(registry), createFetchCache(), request, deps());

    expect(outcome.kind).toBe('failure');
    expect(isPublicFetchRefusal(outcome.text)).toBe(true);
    expect(registry.resolveFetchAttempts('local', 'markdown', TOKENS).kind).toBe('attempts');
  });

  it('keeps a provider disabled earlier by the wrapped registry disabled for the endpoint', async () => {
    const broken = fakeManifest('tavily', async () => {
      throw new Error('boom.');
    });
    const guarded = guardedRegistry(createProviderRegistry([broken.manifest]));

    await guarded.runFetchAttempt(broken.manifest, FETCH_REQUEST, {
      apiKey: 'key',
      fetch: transport(),
    });

    expect(guarded.resolveFetchAttempts('tavily', 'markdown', TOKENS)).toEqual({
      kind: 'line',
      line: 'Web fetch failed (tavily): provider failed: boom.',
    });
  });

  it('keeps a provider disabled through the endpoint disabled for typed fetches', async () => {
    const broken = fakeManifest('tinyfish', async () => {
      throw new Error('bang.');
    });
    const registry = createProviderRegistry([broken.manifest]);

    await guardedRegistry(registry).runFetchAttempt(broken.manifest, FETCH_REQUEST, {
      apiKey: 'key',
      fetch: transport(),
    });

    expect(registry.resolveFetchAttempts('tinyfish', 'markdown', TOKENS).kind).toBe('line');
  });

  it('delegates every other member unchanged', async () => {
    const manifest = fakeManifest('tavily').manifest;
    const resolution = { kind: 'attempts', manifests: [manifest] } as const;
    const outcome = { kind: 'failed', reason: 'HTTP 500 Internal Server Error' } as const;
    const base: ProviderRegistry = {
      searchProviderNames: vi.fn(() => ['tavily']),
      resolveAttempts: vi.fn(() => resolution),
      fetchProviderNames: vi.fn(() => ['local']),
      resolveFetchAttempts: vi.fn(() => resolution),
      runAttempt: vi.fn(async () => outcome),
      runFetchAttempt: vi.fn(async () => outcome),
    };
    const guarded = createPublicFetchRegistry(base);
    const capability = { apiKey: '', fetch: transport() };

    expect(guarded.searchProviderNames()).toEqual(['tavily']);
    expect(guarded.resolveAttempts('auto', TOKENS)).toBe(resolution);
    expect(guarded.fetchProviderNames()).toEqual(['local']);
    expect(guarded.resolveFetchAttempts('auto', 'markdown', TOKENS)).toBe(resolution);
    await expect(
      guarded.runAttempt(manifest, { query: 'q', numResults: 5, depth: 'basic' }, capability),
    ).resolves.toBe(outcome);
    await expect(guarded.runFetchAttempt(manifest, FETCH_REQUEST, capability)).resolves.toBe(outcome);
    expect(base.runFetchAttempt).toHaveBeenCalledWith(manifest, FETCH_REQUEST, capability, undefined);
  });

  it('keeps the endpoint cache separate from the module cache while serving continuations', async () => {
    const url = 'https://cache-boundary.example/page';
    const key = fetchCacheKey(url, 'markdown', 'local');
    const separate = createFetchCache();
    const registry = createProviderRegistry([localManifest]);
    const page = (content: string) =>
      new Response(content, { headers: { 'content-type': 'text/plain' } });

    expect(separate.get(key, Date.now())).toBeUndefined();

    await webFetch(command({ url }), {
      tokens: TOKENS,
      fetch: vi.fn<typeof fetch>(async () => page('first-cache-content')),
    });

    const secondFetch = vi.fn<typeof fetch>(async () => page('second-cache-content'));
    const outcome = await runWebFetch(registry, separate, command({ url, offset: 1 }), deps(secondFetch));

    expect(outcome.text).toContain('econd-cache-content');
    expect(outcome.text).not.toContain('irst-cache-content');
    expect(secondFetch).toHaveBeenCalledTimes(1);

    const continuation = await runWebFetch(
      registry,
      separate,
      command({ url, offset: 2 }),
      deps(secondFetch),
    );

    expect(continuation.text).toContain('cond-cache-content');
    expect(secondFetch).toHaveBeenCalledTimes(1);
  });
});
