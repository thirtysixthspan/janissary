import { positionAt } from '../markdown/position.js';
import type { Rule } from '../rule.js';

const INVISIBLE = /[\p{Default_Ignorable_Code_Point}\p{Bidi_Control}]/u;
const EXTENDED_PICTOGRAPHIC = /\p{Extended_Pictographic}/u;
const KEYCAP = 0x20e3;
const BOM = 0xfeff;
const BLACK_FLAG = 0x1f3f4;
const CANCEL_TAG = 0xe007f;
const TAG_OFFSET = 0xe0000;
const RECOGNISED_SUBDIVISION_IDENTIFIERS = new Set(['gbeng', 'gbsct', 'gbwls']);
const ZERO_WIDTH_JOINER = 0x200d;
const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

interface Hit {
  index: number;
  codePoint: number;
}

function formatCodePoint(codePoint: number): string {
  return `U+${codePoint.toString(16).toUpperCase().padStart(4, '0')}`;
}

function isPresentationSelector(codePoint: number): boolean {
  return codePoint === 0xfe0e || codePoint === 0xfe0f;
}

function isKeycapBase(codePoint: number): boolean {
  return codePoint === 0x23 || codePoint === 0x2a || (codePoint >= 0x30 && codePoint <= 0x39);
}

function isTagCharacter(codePoint: number): boolean {
  return codePoint >= TAG_OFFSET && codePoint <= CANCEL_TAG;
}

function isRecognisedSubdivisionIdentifier(
  codePoints: number[],
  start: number,
  end: number,
): boolean {
  const identifier = codePoints
    .slice(start, end)
    .map((codePoint) => String.fromCodePoint(codePoint - TAG_OFFSET))
    .join('');
  return RECOGNISED_SUBDIVISION_IDENTIFIERS.has(identifier);
}

function recognisedSubdivisionFlagExemptions(codePoints: number[]): boolean[] {
  const exemptions = codePoints.map(() => false);
  for (let index = 0; index < codePoints.length; index += 1) {
    if (codePoints[index] !== BLACK_FLAG) {
      continue;
    }
    let end = index + 1;
    while (
      end < codePoints.length &&
      isTagCharacter(codePoints[end] ?? 0) &&
      codePoints[end] !== CANCEL_TAG
    ) {
      end += 1;
    }
    if (
      end > index + 1 &&
      codePoints[end] === CANCEL_TAG &&
      isRecognisedSubdivisionIdentifier(codePoints, index + 1, end)
    ) {
      for (let tag = index + 1; tag <= end; tag += 1) {
        exemptions[tag] = true;
      }
    }
  }
  return exemptions;
}

function isExemptCharacter(
  index: number,
  characters: string[],
  codePoints: number[],
  tagExemptions: boolean[],
): boolean {
  if (tagExemptions[index] === true) {
    return true;
  }
  const codePoint = codePoints[index] ?? 0;
  const previous = codePoints[index - 1];
  if (isPresentationSelector(codePoint)) {
    const previousCharacter = characters[index - 1];
    return (
      (previousCharacter !== undefined && EXTENDED_PICTOGRAPHIC.test(previousCharacter)) ||
      (previous !== undefined &&
        isKeycapBase(previous) &&
        codePoints[index + 1] === KEYCAP)
    );
  }
  if (codePoint === ZERO_WIDTH_JOINER) {
    return (
      characters.slice(0, index).some((character) => EXTENDED_PICTOGRAPHIC.test(character)) &&
      characters
        .slice(index + 1)
        .some((character) => EXTENDED_PICTOGRAPHIC.test(character))
    );
  }
  if (codePoint === KEYCAP) {
    if (previous !== undefined && isKeycapBase(previous)) {
      return true;
    }
    const beforePrevious = codePoints[index - 2];
    return (
      previous !== undefined &&
      isPresentationSelector(previous) &&
      beforePrevious !== undefined &&
      isKeycapBase(beforePrevious)
    );
  }
  return false;
}

function reportableHits(text: string): Hit[] {
  const hits: Hit[] = [];
  for (const part of segmenter.segment(text)) {
    const characters = [...part.segment];
    const codePoints = characters.map((character) => character.codePointAt(0) ?? 0);
    const tagExemptions = recognisedSubdivisionFlagExemptions(codePoints);
    let index = part.index;
    for (let characterIndex = 0; characterIndex < characters.length; characterIndex += 1) {
      const character = characters[characterIndex] ?? '';
      const codePoint = codePoints[characterIndex] ?? 0;
      if (
        INVISIBLE.test(character) &&
        !(codePoint === BOM && index === 0) &&
        !isExemptCharacter(characterIndex, characters, codePoints, tagExemptions)
      ) {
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
