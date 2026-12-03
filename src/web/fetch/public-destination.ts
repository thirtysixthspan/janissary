import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { isExcludedAddress } from './public-addresses.js';
import { isWebFetchUrl } from './command.js';

export const PUBLIC_FETCH_REFUSAL = 'Web fetch: only public HTTP(S) URLs are allowed.';

const REFUSAL_WITHOUT_PUNCTUATION = PUBLIC_FETCH_REFUSAL.replace(/[.!?]+$/u, '');

export type DestinationResolver = (hostname: string) => Promise<readonly string[]>;

export async function resolveHostAddresses(hostname: string): Promise<readonly string[]> {
  const answers = await lookup(hostname, { all: true });
  return answers.map((answer) => answer.address);
}

function hostOf(url: URL): string {
  const host = url.hostname;
  return host.startsWith('[') ? host.slice(1, -1) : host;
}

export async function isPublicFetchDestination(
  value: string,
  resolve: DestinationResolver = resolveHostAddresses,
): Promise<boolean> {
  if (!isWebFetchUrl(value)) return false;
  const url = new URL(value);
  if (url.username !== '' || url.password !== '') return false;
  const host = hostOf(url);
  if (isIP(host) !== 0) return !isExcludedAddress(host);
  const answers = await resolve(host);
  if (answers.length === 0) return false;
  return answers.every((answer) => !isExcludedAddress(answer));
}

export function isPublicFetchRefusal(text: string): boolean {
  return text.includes(REFUSAL_WITHOUT_PUNCTUATION);
}
