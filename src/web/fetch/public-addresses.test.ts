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
  '64:ff9b::7f00:1',
  '64:ff9b::a00:1',
  '64:ff9b:1::1',
  '2001:2::1',
  'fc00::1',
  'fe80::1',
  'ff02::1',
];

// Mirrors the IANA IPv6 Special-Purpose Address Registry, one representative address per
// registered block the shared table excludes. Extend the list when IANA allocates a new block;
// the assertion then fails until IPV6_SUBNETS is updated to cover it.
const IANA_IPV6_BLOCKS: readonly (readonly [string, string])[] = [
  ['::/128', '::'],
  ['::1/128', '::1'],
  ['::ffff:0:0/96', '::ffff:127.0.0.1'],
  ['64:ff9b::/96', '64:ff9b::7f00:1'],
  ['64:ff9b:1::/48', '64:ff9b:1::1'],
  ['100::/64', '100::1'],
  ['100:0:0:1::/64', '100:0:0:1::1'],
  ['2001::/32', '2001::1'],
  ['2001:1::1/128', '2001:1::1'],
  ['2001:1::2/128', '2001:1::2'],
  ['2001:1::3/128', '2001:1::3'],
  ['2001:2::/48', '2001:2::1'],
  ['2001:3::/32', '2001:3::1'],
  ['2001:4:112::/48', '2001:4:112::1'],
  ['2001:20::/28', '2001:20::1'],
  ['2001:30::/28', '2001:30::1'],
  ['2001:db8::/32', '2001:db8::1'],
  ['2002::/16', '2002::1'],
  ['2620:4f:8000::/48', '2620:4f:8000::1'],
  ['3fff::/20', '3fff::1'],
  ['5f00::/16', '5f00::1'],
  ['fc00::/7', 'fc00::1'],
  ['fe80::/10', 'fe80::1'],
  ['ff00::/8', 'ff02::1'],
];

describe('isExcludedAddress', () => {
  it.each(EXCLUDED_IPV4)('refuses excluded IPv4 address %s', (address) => {
    expect(isExcludedAddress(address)).toBe(true);
  });

  it.each(EXCLUDED_IPV6)('refuses excluded IPv6 address %s', (address) => {
    expect(isExcludedAddress(address)).toBe(true);
  });

  it.each(IANA_IPV6_BLOCKS)('refuses IANA special-purpose block %s via %s', (_block, address) => {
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
