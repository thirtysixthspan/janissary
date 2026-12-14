import { describe, expect, it } from 'vitest';
import { maskCode, maskFences } from '../../markdown/mask-code.js';
import { offsetBlocks } from './blocks.js';

describe('offsetBlocks', () => {
  it('closes blocks at a blank line, a heading, and a table row and returns short blocks', () => {
    const text = [
      'alpha beta',
      'gamma delta',
      '',
      'epsilon zeta',
      '# Heading words',
      'eta theta',
      '   ## Indented heading',
      'iota kappa',
      '| token | token |',
      'lambda mu',
      '  | indented | row |',
      'nu xi',
    ].join('\n');
    const blocks = offsetBlocks(text);
    expect(blocks.map((block) => block.fenceText)).toEqual([
      'alpha beta\ngamma delta',
      'epsilon zeta',
      'eta theta',
      'iota kappa',
      'lambda mu',
      'nu xi',
    ]);
    expect(blocks[0]?.startOffset).toBe(0);
    expect(text.slice(blocks[0]?.startOffset, blocks[0]?.endOffset)).toBe('alpha beta\ngamma delta');
    expect(text.slice(blocks[1]?.startOffset, blocks[1]?.endOffset)).toBe('epsilon zeta');
  });

  it('starts a new block at every bullet and ordered list-item line', () => {
    const text = ['- first item words', 'continued words', '- second item', '1. ordered item', 'more words'].join(
      '\n',
    );
    const blocks = offsetBlocks(text);
    expect(blocks.map((block) => block.fenceText)).toEqual([
      '- first item words\ncontinued words',
      '- second item',
      '1. ordered item\nmore words',
    ]);
    expect(blocks[1]?.startOffset).toBe(text.indexOf('- second'));
    expect(blocks[2]?.startOffset).toBe(text.indexOf('1. ordered'));
  });

  it('closes a block at fenced-code lines and at a line consisting only of a code span', () => {
    const fenced = ['before words', '```', 'fenced words here', '```', 'after words'].join('\n');
    expect(offsetBlocks(fenced).map((block) => block.fenceText)).toEqual(['before words', 'after words']);

    const spanOnly = ['before words', '`code words only`', 'after words'].join('\n');
    expect(offsetBlocks(spanOnly).map((block) => block.fenceText)).toEqual(['before words', 'after words']);
  });

  it('slices the whole-file fence and code masks at the same offsets, keeping an inline span visible only in fenceText', () => {
    const text = 'alpha `beta gamma` delta\n\nsecond block words';
    const blocks = offsetBlocks(text);
    expect(blocks).toHaveLength(2);
    for (const block of blocks) {
      expect(block.fenceText).toBe(maskFences(text).slice(block.startOffset, block.endOffset));
      expect(block.codeText).toBe(maskCode(text).slice(block.startOffset, block.endOffset));
      expect(block.fenceText.length).toBe(block.endOffset - block.startOffset);
      expect(block.codeText.length).toBe(block.fenceText.length);
    }
    expect(blocks[0]?.fenceText).toContain('beta gamma');
    expect(blocks[0]?.codeText).not.toContain('beta');
    expect(blocks[0]?.codeText).not.toContain('gamma');
    expect(text.slice(blocks[0]?.startOffset).startsWith('alpha')).toBe(true);
    expect(text.slice(blocks[1]?.startOffset).startsWith('second')).toBe(true);
  });

  it('returns no blocks for empty text or heading-only text', () => {
    expect(offsetBlocks('')).toEqual([]);
    expect(offsetBlocks('\n\n')).toEqual([]);
    expect(offsetBlocks('# Only a heading\n## Another heading\n')).toEqual([]);
  });

  it('closes and starts blocks at the same lines for CRLF text as for LF text, with offsets locating first words', () => {
    const lf = ['alpha beta', 'gamma delta', '', '- list item words', '# Heading', 'epsilon zeta'].join('\n');
    const crlf = lf.replaceAll('\n', '\r\n');
    const lfBlocks = offsetBlocks(lf);
    const crlfBlocks = offsetBlocks(crlf);
    expect(crlfBlocks).toHaveLength(lfBlocks.length);
    expect(crlfBlocks.map((block) => block.fenceText.replaceAll('\r\n', '\n'))).toEqual(
      lfBlocks.map((block) => block.fenceText),
    );
    expect(crlf.slice(crlfBlocks[0]?.startOffset).startsWith('alpha')).toBe(true);
    expect(crlf.slice(crlfBlocks[1]?.startOffset).startsWith('- list')).toBe(true);
    expect(crlf.slice(crlfBlocks[2]?.startOffset).startsWith('epsilon')).toBe(true);
    expect(crlfBlocks[0]?.fenceText).toBe('alpha beta\r\ngamma delta');
    expect(crlfBlocks[0]?.endOffset).toBe('alpha beta\r\ngamma delta'.length);
  });
});
