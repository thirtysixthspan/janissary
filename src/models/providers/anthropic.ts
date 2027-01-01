import { getProjectTokens } from '../../project/tokens.js';
import { isRecord } from '../../value-guards.js';
import type { ModelRecord } from '../catalog-file.js';
import { errorFirstLine } from '../../error-text.js';
import { isTimeout } from '../../provider-attempts/error-text.js';
import { PROVIDER_TIMEOUT_MS, type ProviderOutcome } from './result.js';

const API_URL = 'https://api.anthropic.com/v1/models';
const API_VERSION = '2023-06-01';
const OAUTH_BETA = 'oauth-2025-04-20';
type AnthropicPage = { data: { id: string; display_name: string }[]; has_more: boolean; last_id?: string | null };

export type AnthropicFetchOptions = { apiKey?: string; oauthToken?: string; fetcher?: typeof fetch };

export async function fetchAnthropicModels(
  refreshSignal: AbortSignal,
  options: AnthropicFetchOptions = {},
): Promise<ProviderOutcome> {
  const headers = anthropicHeaders(options);
  if (!headers) return { status: 'skipped', reason: 'neither ANTHROPIC_API_KEY nor claude-token is set' };
  try {
    const signal = AbortSignal.any([refreshSignal, AbortSignal.timeout(PROVIDER_TIMEOUT_MS)]);
    const records = await fetchAnthropicPages(options.fetcher ?? fetch, headers, signal);
    return { status: 'ok', records };
  } catch (error) {
    if (isTimeout(error)) return { status: 'failed', reason: 'timed out after 30 s' };
    return { status: 'failed', reason: errorFirstLine(error, 'provider request failed') };
  }
}

function anthropicHeaders(options: AnthropicFetchOptions): Record<string, string> | undefined {
  const apiKey = options.apiKey ?? process.env.ANTHROPIC_API_KEY;
  if (apiKey) return { 'x-api-key': apiKey, 'anthropic-version': API_VERSION };
  const oauthToken = options.oauthToken ?? getProjectTokens().claude;
  if (oauthToken) {
    return {
      authorization: `Bearer ${oauthToken}`,
      'anthropic-version': API_VERSION,
      'anthropic-beta': OAUTH_BETA,
    };
  }
  return undefined;
}

async function fetchAnthropicPages(
  fetcher: typeof fetch,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<ModelRecord[]> {
  const records: ModelRecord[] = [];
  const ids = new Set<string>();
  const cursors = new Set<string>();
  let cursor: string | undefined;
  while (true) {
    const page = await fetchAnthropicPage(fetcher, headers, signal, cursor);
    for (const model of page.data) {
      if (ids.has(model.id)) throw new Error('duplicate model id in Anthropic response');
      ids.add(model.id);
      records.push({ id: model.id, name: model.display_name });
    }
    if (!page.has_more) return records;
    if (!page.last_id || cursors.has(page.last_id)) {
      throw new Error('Anthropic pagination cursor did not advance');
    }
    cursors.add(page.last_id);
    cursor = page.last_id;
  }
}

async function fetchAnthropicPage(
  fetcher: typeof fetch,
  headers: Record<string, string>,
  signal: AbortSignal,
  cursor: string | undefined,
): Promise<AnthropicPage> {
  const url = new URL(API_URL);
  if (cursor) url.searchParams.set('after_id', cursor);
  const response = await fetcher(url, { method: 'GET', headers, signal });
  if (!response.ok) {
    const status = `${response.status} ${response.statusText}`.trim();
    throw new Error(status || `HTTP ${response.status}`);
  }
  return decodePage(await response.json());
}

function decodePage(value: unknown): AnthropicPage {
  if (!isRecord(value) || !Array.isArray(value.data) || typeof value.has_more !== 'boolean') {
    throw new Error('invalid Anthropic models response');
  }
  const data: AnthropicPage['data'] = [];
  for (const item of value.data) {
    if (!isRecord(item) || typeof item.id !== 'string' || !item.id
      || typeof item.display_name !== 'string') {
      throw new Error('invalid Anthropic model entry');
    }
    data.push({ id: item.id, display_name: item.display_name });
  }
  if (value.last_id !== undefined && value.last_id !== null && typeof value.last_id !== 'string') {
    throw new Error('invalid Anthropic pagination cursor');
  }
  return {
    data,
    has_more: value.has_more,
    ...(typeof value.last_id === 'string' && { last_id: value.last_id }),
  };
}
