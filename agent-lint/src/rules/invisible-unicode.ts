import { positionAt } from '../markdown/position.js';
import type { Rule } from '../rule.js';

const INVISIBLE = /[\p{Default_Ignorable_Code_Point}\p{Bidi_Control}]/u;
const EXTENDED_PICTOGRAPHIC = /\p{Extended_Pictographic}/u;
const REGIONAL_INDICATOR = /\p{Regional_Indicator}/u;
const KEYCAP = 0x20e3;
const BOM = 0xfeff;
const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

interface Hit {
  index: number;
  codePoint: number;
}

function hasEmoji(cluster: string): boolean {
  for (const character of cluster) {
    const codePoint = character.codePointAt(0) ?? 0;
    if (
      codePoint === KEYCAP ||
      EXTENDED_PICTOGRAPHIC.test(character) ||
      REGIONAL_INDICATOR.test(character)
    ) {
      return true;
    }
  }
  return false;
}

function formatCodePoint(codePoint: number): string {
  return `U+${codePoint.toString(16).toUpperCase().padStart(4, '0')}`;
}

function reportableHits(text: string): Hit[] {
  const hits: Hit[] = [];
  for (const part of segmenter.segment(text)) {
    if (hasEmoji(part.segment)) {
      continue;
    }
    let index = part.index;
    for (const character of part.segment) {
      const codePoint = character.codePointAt(0) ?? 0;
      if (INVISIBLE.test(character) && !(codePoint === BOM && index === 0)) {
        hits.push({ index, codePoint });
      }
      index += character.length;
    }
  }
  return hits;
}

export const invisibleUnicode: Rule = {
  id: 'invisible-unicode',
  explanation: 'Instruction files must not contain invisible or bidirectional control characters.',
  check: (file, report) => {
    const text = file.text;
    let run: Hit[] = [];
    const flush = (): void => {
      if (run.length === 0) {
        return;
      }
      const first = run[0];
      if (first !== undefined) {
        const { line, column } = positionAt(text, first.index);
        const points = run.map((hit) => formatCodePoint(hit.codePoint)).join(' ');
        const noun = run.length === 1 ? 'character' : 'characters';
        report(line, column, `${run.length} invisible ${noun}: ${points}`);
      }
      run = [];
    };
    for (const hit of reportableHits(text)) {
      const previous = run[run.length - 1];
      if (previous !== undefined) {
        const previousLength = previous.codePoint > 0xffff ? 2 : 1;
        if (hit.index !== previous.index + previousLength) {
          flush();
        }
      }
      run.push(hit);
    }
    flush();
  },
};
