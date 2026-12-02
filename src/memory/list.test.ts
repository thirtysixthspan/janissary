import { describe, expect, it } from 'vitest';
import { memoryStoreListText } from './list.js';

const A = '0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47';
const B = '5c1f0a2e-3b4d-4e6f-9a8b-7c6d5e4f3a21';
const C = 'a1b2c3d4-0000-4000-8000-000000000001';

const file = (id: string) => `/project/.janissary/memory/${id}.sqlite`;

function reader(created: Record<string, string | undefined>) {
  return (path: string) => created[path.slice(path.lastIndexOf('/') + 1, -'.sqlite'.length)];
}

function ids(text: string): string[] {
  return text.split('\n').map((line) => line.split('  ', 2)[1]);
}

describe('memoryStoreListText', () => {
  it('prints datetime, two spaces, and uuid, newest first', () => {
    const text = memoryStoreListText(
      [file(A), file(B), file(C)],
      reader({ [A]: '2026-11-29T10:00:00.000Z', [B]: '2026-12-01T10:00:00.000Z', [C]: '2026-11-30T10:00:00.000Z' }),
    );
    expect(ids(text)).toEqual([B, C, A]);
    for (const line of text.split('\n')) {
      expect(line).toMatch(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d {2}[0-9a-f-]{36}$/);
    }
  });

  it('orders stores with equal stored strings by uuid, descending', () => {
    const same = '2026-12-01T10:00:00.000Z';
    const text = memoryStoreListText([file(A), file(B), file(C)], reader({ [A]: same, [B]: same, [C]: same }));
    expect(ids(text)).toEqual([C, B, A]);
  });

  it('leaves out a file with an unreadable or unparsable creation string', () => {
    const text = memoryStoreListText(
      [file(A), file(B), file(C)],
      reader({ [A]: undefined, [B]: 'garbage', [C]: '2026-12-01T10:00:00.000Z' }),
    );
    expect(ids(text)).toEqual([C]);
  });

  it('prints No memory stores. when no line survives', () => {
    expect(memoryStoreListText([], reader({}))).toBe('No memory stores.');
    expect(memoryStoreListText([file(A), file(B)], reader({ [A]: undefined, [B]: 'x' }))).toBe('No memory stores.');
  });
});
