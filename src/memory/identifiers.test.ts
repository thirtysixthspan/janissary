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

  it('reads an identifier run as ASCII letters, digits, and underscores', () => {
    expect(splitIdentifiers('src/mcp/handler.ts')).toBe('src mcp handler ts');
    expect(splitIdentifiers('2fa')).toBe('2fa');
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
});
