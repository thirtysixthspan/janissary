import { createMatcherWorker } from '../../search/matching-worker.js';
import { filterPaths } from '../../search/filter-paths.js';
import { createCandidateReader, readCandidatesInOrder } from '../../search/search-files.js';
import { listProjectFiles } from './search.js';
import type { SearchMatch, SearchRequest } from '../../search/types.js';
import { SEARCH_MAX_RESULTS } from '../../search/types.js';

type CandidateReader = (root: string, relPath: string) => Promise<string | null>;

export async function searchText(
  root: string, request: SearchRequest, candidateReader?: CandidateReader,
): Promise<SearchMatch[]> {
  if (request.query === '') return [];
  const { signal } = new AbortController();
  const read = candidateReader
    ? (relPath: string) => candidateReader(root, relPath)
    : await createCandidateReader(root, signal);
  const candidates = filterPaths(await listProjectFiles(root), request.include, request.exclude);
  const matcher = createMatcherWorker(request.query, request, signal);
  const rows: SearchMatch[] = [];
  try {
    for await (const { relPath, text } of readCandidatesInOrder(candidates, read, signal)) {
      const matches = await matcher.rows(relPath, text);
      rows.push(...matches.slice(0, SEARCH_MAX_RESULTS - rows.length));
      if (rows.length === SEARCH_MAX_RESULTS) break;
    }
    return rows;
  } finally {
    matcher.dispose();
  }
}
