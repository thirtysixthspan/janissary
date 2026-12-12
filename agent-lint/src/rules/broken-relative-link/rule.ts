import path from 'node:path';
import { checkExactPath } from '../../fs/exact-path.js';
import { linkDestinations } from '../../markdown/link-destinations.js';
import { maskCode } from '../../markdown/mask-code.js';
import type { LintFile, Report, Rule } from '../../rule.js';

const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]{1,31}:/;

function hasPlaceholder(destination: string): boolean {
  const angle = destination.indexOf('<');
  if (angle !== -1 && destination.indexOf('>', angle + 1) !== -1) {
    return true;
  }
  const braces = destination.indexOf('{{');
  if (braces !== -1 && destination.indexOf('}}', braces + 2) !== -1) {
    return true;
  }
  const dollar = destination.indexOf('${');
  return dollar !== -1 && destination.indexOf('}', dollar + 2) !== -1;
}

function isSkipped(destination: string): boolean {
  if (hasPlaceholder(destination)) {
    return true;
  }
  return (
    SCHEME.test(destination) || destination.startsWith('//') || destination.startsWith('#')
  );
}

const ASCII_PUNCTUATION = '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~';

function resolveBackslashEscapes(destination: string): string {
  let resolved = '';
  for (let index = 0; index < destination.length; index += 1) {
    const character = destination[index] ?? '';
    const next = destination[index + 1] ?? '';
    if (character === '\\' && next !== '' && ASCII_PUNCTUATION.includes(next)) {
      resolved += next;
      index += 1;
    } else {
      resolved += character;
    }
  }
  return resolved;
}

function strippedPath(destination: string): string {
  const unescaped = resolveBackslashEscapes(destination);
  let end = unescaped.length;
  const query = unescaped.indexOf('?');
  if (query !== -1) {
    end = Math.min(end, query);
  }
  const fragment = unescaped.indexOf('#');
  if (fragment !== -1) {
    end = Math.min(end, fragment);
  }
  const stripped = unescaped.slice(0, end);
  try {
    return decodeURIComponent(stripped);
  } catch {
    return stripped;
  }
}

interface Resolved {
  segments: string[];
  destIndexByPosition: (number | null)[];
}

function absoluteSegments(absolutePath: string): string[] {
  return absolutePath.split(path.sep).filter((segment) => segment.length > 0);
}

function resolveDestination(file: LintFile, destination: string): Resolved {
  const baseDir = destination.startsWith('/') ? file.configDir : path.dirname(file.absolutePath);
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

function toAbsolute(segments: string[]): string {
  return `${path.sep}${segments.join(path.sep)}`;
}

function relativeSegments(configDir: string, segments: string[]): string[] | null {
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

function onDiskDestination(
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

function checkDestination(
  file: LintFile,
  raw: string,
  line: number,
  column: number,
  report: Report,
): void {
  if (isSkipped(raw)) {
    return;
  }
  const destination = strippedPath(raw);
  if (destination.length === 0) {
    return;
  }
  const plain = `Link target not found: ${raw}`;
  const resolved = resolveDestination(file, destination);
  const relative = relativeSegments(file.configDir, resolved.segments);
  if (relative === null) {
    report(line, column, plain);
    return;
  }
  const result = checkExactPath(file.configDir, toAbsolute(resolved.segments));
  if (result.status === 'found') {
    return;
  }
  if (result.status === 'missing') {
    report(line, column, plain);
    return;
  }
  const onDisk = onDiskDestination(destination, resolved, relative, result.onDiskPath);
  report(line, column, `${plain} (case differs from ${onDisk})`);
}

export const brokenRelativeLink: Rule = {
  id: 'broken-relative-link',
  explanation: 'A relative Markdown link must point at a file or directory that exists.',
  check: (file, report) => {
    for (const entry of linkDestinations(maskCode(file.text))) {
      checkDestination(file, entry.destination, entry.line, entry.column, report);
    }
  },
};
