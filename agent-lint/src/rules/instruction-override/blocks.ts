import {
  dropTrailingCarriageReturn,
  isBlankLine,
  isHeadingLine,
  isListItemLine,
  isTableRow,
} from '../../markdown/line-normalization.js';
import { maskCode, maskFences } from '../../markdown/mask-code.js';

export interface OffsetBlock {
  startOffset: number;
  endOffset: number;
  fenceText: string;
  codeText: string;
}

export function offsetBlocks(text: string): OffsetBlock[] {
  const fenceMasked = maskFences(text);
  const codeMasked = maskCode(text);
  const rawLines = text.split('\n');
  const maskedLines = codeMasked.split('\n');
  const blocks: OffsetBlock[] = [];
  let openStart: number | null = null;
  let openEnd = 0;
  let lineStart = 0;

  const closeBlock = (): void => {
    if (openStart !== null) {
      blocks.push({
        startOffset: openStart,
        endOffset: openEnd,
        fenceText: fenceMasked.slice(openStart, openEnd),
        codeText: codeMasked.slice(openStart, openEnd),
      });
    }
    openStart = null;
  };

  for (let index = 0; index < rawLines.length; index += 1) {
    const rawPart = rawLines[index] ?? '';
    const hasTerminator = index < rawLines.length - 1;
    const lineEnd =
      hasTerminator && rawPart.endsWith('\r') ? lineStart + rawPart.length - 1 : lineStart + rawPart.length;
    const rawLine = dropTrailingCarriageReturn(rawPart);
    const maskedLine = dropTrailingCarriageReturn(maskedLines[index] ?? '');
    if (isBlankLine(maskedLine) || isHeadingLine(rawLine) || isTableRow(rawLine)) {
      closeBlock();
    } else {
      if (isListItemLine(rawLine)) {
        closeBlock();
      }
      openStart ??= lineStart;
      openEnd = lineEnd;
    }
    lineStart += rawPart.length + 1;
  }
  closeBlock();
  return blocks;
}
