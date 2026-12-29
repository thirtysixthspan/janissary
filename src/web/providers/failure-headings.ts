import type { FailureHeadings } from '../../provider-attempts/failure-lines.js';

export const WEB_SEARCH_FAILURE_HEADINGS: FailureHeadings = {
  failed: 'Web search failed',
  everyFailed: 'Web search: every provider failed.',
};

export const WEB_FETCH_FAILURE_HEADINGS: FailureHeadings = {
  failed: 'Web fetch failed',
  everyFailed: 'Web fetch: every attempt failed.',
};
