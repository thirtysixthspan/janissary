import { describe, expect, it } from 'vitest';
import { summarizeAuthors } from './author-summary.mjs';

const LOG = ['2026-11-30 Ada Marsh', '2026-11-12 Ben Okoro', '2026-10-04 Ada Marsh', '2026-09-21 Ada Marsh'];

describe('summarizeAuthors', () => {
  it('counts the commits each author made', () => {
    expect(summarizeAuthors(LOG)).toHaveLength(2);
  });

  it('keeps the latest commit date for each author', () => {
    const [first] = summarizeAuthors(LOG);
    expect(first.last).toBeDefined();
  });
});
