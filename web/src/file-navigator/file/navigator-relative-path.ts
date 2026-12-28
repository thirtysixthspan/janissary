import { basename } from '../../shared/rel-path';

export function joinNavigatorPaths(
  absoluteRoot: string,
  sourcePaths: string[],
  remoteHost?: string,
  separator: ' ' | '\n' = '\n',
): string {
  if (remoteHost) {
    return sourcePaths.map((path) => remoteNavigatorPath(remoteHost, absoluteRoot, path)).join(separator);
  }
  return sourcePaths.join(separator);
}

// Command bars take local file names and host-qualified remote paths.
export function joinDropFileNames(
  absoluteRoot: string,
  sourcePaths: string[],
  remoteHost?: string,
): string {
  if (remoteHost) return joinNavigatorPaths(absoluteRoot, sourcePaths, remoteHost, ' ');
  return sourcePaths.map((path) => basename(path)).join(' ');
}

export function remoteNavigatorPath(host: string, absoluteRoot: string, sourcePath: string): string {
  const root = absoluteRoot.endsWith('/') ? absoluteRoot.slice(0, -1) : absoluteRoot;
  return `${host}:${root}/${sourcePath}`;
}
