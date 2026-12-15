import { describe, expect, it } from 'vitest';
import { segmentBlocks } from './segment-blocks.js';

function tokens(count: number, prefix = 'token', start = 1): string[] {
  return Array.from({ length: count }, (_, index) => `${prefix}${start + index}`);
}

function phrase(count: number, prefix = 'token', start = 1): string {
  return tokens(count, prefix, start).join(' ');
}

function blocks30(text: string) {
  return segmentBlocks(text, 30);
}

describe('segmentBlocks', () => {
  it('segments a multi-line paragraph as one block anchored at its first line and first non-blank column', () => {
    const blocks = blocks30(`  ${phrase(15)}\n${phrase(15, 'token', 16)}\n`);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]?.firstLine).toBe(1);
    expect(blocks[0]?.firstNonBlankColumn).toBe(3);
    expect(blocks[0]?.words).toEqual(tokens(30));
    expect(blocks[0]?.text).toBe(phrase(30));
  });

  it('segments a flush list item with indented and flush-wrapped continuations as one block, then starts the next item', () => {
    for (const marker of ['- ', '* ', '+ ', '1. ', '12) ', '- [ ] ', '- [x] ', '- [X] ', '1. [X] ']) {
      const text = [
        `${marker}${phrase(15)}`,
        `  ${phrase(8, 'token', 16)}`,
        phrase(7, 'token', 24),
        `${marker}${phrase(30, 'other')}`,
      ].join('\n');
      const blocks = blocks30(text);
      expect(blocks.map((block) => block.firstLine)).toEqual([1, 4]);
      expect(blocks[0]?.words).toEqual(tokens(30));
      expect(blocks[1]?.words).toEqual(tokens(30, 'other'));
      expect(blocks[0]?.text).toBe(phrase(30));
      expect(blocks[1]?.text).toBe(phrase(30, 'other'));
    }
  });

  it('continues a block through indented marker-looking lines and keeps an indented ordered digit', () => {
    const text = [
      phrase(10),
      `  - ${phrase(7, 'token', 11)}`,
      `  7. ${phrase(7, 'token', 18)}`,
      `\t+ ${phrase(6, 'token', 25)}`,
    ].join('\n');
    const blocks = blocks30(text);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]?.firstLine).toBe(1);
    expect(blocks[0]?.words).toContain('7');
    expect(blocks[0]?.words).toEqual([
      ...tokens(10),
      ...tokens(7, 'token', 11),
      '7',
      ...tokens(7, 'token', 18),
      ...tokens(6, 'token', 25),
    ]);
  });

  it('closes blocks at every list item and counts its marker from the line start when the mode is on', () => {
    const text = [
      phrase(10),
      `  - ${phrase(7, 'token', 11)}`,
      `  7. ${phrase(7, 'token', 18)}`,
      `    ${phrase(6, 'token', 25)}`,
      `  - [x] ${phrase(7, 'token', 31)}`,
      `  > - ${phrase(7, 'token', 38)}`,
    ].join('\n');
    const blocks = segmentBlocks(text, 1, { closeAtIndentedListItems: true });
    expect(blocks.map((block) => block.firstLine)).toEqual([1, 2, 3, 5, 6]);
    expect(blocks[0]?.words).toEqual(tokens(10));
    expect(blocks[1]?.words).toEqual(tokens(7, 'token', 11));
    expect(blocks[2]?.firstNonBlankColumn).toBe(3);
    expect(blocks[2]?.words).toEqual([...tokens(7, 'token', 18), ...tokens(6, 'token', 25)]);
    expect(blocks[2]?.words).not.toContain('7');
    expect(blocks[3]?.words).toEqual(tokens(7, 'token', 31));
    expect(blocks[3]?.words).not.toContain('x');
    expect(blocks[3]?.text).not.toContain('[x]');
    expect(blocks[4]?.words).toEqual(tokens(7, 'token', 38));

    const defaultBlocks = segmentBlocks(text, 1);
    expect(defaultBlocks).toHaveLength(1);
    expect(defaultBlocks[0]?.words).toContain('7');
    expect(segmentBlocks(text, 1, {})).toEqual(defaultBlocks);
  });

  it('does not start a block at a tab after a marker, a marker without a following space, or a ten-digit marker', () => {
    for (const continuation of [
      `-\t${phrase(20, 'token', 11)}`,
      `1.\t${phrase(20, 'token', 11)}`,
      `-${phrase(1, 'token', 11)} ${phrase(19, 'token', 12)}`,
      `1234567890. ${phrase(20, 'token', 11)}`,
    ]) {
      const blocks = blocks30(`${phrase(10)}\n${continuation}\n`);
      expect(blocks).toHaveLength(1);
      expect(blocks[0]?.words.length).toBeGreaterThanOrEqual(30);
    }
    const tenDigit = blocks30(`${phrase(10)}\n1234567890. ${phrase(20, 'token', 11)}\n`);
    expect(tenDigit[0]?.words).toContain('1234567890');
  });

  it('segments blockquoted prose like ordinary prose and never starts a list block for it', () => {
    const prose = blocks30(`> ${phrase(15)}\n> ${phrase(15, 'token', 16)}\n`);
    expect(prose).toHaveLength(1);
    expect(prose[0]?.firstLine).toBe(1);
    expect(prose[0]?.firstNonBlankColumn).toBe(1);
    expect(prose[0]?.words).toEqual(tokens(30));
    expect(prose[0]?.text).toBe(phrase(30));

    const opening = blocks30(`> ${phrase(30)}\n`);
    expect(opening).toHaveLength(1);
    expect(opening[0]?.firstLine).toBe(1);
  });

  it('starts a new block at a blockquoted list item', () => {
    for (const marker of ['> - ', '>- ', '> 1. ', '>> - ', '> > 12) ', '>\t- ', '> - [x] ']) {
      const text = [`> ${phrase(30)}`, `${marker}${phrase(30, 'other')}`].join('\n');
      const blocks = blocks30(text);
      expect(blocks.map((block) => block.firstLine)).toEqual([1, 2]);
      expect(blocks[1]?.words).toEqual(tokens(30, 'other'));
      expect(blocks[1]?.text).toBe(phrase(30, 'other'));
    }
  });

  it('ends a block at a heading line, flush or indented by up to three spaces, and never joins it', () => {
    for (const heading of ['# Heading words here', '   ## Heading words here']) {
      const text = [phrase(30), heading, phrase(30, 'other')].join('\n');
      const blocks = blocks30(text);
      expect(blocks.map((block) => block.firstLine)).toEqual([1, 3]);
      expect(blocks[0]?.words).toEqual(tokens(30));
      expect(blocks[1]?.words).toEqual(tokens(30, 'other'));
    }
    const onlyHeadingFirst = blocks30(`# ${phrase(30)}\n${phrase(30, 'other')}\n`);
    expect(onlyHeadingFirst.map((block) => block.firstLine)).toEqual([2]);
  });

  it('treats a heading-looking line indented four spaces as ordinary prose', () => {
    const blocks = blocks30(`${phrase(15)}\n    # ${phrase(15, 'token', 16)}\n`);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]?.words).toEqual(tokens(30));
  });

  it('ends a block at a table row, including an indented one, and never joins it', () => {
    for (const row of ['| token31 | token32 |', '  | token31 | token32 |', '\t| token31 |']) {
      const text = [phrase(30), row, phrase(30, 'other')].join('\n');
      const blocks = blocks30(text);
      expect(blocks.map((block) => block.firstLine)).toEqual([1, 3]);
      expect(blocks[0]?.words).toEqual(tokens(30));
    }
  });

  it('ends a block at fenced-code lines and never joins them', () => {
    const text = [
      phrase(30),
      '```',
      phrase(30, 'fenced'),
      '```',
      phrase(30, 'other'),
    ].join('\n');
    const blocks = blocks30(text);
    expect(blocks.map((block) => block.firstLine)).toEqual([1, 5]);
    expect(blocks[0]?.words).toEqual(tokens(30));
    expect(blocks[1]?.words).toEqual(tokens(30, 'other'));
  });

  it('ends a block at a line consisting only of a code span and never joins it', () => {
    const text = [phrase(30), `\`${phrase(10, 'code')}\``, phrase(30, 'other')].join('\n');
    const blocks = blocks30(text);
    expect(blocks.map((block) => block.firstLine)).toEqual([1, 3]);
    expect(blocks[0]?.words).toEqual(tokens(30));
    expect(blocks[1]?.words).toEqual(tokens(30, 'other'));
  });

  it('produces identical words for blocks differing only in case, emphasis, punctuation, markers, or wrapping', () => {
    const expected = tokens(30);
    const decorated = tokens(30)
      .map((token, index) => (index === 0 ? `**${token.toUpperCase()}**` : index === 1 ? `${token},` : token))
      .join(' ');
    const variants = [
      decorated,
      phrase(30).toUpperCase(),
      `${phrase(10)}\n${phrase(10, 'token', 11)}\n${phrase(10, 'token', 21)}`,
      `- ${phrase(12)}\n${phrase(18, 'token', 13)}`,
      `7. ${phrase(30)}`,
      `- [x] ${phrase(30)}`,
      `> - ${phrase(30)}`,
      `> ${phrase(30)}`,
    ];
    for (const variant of variants) {
      const blocks = blocks30(`${variant}\n`);
      expect(blocks).toHaveLength(1);
      expect(blocks[0]?.words).toEqual(expected);
    }
  });

  it('excludes a flush ordered number and a checkbox from both words and collapsed text', () => {
    const ordered = blocks30(`7.  ${phrase(15)}\n   ${phrase(15, 'token', 16)}\n`);
    expect(ordered[0]?.words).toEqual(tokens(30));
    expect(ordered[0]?.text).toBe(phrase(30));

    const checkbox = blocks30(`- [X] ${phrase(15)}\n${phrase(15, 'token', 16)}\n`);
    expect(checkbox[0]?.words).toEqual(tokens(30));
    expect(checkbox[0]?.text).toBe(phrase(30));
  });

  it('returns no 49-word block and returns a 50-word block by default', () => {
    expect(segmentBlocks(`${phrase(49)}\n`)).toEqual([]);
    const blocks = segmentBlocks(`${phrase(49)}\n# Heading\n${phrase(50, 'other')}\n`);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]?.words).toEqual(tokens(50, 'other'));
    expect(segmentBlocks(` ${phrase(50)}\n`)).toHaveLength(1);
  });

  it('returns a 29-word block when the minimum-words floor is lowered to 29', () => {
    expect(segmentBlocks(`${phrase(29)}\n`)).toEqual([]);
    const blocks = segmentBlocks(`${phrase(29)}\n`, 29);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]?.words).toEqual(tokens(29));
  });

  it('returns no blocks for empty text or text of only headings or fences', () => {
    expect(blocks30('')).toEqual([]);
    expect(blocks30('\n\n')).toEqual([]);
    expect(blocks30(`# ${phrase(30)}\n## ${phrase(30, 'other')}\n`)).toEqual([]);
    expect(blocks30('```\ncode words here\n```\n')).toEqual([]);
    expect(blocks30('~~~\ncode\n~~~\n')).toEqual([]);
  });

  it('does not change words, text, or anchors for a trailing carriage return', () => {
    const text = `  ${phrase(15)}\n${phrase(15, 'token', 16)}\n`;
    const crlf = text.replaceAll('\n', '\r\n');
    expect(blocks30(crlf)).toEqual(blocks30(text));
  });

  it('treats a blockquoted heading-looking line as ordinary prose that continues or opens a block', () => {
    const continuing = blocks30(`${phrase(15)}\n> # ${phrase(15, 'token', 16)}\n`);
    expect(continuing).toHaveLength(1);
    expect(continuing[0]?.words).toEqual(tokens(30));

    const opening = blocks30(`> # ${phrase(30)}\n`);
    expect(opening).toHaveLength(1);
    expect(opening[0]?.firstLine).toBe(1);
    expect(opening[0]?.words).toEqual(tokens(30));
  });

  it('treats a blockquoted table-looking line as ordinary prose', () => {
    const blocks = blocks30(`${phrase(15)}\n> | ${phrase(15, 'token', 16)}\n`);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]?.words).toEqual(tokens(30));
  });
});
