import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { completePathArgument, completeUnusedFlag } from './arguments.js';
import { readCompletionCursor } from './cursor.js';

const at = (line: string, offset = line.length) => readCompletionCursor(line, offset);

describe('completeUnusedFlag', () => {
  const flags = ['--a', '--b', '--c'];

  it('offers nothing for a dash token before argument index 3', () => {
    expect(completeUnusedFlag(at('web search -'), flags))
      .toEqual({ newInput: 'web search -', newCursor: 12, matches: [] });
  });

  it('offers nothing for a token that does not start with a dash', () => {
    expect(completeUnusedFlag(at('web search q x'), flags))
      .toEqual({ newInput: 'web search q x', newCursor: 14, matches: [] });
  });

  it('offers only the flags not already used after the subcommand', () => {
    const result = completeUnusedFlag(at('web search q --a --b -'), flags);
    expect(result.matches).toEqual(['--c']);
    expect(result.newInput).toBe('web search q --a --b --c ');
  });
});

describe('completePathArgument', () => {
  it('offers nothing for an undefined root', () => {
    expect(completePathArgument(at('tts file no'), undefined))
      .toEqual({ newInput: 'tts file no', newCursor: 11, matches: [] });
  });

  it('completes a file name from the given root', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'completion-arguments-'));
    try {
      writeFileSync(path.join(root, 'notes.txt'), '');
      const result = completePathArgument(at('tts file no'), root);
      expect(result.matches).toEqual(['notes.txt']);
      expect(result.newInput).toBe('tts file notes.txt ');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
