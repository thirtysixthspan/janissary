import path from 'node:path';

export interface Resolved {
  segments: string[];
  destIndexByPosition: (number | null)[];
}

export function absoluteSegments(absolutePath: string): string[] {
  return absolutePath.split(path.sep).filter((segment) => segment.length > 0);
}

export function resolveDestination(baseDir: string, destination: string): Resolved {
  const segments = absoluteSegments(baseDir);
  const destIndexByPosition: (number | null)[] = segments.map(() => null);
  const parts = destination.split('/');
  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index] ?? '';
    if (part === '' || part === '.') {
      continue;
    }
    if (part === '..') {
      segments.pop();
      destIndexByPosition.pop();
      continue;
    }
    segments.push(part);
    destIndexByPosition.push(index);
  }
  return { segments, destIndexByPosition };
}

export function toAbsolute(segments: string[]): string {
  return `${path.sep}${segments.join(path.sep)}`;
}

export function relativeSegments(configDir: string, segments: string[]): string[] | null {
  const configSegments = absoluteSegments(configDir);
  if (segments.length < configSegments.length) {
    return null;
  }
  for (let index = 0; index < configSegments.length; index += 1) {
    if (segments[index] !== configSegments[index]) {
      return null;
    }
  }
  return segments.slice(configSegments.length);
}

export function onDiskDestination(
  destination: string,
  resolved: Resolved,
  relative: string[],
  onDiskPath: string,
): string {
  const onDiskSegments = absoluteSegments(onDiskPath).slice(
    absoluteSegments(onDiskPath).length - relative.length,
  );
  const parts = destination.split('/');
  for (let position = 0; position < relative.length; position += 1) {
    const absolutePosition = resolved.segments.length - relative.length + position;
    const destIndex = resolved.destIndexByPosition[absolutePosition] ?? null;
    const onDisk = onDiskSegments[position] ?? null;
    if (destIndex !== null && onDisk !== null) {
      parts[destIndex] = onDisk;
    }
  }
  return parts.join('/');
}
