import { describe, expect, it } from 'vitest';
import { createCommandReader, createCommandWordStart } from './command-position.js';

describe('createCommandReader', () => {
  it('reads only the words before an offset that goes backward', () => {
    const wordsBefore = createCommandReader('node a.mjs b.mjs', 0);
    expect(wordsBefore(11)).toMatchObject({ first: 'node', last: 'a.mjs', leadIn: false });
    expect(wordsBefore(5)).toMatchObject({ first: 'node', last: 'node', leadIn: true });
  });
});

describe('createCommandWordStart', () => {
  it.each([
    ['a command', ''],
    ['a command in an open quote', 'bash -c "'],
  ])('finds the runner of %s after an operand that follows it', (_, lead) => {
    const text = `${lead}node scripts/run.mjs one scripts/run.mjs two`;
    const runner = lead.length + 5;
    const operand = lead.length + 25;
    const wordStart = createCommandWordStart(text);
    expect(wordStart(operand, false)).toBeUndefined();
    expect(wordStart(runner, false)).toBe(runner);
  });
});
