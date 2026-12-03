import { describe, expect, it } from 'vitest';
import { urlHost } from './url-host.js';

describe('urlHost', () => {
  it('returns the host of an ordinary URL', () => {
    expect(urlHost(new URL('https://example.com/page'))).toBe('example.com');
  });

  it('returns the URL-normalized host of an uppercase URL', () => {
    expect(urlHost(new URL('https://EXAMPLE.COM/page'))).toBe('example.com');
  });

  it('strips the brackets from an IPv6 literal', () => {
    expect(urlHost(new URL('https://[2001:db8::1]/page'))).toBe('2001:db8::1');
  });

  it('strips the brackets from an IPv4-mapped literal', () => {
    expect(urlHost(new URL('https://[::ffff:127.0.0.1]/page'))).toBe('::ffff:7f00:1');
  });
});
