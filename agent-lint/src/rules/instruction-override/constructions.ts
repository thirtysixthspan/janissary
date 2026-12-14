import type { OffsetBlock } from './blocks.js';
import { bestCandidate, candidatesAt } from './candidates.js';
import type { Candidate } from './candidates.js';
import { compoundWords } from './compound-words.js';
import type { CompoundWord } from './compound-words.js';

export type ConstructionKind = 'possessive' | 'passive-possessive' | 'blanket' | 'subject';

export interface ConstructionMatch {
  offset: number;
  endOffset: number;
  kind: ConstructionKind;
  objectPhrase?: string;
}

function toMatch(candidate: Candidate, block: OffsetBlock, words: readonly CompoundWord[]): ConstructionMatch {
  const first = words[candidate.start];
  const last = words[candidate.end];
  const match: ConstructionMatch = {
    offset: first?.index ?? 0,
    endOffset: last?.end ?? 0,
    kind: candidate.kind,
  };
  if (candidate.objectStart !== undefined && candidate.objectEnd !== undefined) {
    const objectFirst = words[candidate.objectStart];
    const objectLast = words[candidate.objectEnd];
    if (objectFirst !== undefined && objectLast !== undefined) {
      match.objectPhrase = block.fenceText.slice(objectFirst.index, objectLast.end);
    }
  }
  return match;
}

export function constructionMatches(block: OffsetBlock): ConstructionMatch[] {
  const words = compoundWords(block.fenceText);
  const matches: ConstructionMatch[] = [];
  let index = 0;
  while (index < words.length) {
    const best = bestCandidate(candidatesAt(words, index, block.codeText), words);
    if (best === undefined) {
      index += 1;
      continue;
    }
    const first = words[index];
    if (first === undefined || block.codeText[first.index] === ' ') {
      index += 1;
      continue;
    }
    matches.push(toMatch(best, block, words));
    index = best.end + 1;
  }
  return matches;
}
