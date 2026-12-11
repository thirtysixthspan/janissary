import { readdirSync } from 'node:fs';
import path from 'node:path';

export type ExactPathResult =
  | { status: 'found' }
  | { status: 'missing' }
  | { status: 'case-mismatch'; onDiskPath: string };

function onDiskSegment(names: string[], segment: string): string | null {
  if (names.includes(segment)) {
    return segment;
  }
  const lowered = segment.toLowerCase();
  const matches = names.filter((name) => name.toLowerCase() === lowered);
  return matches[0] ?? null;
}

export function checkExactPath(configDir: string, resolvedPath: string): ExactPathResult {
  const relative = path.relative(configDir, resolvedPath);
  if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    return { status: 'missing' };
  }
  const segments = relative.split(path.sep).filter((segment) => segment.length > 0);
  let current = configDir;
  let mismatched = false;
  const onDiskSegments: string[] = [];
  for (const segment of segments) {
    let names: string[];
    try {
      names = readdirSync(current).toSorted((a, b) => a.localeCompare(b));
    } catch {
      return { status: 'missing' };
    }
    const onDisk = onDiskSegment(names, segment);
    if (onDisk === null) {
      return { status: 'missing' };
    }
    if (onDisk !== segment) {
      mismatched = true;
    }
    onDiskSegments.push(onDisk);
    current = path.join(current, onDisk);
  }
  if (!mismatched) {
    return { status: 'found' };
  }
  return { status: 'case-mismatch', onDiskPath: path.join(configDir, ...onDiskSegments) };
}
