import type { WebFetchCommand } from '../../web/fetch/command.js';
import type { WebSearchCommand } from '../../web/search/command.js';
import type { RemoteRequest } from './port-git.js';
import { remoteWebFetch, remoteWebSearch } from './port-reads.js';

// `RemoteFileSystemPort`'s requests that carry no workspace path, extracted like `port-git.ts` so
// the port stays under the size limit. They take the port's bound request sender and nothing else.
export type RemotePathFreeRequests = {
  webSearch(args: WebSearchCommand): Promise<string>;
  webFetch(args: WebFetchCommand): Promise<string>;
};

export function createPathFreeRequests(request: RemoteRequest): RemotePathFreeRequests {
  return {
    webSearch: (args) => remoteWebSearch(request, args),
    webFetch: (args) => remoteWebFetch(request, args),
  };
}
