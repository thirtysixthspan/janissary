import { isRecord } from '../../value-guards.js';
import { ProviderRequestError, type ProviderCapability } from '../../provider-attempts/contract.js';
import { ELEVENLABS_API_ORIGIN, elevenlabsRequest, readBody } from './elevenlabs-request.js';

// Resolves `--voice-name` to a voice ID. The voices search is fuzzy, so each page is filtered to
// voices whose name equals the requested one case-insensitively, and the walk follows
// `next_page_token` while `has_more` holds. The walk ends on a missing cursor, on a cursor it has
// already sent on any earlier page, or after MAX_VOICE_PAGES pages, and then matches the voices
// collected so far, so a malformed or looping page cannot hang the attempt.
type VoicesPage = { matches: string[]; nextToken: string | undefined };

const MAX_VOICE_PAGES = 50;

export async function resolveVoiceId(name: string, capability: ProviderCapability): Promise<string> {
  const requested = name.toLowerCase();
  const matches = new Set<string>();
  const sent = new Set<string>();
  let token: string | undefined;
  for (let fetched = 0; fetched < MAX_VOICE_PAGES; fetched += 1) {
    const page = await fetchPage(name, requested, token, capability);
    for (const id of page.matches) matches.add(id);
    if (page.nextToken === undefined || sent.has(page.nextToken)) break;
    sent.add(page.nextToken);
    token = page.nextToken;
  }
  const [first, ...rest] = matches;
  if (first === undefined) throw new ProviderRequestError(`no voice named "${name}"`);
  if (rest.length > 0) {
    throw new ProviderRequestError(`voice name "${name}" matches ${matches.size} voices; use --voice-id`);
  }
  return first;
}

async function fetchPage(
  name: string,
  requested: string,
  token: string | undefined,
  capability: ProviderCapability,
): Promise<VoicesPage> {
  const url = new URL('/v2/voices', ELEVENLABS_API_ORIGIN);
  url.searchParams.set('search', name);
  url.searchParams.set('page_size', '100');
  url.searchParams.set('include_total_count', 'false');
  if (token !== undefined) url.searchParams.set('next_page_token', token);
  const response = await elevenlabsRequest(capability, url, { method: 'GET' });
  const text = await readBody(capability, response, (r) => r.text());
  return decodePage(text, requested);
}

function decodePage(text: string, requested: string): VoicesPage {
  let body: unknown;
  try {
    body = JSON.parse(text) as unknown;
  } catch {
    throw new ProviderRequestError('invalid response');
  }
  if (!isRecord(body) || !Array.isArray(body.voices)) {
    throw new ProviderRequestError('invalid response');
  }
  const matches: string[] = [];
  for (const entry of body.voices as unknown[]) {
    if (!isRecord(entry) || typeof entry.name !== 'string') continue;
    if (typeof entry.voice_id !== 'string' || entry.voice_id === '') continue;
    if (entry.name.toLowerCase() === requested) matches.push(entry.voice_id);
  }
  const next = body.next_page_token;
  const more = body.has_more === true && typeof next === 'string' && next !== '';
  return { matches, nextToken: more ? next : undefined };
}
