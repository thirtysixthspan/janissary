import { BlockList, isIP } from 'node:net';

const EXCLUDED = new BlockList();

const IPV4_SUBNETS: readonly (readonly [string, number])[] = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
];

const IPV6_SUBNETS: readonly (readonly [string, number])[] = [
  ['::', 128],
  ['::1', 128],
  ['64:ff9b::', 96],
  ['64:ff9b:1::', 48],
  ['100::', 64],
  ['100:0:0:1::', 64],
  ['2001::', 32],
  ['2001:1::1', 128],
  ['2001:1::2', 128],
  ['2001:1::3', 128],
  ['2001:2::', 48],
  ['2001:3::', 32],
  ['2001:4:112::', 48],
  ['2001:20::', 28],
  ['2001:30::', 28],
  ['2001:db8::', 32],
  ['2002::', 16],
  ['2620:4f:8000::', 48],
  ['3fff::', 20],
  ['5f00::', 16],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
];

for (const [network, prefix] of IPV4_SUBNETS) EXCLUDED.addSubnet(network, prefix, 'ipv4');
for (const [network, prefix] of IPV6_SUBNETS) EXCLUDED.addSubnet(network, prefix, 'ipv6');

function mappedIPv4(address: string): string | undefined {
  const lower = address.toLowerCase();
  if (!lower.startsWith('::ffff:')) return undefined;
  const tail = lower.slice('::ffff:'.length);
  return isIP(tail) === 4 ? tail : undefined;
}

export function isExcludedAddress(address: string): boolean {
  const mapped = mappedIPv4(address);
  if (mapped !== undefined) return EXCLUDED.check(mapped, 'ipv4');
  const family = isIP(address);
  if (family === 4) return EXCLUDED.check(address, 'ipv4');
  if (family === 6) return EXCLUDED.check(address, 'ipv6');
  return true;
}
