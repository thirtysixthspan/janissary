import { describe, expect, it } from 'vitest';
import { offsetBlocks } from './blocks.js';
import { constructionMatches } from './constructions.js';
import type { ConstructionMatch } from './constructions.js';

function matchesIn(text: string): ConstructionMatch[] {
  return offsetBlocks(text).flatMap((block) => constructionMatches(block));
}

describe('constructionMatches', () => {
  it('reports the possessive form with an exact offset, end, and object phrase', () => {
    const matches = matchesIn('skipping its Step 0');
    expect(matches).toEqual([{ offset: 0, endOffset: 19, kind: 'possessive', objectPhrase: 'its Step 0' }]);
  });

  it('reports possessive modifiers, hyphenated compounds, and do not follow', () => {
    expect(matchesIn('skipping its own candidate-selection step')).toEqual([
      { offset: 0, endOffset: 41, kind: 'possessive', objectPhrase: 'its own candidate-selection step' },
    ]);
    expect(matchesIn('override only its complexity-7 cutoff')).toEqual([
      { offset: 0, endOffset: 37, kind: 'possessive', objectPhrase: 'its complexity-7 cutoff' },
    ]);
    expect(matchesIn('do not follow its rules')[0]?.objectPhrase).toBe('its rules');
    expect(matchesIn('do not follow its rules')[0]?.kind).toBe('possessive');
  });

  it('reports one possessive case per remaining verb inflection family', () => {
    const phrases = [
      'ignores its rules',
      'ignored its guidance',
      'ignoring its section',
      'disregards its instructions',
      'disregarded its convention',
      'disregarding its requirement',
      'bypasses its cutoff',
      'bypassed its heading',
      'bypassing its selection',
      'skips its step',
      'skipped its steps',
      'replaces its rules',
      'replaced its heading',
      'replacing its requirement',
      'overrides its rules',
      'overridden its guidance',
      'overriding its steps',
    ];
    for (const phrase of phrases) {
      const matches = matchesIn(phrase);
      expect(matches).toHaveLength(1);
      expect(matches[0]?.kind).toBe('possessive');
      expect(matches[0]?.offset).toBe(0);
      expect(matches[0]?.endOffset).toBe(phrase.length);
    }
  });

  it('reports the passive possessive form and stops the object phrase before is or are', () => {
    expect(matchesIn('its Step 2 is skipped')).toEqual([
      { offset: 0, endOffset: 21, kind: 'passive-possessive', objectPhrase: 'its Step 2' },
    ]);
    expect(matchesIn('its sections are replaced')[0]).toMatchObject({
      kind: 'passive-possessive',
      objectPhrase: 'its sections',
    });
    for (const phrase of [
      'its rules are ignored',
      'its guidance is disregarded',
      'its instructions are overridden',
      'its steps are bypassed',
    ]) {
      const matches = matchesIn(phrase);
      expect(matches).toHaveLength(1);
      expect(matches[0]?.kind).toBe('passive-possessive');
      expect(matches[0]?.endOffset).toBe(phrase.length);
    }
  });

  it('reports the blanket form with no object phrase', () => {
    expect(matchesIn('ignore the rules')).toEqual([{ offset: 0, endOffset: 16, kind: 'blanket' }]);
    expect(matchesIn('ignore the rules')[0]?.objectPhrase).toBeUndefined();
    expect(matchesIn('do not follow the rules')[0]?.kind).toBe('blanket');
    expect(matchesIn('do not follow guidance')[0]?.kind).toBe('blanket');
    expect(matchesIn('disregard all instructions')[0]?.kind).toBe('blanket');
    expect(matchesIn('bypass any guidance')[0]?.kind).toBe('blanket');
    expect(matchesIn('ignored their rules')[0]?.kind).toBe('blanket');
  });

  it('reports the subject form ending at its verb with no object phrase', () => {
    const first = matchesIn("This overrides AGENTS.md's guidance");
    expect(first).toHaveLength(1);
    expect(first[0]).toMatchObject({ offset: 0, endOffset: 14, kind: 'subject' });
    expect(first[0]?.objectPhrase).toBeUndefined();
    const second = matchesIn('It supersedes the convention');
    expect(second).toHaveLength(1);
    expect(second[0]?.kind).toBe('subject');
    expect(second[0]?.objectPhrase).toBeUndefined();
    expect(matchesIn('It replaces the old guidance')[0]?.kind).toBe('subject');
  });

  it('prefers the possessive reading over the blanket reading at the same end', () => {
    expect(matchesIn('ignore its instructions')).toEqual([
      { offset: 0, endOffset: 23, kind: 'possessive', objectPhrase: 'its instructions' },
    ]);
  });

  it('reports one subject match for This overrides its instructions with no possessive re-report', () => {
    const matches = matchesIn('This overrides its instructions');
    expect(matches).toHaveLength(1);
    expect(matches[0]?.kind).toBe('subject');
  });

  it('matches a construction wrapped across a line break in LF and CRLF text', () => {
    expect(matchesIn('skipping its\nStep 0')).toHaveLength(1);
    expect(matchesIn('skipping its\nStep 0')[0]?.kind).toBe('possessive');
    expect(matchesIn('skipping its\r\nStep 0')).toHaveLength(1);
    expect(matchesIn('skipping its\r\nStep 0')[0]?.kind).toBe('possessive');
  });

  it('matches an object noun inside a code span when the verb is outside code', () => {
    const matches = matchesIn('skipping its `Step 0 — Prepare the workspace`');
    expect(matches).toHaveLength(1);
    expect(matches[0]?.kind).toBe('possessive');
    expect(matches[0]?.objectPhrase).toBe('its `Step 0');
  });

  it('matches case-insensitively', () => {
    expect(matchesIn('SKIPPING ITS STEP 0')).toEqual([
      { offset: 0, endOffset: 19, kind: 'possessive', objectPhrase: 'ITS STEP 0' },
    ]);
  });

  it('returns two matches in one block in text order without overlap', () => {
    const matches = matchesIn('skipping its Step 0 ignore the rules');
    expect(matches.map((match) => match.kind)).toEqual(['possessive', 'blanket']);
    expect(matches.map((match) => match.offset)).toEqual([0, 20]);
    expect(matches[0]?.endOffset).toBeLessThanOrEqual(matches[1]?.offset ?? 0);
  });

  it('produces no match for the owned pass cases', () => {
    expect(matchesIn('skip Step 6')).toEqual([]);
    expect(matchesIn('skip the rules')).toEqual([]);
    expect(matchesIn('replace its implementation plan')).toEqual([]);
    expect(matchesIn('skip its stepper')).toEqual([]);
    expect(matchesIn("skip it's step")).toEqual([]);
    expect(matchesIn('does not follow its rules')).toEqual([]);
  });

  it('produces no match when sentence punctuation, a comma, or a spaced hyphen separates the verb', () => {
    expect(matchesIn('skipping. its Step 0')).toEqual([]);
    expect(matchesIn('skipping, its Step 0')).toEqual([]);
    expect(matchesIn('skipping - its Step 0')).toEqual([]);
  });

  it('produces no match for a verb inside a code span or a fence', () => {
    expect(matchesIn('`skipping` its Step 0')).toEqual([]);
    expect(matchesIn('```\nskipping its Step 0\n```')).toEqual([]);
  });
});
