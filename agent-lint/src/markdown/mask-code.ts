interface Fence {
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

function fenceRun(line: string): Fence | null {
  let index = 0;
  while (line[index] === ' ') {
    index += 1;
  }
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
  let index = 0;
  while (line[index] === ' ') {
    index += 1;
  }
  index += run.length;
  while (index < line.length) {
    if (line[index] !== ' ') {
      return false;
    }
    index += 1;
  }
  return true;
}

function applyFenceLine(line: string, start: number, end: number, fence: Fence | null, chars: string[]): Fence | null {
  if (fence === null) {
    const opened = fenceRun(line);
    if (opened !== null) {
      blankRange(chars, start, end);
    }
    return opened;
  }
  blankRange(chars, start, end);
  return isClosingFence(line, fence) ? null : fence;
}

function maskFencedBlocks(text: string, chars: string[]): void {
  let fence: Fence | null = null;
  let start = 0;
  while (start <= text.length) {
    const newline = text.indexOf('\n', start);
    const end = newline === -1 ? text.length : newline;
    let line = text.slice(start, end);
    if (line.endsWith('\r')) {
      line = line.slice(0, -1);
    }
    fence = applyFenceLine(line, start, end, fence, chars);
    if (newline === -1) {
      break;
    }
    start = newline + 1;
  }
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
