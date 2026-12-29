import { describe, expect, it, vi } from 'vitest';
import { formatFailures } from '../../../provider-attempts/failure-lines.js';
import { WEB_FETCH_FAILURE_HEADINGS } from '../../providers/failure-headings.js';
import {
  isPublicFetchDestination,
  isPublicFetchRefusal,
  PUBLIC_FETCH_REFUSAL,
  type DestinationResolver,
} from './destination.js';

const PUBLIC_ANSWERS = ['93.184.216.34', '2606:4700::1111'];

function resolver(answers: readonly string[]): DestinationResolver {
  return vi.fn(async () => answers);
}

describe('PUBLIC_FETCH_REFUSAL', () => {
  it('holds the exact required sentence', () => {
    expect(PUBLIC_FETCH_REFUSAL).toBe('Web fetch: only public HTTP(S) URLs are allowed.');
  });
});

describe('isPublicFetchDestination', () => {
  it('refuses a non-HTTP(S) scheme without resolving', async () => {
    const resolve = resolver(PUBLIC_ANSWERS);

    await expect(isPublicFetchDestination('ftp://example.com/file', resolve)).resolves.toBe(false);
    await expect(isPublicFetchDestination('not a url', resolve)).resolves.toBe(false);
    expect(resolve).not.toHaveBeenCalled();
  });

  it('refuses embedded credentials without resolving', async () => {
    const resolve = resolver(PUBLIC_ANSWERS);

    await expect(
      isPublicFetchDestination('https://user:secret@example.com/page', resolve),
    ).resolves.toBe(false);
    expect(resolve).not.toHaveBeenCalled();
  });

  it('refuses a blocked literal without resolving', async () => {
    const resolve = resolver(PUBLIC_ANSWERS);

    await expect(isPublicFetchDestination('http://127.0.0.1/page', resolve)).resolves.toBe(false);
    expect(resolve).not.toHaveBeenCalled();
  });

  it('accepts a hostname whose answers are all public', async () => {
    const resolve = resolver(PUBLIC_ANSWERS);

    await expect(isPublicFetchDestination('https://example.com/page', resolve)).resolves.toBe(true);
    expect(resolve).toHaveBeenCalledWith('example.com');
  });

  it('refuses the whole destination when one answer is excluded', async () => {
    const resolve = resolver(['93.184.216.34', '10.0.0.1', '2606:4700::1111']);

    await expect(isPublicFetchDestination('https://example.com/page', resolve)).resolves.toBe(false);
  });

  it('refuses a hostname that resolves to no address', async () => {
    await expect(
      isPublicFetchDestination('https://example.com/', resolver([])),
    ).resolves.toBe(false);
  });

  it('lets a resolver failure surface as an ordinary error', async () => {
    const resolve = vi.fn(async () => {
      throw new Error('getaddrinfo ENOTFOUND example.com');
    });

    await expect(isPublicFetchDestination('https://example.com/', resolve)).rejects.toThrow(
      'getaddrinfo ENOTFOUND example.com',
    );
  });
});

describe('isPublicFetchRefusal', () => {
  const reason = 'Web fetch: only public HTTP(S) URLs are allowed';

  it('recognizes the single-failure heading line', () => {
    const text = formatFailures([{ name: 'local', reason }], WEB_FETCH_FAILURE_HEADINGS);

    expect(text).toBe(`Web fetch failed (local): ${reason}.`);
    expect(isPublicFetchRefusal(text)).toBe(true);
  });

  it('recognizes an every-attempt list line', () => {
    const text = formatFailures(
      [{ name: 'tavily', reason: 'HTTP 500 Internal Server Error' }, { name: 'local', reason }],
      WEB_FETCH_FAILURE_HEADINGS,
    );

    expect(text).toContain(`- local: ${reason}`);
    expect(isPublicFetchRefusal(text)).toBe(true);
  });

  it('recognizes the exact refusal constant', () => {
    expect(isPublicFetchRefusal(PUBLIC_FETCH_REFUSAL)).toBe(true);
  });

  it('rejects an ordinary provider failure line', () => {
    expect(
      isPublicFetchRefusal(
        formatFailures(
          [{ name: 'local', reason: 'HTTP 500 Internal Server Error' }],
          WEB_FETCH_FAILURE_HEADINGS,
        ),
      ),
    ).toBe(false);
    expect(
      isPublicFetchRefusal(
        formatFailures(
          [
            { name: 'tavily', reason: 'HTTP 500 Internal Server Error' },
            { name: 'local', reason: 'unsupported content type application/pdf' },
          ],
          WEB_FETCH_FAILURE_HEADINGS,
        ),
      ),
    ).toBe(false);
  });
});
