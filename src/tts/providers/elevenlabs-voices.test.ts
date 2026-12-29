import { describe, expect, it, vi } from 'vitest';
import { ProviderRequestError, type ProviderCapability } from '../../provider-attempts/contract.js';
import { resolveVoiceId } from './elevenlabs-voices.js';

type Voice = Record<string, unknown>;

function capability(fetcher: typeof fetch): ProviderCapability {
  return { apiKey: 'test-key', fetch: fetcher };
}

function page(voices: Voice[], more?: { token?: unknown; hasMore?: unknown }): Response {
  return Response.json({
    voices,
    has_more: more?.hasMore ?? more !== undefined,
    next_page_token: more?.token ?? null,
  });
}

function serving(...responses: Response[]) {
  const urls: URL[] = [];
  const inits: (RequestInit | undefined)[] = [];
  const fetcher = vi.fn<typeof fetch>(async (input, init) => {
    urls.push(new URL(String(input)));
    inits.push(init);
    const next = responses.shift();
    if (next === undefined) throw new Error('unexpected request');
    return next;
  });
  return { fetcher, urls, inits };
}

const GEORGE = { name: 'George', voice_id: 'JBFqnCBsd6RMkjVDRZzb' };
const CLOONEY = { name: 'George Clooney', voice_id: 'clooney-id' };

describe('resolveVoiceId', () => {
  it('builds the first page URL from the name with the page size and no total count', async () => {
    const { fetcher, urls, inits } = serving(page([{ name: 'Old Man River', voice_id: 'river-id' }]));

    await resolveVoiceId('Old Man River', capability(fetcher));

    const url = urls[0];
    expect(url?.origin + (url?.pathname ?? '')).toBe('https://api.elevenlabs.io/v2/voices');
    expect([...(url?.searchParams.keys() ?? [])]).toEqual(['search', 'page_size', 'include_total_count']);
    expect(url?.searchParams.get('search')).toBe('Old Man River');
    expect(url?.searchParams.get('page_size')).toBe('100');
    expect(url?.searchParams.get('include_total_count')).toBe('false');
    expect(url?.searchParams.has('next_page_token')).toBe(false);
    expect(inits[0]?.method).toBe('GET');
    expect(new Headers(inits[0]?.headers).get('xi-api-key')).toBe('test-key');
  });

  it('follows next_page_token to an exact case-insensitive match on the second page', async () => {
    const { fetcher, urls } = serving(page([CLOONEY], { token: 'page-2' }), page([GEORGE]));

    await expect(resolveVoiceId('george', capability(fetcher))).resolves.toBe('JBFqnCBsd6RMkjVDRZzb');
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(urls[1]?.searchParams.get('next_page_token')).toBe('page-2');
    expect(urls[1]?.searchParams.get('search')).toBe('george');
  });

  it('skips entries without a voice_id or a string name', async () => {
    const { fetcher } = serving(
      page([{ name: 'George' }, { name: 'George', voice_id: '' }, { name: 7, voice_id: 'seven' }, 'George', GEORGE]),
    );

    await expect(resolveVoiceId('George', capability(fetcher))).resolves.toBe('JBFqnCBsd6RMkjVDRZzb');
  });

  it('does not trim or partially match the name', async () => {
    const { fetcher } = serving(page([GEORGE, CLOONEY]));

    await expect(resolveVoiceId('George ', capability(fetcher))).rejects.toThrow('no voice named "George "');
  });

  it('stops after one page when has_more is false', async () => {
    const { fetcher } = serving(page([GEORGE], { token: 'page-2', hasMore: false }));

    await expect(resolveVoiceId('George', capability(fetcher))).resolves.toBe('JBFqnCBsd6RMkjVDRZzb');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['not a string', 42],
  ])('stops when has_more is true and the token is %s', async (_case, token) => {
    const { fetcher } = serving(Response.json({ voices: [GEORGE], has_more: true, next_page_token: token }));

    await expect(resolveVoiceId('George', capability(fetcher))).resolves.toBe('JBFqnCBsd6RMkjVDRZzb');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('stops when has_more is true and the token repeats the one just sent', async () => {
    const { fetcher } = serving(page([CLOONEY], { token: 'loop' }), page([GEORGE], { token: 'loop' }));

    await expect(resolveVoiceId('George', capability(fetcher))).resolves.toBe('JBFqnCBsd6RMkjVDRZzb');
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('stops when a cursor cycles back to an earlier page', async () => {
    const { fetcher, urls } = serving(
      page([CLOONEY], { token: 'A' }),
      page([GEORGE], { token: 'B' }),
      page([CLOONEY], { token: 'A' }),
    );

    await expect(resolveVoiceId('George', capability(fetcher))).resolves.toBe('JBFqnCBsd6RMkjVDRZzb');
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(urls[2]?.searchParams.get('next_page_token')).toBe('B');
  });

  it('stops at the page cap when every cursor is new', async () => {
    const pages = Array.from({ length: 51 }, (_, index) =>
      page(index === 0 ? [GEORGE] : [CLOONEY], { token: `page-${index + 2}` }),
    );
    const { fetcher } = serving(...pages);

    await expect(resolveVoiceId('George', capability(fetcher))).resolves.toBe('JBFqnCBsd6RMkjVDRZzb');
    expect(fetcher).toHaveBeenCalledTimes(50);
  });

  it('fails with the name as typed when nothing matches', async () => {
    const { fetcher } = serving(page([CLOONEY]));
    const result = resolveVoiceId('Nobody', capability(fetcher));

    await expect(result).rejects.toBeInstanceOf(ProviderRequestError);
    await expect(result).rejects.toThrow(/^no voice named "Nobody"$/u);
  });

  it('fails when two distinct voices match', async () => {
    const { fetcher } = serving(page([{ name: 'Sam', voice_id: 'sam-1' }, { name: 'sam', voice_id: 'sam-2' }]));
    const result = resolveVoiceId('Sam', capability(fetcher));

    await expect(result).rejects.toBeInstanceOf(ProviderRequestError);
    await expect(result).rejects.toThrow(/^voice name "Sam" matches 2 voices; use --voice-id$/u);
  });

  it('counts a voice seen on two pages once', async () => {
    const { fetcher } = serving(page([GEORGE], { token: 'page-2' }), page([GEORGE]));

    await expect(resolveVoiceId('George', capability(fetcher))).resolves.toBe('JBFqnCBsd6RMkjVDRZzb');
  });

  it.each([
    ['a non-JSON page', new Response('not json')],
    ['a JSON array page', Response.json([GEORGE])],
    ['a page without voices', Response.json({ has_more: false })],
    ['a page whose voices is not an array', Response.json({ voices: GEORGE })],
  ])('fails with invalid response for %s', async (_case, response) => {
    const { fetcher } = serving(response);
    const result = resolveVoiceId('George', capability(fetcher));

    await expect(result).rejects.toBeInstanceOf(ProviderRequestError);
    await expect(result).rejects.toThrow(/^invalid response$/u);
  });

  it('fails a non-2xx page with the decoded detail reason', async () => {
    const body = '{"detail":{"status":"invalid_api_key","message":"Invalid API key"}}';
    const { fetcher } = serving(new Response(body, { status: 401, statusText: 'Unauthorized' }));
    const result = resolveVoiceId('George', capability(fetcher));

    await expect(result).rejects.toBeInstanceOf(ProviderRequestError);
    await expect(result).rejects.toThrow(/^invalid_api_key: Invalid API key$/u);
  });
});
