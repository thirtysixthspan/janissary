import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  isWebFetchFormat,
  WEB_FETCH_DEFAULT_FORMAT,
  WEB_FETCH_DEFAULT_MAX_CHARS,
  WEB_FETCH_DEFAULT_OFFSET,
  WEB_FETCH_DEFAULT_PROVIDER,
  WEB_FETCH_DEFAULT_TIMEOUT_SECONDS,
  WEB_FETCH_MAX_CHARS,
  WEB_FETCH_MAX_TIMEOUT_SECONDS,
  WEB_FETCH_MIN_CHARS,
  WEB_FETCH_MIN_OFFSET,
  WEB_FETCH_MIN_TIMEOUT_SECONDS,
  WEB_FETCH_USAGE,
} from '../web/fetch/command.js';
import {
  WEB_SEARCH_DEFAULT_DEPTH,
  WEB_SEARCH_DEFAULT_MAX_CHARS,
  WEB_SEARCH_DEFAULT_PROVIDER,
  WEB_SEARCH_DEFAULT_RESULTS,
  WEB_SEARCH_MAX_CHARS,
  WEB_SEARCH_MAX_RESULTS,
  WEB_SEARCH_MIN_CHARS,
  WEB_SEARCH_MIN_RESULTS,
  WEB_SEARCH_USAGE,
} from '../web/search/command.js';
import { webInputSchema, validateWebArgs, WEB_DESCRIPTION, WEB_TOOL } from './web-tool.js';

const FETCH_ONLY_FIELDS: Record<string, unknown> = {
  url: 'https://example.com',
  format: 'text',
  timeout: 5,
  offset: 1,
};
const SEARCH_ONLY_FIELDS: Record<string, unknown> = { query: 'x', results: 5, depth: 'advanced' };
const URL = 'https://example.com/page';

type WebSchema = {
  additionalProperties?: boolean;
  required?: string[];
  properties: Record<string, { description?: string; enum?: string[] }>;
};

const advertised = (): WebSchema => z.toJSONSchema(webInputSchema) as WebSchema;

describe('web tool action and field sets', () => {
  it('names the tool and both actions in its short description', () => {
    expect(WEB_TOOL).toBe('web');
    expect(WEB_DESCRIPTION).toContain('search');
    expect(WEB_DESCRIPTION).toContain('fetch');
  });

  it('parses a minimal search call', () => {
    expect(webInputSchema.parse({ action: 'search', query: 'node permissions' })).toEqual({
      action: 'search',
      query: 'node permissions',
    });
  });

  it('parses a minimal fetch call', () => {
    expect(webInputSchema.parse({ action: 'fetch', url: URL })).toEqual({ action: 'fetch', url: URL });
  });

  it('parses a full search call', () => {
    const call = { action: 'search', query: 'node permissions', results: 5, maxChars: 5000, depth: 'advanced', provider: 'brave' };
    expect(webInputSchema.parse(call)).toEqual(call);
  });

  it('parses a full fetch call', () => {
    const call = { action: 'fetch', url: URL, format: 'text', timeout: 10, maxChars: 5000, offset: 5, provider: 'local' };
    expect(webInputSchema.parse(call)).toEqual(call);
  });

  it.each([{ action: 'browse' }, { action: 'SEARCH' }, { query: 'x' }, {}])('refuses the call %j', (call) => {
    expect(webInputSchema.safeParse(call).success).toBe(false);
  });
});

describe('web tool field-set enforcement', () => {
  it('refuses an unknown field', () => {
    expect(webInputSchema.safeParse({ action: 'search', query: 'x', surprise: 1 }).success).toBe(false);
  });

  it.each(['url', 'format', 'timeout', 'offset'])('refuses %s on a search call', (field) => {
    const call = { action: 'search', query: 'x', [field]: FETCH_ONLY_FIELDS[field] };
    expect(webInputSchema.safeParse(call).success).toBe(false);
  });

  it.each(['query', 'results', 'depth'])('refuses %s on a fetch call', (field) => {
    const call = { action: 'fetch', url: URL, [field]: SEARCH_ONLY_FIELDS[field] };
    expect(webInputSchema.safeParse(call).success).toBe(false);
  });

  it.each(['search', 'fetch'])('accepts maxChars and provider on %s', (action) => {
    const call = action === 'search'
      ? { action, query: 'x', maxChars: 5000, provider: 'auto' }
      : { action, url: URL, maxChars: 5000, provider: 'auto' };
    expect(webInputSchema.safeParse(call).success).toBe(true);
  });
});

describe('web tool types and ranges', () => {
  it.each([
    { label: 'a number given as a string', call: { action: 'search', query: 'x', results: '5' } },
    { label: 'a null number', call: { action: 'fetch', url: URL, timeout: null } },
    { label: 'a non-string query', call: { action: 'search', query: 5 } },
    { label: 'a non-string url', call: { action: 'fetch', url: 5 } },
    { label: 'a fractional results', call: { action: 'search', query: 'x', results: 1.5 } },
    { label: 'a fractional offset', call: { action: 'fetch', url: URL, offset: 0.5 } },
    { label: 'results below the minimum', call: { action: 'search', query: 'x', results: WEB_SEARCH_MIN_RESULTS - 1 } },
    { label: 'results above the maximum', call: { action: 'search', query: 'x', results: WEB_SEARCH_MAX_RESULTS + 1 } },
    { label: 'search maxChars below the minimum', call: { action: 'search', query: 'x', maxChars: WEB_SEARCH_MIN_CHARS - 1 } },
    { label: 'search maxChars above the maximum', call: { action: 'search', query: 'x', maxChars: WEB_SEARCH_MAX_CHARS + 1 } },
    { label: 'fetch maxChars below the minimum', call: { action: 'fetch', url: URL, maxChars: WEB_FETCH_MIN_CHARS - 1 } },
    { label: 'fetch maxChars above the maximum', call: { action: 'fetch', url: URL, maxChars: WEB_FETCH_MAX_CHARS + 1 } },
    { label: 'timeout below the minimum', call: { action: 'fetch', url: URL, timeout: WEB_FETCH_MIN_TIMEOUT_SECONDS - 1 } },
    { label: 'timeout above the maximum', call: { action: 'fetch', url: URL, timeout: WEB_FETCH_MAX_TIMEOUT_SECONDS + 1 } },
    { label: 'a negative offset', call: { action: 'fetch', url: URL, offset: WEB_FETCH_MIN_OFFSET - 1 } },
    { label: 'an offset beyond the safe-integer range', call: { action: 'fetch', url: URL, offset: Number.MAX_SAFE_INTEGER + 1 } },
    { label: 'a differently cased depth', call: { action: 'search', query: 'x', depth: 'Basic' } },
    { label: 'an unknown depth', call: { action: 'search', query: 'x', depth: 'expert' } },
    { label: 'a differently cased format', call: { action: 'fetch', url: URL, format: 'MARKDOWN' } },
    { label: 'an unknown format', call: { action: 'fetch', url: URL, format: 'raw' } },
  ])('refuses $label before the validator sees it', ({ call }) => {
    expect(webInputSchema.safeParse(call).success).toBe(false);
  });
});

describe('web tool defaults and boundaries', () => {
  it('applies every omitted optional field default from its command module', () => {
    const search = validateWebArgs(webInputSchema.parse({ action: 'search', query: 'x' }));
    const fetch = validateWebArgs(webInputSchema.parse({ action: 'fetch', url: URL }));
    expect(search).toMatchObject({ numResults: WEB_SEARCH_DEFAULT_RESULTS });
    expect(search).toMatchObject({ maxChars: WEB_SEARCH_DEFAULT_MAX_CHARS });
    expect(search).toMatchObject({ depth: WEB_SEARCH_DEFAULT_DEPTH });
    expect(search).toMatchObject({ provider: WEB_SEARCH_DEFAULT_PROVIDER });
    expect(fetch).toMatchObject({ format: WEB_FETCH_DEFAULT_FORMAT });
    expect(fetch).toMatchObject({ timeoutSeconds: WEB_FETCH_DEFAULT_TIMEOUT_SECONDS });
    expect(fetch).toMatchObject({ maxChars: WEB_FETCH_DEFAULT_MAX_CHARS });
    expect(fetch).toMatchObject({ offset: WEB_FETCH_DEFAULT_OFFSET });
    expect(fetch).toMatchObject({ provider: WEB_FETCH_DEFAULT_PROVIDER });
  });

  it.each([WEB_SEARCH_MIN_RESULTS, WEB_SEARCH_MAX_RESULTS])('accepts results %i', (results) => {
    expect(webInputSchema.safeParse({ action: 'search', query: 'x', results }).success).toBe(true);
  });

  it.each([WEB_SEARCH_MIN_CHARS, WEB_SEARCH_MAX_CHARS])('accepts search maxChars %i', (maxChars) => {
    expect(webInputSchema.safeParse({ action: 'search', query: 'x', maxChars }).success).toBe(true);
  });

  it.each([WEB_FETCH_MIN_CHARS, WEB_FETCH_MAX_CHARS])('accepts fetch maxChars %i', (maxChars) => {
    expect(webInputSchema.safeParse({ action: 'fetch', url: URL, maxChars }).success).toBe(true);
  });

  it.each([WEB_FETCH_MIN_TIMEOUT_SECONDS, WEB_FETCH_MAX_TIMEOUT_SECONDS])('accepts timeout %i', (timeout) => {
    expect(webInputSchema.safeParse({ action: 'fetch', url: URL, timeout }).success).toBe(true);
  });

  it('accepts offset zero', () => {
    expect(webInputSchema.safeParse({ action: 'fetch', url: URL, offset: WEB_FETCH_MIN_OFFSET }).success).toBe(true);
  });
});

describe('web tool query data', () => {
  it.each([
    { label: 'whitespace runs', input: 'node   permissions   2026', expected: 'node permissions 2026' },
    { label: 'surrounding whitespace', input: '  node permissions  ', expected: 'node permissions' },
    { label: 'quotes and operators', input: '"node permissions" site:nodejs.org -site:npmjs.com', expected: '"node permissions" site:nodejs.org -site:npmjs.com' },
    { label: 'a leading flag-looking token', input: '--results 5', expected: '--results 5' },
  ])('keeps $label as query data', ({ input, expected }) => {
    expect(validateWebArgs(webInputSchema.parse({ action: 'search', query: input }))).toMatchObject({ query: expected });
  });
});

describe('web tool semantic refusals', () => {
  it.each([
    { label: 'a missing query', call: { action: 'search' }, error: WEB_SEARCH_USAGE },
    { label: 'a whitespace-only query', call: { action: 'search', query: ' '.repeat(3) }, error: WEB_SEARCH_USAGE },
    { label: 'a missing url', call: { action: 'fetch' }, error: WEB_FETCH_USAGE },
    { label: 'a relative url', call: { action: 'fetch', url: '/docs/intro' }, error: WEB_FETCH_USAGE },
    { label: 'a non-HTTP(S) url', call: { action: 'fetch', url: 'file:///tmp/page' }, error: WEB_FETCH_USAGE },
  ])('refuses $label with its usage text', ({ call, error }) => {
    expect(validateWebArgs(webInputSchema.parse(call))).toEqual({ error });
  });

  it.each(['https://user:pass@example.com/page', ' https://example.com/page '])('accepts %j here', (url) => {
    expect(validateWebArgs(webInputSchema.parse({ action: 'fetch', url }))).toMatchObject({ action: 'fetch', url });
  });
});

describe('web tool mapped record', () => {
  it('maps results to numResults and keeps action beside the command fields', () => {
    const record = validateWebArgs(webInputSchema.parse({ action: 'search', query: 'x', results: 5 }));
    expect(record).toEqual({
      action: 'search',
      query: 'x',
      numResults: 5,
      maxChars: WEB_SEARCH_DEFAULT_MAX_CHARS,
      depth: WEB_SEARCH_DEFAULT_DEPTH,
      provider: WEB_SEARCH_DEFAULT_PROVIDER,
    });
    expect(record).not.toHaveProperty('error');
  });

  it('maps timeout to timeoutSeconds and keeps action beside the command fields', () => {
    const record = validateWebArgs(webInputSchema.parse({ action: 'fetch', url: URL, timeout: 10 }));
    expect(record).toEqual({
      action: 'fetch',
      url: URL,
      format: WEB_FETCH_DEFAULT_FORMAT,
      timeoutSeconds: 10,
      maxChars: WEB_FETCH_DEFAULT_MAX_CHARS,
      offset: WEB_FETCH_DEFAULT_OFFSET,
      provider: WEB_FETCH_DEFAULT_PROVIDER,
    });
    expect(record).not.toHaveProperty('error');
  });

  it('returns exactly the usage text and nothing else for a refusal', () => {
    expect(validateWebArgs(webInputSchema.parse({ action: 'search', query: ' '.repeat(3) }))).toEqual({ error: WEB_SEARCH_USAGE });
  });
});

describe('web tool advertised schema', () => {
  it('closes the object to unknown keys', () => {
    expect(advertised().additionalProperties).toBe(false);
  });

  it('requires only action', () => {
    expect(advertised().required).toEqual(['action']);
  });

  it('describes all ten properties', () => {
    const { properties } = advertised();
    expect(Object.keys(properties)).toHaveLength(10);
    for (const [field, property] of Object.entries(properties)) {
      expect(property.description, `${field} description`).toBeTruthy();
    }
  });

  it('advertises exactly the fetch formats the grammar accepts', () => {
    const formats = advertised().properties.format?.enum ?? [];
    expect(formats).toHaveLength(3);
    for (const format of ['markdown', 'text', 'html']) expect(formats).toContain(format);
    for (const format of formats) expect(isWebFetchFormat(format)).toBe(true);
  });
});
