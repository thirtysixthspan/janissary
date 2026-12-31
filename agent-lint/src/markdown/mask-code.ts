export interface Fence {
  marker: string;
  length: number;
}

function blankRange(chars: string[], start: number, end: number): void {
  for (let index = start; index < end; index += 1) {
    if (chars[index] !== '\n') {
      chars[index] = ' ';
    }
  }
}

function leadingSpaces(line: string): number {
  let index = 0;
  while (line[index] === ' ') {
    index += 1;
  }
  return index;
}

function fenceRun(line: string): Fence | null {
  let index = leadingSpaces(line);
  if (index > 3) {
    return null;
  }
  const marker = line[index] ?? '';
  if (marker !== '`' && marker !== '~') {
    return null;
  }
  let length = 0;
  while (line[index] === marker) {
    index += 1;
    length += 1;
  }
  if (length < 3) {
    return null;
  }
  if (marker === '`' && line.slice(index).includes('`')) {
    return null;
  }
  return { marker, length };
}

function isClosingFence(line: string, fence: Fence): boolean {
  const run = fenceRun(line);
  if (run === null || run.marker !== fence.marker || run.length < fence.length) {
    return false;
  }
  let index = leadingSpaces(line) + run.length;
  while (index < line.length) {
    if (line[index] !== ' ' && line[index] !== '\t') {
      return false;
    }
    index += 1;
  }
  return true;
}

export function nextFence(line: string, fence: Fence | null): Fence | null {
  if (fence === null) {
    return fenceRun(line);
  }
  return isClosingFence(line, fence) ? null : fence;
}

interface FenceLine {
  line: string;
  start: number;
  end: number;
}

interface FenceWalkResult {
  fence: Fence | null;
  offset: number | null;
}

function walkFences(text: string, visit: (info: FenceLine, fence: Fence | null) => Fence | null): FenceWalkResult {
  let fence: Fence | null = null;
  let offset: number | null = null;
  let start = 0;
  while (start <= text.length) {
    const newline = text.indexOf('\n', start);
    const end = newline === -1 ? text.length : newline;
    let line = text.slice(start, end);
    if (line.endsWith('\r')) {
      line = line.slice(0, -1);
    }
    const opened = fence === null;
    fence = visit({ line, start, end }, fence);
    if (opened && fence !== null) {
      offset = start + leadingSpaces(line);
    } else if (fence === null) {
      offset = null;
    }
    if (newline === -1) {
      break;
    }
    start = newline + 1;
  }
  return { fence, offset };
}

function applyFenceLine(line: string, start: number, end: number, fence: Fence | null, chars: string[]): Fence | null {
  const next = nextFence(line, fence);
  if (fence !== null || next !== null) {
    blankRange(chars, start, end);
  }
  return next;
}

function maskFencedBlocks(text: string, chars: string[]): void {
  walkFences(text, ({ line, start, end }, fence) => applyFenceLine(line, start, end, fence, chars));
}

export function unclosedFenceOffset(text: string): number | null {
  const result = walkFences(text, ({ line }, fence) => nextFence(line, fence));
  return result.fence === null ? null : result.offset;
}

function findClosingRun(text: string, from: number, length: number): number {
  let index = from;
  while (index < text.length) {
    if (text[index] !== '`') {
      index += 1;
      continue;
    }
    let end = index;
    while (text[end] === '`') {
      end += 1;
    }
    if (end - index === length) {
      return end;
    }
    index = end;
  }
  return -1;
}

function maskCodeSpans(chars: string[]): void {
  const text = chars.join('');
  let index = 0;
  while (index < text.length) {
    if (text[index] !== '`') {
      index += 1;
      continue;
    }
    const start = index;
    while (text[index] === '`') {
      index += 1;
    }
    const end = findClosingRun(text, index, index - start);
    if (end === -1) {
      continue;
    }
    blankRange(chars, start, end);
    index = end;
  }
}

export function maskCode(text: string): string {
  const chars = text.split('');
  maskFencedBlocks(text, chars);
  maskCodeSpans(chars);
  return chars.join('');
}

export function maskFences(text: string): string {
  const chars = text.split('');
  maskFencedBlocks(text, chars);
  return chars.join('');
}
