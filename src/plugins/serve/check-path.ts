import { realpathSync, statSync } from 'node:fs';
import path from 'node:path';
import { isInsideRoot } from '../files.js';
import type { TabPluginOriginTab } from '../api/index.js';

type Origin = NonNullable<TabPluginOriginTab>;

const STATE_DIRECTORY = '.janissary';

// Where a server may serve from: the origin's workspace clone, or the project root when it has none.
// `display` is what a refusal names and what the served directory's display form starts from.
// `root` marks the project root, whose own directory and state directory are never served.
export type ServeArea = { dir: string; display: string; prefix: string; root?: boolean };

export function serveArea(origin: Origin): ServeArea {
  if (origin.workspace && origin.workspace.dir !== '') {
    return { dir: origin.workspace.dir, display: origin.workspace.display, prefix: origin.workspace.display };
  }
  return { dir: origin.root, display: origin.root, prefix: '$root', root: true };
}

// The project root itself, or anything in its state directory: transcripts, recordings, and other
// agents' clones, which a server listening on every interface would publish.
function excludedFromRoot(root: string, directory: string, join: (...parts: string[]) => string): boolean {
  return directory === root || isInsideRoot(join(root, STATE_DIRECTORY), directory);
}

function realAllowed(area: ServeArea, candidate: string): boolean {
  try {
    if (!statSync(candidate).isDirectory()) return false;
    const dir = realpathSync.native(area.dir);
    const real = realpathSync.native(candidate);
    return isInsideRoot(dir, real) && !(area.root && excludedFromRoot(dir, real, path.join));
  } catch {
    return false;
  }
}

// The absolute directory a typed path names, or nothing when it may not be served. Resolved against
// the origin's cwd and held inside the area by where it is written; locally also held to an existing
// directory whose real path, symbolic links followed and in its on-disk letter case, is still inside.
// A remote origin's paths belong to the far side's filesystem, so only the written check runs for
// one. A project-root area also refuses the root itself and its state directory, by both checks, so a
// differently cased name on a case-insensitive filesystem is refused by the real-path comparison.
export function resolveServedDirectory(origin: Origin, area: ServeArea, typed: string): string | undefined {
  const paths = origin.remote ? path.posix : path;
  const resolved = paths.resolve(origin.cwd, typed);
  if (!isInsideRoot(area.dir, resolved)) return undefined;
  if (area.root && excludedFromRoot(area.dir, resolved, paths.join)) return undefined;
  if (!origin.remote && !realAllowed(area, resolved)) return undefined;
  return resolved;
}

// The served directory as the metadata row shows it: the area's display form and the path below it.
export function displayDirectory(area: ServeArea, directory: string): string {
  const relative = path.posix.relative(area.dir, directory);
  if (relative === '') return area.prefix;
  return `${area.prefix}/${relative}`;
}
