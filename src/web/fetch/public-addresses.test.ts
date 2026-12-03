import { describe, expect, it } from 'vitest';
import { isExcludedAddress } from './public-addresses.js';

const EXCLUDED_IPV4 = [
  '0.0.0.0',
  '0.1.2.3',
  '10.0.0.1',
  '100.64.0.1',
  '127.0.0.1',
  '169.254.1.1',
  '172.16.0.1',
  '192.0.0.1',
  '192.0.2.1',
  '192.88.99.1',
  '192.168.1.1',
  '198.18.0.1',
  '198.51.100.1',
  '203.0.113.1',
  '224.0.0.1',
  '239.255.255.250',
  '240.0.0.1',
  '255.255.255.255',
];

const EXCLUDED_IPV6 = [
  '::',
  '::1',
  '100::1',
  '2001:db8::1',
  '2002::1',
  '3fff::1',
  '64:ff9b:1::1',
  'fc00::1',
  'fe80::1',
  'ff02::1',
];

describe('isExcludedAddress', () => {
  it.each(EXCLUDED_IPV4)('refuses excluded IPv4 address %s', (address) => {
    expect(isExcludedAddress(address)).toBe(true);
  });

  it.each(EXCLUDED_IPV6)('refuses excluded IPv6 address %s', (address) => {
    expect(isExcludedAddress(address)).toBe(true);
  });

  it('refuses an IPv4-mapped IPv6 literal by its IPv4 address', () => {
    expect(isExcludedAddress('::ffff:127.0.0.1')).toBe(true);
    expect(isExcludedAddress('::ffff:192.168.1.1')).toBe(true);
    expect(isExcludedAddress('::ffff:10.0.0.1')).toBe(true);
  });

  it('accepts a globally reachable IPv4 address', () => {
    expect(isExcludedAddress('8.8.8.8')).toBe(false);
    expect(isExcludedAddress('93.184.216.34')).toBe(false);
  });

  it('accepts a globally reachable IPv6 address', () => {
    expect(isExcludedAddress('2606:4700::1111')).toBe(false);
    expect(isExcludedAddress('2001:4860:4860::8888')).toBe(false);
  });

  it('accepts a globally reachable IPv4-mapped IPv6 literal', () => {
    expect(isExcludedAddress('::ffff:93.184.216.34')).toBe(false);
  });

  it('refuses a value that is not an address', () => {
    expect(isExcludedAddress('example.com')).toBe(true);
    expect(isExcludedAddress('')).toBe(true);
  });
});
