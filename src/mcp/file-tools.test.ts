import { describe, expect, it } from 'vitest';
import {
  EDIT_TOOL,
  OPEN_TOOL,
  editInputSchema,
  openInputSchema,
  validateEditArgs,
  validateOpenArgs,
} from './file-tools.js';

const FILE = 'notes.md';

describe('open tool contract', () => {
  it('advertises a distinct tool name', () => {
    expect(OPEN_TOOL).toBe('open');
    expect(EDIT_TOOL).toBe('edit');
  });

  it('accepts a valid path and narrows it to the path field', () => {
    expect(openInputSchema.safeParse({ path: FILE }).success).toBe(true);
    expect(validateOpenArgs({ path: FILE, extra: true })).toEqual({ path: FILE });
  });

  it.each([
    { label: 'missing', args: {} },
    { label: 'non-string', args: { path: 42 } },
    { label: 'empty', args: { path: '' } },
  ])('refuses a $label path in both the schema and the validator', ({ args }) => {
    expect(openInputSchema.safeParse(args).success).toBe(false);
    expect(validateOpenArgs(args)).toEqual({ error: expect.any(String) });
  });

  it('keeps wildcard characters literal without expanding them', () => {
    expect(openInputSchema.safeParse({ path: '*.md' }).success).toBe(true);
    expect(validateOpenArgs({ path: '*.md' })).toEqual({ path: '*.md' });
    expect(validateEditArgs({ path: 'notes?.md', line: 1 })).toEqual({ path: 'notes?.md', line: 1 });
  });
});

describe('edit line contract', () => {
  it('accepts line 1 and keeps it 1-based', () => {
    expect(editInputSchema.safeParse({ path: FILE, line: 1 }).success).toBe(true);
    expect(validateEditArgs({ path: FILE, line: 1 })).toEqual({ path: FILE, line: 1 });
  });

  it('accepts an omitted line and leaves it out of the narrowed record', () => {
    expect(editInputSchema.safeParse({ path: FILE }).success).toBe(true);
    expect(validateEditArgs({ path: FILE })).toEqual({ path: FILE });
  });

  it.each([
    { label: 'zero', line: 0 },
    { label: 'negative', line: -2 },
    { label: 'fraction', line: 1.5 },
    { label: 'numeric string', line: '3' },
    { label: 'non-number', line: null },
    { label: 'beyond safe integer', line: Number.MAX_SAFE_INTEGER + 1 },
  ])('refuses a $label line in both the schema and the validator', ({ line }) => {
    expect(editInputSchema.safeParse({ path: FILE, line }).success).toBe(false);
    expect(validateEditArgs({ path: FILE, line })).toEqual({ error: expect.any(String) });
  });

  it('applies the same path rules as open', () => {
    expect(editInputSchema.safeParse({ line: 1 }).success).toBe(false);
    expect(validateEditArgs({ line: 1 })).toEqual({ error: expect.any(String) });
  });
});
