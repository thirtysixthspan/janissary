import type { ConstructionKind } from './constructions.js';
import type { CompoundWord } from './compound-words.js';
import { spanGapsOk, wordAt } from './compound-words.js';
import {
  blanketDeterminers,
  blanketNouns,
  blanketVerbs,
  callerSubjects,
  doNotFollowWords,
  objectNouns,
  overrideVerbs,
  passiveVerbs,
  subjectVerbs,
} from './vocabulary.js';

export interface Candidate {
  kind: ConstructionKind;
  start: number;
  end: number;
  objectStart?: number;
  objectEnd?: number;
}

interface ObjectPhraseEnd {
  endIndex: number;
}

const KIND_RANK: Record<ConstructionKind, number> = {
  possessive: 0,
  'passive-possessive': 1,
  blanket: 2,
  subject: 3,
};

function isDigitCompound(word: CompoundWord | undefined): boolean {
  return word !== undefined && /^[0-9]+$/.test(word.text);
}

function objectPhraseEnds(words: readonly CompoundWord[], itsIndex: number): ObjectPhraseEnd[] {
  const ends: ObjectPhraseEnd[] = [];
  const nounStarts = [itsIndex + 1];
  if (wordAt(words, itsIndex + 1) === 'own') {
    nounStarts.push(itsIndex + 2);
  }
  for (const nounStart of nounStarts) {
    const nounCandidates = [nounStart, nounStart + 1];
    for (const nounIndex of nounCandidates) {
      const noun = words[nounIndex];
      if (noun === undefined || !objectNouns.has(noun.text)) {
        continue;
      }
      ends.push({ endIndex: nounIndex });
      if (noun.text === 'step' && isDigitCompound(words[nounIndex + 1])) {
        ends.push({ endIndex: nounIndex + 1 });
      }
    }
  }
  return ends;
}

function isDoNotFollow(words: readonly CompoundWord[], start: number): boolean {
  return doNotFollowWords.every((word, offset) => wordAt(words, start + offset) === word);
}

function verbEndsAt(words: readonly CompoundWord[], start: number, verbs: ReadonlySet<string>): number[] {
  const ends: number[] = [];
  const first = wordAt(words, start);
  if (first !== undefined && verbs.has(first)) {
    ends.push(start);
  }
  if (isDoNotFollow(words, start)) {
    ends.push(start + 2);
  }
  return ends;
}

function possessiveCandidates(words: readonly CompoundWord[], start: number): Candidate[] {
  const candidates: Candidate[] = [];
  for (const verbEnd of verbEndsAt(words, start, overrideVerbs)) {
    const itsCandidates = [verbEnd + 1, verbEnd + 2];
    for (const itsIndex of itsCandidates) {
      if (wordAt(words, itsIndex) !== 'its') {
        continue;
      }
      for (const objectEnd of objectPhraseEnds(words, itsIndex)) {
        candidates.push({
          kind: 'possessive',
          start,
          end: objectEnd.endIndex,
          objectStart: itsIndex,
          objectEnd: objectEnd.endIndex,
        });
      }
    }
  }
  return candidates;
}

function passiveCandidates(words: readonly CompoundWord[], start: number): Candidate[] {
  if (wordAt(words, start) !== 'its') {
    return [];
  }
  const candidates: Candidate[] = [];
  for (const objectEnd of objectPhraseEnds(words, start)) {
    const auxIndex = objectEnd.endIndex + 1;
    const aux = wordAt(words, auxIndex);
    if (aux !== 'is' && aux !== 'are') {
      continue;
    }
    const passiveIndex = auxIndex + 1;
    const passive = wordAt(words, passiveIndex);
    if (passive === undefined || !passiveVerbs.has(passive)) {
      continue;
    }
    candidates.push({
      kind: 'passive-possessive',
      start,
      end: passiveIndex,
      objectStart: start,
      objectEnd: objectEnd.endIndex,
    });
  }
  return candidates;
}

function blanketCandidates(words: readonly CompoundWord[], start: number): Candidate[] {
  const candidates: Candidate[] = [];
  for (const verbEnd of verbEndsAt(words, start, blanketVerbs)) {
    const nounCandidates = [verbEnd + 1];
    const determiner = wordAt(words, verbEnd + 1);
    if (determiner !== undefined && blanketDeterminers.has(determiner)) {
      nounCandidates.push(verbEnd + 2);
    }
    for (const nounIndex of nounCandidates) {
      const noun = wordAt(words, nounIndex);
      if (noun !== undefined && blanketNouns.has(noun)) {
        candidates.push({ kind: 'blanket', start, end: nounIndex });
      }
    }
  }
  return candidates;
}

function subjectCandidates(words: readonly CompoundWord[], start: number): Candidate[] {
  const subject = wordAt(words, start);
  const verb = wordAt(words, start + 1);
  if (subject !== undefined && callerSubjects.has(subject) && verb !== undefined && subjectVerbs.has(verb)) {
    return [{ kind: 'subject', start, end: start + 1 }];
  }
  return [];
}

export function candidatesAt(words: readonly CompoundWord[], start: number, codeText: string): Candidate[] {
  const candidates = [
    ...possessiveCandidates(words, start),
    ...passiveCandidates(words, start),
    ...blanketCandidates(words, start),
    ...subjectCandidates(words, start),
  ];
  return candidates.filter((candidate) => spanGapsOk(words, candidate.start, candidate.end, codeText));
}

export function bestCandidate(candidates: readonly Candidate[], words: readonly CompoundWord[]): Candidate | undefined {
  let best: Candidate | undefined;
  for (const candidate of candidates) {
    if (best === undefined) {
      best = candidate;
      continue;
    }
    const candidateEnd = words[candidate.end]?.end ?? 0;
    const bestEnd = words[best.end]?.end ?? 0;
    if (candidateEnd > bestEnd || (candidateEnd === bestEnd && KIND_RANK[candidate.kind] < KIND_RANK[best.kind])) {
      best = candidate;
    }
  }
  return best;
}
