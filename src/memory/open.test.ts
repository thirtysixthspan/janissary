import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { initMemoryDirectory, listMemoryStoreFiles, memoryStorePath } from './directory.js';
import { memoryOpenTarget } from './open.js';
import { closeMemoryStore, openMemoryStore } from './store.js';

const STORE = '0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47';
let root: string;

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'janus-memory-open-'));
  initMemoryDirectory(root);
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('memoryOpenTarget', () => {
  it.each(['ABC', STORE.toUpperCase(), STORE.slice(0, 35)])('refuses the malformed id %s and creates no file', (id) => {
    expect(memoryOpenTarget(id)).toEqual({ error: `Invalid memory store id "${id}".` });
    expect(listMemoryStoreFiles()).toEqual([]);
  });

  it('refuses a well-formed id with no file', () => {
    expect(memoryOpenTarget(STORE)).toEqual({ error: `No memory store "${STORE}".` });
    expect(existsSync(memoryStorePath(STORE))).toBe(false);
  });

  it('returns the absolute store path for an existing store', () => {
    closeMemoryStore(openMemoryStore(STORE));
    const target = memoryOpenTarget(STORE);
    expect(target).toEqual({ path: memoryStorePath(STORE) });
    expect(path.isAbsolute(memoryStorePath(STORE))).toBe(true);
    expect(memoryStorePath(STORE).endsWith(`${path.sep}${STORE}.sqlite`)).toBe(true);
  });
});
