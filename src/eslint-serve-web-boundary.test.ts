import { beforeAll, describe, expect, it } from 'vitest';
import { ESLint } from 'eslint';
import path from 'node:path';

// The `src/serve-web/` block in `eslint.config.mjs` is the only thing keeping the web server inside
// the sandbox carve-ins, and its regex disables the rule silently if it stops matching. Technique
// copied from `src/eslint-plugin-boundaries.test.ts`; sources are linted against real paths so the
// type-aware block's project service accepts them.

const eslint = new ESLint({
  cwd: process.cwd(),
  overrideConfigFile: path.join(process.cwd(), 'eslint.config.mjs'),
});

async function boundaryMessages(source: string, filePath: string) {
  const [result] = await eslint.lintText(source, { filePath: path.join(process.cwd(), filePath) });
  return result.messages.filter((message) => message.ruleId?.endsWith('no-restricted-imports'));
}

const importOf = (specifier: string) => `import * as x from '${specifier}'; void x;`;

describe('serve-web import boundary', () => {
  beforeAll(async () => {
    await boundaryMessages('export {};', 'src/serve-web/target.ts');
  });

  it.each([
    ['a module elsewhere in src/', '../path-containment.js'],
    ['a parent reached through a sibling prefix', './../path-containment.js'],
    ['a bare package', 'tsx'],
    ['a scoped package', '@eslint/js'],
    ['an unprefixed built-in', 'path'],
  ])('rejects an import of %s', async (_name, specifier) => {
    const messages = await boundaryMessages(importOf(specifier), 'src/serve-web/target.ts');
    expect(messages).toHaveLength(1);
    expect(messages[0]?.message).toContain('the sandbox carves in only dist/serve-web/, src/serve-web/, and the tsx closure');
  }, 15_000);

  it.each([
    ['a node: built-in', importOf('node:path'), 'src/serve-web/target.ts'],
    ['a sibling module', importOf('./pages.js'), 'src/serve-web/target.ts'],
    ['a test reaching outside the directory', importOf('../plugins/serve/shared.js'), 'src/serve-web/log.test.ts'],
  ])('allows %s without a boundary error', async (_name, source, filePath) => {
    expect(await boundaryMessages(source, filePath)).toEqual([]);
  });
});
