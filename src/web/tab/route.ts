import type { Managers } from '../../managers.js';
import type { RemoteFileSystemPort } from '../../file-navigator/remote/port/index.js';
import { localReadRoot } from '../../file-read/tab-read.js';
import { withRemoteTabPort } from '../../file-read/remote-tab-port.js';
import type { ProjectTokens } from '../../project/tokens.js';
import { getProjectTokens } from '../../project/tokens.js';
import { reportProviderDisabled } from '../disabled-notice.js';
import { errorText } from '../../error-text.js';

export type ProviderTabDeps = {
  tokens: ProjectTokens;
  fetch: typeof fetch;
  signal?: AbortSignal;
  reportDisabled?: (name: string, reason: string) => void;
};

export type ProviderTabRoute<P> = {
  subject: string;
  remoteOperation: string;
  remoteRefusal?: (parsed: P) => string | undefined;
  remote: (port: RemoteFileSystemPort, parsed: P) => Promise<string>;
  local: (root: string, parsed: P, deps: ProviderTabDeps) => Promise<string>;
};

export async function routeProviderCommandInTab<P>(
  managers: Managers,
  label: string,
  parsed: P,
  signal: AbortSignal | undefined,
  route: ProviderTabRoute<P>,
): Promise<string> {
  const root = localReadRoot(managers, label);
  if (root === undefined) {
    const refusal = route.remoteRefusal?.(parsed);
    if (refusal !== undefined) return refusal;
    return withRemoteTabPort(managers, label, route.remoteOperation, async (port) => {
      try {
        return await route.remote(port, parsed);
      } catch (error) {
        return errorText(error);
      }
    });
  }
  return route.local(root, parsed, {
    tokens: getProjectTokens(),
    fetch: globalThis.fetch,
    signal,
    reportDisabled: reportProviderDisabled(managers, label, route.subject),
  });
}
