import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { findImportCycles } from './import-cycles.mjs';

it('keeps production modules free of static relative import cycles', () => {
  expect(findImportCycles(path.dirname(import.meta.dirname))).toEqual([]);
});

describe('runtime import graph', () => {
  let root;

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'janissary-import-cycles-'));
    mkdirSync(path.join(root, 'src'));
    mkdirSync(path.join(root, 'web/src'), { recursive: true });
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  function write(file, source) {
    writeFileSync(path.join(root, file), source);
  }

  it('reports each connected group once and excludes its callers', () => {
    write('src/a.ts', "import './b.js'; import './c.js';");
    write('src/b.ts', "export * from './a.js';");
    write('src/c.ts', "import { type Item, value } from './a.js';");
    write('src/caller.ts', "import './a.js';");
    write('src/self.ts', "import './self.js';");
    expect(findImportCycles(root)).toEqual([['src/a.ts', 'src/b.ts', 'src/c.ts'], ['src/self.ts']]);
  });

  it('resolves extensionless client imports and directory entries', () => {
    mkdirSync(path.join(root, 'web/src/panel'));
    write('web/src/app.tsx', "import Panel from './panel';");
    write('web/src/panel/index.tsx', "import '../app';");
    expect(findImportCycles(root)).toEqual([['web/src/app.tsx', 'web/src/panel/index.tsx']]);
  });

  it.each([
    "import type { Item } from './a.js';",
    "import { type Item } from './a.js';",
    "export type { Item } from './a.js';",
    "export { type Item } from './a.js';",
    "const text = \"import './a.js'\";",
  ])('ignores a reverse edge with no runtime import in %s', (source) => {
    write('src/a.ts', "import './b.js';");
    write('src/b.ts', source);
    expect(findImportCycles(root)).toEqual([]);
  });

  it('excludes test files and declarations from the graph', () => {
    write('src/a.test.ts', "import './a.test.js';");
    write('src/a.test-d.ts', "import './a.test-d.js';");
    write('web/src/a.test.tsx', "import './a.test';");
    write('src/a.d.ts', "import './a.d.js';");
    expect(findImportCycles(root)).toEqual([]);
  });
});
