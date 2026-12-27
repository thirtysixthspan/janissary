import type { Managers } from '../managers.js';
import type { RemoteFileSystemPort } from '../file-navigator/remote/port/index.js';
import type { ProviderTabDeps } from './tab-route.js';
import { routeProviderCommandInTab } from './tab-route.js';

export type WebTabSpec<P extends object> = {
  parse: (input: string) => P | { error: string };
  remoteOperation: string;
  remote: (port: RemoteFileSystemPort, parsed: P) => Promise<string>;
  core: (parsed: P, deps: ProviderTabDeps) => Promise<string>;
};

export async function runWebSubcommandInTab<P extends object>(
  managers: Managers,
  label: string,
  input: string,
  signal: AbortSignal | undefined,
  spec: WebTabSpec<P>,
): Promise<string> {
  const parsed = spec.parse(input);
  if ('error' in parsed) return parsed.error;
  return routeProviderCommandInTab<P>(managers, label, parsed, signal, {
    subject: 'Web',
    remoteOperation: spec.remoteOperation,
    remote: spec.remote,
    local: (_root, command, deps) => spec.core(command, deps),
  });
}
