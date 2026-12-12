import {
  dropTrailingCarriageReturn,
  endsWithColon,
  firstNonBlankIndex,
  isBlankLine,
  isHeadingLine,
  isTableRow,
  keyWords,
} from '../../markdown/line-normalization.js';
import { maskCode } from '../../markdown/mask-code.js';
import type { Rule } from '../../rule.js';

function isComparedLine(rawLine: string, maskedLine: string): boolean {
  if (isBlankLine(maskedLine)) {
    return false;
  }
  return !isHeadingLine(rawLine) && !isTableRow(rawLine) && !endsWithColon(rawLine);
}

export const duplicateInstruction: Rule = {
  id: 'duplicate-instruction',
  explanation: 'An instruction should appear only once in a file.',
  check: (file, report) => {
    const rawLines = file.text.split('\n');
    const maskedLines = maskCode(file.text).split('\n');
    const firstLineByKey = new Map<string, number>();
    for (let index = 0; index < rawLines.length; index += 1) {
      const rawLine = dropTrailingCarriageReturn(rawLines[index] ?? '');
      const maskedLine = dropTrailingCarriageReturn(maskedLines[index] ?? '');
      if (!isComparedLine(rawLine, maskedLine)) {
        continue;
      }
      const words = keyWords(rawLine);
      if (words.length < 5) {
        continue;
      }
      const key = words.join(' ');
      const firstLine = firstLineByKey.get(key);
      if (firstLine === undefined) {
        firstLineByKey.set(key, index + 1);
      } else {
        report(index + 1, firstNonBlankIndex(rawLine) + 1, `Duplicate of line ${firstLine}`);
      }
    }
  },
};
