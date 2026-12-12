import { describe, expect, it } from 'vitest';
import { maskCode } from './mask-code.js';
import { phraseMatches } from './phrase-matches.js';

describe('phraseMatches', () => {
  it('matches a phrase case-insensitively and returns its offset and as-written text', () => {
    expect(phraseMatches('Please IN ORDER TO go', ['in order to'])).toEqual([
      { offset: 7, text: 'IN ORDER TO' },
    ]);
  });

  it('does not match inside a longer word', () => {
    expect(phraseMatches('in orderly', ['in order to'])).toEqual([]);
    expect(phraseMatches('xin order to', ['in order to'])).toEqual([]);
    expect(phraseMatches('in_order to', ['in order to'])).toEqual([]);
  });

  it('does not match across punctuation the phrase does not contain', () => {
    expect(phraseMatches('in order. To', ['in order to'])).toEqual([]);
  });

  it('matches punctuation inside the phrase when present and followed by whitespace', () => {
    expect(phraseMatches('write clean, maintainable code', ['write clean, maintainable code'])).toEqual([
      { offset: 0, text: 'write clean, maintainable code' },
    ]);
  });

  it('does not match when phrase punctuation is missing, of the wrong kind, or not followed by whitespace', () => {
    const phrase = ['write clean, maintainable code'];
    expect(phraseMatches('write clean maintainable code', phrase)).toEqual([]);
    expect(phraseMatches('write clean. maintainable code', phrase)).toEqual([]);
    expect(phraseMatches('write clean,maintainable code', phrase)).toEqual([]);
  });

  it('matches across a run of spaces, a tab, and one line break', () => {
    expect(phraseMatches('in   order to', ['in order to'])).toEqual([{ offset: 0, text: 'in   order to' }]);
    expect(phraseMatches('in order\tto', ['in order to'])).toEqual([{ offset: 0, text: 'in order\tto' }]);
    expect(phraseMatches('in order\nto', ['in order to'])).toEqual([{ offset: 0, text: 'in order to' }]);
  });

  it('does not match across a blank line', () => {
    expect(phraseMatches('in order\n\nto', ['in order to'])).toEqual([]);
    expect(phraseMatches('in order\n  \nto', ['in order to'])).toEqual([]);
    expect(phraseMatches('in order\n \t\nto', ['in order to'])).toEqual([]);
    expect(phraseMatches('in order\r\n\r\nto', ['in order to'])).toEqual([]);
  });

  it('shows a line break as one space in the returned text, including a CRLF, preserving other spacing', () => {
    expect(phraseMatches('in  order\r\nto', ['in order to'])).toEqual([{ offset: 0, text: 'in  order to' }]);
    expect(phraseMatches('in order\rto', ['in order to'])).toEqual([{ offset: 0, text: 'in order to' }]);
  });

  it('matches apostrophes in either direction', () => {
    expect(phraseMatches('It’s worth noting that', ["it's worth noting"])).toEqual([
      { offset: 0, text: 'It’s worth noting' },
    ]);
    expect(phraseMatches("Here's the thing", ['here’s the thing'])).toEqual([
      { offset: 0, text: "Here's the thing" },
    ]);
  });

  it('reports only the longest match at the earliest position and resumes scanning after it', () => {
    const phrases = ['please note that', 'note that'];
    expect(phraseMatches('Please note that', phrases)).toEqual([{ offset: 0, text: 'Please note that' }]);
    expect(phraseMatches('Please note that, then please note that.', phrases)).toEqual([
      { offset: 0, text: 'Please note that' },
      { offset: 23, text: 'please note that' },
    ]);
  });

  it('returns no matches for empty text, an empty phrase list, and empty or word-less entries', () => {
    expect(phraseMatches('', ['in order to'])).toEqual([]);
    expect(phraseMatches('in order to', [])).toEqual([]);
    expect(phraseMatches('in order to', [''])).toEqual([]);
    expect(phraseMatches('in order to', ['---', '   ', '...'])).toEqual([]);
  });

  it('yields a single match for duplicate entries', () => {
    expect(phraseMatches('In order to go', ['in order to', 'IN ORDER TO', 'in order to'])).toEqual([
      { offset: 0, text: 'In order to' },
    ]);
    expect(phraseMatches('It’s worth noting', ["it's worth noting", 'it’s worth noting'])).toEqual([
      { offset: 0, text: 'It’s worth noting' },
    ]);
  });

  it('matches only the prose occurrence when the caller masks code first', () => {
    const masked = maskCode('Before `in order to` after in order to');
    expect(phraseMatches(masked, ['in order to'])).toEqual([{ offset: 27, text: 'in order to' }]);
  });
});
