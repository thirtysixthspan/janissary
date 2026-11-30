import { describe, expect, it, vi } from 'vitest';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { loadProjectTokens } from '../../project/tokens.js';
import { fetchAnthropicModels } from './anthropic.js';

function jsonResponse(value: unknown, status = 200): Response {
  return Response.json(value, { status });
}

const SKIP_REASON = 'neither ANTHROPIC_API_KEY nor claude-token is set';
const ONE_PAGE = { data: [{ id: 'claude-a', display_name: 'Claude A' }], has_more: false };

function projectWithClaudeToken(contents: string): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'anthropic-token-'));
  mkdirSync(path.join(dir, '.janissary'), { recursive: true });
  writeFileSync(path.join(dir, '.janissary', 'claude-token'), contents);
  return dir;
}

describe('fetchAnthropicModels', () => {
  it('walks pages by last_id and sends the required headers', async () => {
    const requests: { url: URL; init: RequestInit | undefined }[] = [];
    const pages = [
      { data: [{ id: 'claude-a', display_name: 'Claude A' }], has_more: true, last_id: 'cursor-a' },
      { data: [{ id: 'claude-b', display_name: 'Claude B' }], has_more: false },
    ];
    const fetcher = vi.fn<typeof fetch>(async (input, init) => {
      requests.push({ url: new URL(String(input)), init });
      const page = pages.shift();
      if (page === undefined) throw new Error('unexpected extra page');
      return jsonResponse(page);
    });

    await expect(fetchAnthropicModels(new AbortController().signal, { apiKey: 'secret', fetcher })).resolves.toEqual({
      status: 'ok', records: [
        { id: 'claude-a', name: 'Claude A' },
        { id: 'claude-b', name: 'Claude B' },
      ],
    });
    expect(requests.map(({ url }) => url.searchParams.get('after_id'))).toEqual([null, 'cursor-a']);
    expect(requests[0]?.init).toMatchObject({
      method: 'GET',
      headers: { 'x-api-key': 'secret', 'anthropic-version': '2023-06-01' },
    });
    expect(requests[0]?.init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('skips without a key or token without calling fetch', async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(fetchAnthropicModels(new AbortController().signal, { apiKey: '', oauthToken: '', fetcher })).resolves.toEqual({
      status: 'skipped', reason: SKIP_REASON,
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('sends the API key and not the token when both are set', async () => {
    const requests: RequestInit[] = [];
    const fetcher = vi.fn<typeof fetch>(async (_input, init) => {
      if (init) requests.push(init);
      return jsonResponse(ONE_PAGE);
    });
    await fetchAnthropicModels(new AbortController().signal, { apiKey: 'secret', oauthToken: 'sk-ant-oat01-x', fetcher });
    expect(requests[0]?.headers).toEqual({ 'x-api-key': 'secret', 'anthropic-version': '2023-06-01' });
  });

  it('lists models with the token as a bearer credential when no key is set', async () => {
    const requests: RequestInit[] = [];
    const fetcher = vi.fn<typeof fetch>(async (_input, init) => {
      if (init) requests.push(init);
      return jsonResponse(ONE_PAGE);
    });
    await expect(fetchAnthropicModels(new AbortController().signal, {
      apiKey: '', oauthToken: 'sk-ant-oat01-x', fetcher,
    })).resolves.toEqual({ status: 'ok', records: [{ id: 'claude-a', name: 'Claude A' }] });
    expect(requests[0]?.headers).toEqual({
      authorization: 'Bearer sk-ant-oat01-x',
      'anthropic-version': '2023-06-01',
      'anthropic-beta': 'oauth-2025-04-20',
    });
  });

  it('reports a rejected token as failed rather than skipped', async () => {
    const rejected: typeof fetch = async () => Response.json({}, { status: 401, statusText: 'Unauthorized' });
    await expect(fetchAnthropicModels(new AbortController().signal, {
      apiKey: '', oauthToken: 'sk-ant-oat01-x', fetcher: rejected,
    })).resolves.toEqual({ status: 'failed', reason: '401 Unauthorized' });
  });

  it('reports a timed-out token request as failed', async () => {
    const timeout: typeof fetch = async () => { throw new DOMException('deadline', 'TimeoutError'); };
    await expect(fetchAnthropicModels(new AbortController().signal, {
      apiKey: '', oauthToken: 'sk-ant-oat01-x', fetcher: timeout,
    })).resolves.toEqual({ status: 'failed', reason: 'timed out after 30 s' });
  });

  it('uses the claude-token loaded at startup when no option is passed', async () => {
    const home = mkdtempSync(path.join(tmpdir(), 'anthropic-home-'));
    loadProjectTokens(projectWithClaudeToken('  sk-ant-oat01-loaded\n'), home);
    const requests: RequestInit[] = [];
    const fetcher = vi.fn<typeof fetch>(async (_input, init) => {
      if (init) requests.push(init);
      return jsonResponse(ONE_PAGE);
    });
    await fetchAnthropicModels(new AbortController().signal, { apiKey: '', fetcher });
    expect(requests[0]?.headers).toMatchObject({ authorization: 'Bearer sk-ant-oat01-loaded' });
  });

  it('skips when the claude-token file holds only whitespace', async () => {
    const home = mkdtempSync(path.join(tmpdir(), 'anthropic-home-'));
    loadProjectTokens(projectWithClaudeToken('   \n'), home);
    const fetcher = vi.fn<typeof fetch>();
    await expect(fetchAnthropicModels(new AbortController().signal, { apiKey: '', fetcher })).resolves.toEqual({
      status: 'skipped', reason: SKIP_REASON,
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('fails malformed pages, non-advancing cursors, and duplicate ids without partial records', async () => {
    const malformed = vi.fn<typeof fetch>(async () => jsonResponse({ data: [], has_more: true, last_id: '' }));
    await expect(fetchAnthropicModels(new AbortController().signal, { apiKey: 'secret', fetcher: malformed })).resolves.toEqual({
      status: 'failed', reason: 'Anthropic pagination cursor did not advance',
    });

    const duplicatePages = [
      { data: [{ id: 'same', display_name: 'Same' }], has_more: true, last_id: 'next' },
      { data: [{ id: 'same', display_name: 'Same' }], has_more: false },
    ];
    const duplicateFetcher: typeof fetch = async () => jsonResponse(duplicatePages.shift());
    await expect(fetchAnthropicModels(new AbortController().signal, {
      apiKey: 'secret', fetcher: duplicateFetcher,
    })).resolves.toEqual({ status: 'failed', reason: 'duplicate model id in Anthropic response' });
  });

  it('reports HTTP status and timeout failures', async () => {
    const unavailable: typeof fetch = async () => jsonResponse({}, 503);
    await expect(fetchAnthropicModels(new AbortController().signal, { apiKey: 'secret', fetcher: unavailable })).resolves.toEqual({
      status: 'failed', reason: '503',
    });

    const timeout: typeof fetch = async () => { throw new DOMException('deadline', 'TimeoutError'); };
    await expect(fetchAnthropicModels(new AbortController().signal, { apiKey: 'secret', fetcher: timeout })).resolves.toEqual({
      status: 'failed', reason: 'timed out after 30 s',
    });
  });
});
