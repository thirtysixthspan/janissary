import { describe, it, expect } from 'vitest';
import { cap, diffFeedEntry } from './feed-diff.js';

describe('cap', () => {
  it('returns text under the byte limit unchanged', () => {
    expect(cap('hello')).toBe('hello');
  });

  it('returns exactly 20,000 bytes without a truncation note', () => {
    const text = 'a'.repeat(19_996) + '🌍';
    expect(cap(text)).toBe(text);
  });

  it('keeps the last complete character when one more byte overflows', () => {
    const prefix = 'a'.repeat(19_996) + '🌍';
    expect(cap(prefix + 'b')).toBe(prefix + '\n… diff truncated (20001 bytes total)');
  });

  it('stops before a two-byte character that crosses the limit', () => {
    const prefix = 'a'.repeat(19_999);
    expect(cap(prefix + 'é')).toBe(prefix + '\n… diff truncated (20001 bytes total)');
  });

  it('stops before a three-byte character that crosses the limit', () => {
    const prefix = 'a'.repeat(19_998);
    expect(cap(prefix + '雪')).toBe(prefix + '\n… diff truncated (20001 bytes total)');
  });

  it('stops before a four-byte character that crosses the limit', () => {
    const prefix = 'a'.repeat(19_997);
    expect(cap(prefix + '🌍')).toBe(prefix + '\n… diff truncated (20001 bytes total)');
  });
});

describe('diffFeedEntry', () => {
  it('returns undefined on first call with empty content', () => {
    const seen = new Map<string, string>();
    const result = diffFeedEntry(seen, 'tab1', '', 'patch');
    expect(result).toBeUndefined();
    expect(seen.get('tab1')).toBe('');
  });

  it('returns the full content on first call with non-empty content', () => {
    const seen = new Map<string, string>();
    const result = diffFeedEntry(seen, 'tab1', 'line one\n', 'patch');
    expect(result).toEqual({ tabLabel: 'tab1', entry: { input: '', output: 'line one\n' } });
  });

  it('returns undefined when content is unchanged since last call', () => {
    const seen = new Map<string, string>();
    diffFeedEntry(seen, 'tab1', 'line one\n', 'patch');
    const result = diffFeedEntry(seen, 'tab1', 'line one\n', 'patch');
    expect(result).toBeUndefined();
  });

  it('returns a unified diff when content changed since last call', () => {
    const seen = new Map<string, string>();
    diffFeedEntry(seen, 'tab1', 'line one\n', 'patch');
    const result = diffFeedEntry(seen, 'tab1', 'line two\n', 'patch');

    expect(result?.tabLabel).toBe('tab1');
    expect(result?.entry.input).toBe('');
    expect(result?.entry.output).toContain('-line one');
    expect(result?.entry.output).toContain('+line two');
    expect(seen.get('tab1')).toBe('line two\n');
  });

  it('tracks each label independently', () => {
    const seen = new Map<string, string>();
    diffFeedEntry(seen, 'tab1', 'a', 'patch');
    diffFeedEntry(seen, 'tab2', 'b', 'patch');

    expect(diffFeedEntry(seen, 'tab1', 'a', 'patch')).toBeUndefined();
    const changed = diffFeedEntry(seen, 'tab2', 'c', 'patch');
    expect(changed?.tabLabel).toBe('tab2');
  });
});
