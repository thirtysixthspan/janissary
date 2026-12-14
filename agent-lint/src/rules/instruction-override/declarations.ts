import { maskCode } from '../../markdown/mask-code.js';
import { wordSegments } from '../../markdown/phrase-matches.js';
import type { ConstructionMatch } from './constructions.js';

export interface LoadedTarget {
  text: string;
  sentences: readonly string[];
}

const INPUT_PHRASES = [
  'called by another',
  'delegates this',
  'handed over',
  'named by',
  'pointed at',
  'given a',
  'scope:',
] as const;

const VARIATION_PHRASES = ['leave out', 'does not run', 'do not run'] as const;

const INPUT_WORDS = new Set(['delegated', 'supplied', 'accepts', 'invocation', 'parameter']);

const VARIATION_WORDS = new Set([
  'skip',
  'skips',
  'skipping',
  'replace',
  'replaces',
  'replacing',
  'only',
  'instead',
  'omit',
]);

const DROPPED_TOKENS = new Set([
  'its',
  'own',
  'this',
  'that',
  'the',
  'a',
  'step',
  'steps',
  'section',
  'sections',
]);

const sentenceSegmenter = new Intl.Segmenter('en', { granularity: 'sentence' });

export function declarationSentences(text: string): string[] {
  const sentences: string[] = [];
  for (const part of sentenceSegmenter.segment(maskCode(text))) {
    const sentence = part.segment.trim();
    if (sentence.length > 0) {
      sentences.push(sentence);
    }
  }
  return sentences;
}

function sentenceTokens(sentence: string): Set<string> {
  return new Set(wordSegments(sentence).map((segment) => segment.normalized));
}

function isDeclarationSentence(sentence: string, tokens: ReadonlySet<string>): boolean {
  const lowered = sentence.toLowerCase();
  const hasInputPhrase = INPUT_PHRASES.some((phrase) => lowered.includes(phrase));
  const hasVariationPhrase = VARIATION_PHRASES.some((phrase) => lowered.includes(phrase));
  const hasInputWord = [...INPUT_WORDS].some((word) => tokens.has(word));
  const hasVariationWord = [...VARIATION_WORDS].some((word) => tokens.has(word));
  return (hasInputPhrase || hasInputWord) && (hasVariationPhrase || hasVariationWord);
}

function deriveTokens(tokens: readonly string[]): string[] {
  const derived: string[] = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index] ?? '';
    const previous = tokens[index - 1] ?? '';
    if (DROPPED_TOKENS.has(token)) {
      continue;
    }
    if (/^[0-9]+$/.test(token) && previous !== 'step') {
      continue;
    }
    derived.push(token);
  }
  return derived;
}

function objectTokens(match: ConstructionMatch): string[] {
  if (match.objectPhrase === undefined) {
    return [];
  }
  const tokens = wordSegments(match.objectPhrase).map((segment) => segment.normalized);
  const itsIndex = tokens.indexOf('its');
  const scoped = itsIndex === -1 ? tokens : tokens.slice(itsIndex);
  return deriveTokens(scoped);
}

function followingTokens(match: ConstructionMatch, fenceMaskedSlice: string): string[] {
  const tokens = wordSegments(fenceMaskedSlice)
    .filter((segment) => segment.index >= match.endOffset)
    .slice(0, 4)
    .map((segment) => segment.normalized);
  return deriveTokens(tokens);
}

export function declaresVariation(
  match: ConstructionMatch,
  fenceMaskedSlice: string,
  loadedTarget: LoadedTarget | undefined,
): boolean {
  if (loadedTarget === undefined) {
    return false;
  }
  const declarations = loadedTarget.sentences.filter((sentence) =>
    isDeclarationSentence(sentence, sentenceTokens(sentence)),
  );
  if (declarations.length === 0) {
    return false;
  }
  let tokens = objectTokens(match);
  if (tokens.length === 0) {
    tokens = followingTokens(match, fenceMaskedSlice);
  }
  if (tokens.length === 0) {
    return true;
  }
  return declarations.some((sentence) => {
    const available = sentenceTokens(sentence);
    return tokens.some((token) => available.has(token));
  });
}
