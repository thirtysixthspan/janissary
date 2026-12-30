import { maskCode, nextFence } from './mask-code.js';
import type { Fence } from './mask-code.js';

const QUOTE_MARKER = /^ {0,3}>[ \t]?/;

interface QuoteMarkers {
  length: number;
  depth: number;
}

function quoteMarkers(line: string, limit: number): QuoteMarkers {
  let length = 0;
  let depth = 0;
  while (depth < limit) {
    const marker = QUOTE_MARKER.exec(line.slice(length));
    if (marker === null) {
      break;
    }
    length += marker[0].length;
    depth += 1;
  }
  return { length, depth };
}

/**
 * Reads the text of a document without its blockquote markers. `text` has a space in place of
 * each marker character, so offsets stay the same, and `masked` is that text with code blanked
 * as `maskCode` does. A `>` at the start of a line inside a fence that isn't quoted is code and
 * stays. A quoted fence ends with its blockquote, even when no closing line does.
 */
export function unquoteBlocks(source: string): { text: string; masked: string } {
  const lines: string[] = [];
  const maskedLines: string[] = [];
  const margins: string[] = [];
  let block: string[] = [];
  let fence: Fence | null = null;
  let fenceDepth = 0;

  function endBlock(): void {
    maskedLines.push(...maskCode(block.join('\n')).split('\n'));
    block = [];
  }

  for (const line of source.split('\n')) {
    let markers = quoteMarkers(line, fence === null ? Infinity : fenceDepth);
    if (fence !== null && markers.depth < fenceDepth) {
      endBlock();
      fence = null;
      markers = quoteMarkers(line, Infinity);
    }
    const content = line.slice(markers.length);
    const margin = ' '.repeat(markers.length);
    const wasOpen: boolean = fence !== null;
    fence = nextFence(content.endsWith('\r') ? content.slice(0, -1) : content, fence);
    if (!wasOpen) {
      fenceDepth = markers.depth;
    }
    lines.push(margin + content);
    margins.push(margin);
    block.push(content);
  }
  endBlock();
  return {
    text: lines.join('\n'),
    masked: maskedLines.map((line, index) => margins[index] + line).join('\n'),
  };
}
