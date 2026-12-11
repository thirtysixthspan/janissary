import { z } from 'zod';
import { WEB_STARTUP_SENTENCE } from './instructions.js';
import {
  isWebFetchFormat,
  isWebFetchUrl,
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
import type { WebFetchCommand } from '../web/fetch/command.js';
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
import type { WebSearchCommand } from '../web/search/command.js';

export const WEB_TOOL = 'web';

export const WEB_DESCRIPTION = [
  WEB_STARTUP_SENTENCE,
  'search example: {"action":"search","query":"IANA example domains","results":3}',
  'fetch example: {"action":"fetch","url":"https://example.com/","provider":"local"}',
].join('\n');

const SEARCH_ONLY_FIELDS = ['query', 'results', 'depth'];
const FETCH_ONLY_FIELDS = ['url', 'format', 'timeout', 'offset'];

function hasAnyField(args: Record<string, unknown>, fields: readonly string[]): boolean {
  return fields.some((field) => Object.hasOwn(args, field));
}

export const webInputSchema = z.strictObject({
  action: z.enum(['search', 'fetch']).describe(
    'Required. Use search with query and its fields, or fetch with url and its fields.',
  ),
  query: z.string().optional().describe(
    'For search, the whole query string. Quotes and site: or -site: operators stay as typed, and each run of whitespace becomes one space.',
  ),
  results: z.number().int().min(WEB_SEARCH_MIN_RESULTS).max(WEB_SEARCH_MAX_RESULTS).optional().describe(
    `For search, the whole number of results from ${WEB_SEARCH_MIN_RESULTS} to ${WEB_SEARCH_MAX_RESULTS}. Defaults to ${WEB_SEARCH_DEFAULT_RESULTS}.`,
  ),
  maxChars: z.number().int().min(WEB_SEARCH_MIN_CHARS).max(WEB_SEARCH_MAX_CHARS).optional().describe(
    `For either action, the whole number of characters returned: ${WEB_SEARCH_MIN_CHARS} to ${WEB_SEARCH_MAX_CHARS} for search, ${WEB_FETCH_MIN_CHARS} to ${WEB_FETCH_MAX_CHARS} for fetch. Defaults to ${WEB_SEARCH_DEFAULT_MAX_CHARS} for search and ${WEB_FETCH_DEFAULT_MAX_CHARS} for fetch.`,
  ),
  depth: z.enum(['basic', 'advanced']).optional().describe(
    `For search, basic or advanced. Defaults to ${WEB_SEARCH_DEFAULT_DEPTH}.`,
  ),
  url: z.string().optional().describe(
    'For fetch, an absolute http: or https: URL. Surrounding spaces are tolerated and embedded credentials are not checked here.',
  ),
  format: z.enum(['markdown', 'text', 'html']).optional().describe(
    `For fetch, one of markdown, text, or html. Defaults to ${WEB_FETCH_DEFAULT_FORMAT}.`,
  ),
  timeout: z.number().int().min(WEB_FETCH_MIN_TIMEOUT_SECONDS).max(WEB_FETCH_MAX_TIMEOUT_SECONDS).optional().describe(
    `For fetch, the whole number of seconds from ${WEB_FETCH_MIN_TIMEOUT_SECONDS} to ${WEB_FETCH_MAX_TIMEOUT_SECONDS}. Defaults to ${WEB_FETCH_DEFAULT_TIMEOUT_SECONDS}.`,
  ),
  offset: z.number().int().min(WEB_FETCH_MIN_OFFSET).optional().describe(
    `For fetch, a whole number of ${WEB_FETCH_MIN_OFFSET} or more. Defaults to ${WEB_FETCH_DEFAULT_OFFSET}.`,
  ),
  provider: z.string().optional().describe(
    `For either action, a provider name or auto. Defaults to ${WEB_SEARCH_DEFAULT_PROVIDER} and ${WEB_FETCH_DEFAULT_PROVIDER}; an unknown name is a resolution refusal.`,
  ),
}).refine(
  (args) => args.action === 'search' ? !hasAnyField(args, FETCH_ONLY_FIELDS) : !hasAnyField(args, SEARCH_ONLY_FIELDS),
  { message: 'Fields belonging to the other action are not allowed.' },
);

type Args = Record<string, unknown>;
type Refusal = { error: string };

export type WebRequest =
  | ({ action: 'search' } & WebSearchCommand)
  | ({ action: 'fetch' } & WebFetchCommand);

function givenNumber(value: unknown): number | undefined {
  return typeof value === 'number' ? value : undefined;
}

function givenString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function searchRequest(args: Args): WebRequest | Refusal {
  const query = (givenString(args.query) ?? '').trim().replaceAll(/\s+/g, ' ');
  if (query === '') return { error: WEB_SEARCH_USAGE };
  return {
    action: 'search',
    query,
    numResults: givenNumber(args.results) ?? WEB_SEARCH_DEFAULT_RESULTS,
    maxChars: givenNumber(args.maxChars) ?? WEB_SEARCH_DEFAULT_MAX_CHARS,
    depth: args.depth === 'advanced' ? 'advanced' : WEB_SEARCH_DEFAULT_DEPTH,
    provider: givenString(args.provider) ?? WEB_SEARCH_DEFAULT_PROVIDER,
  };
}

function fetchRequest(args: Args): WebRequest | Refusal {
  const url = givenString(args.url);
  if (url === undefined || !isWebFetchUrl(url)) return { error: WEB_FETCH_USAGE };
  return {
    action: 'fetch',
    url,
    format: isWebFetchFormat(args.format) ? args.format : WEB_FETCH_DEFAULT_FORMAT,
    timeoutSeconds: givenNumber(args.timeout) ?? WEB_FETCH_DEFAULT_TIMEOUT_SECONDS,
    maxChars: givenNumber(args.maxChars) ?? WEB_FETCH_DEFAULT_MAX_CHARS,
    offset: givenNumber(args.offset) ?? WEB_FETCH_DEFAULT_OFFSET,
    provider: givenString(args.provider) ?? WEB_FETCH_DEFAULT_PROVIDER,
  };
}

export function validateWebArgs(args: Args): WebRequest | Refusal {
  return args.action === 'search' ? searchRequest(args) : fetchRequest(args);
}
