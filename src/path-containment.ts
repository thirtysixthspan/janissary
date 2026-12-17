import { realpathSync } from 'node:fs';
import { realpath } from 'node:fs/promises';
import path from 'node:path';

// Whether a path sits inside a root: the one rule the file navigator, the remote filesystem, the
// serve process, the sandbox, agent skill and task resolution, and the plugin host all clamp with,
// kept outside every one of those features so none has to reach into another for it.
//
// Both sides are compared through `path.relative`, which resolves each against the process
// directory first, so a relative pair compares the same way an absolute pair does. A child whose
// name merely starts with `..` (`..notes`) is inside; only `..` itself or a `../` prefix escapes.

function insideRelative(relative: string): boolean {
  return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

// Whether an already-resolved absolute path sits inside `root` (the root itself counts).
export function containedAbsolute(root: string, absolute: string): boolean {
  const relative = path.relative(root, absolute);
  return relative === '' || insideRelative(relative);
}

// The same rule with the root itself excluded, for a caller asking about something strictly beneath
// it — a clone under the workspaces directory, a skill under the installed skills.
export function containedStrictly(root: string, absolute: string): boolean {
  const relative = path.relative(root, absolute);
  return relative !== '' && insideRelative(relative);
}

// `relPath` resolved against `root`, or nothing when it is empty, names the root, escapes it, or is
// absolute: the shape every navigator operation takes a client-supplied relative path in.
export function containedPath(root: string, relPath: string): string | undefined {
  if (!relPath || relPath === '.' || relPath === '..' || path.isAbsolute(relPath)) return;
  const absolute = path.resolve(root, relPath);
  return containedAbsolute(root, absolute) ? absolute : undefined;
}

// The same resolution with the root exception folded in: an empty path or `.` names the root itself,
// and every other value delegates to `containedPath`, so escape and absolute-path refusal stay in one
// place. `containedPath` remains strict for callers that must reject the root.
export function containedPathOrRoot(root: string, relPath: string): string | undefined {
  if (!relPath || relPath === '.') return path.resolve(root);
  return containedPath(root, relPath);
}

export function physicallyContainedPath(root: string, relPath: string): boolean {
  const absolute = containedPath(root, relPath);
  if (!absolute) return false;
  const realRoot = realpathSync(root);
  let candidate = absolute;

  while (true) {
    try {
      return containedAbsolute(realRoot, realpathSync(candidate));
    } catch {
      const parent = path.dirname(candidate);
      if (parent === candidate) return false;
      candidate = parent;
    }
  }
}

export async function realContainedPath(canonicalRoot: string, relPath: string): Promise<string | undefined> {
  const absolute = containedPathOrRoot(canonicalRoot, relPath);
  if (!absolute) return;
  const resolved = await realpath(absolute);
  return containedAbsolute(canonicalRoot, resolved) ? resolved : undefined;
}
