import { describe, expect, it } from 'vitest';
import { linkDestinations } from './link-destinations.js';

describe('linkDestinations', () => {
  it('yields an inline link destination at the opening bracket', () => {
    expect(linkDestinations('see [text](target.md) end')).toEqual([
      { line: 1, column: 5, destination: 'target.md' },
    ]);
  });

  it('points an image at the bracket after the exclamation mark', () => {
    expect(linkDestinations('![alt](img.png)')).toEqual([{ line: 1, column: 2, destination: 'img.png' }]);
  });

  it('yields a reference definition once and not its uses', () => {
    const text = '[text][label] and [label]\n\n[label]: dest.md\n[text][label]\n';
    expect(linkDestinations(text)).toEqual([
      { line: 3, column: 1, destination: 'dest.md', label: 'label' },
    ]);
  });

  it('yields a reference definition whether or not anything uses it', () => {
    expect(linkDestinations('[unused]: dest.md\n')).toEqual([
      { line: 1, column: 1, destination: 'dest.md', label: 'unused' },
    ]);
  });

  it('carries the raw label on a reference definition, including //', () => {
    expect(linkDestinations('[//]: # (comment)\n[docs]: #\n')).toEqual([
      { line: 1, column: 1, destination: '#', label: '//' },
      { line: 2, column: 1, destination: '#', label: 'docs' },
    ]);
  });

  it('leaves label unset on inline links and images', () => {
    const entries = linkDestinations('[a](b.md) ![c](d.png)\n');
    expect(entries).toEqual([
      { line: 1, column: 1, destination: 'b.md' },
      { line: 1, column: 12, destination: 'd.png' },
    ]);
    for (const entry of entries) {
      expect(entry).not.toHaveProperty('label');
    }
  });

  it('keeps spaces inside an angle destination and excludes the brackets', () => {
    expect(linkDestinations('[a](<my file.md>)')).toEqual([
      { line: 1, column: 1, destination: 'my file.md' },
    ]);
  });

  it('yields a bare destination with nested balanced parentheses', () => {
    expect(linkDestinations('[a](foo(bar).md)')).toEqual([
      { line: 1, column: 1, destination: 'foo(bar).md' },
    ]);
  });

  it('keeps backslash-escaped parentheses raw in a bare destination', () => {
    expect(linkDestinations('[a](foo\\(bar\\).md)')).toEqual([
      { line: 1, column: 1, destination: 'foo\\(bar\\).md' },
    ]);
  });

  it('excludes titles in double quotes, single quotes and parentheses', () => {
    const text = '[a](b.md "the title")\n[c](d.md \'the title\')\n[e](f.md (the title))';
    expect(linkDestinations(text)).toEqual([
      { line: 1, column: 1, destination: 'b.md' },
      { line: 2, column: 1, destination: 'd.md' },
      { line: 3, column: 1, destination: 'f.md' },
    ]);
  });

  it('allows whitespace and newlines after the opening parenthesis and before the closing one', () => {
    expect(linkDestinations('[a](\n  b.md\n)')).toEqual([{ line: 1, column: 1, destination: 'b.md' }]);
    expect(linkDestinations('[a](  b.md  )')).toEqual([{ line: 1, column: 1, destination: 'b.md' }]);
  });

  it('allows whitespace and newlines between a reference colon and its destination', () => {
    expect(linkDestinations('[a]:\n  b.md\n')).toEqual([
      { line: 1, column: 1, destination: 'b.md', label: 'a' },
    ]);
  });

  it('yields no inline destination when a blank line is crossed', () => {
    expect(linkDestinations('[a](\n\nb.md)')).toEqual([]);
    expect(linkDestinations('[a](b.md\n\n"the title")')).toEqual([]);
    expect(linkDestinations('[a](b.md\n\n)')).toEqual([]);
    expect(linkDestinations('[a](b.md "the title"\n\n)')).toEqual([]);
    expect(linkDestinations('[a](\n \t\nb.md)')).toEqual([]);
  });

  it('yields no reference destination when a blank line follows the colon', () => {
    expect(linkDestinations('[a]:\n\nb.md\n')).toEqual([]);
    expect(linkDestinations('[a]:\r\n\r\nb.md\n')).toEqual([]);
  });

  it('yields empty angle and bare destinations as empty strings', () => {
    expect(linkDestinations('[a](<>)\n[b]()')).toEqual([
      { line: 1, column: 1, destination: '' },
      { line: 2, column: 1, destination: '' },
    ]);
  });

  it('finds the matching bracket with balanced brackets in link text', () => {
    expect(linkDestinations('[a [b] c](dest.md)')).toEqual([
      { line: 1, column: 1, destination: 'dest.md' },
    ]);
  });

  it('yields both destinations for an image nested in link text', () => {
    expect(linkDestinations('[![alt](img.png)](dest.md)')).toEqual([
      { line: 1, column: 1, destination: 'dest.md' },
      { line: 1, column: 3, destination: 'img.png' },
    ]);
  });

  it('reports a later-line destination at its opening bracket with a tab counting as one character', () => {
    expect(linkDestinations('first\n\t[a](b.md)\n')).toEqual([{ line: 2, column: 2, destination: 'b.md' }]);
  });

  it('yields destinations in opening-bracket order', () => {
    const text = '[b](2.md) [a](1.md)\n![c](3.png)\n';
    expect(linkDestinations(text).map((entry) => entry.destination)).toEqual(['2.md', '1.md', '3.png']);
  });

  it('skips an escaped opening bracket', () => {
    expect(linkDestinations('\\[a](b.md) [c](d.md)')).toEqual([
      { line: 1, column: 12, destination: 'd.md' },
    ]);
  });
});
