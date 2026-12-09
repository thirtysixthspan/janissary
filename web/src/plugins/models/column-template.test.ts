import { describe, expect, it } from 'vitest';
import { columnMinimum, columnTemplate } from './column-template';

describe('columnTemplate', () => {
  it('uses the default tracks when nothing is resized', () => {
    expect(columnTemplate(new Map())).toBe('minmax(0, 1.4fr) minmax(0, 1.2fr) 7em 3.5em');
    expect(columnMinimum(new Map())).toBe('calc(0px + 0px + 7em + 3.5em)');
  });

  it('replaces only the resized track with its pixel width', () => {
    const widths = new Map([[1, 220]]);
    expect(columnTemplate(widths)).toBe('minmax(0, 1.4fr) 220px 7em 3.5em');
    expect(columnMinimum(widths)).toBe('calc(0px + 220px + 7em + 3.5em)');
  });

  it('fixes every resized track so the rows can grow past the tab', () => {
    const widths = new Map([[0, 400], [1, 300], [2, 90]]);
    expect(columnTemplate(widths)).toBe('400px 300px 90px 3.5em');
    expect(columnMinimum(widths)).toBe('calc(400px + 300px + 90px + 3.5em)');
  });
});
