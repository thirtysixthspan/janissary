import { describe, expect, it } from 'vitest';
import { splitIdentifiers } from './identifiers.js';

describe('splitIdentifiers', () => {
  it('yields the whole camelCase identifier followed by its parts', () => {
    expect(splitIdentifiers('validateQuestionArgs')).toBe('validatequestionargs validate question args');
  });

  it('keeps underscores in the whole form and splits on them', () => {
    expect(splitIdentifiers('snake_case_name')).toBe('snake_case_name snake case name');
  });

  it('yields only the whole form for a word with no boundary', () => {
    expect(splitIdentifiers('handler')).toBe('handler');
  });

  it('splits an acronym from the word that follows it', () => {
    expect(splitIdentifiers('HTTPServer')).toBe('httpserver http server');
  });

  it('keeps a digit with the part before it', () => {
    expect(splitIdentifiers('parseV2Frame')).toBe('parsev2frame parse v2 frame');
  });

  it('splits on punctuation and keeps a digit-led token whole', () => {
    expect(splitIdentifiers('src/mcp/handler.ts')).toBe('src mcp handler ts');
    expect(splitIdentifiers('2fa')).toBe('2fa');
  });

  it('reads accented and non-Latin letters as part of a run', () => {
    expect(splitIdentifiers('café')).toBe('café');
    expect(splitIdentifiers('naïve')).toBe('naïve');
    expect(splitIdentifiers('Привет')).toBe('привет');
    expect(splitIdentifiers('漢字')).toBe('漢字');
  });

  it('keeps a combining mark inside its run', () => {
    expect(splitIdentifiers('cafe\u{301}')).toBe('cafe\u{301}');
  });

  it('splits a capital accented letter that follows a lowercase letter', () => {
    expect(splitIdentifiers('ÉcoleNormale')).toBe('écolenormale école normale');
  });

  it('splits a capital that follows a caseless letter so its Latin part stays searchable', () => {
    expect(splitIdentifiers('漢字Handler')).toBe('漢字handler 漢字 handler');
  });

  it('splits a capital that follows a titlecase letter', () => {
    expect(splitIdentifiers('ǅHandler')).toBe('ǆhandler ǆ handler');
  });

  it('keeps a leading digit run whole and splits it at a camelCase boundary', () => {
    expect(splitIdentifiers('404Handler')).toBe('404handler 404 handler');
  });

  it('keeps each word once, at its first appearance', () => {
    expect(splitIdentifiers('handler Handler')).toBe('handler');
  });

  it('yields the empty string for empty, blank, or identifier-free input', () => {
    expect(splitIdentifiers('')).toBe('');
    expect(splitIdentifiers('   \t\n')).toBe('');
    expect(splitIdentifiers('123 -- ()')).toBe('');
  });

  it('yields the empty string for a run of 100000 decimal digits', () => {
    expect(splitIdentifiers('1'.repeat(100_000))).toBe('');
  });

  it('drops a digit-only run that sits beside a word', () => {
    expect(splitIdentifiers('123 handler')).toBe('handler');
  });

  it('keeps a combining mark or a non-decimal number inside a run that opens with it', () => {
    expect(splitIdentifiers('\u{301}abc')).toBe('\u{301}abc');
    expect(splitIdentifiers('²fa')).toBe('²fa');
  });
});
