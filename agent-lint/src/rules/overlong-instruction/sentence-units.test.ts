import { describe, expect, it } from 'vitest';
import { prepareSentenceLines, sentenceUnits, sentenceUnitsFromLines } from './sentence-units.js';

function wordsOf(text: string, firstLine = 1): string[][] {
  return sentenceUnits(text, firstLine).map((unit) => unit.words);
}

describe('sentenceUnits', () => {
  describe('masking spans', () => {
    it('does not split at a period inside a code span', () => {
      expect(wordsOf('Before `one. two` after. Next.')).toEqual([
        ['before', 'after'],
        ['next'],
      ]);
    });

    it('does not split at a period inside an inline link destination', () => {
      expect(wordsOf('Read [the docs](https://example.com/a.b) now. Then stop.')).toEqual([
        ['read', 'the', 'docs', 'now'],
        ['then', 'stop'],
      ]);
    });

    it('does not split at a period inside a reference definition destination or title', () => {
      const text = '[label]: https://example.com/page "A title. With a period"\nAfter the definition.';
      expect(wordsOf(text)).toEqual([['label', 'after', 'the', 'definition']]);
    });

    it('does not split at a period inside a bare URL', () => {
      expect(wordsOf('See https://example.com/one.two now. Next.')).toEqual([
        ['see', 'now'],
        ['next'],
      ]);
    });

    it('still breaks at the period after a URL that ends a sentence', () => {
      expect(wordsOf('Visit https://example.com. Then leave.')).toEqual([['visit'], ['then', 'leave']]);
    });

    it('does not mask or split at a long scheme-character token with no following ://', () => {
      const token = 'a'.repeat(100_000);
      expect(wordsOf(`Before ${token} after. Next.`)).toEqual([
        ['before', token, 'after'],
        ['next'],
      ]);
    });

    it('does not mask a URL whose scheme is longer than the bound from its middle', () => {
      const scheme = 'a'.repeat(40);
      expect(wordsOf(`See ${scheme}://example.com/one.two now. Next.`)).toEqual([
        ['see', scheme, 'example', 'com', 'one', 'two', 'now'],
        ['next'],
      ]);
    });

    it('does not split at a period glued into a filename or a version string', () => {
      expect(wordsOf('Open editor-tab.md and upgrade to 3.11.2 now. Next.')).toEqual([
        ['open', 'editor', 'tab', 'md', 'and', 'upgrade', 'to', 'now'],
        ['next'],
      ]);
    });

    it('blanks a destination with nested parentheses whole', () => {
      expect(wordsOf('[x](https://example.com/foo(bar).baz) after. Next.')).toEqual([
        ['after'],
        ['next'],
      ]);
    });

    it('reports the true line and column of a sentence after a masked span', () => {
      const units = sentenceUnits('First line.\n`code. here` Then after.', 1);
      expect(units[1]).toMatchObject({ line: 2, column: 14 });
      expect(units[1]?.words).toEqual(['then', 'after']);
    });
  });

  describe('breaks and non-breaks', () => {
    it('does not split after the abbreviations e.g., i.e., etc., or vs. before a capital', () => {
      for (const abbreviation of ['e.g.', 'i.e.', 'etc.', 'vs.', 'E.g.']) {
        expect(sentenceUnits(`Use ${abbreviation} This form.`, 1)).toHaveLength(1);
      }
    });

    it('does not split at a decimal', () => {
      expect(sentenceUnits('Add 1.5 and 2.5 together.', 1)).toHaveLength(1);
    });

    it('still splits at an ordinal-looking number', () => {
      expect(wordsOf('Intro. 1. Next item.')).toEqual([['intro'], ['1'], ['next', 'item']]);
    });

    it('does not split at punctuation before a lowercase word', () => {
      expect(sentenceUnits('Done. next word.', 1)).toHaveLength(1);
    });

    it('splits at punctuation before a quote or a digit', () => {
      expect(wordsOf('Done. "Next word."')).toEqual([['done'], ['next', 'word']]);
      expect(wordsOf('Count. 2 items.')).toEqual([['count'], ['2', 'items']]);
    });

    it('never splits at a period glued to the next token', () => {
      expect(sentenceUnits('Open editor-tab.md now.', 1)).toHaveLength(1);
    });

    it('returns the final unit without terminal punctuation', () => {
      expect(wordsOf('One sentence. Unfinished tail')).toEqual([
        ['one', 'sentence'],
        ['unfinished', 'tail'],
      ]);
    });
  });

  describe('range', () => {
    it('stops before a blank line, a heading, a table row, a list item, an indented list item, or a code-span-only line', () => {
      for (const closing of ['', '# Heading', '| a | b |', '- item', '  - item', '`code`']) {
        const text = ['First line here.', closing, 'More text after.'].join('\n');
        const units = sentenceUnits(text, 1);
        expect(units.length).toBeGreaterThan(0);
        expect(units.every((unit) => unit.line === 1)).toBe(true);
      }
    });

    it('continues through a line holding only a bare URL', () => {
      const text = ['First sentence.', 'https://example.com/page', 'Second sentence.'].join('\n');
      expect(wordsOf(text)).toEqual([
        ['first', 'sentence'],
        ['second', 'sentence'],
      ]);
    });

    it('continues through a line holding only a version number', () => {
      const text = ['First sentence.', '3.11.2', 'Second sentence.'].join('\n');
      expect(wordsOf(text)).toEqual([
        ['first', 'sentence'],
        ['second', 'sentence'],
      ]);
    });

    it('does not stop at a blockquoted heading or table row but stops at a blockquoted list item', () => {
      const continuing = ['First line here.', '> # Heading', '> | a | b |', 'Continuation words.'].join('\n');
      const units = sentenceUnits(continuing, 1);
      expect(units).toHaveLength(1);
      expect(units[0]?.words).toContain('continuation');
      expect(units[0]?.words).toContain('heading');

      const stopped = ['First line here.', '> - item', 'After.'].join('\n');
      expect(sentenceUnits(stopped, 1).every((unit) => unit.line === 1)).toBe(true);
    });

    it('starts a multi-line block range at its first line', () => {
      const units = sentenceUnits('First line starts\nsecond line continues. Next one.', 1);
      expect(units[0]).toMatchObject({ line: 1, column: 1 });
      expect(units[0]?.words).toEqual(['first', 'line', 'starts', 'second', 'line', 'continues']);
    });

    it('includes continuation lines of a block whose first line is a list item', () => {
      const units = sentenceUnits('- Item first line\n  continuation words. Next.', 1);
      expect(units[0]?.words).toContain('continuation');
    });
  });

  describe('joining', () => {
    it('reports where a sentence spanning wrapped lines starts', () => {
      const units = sentenceUnits('A sentence that wraps\nonto a second line. Next.', 1);
      expect(units[0]).toMatchObject({ line: 1, column: 1 });
      expect(units[0]?.words).toEqual(['a', 'sentence', 'that', 'wraps', 'onto', 'a', 'second', 'line']);
    });

    it('keeps the width of a masked code span at a line start', () => {
      const units = sentenceUnits('Start here.\n`code` Then after.', 1);
      expect(units[1]).toMatchObject({ line: 2, column: 8 });
    });

    it('strips blockquote markers from continuation lines before splitting sentences', () => {
      const units = sentenceUnits('> First sentence.\n> Second sentence.', 1);
      expect(units).toMatchObject([
        { line: 1, column: 3, words: ['first', 'sentence'] },
        { line: 2, column: 3, words: ['second', 'sentence'] },
      ]);

      const nested = sentenceUnits('>> First sentence.\n>> Second sentence.', 1);
      expect(nested).toHaveLength(2);
      expect(nested[1]).toMatchObject({ line: 2, column: 4 });
    });
  });

  describe('positions', () => {
    it('starts a block opening with a list marker and checkbox after them', () => {
      const units = sentenceUnits('- [x] First sentence. Second.', 1);
      expect(units[0]).toMatchObject({ line: 1, column: 7 });
      expect(units[1]).toMatchObject({ line: 1, column: 23 });
    });

    it('reports the first non-blank column for a sentence starting on a continuation line', () => {
      const units = sentenceUnits('Opening line.\n  Indented continuation. Next.', 1);
      expect(units[1]).toMatchObject({ line: 2, column: 3 });
    });

    it('reports its own column for a mid-line sentence on the opening line', () => {
      const units = sentenceUnits('One. Two starts here.', 1);
      expect(units[1]).toMatchObject({ line: 1, column: 6 });
    });

    it('reports its own column for a sentence on an indented continuation line', () => {
      const units = sentenceUnits('Opening.\n    Indented sentence. Next.', 1);
      expect(units[1]).toMatchObject({ line: 2, column: 5 });
    });
  });

  describe('counting', () => {
    it('does not count a masked span inside a sentence', () => {
      const units = sentenceUnits('Count `these words` one. Next.', 1);
      expect(units[0]?.words).toEqual(['count', 'one']);
    });
  });

  describe('prepared lines', () => {
    it('reads two blocks from one prepared line set at their true positions', () => {
      const text = [
        'First block here. `code. hidden` Then a second sentence.',
        '',
        'Second block starts. 3.11.2 stays masked here. Third sentence follows.',
      ].join('\n');
      const prepared = prepareSentenceLines(text);
      const firstBlock = sentenceUnitsFromLines(prepared, 1);
      expect(firstBlock.map((unit) => unit.words)).toEqual([
        ['first', 'block', 'here'],
        ['then', 'a', 'second', 'sentence'],
      ]);
      expect(firstBlock[1]).toMatchObject({ line: 1, column: 34 });
      const secondBlock = sentenceUnitsFromLines(prepared, 3);
      expect(secondBlock.map((unit) => unit.words)).toEqual([
        ['second', 'block', 'starts', 'stays', 'masked', 'here'],
        ['third', 'sentence', 'follows'],
      ]);
      expect(secondBlock[1]).toMatchObject({ line: 3, column: 48 });
    });
  });

  describe('empty', () => {
    it('returns no units for empty text', () => {
      expect(sentenceUnits('', 1)).toEqual([]);
    });

    it('returns no units for a heading-only range', () => {
      expect(sentenceUnits('# Heading only', 1)).toEqual([]);
    });

    it('returns no units for a whitespace-only range', () => {
      expect(sentenceUnits('   \n \t ', 1)).toEqual([]);
    });

    it('returns no units for a first line past the end of the text', () => {
      expect(sentenceUnits('One line.', 5)).toEqual([]);
    });
  });
});
