import { realpathSync, statSync } from 'node:fs';
import path from 'node:path';
import { isInsideRoot } from '../files.js';
import type { TabPluginOriginTab } from '../api.js';

type Origin = NonNullable<TabPluginOriginTab>;

// Where a server may serve from: the origin's workspace clone, or the project root when it has none.
// `display` is what a refusal names and what the served directory's display form starts from.
export type ServeArea = { dir: string; display: string; prefix: string };

export function serveArea(origin: Origin): ServeArea {
  if (origin.workspace && origin.workspace.dir !== '') {
    return { dir: origin.workspace.dir, display: origin.workspace.display, prefix: origin.workspace.display };
  }
  return { dir: origin.root, display: origin.root, prefix: '$root' };
}

function realInside(area: string, candidate: string): boolean {
  try {
    if (!statSync(candidate).isDirectory()) return false;
    return isInsideRoot(realpathSync(area), realpathSync(candidate));
  } catch {
    return false;
  }
}

// The absolute directory a typed path names, or nothing when it may not be served. Resolved against
// the origin's cwd and held inside the area by where it is written; locally also held to an existing
// directory whose real path, symbolic links followed, is still inside. A remote origin's paths belong
// to the far side's filesystem, so only the written check runs for one.
export function resolveServedDirectory(origin: Origin, area: ServeArea, typed: string): string | undefined {
  const resolved = (origin.remote ? path.posix : path).resolve(origin.cwd, typed);
  if (!isInsideRoot(area.dir, resolved)) return undefined;
  if (!origin.remote && !realInside(area.dir, resolved)) return undefined;
  return resolved;
}

// The served directory as the metadata row shows it: the area's display form and the path below it.
export function displayDirectory(area: ServeArea, directory: string): string {
  const relative = path.posix.relative(area.dir, directory);
  if (relative === '') return area.prefix === '$root' ? '$root/' : area.prefix;
  return `${area.prefix}/${relative}`;
}
