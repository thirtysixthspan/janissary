import { describe, expect, it } from 'vitest';
import { ESLint } from 'eslint';
import path from 'node:path';

const eslint = new ESLint({
  cwd: process.cwd(),
  overrideConfigFile: path.join(process.cwd(), 'eslint.config.mjs'),
});

const inline = 'export const render = (error: unknown) => error instanceof Error ? error.message : String(error);';
const reexport = "export * from './other.js';";
const useHelper = expect.stringContaining('Use errorText');
const importDirectly = expect.stringContaining('Import the symbol from its defining module');

async function restrictions(filePath: string, source: string) {
  const [result] = await eslint.lintText(source, { filePath: path.join(process.cwd(), filePath) });
  return result.messages
    .filter((message) => message.ruleId === 'no-restricted-syntax' && message.severity === 2)
    .map((message) => message.message);
}

describe('shared error text lint', () => {
  it('rejects the inline expression alongside a server re-export', async () => {
    expect(await restrictions('src/file/read/tab-read.ts', `${inline}\n${reexport}`))
      .toEqual([useHelper, importDirectly]);
  });

  it('rejects a renamed value in client TSX', async () => {
    const source = 'export const render = (failure: unknown) => failure instanceof Error ? failure.message : String(failure);';
    expect(await restrictions('web/src/plugins/diff/FileViewControl.tsx', source)).toEqual([useHelper]);
  });

  it.each([
    'src/error-text.test.ts',
    'web/src/plugins/agent-monitor/view.test.tsx',
    'src/agent/types.test-d.ts',
    'src/mcp/http.test.fixture.ts',
  ])('allows the expression in %s', async (filePath) => {
    expect(await restrictions(filePath, inline)).toEqual([]);
  });

  it('allows the helper definition but still rejects a re-export there', async () => {
    expect(await restrictions('src/error-text.ts', `${inline}\n${reexport}`)).toEqual([importDirectly]);
  });

  it.each([
    'src/protocol.ts',
    'src/plugins/api/index.ts',
    'src/plugins/fixture-v1/activate.ts',
  ])('still checks error text in the public entry point %s', async (filePath) => {
    expect(await restrictions(filePath, `${inline}\n${reexport}`)).toEqual([useHelper]);
  });

  it('allows a fixed fallback for a failed host save', async () => {
    const source = "export const render = (error: unknown) => error instanceof Error ? error.message : 'Could not save host.';";
    expect(await restrictions('web/src/plugins/hosts/useHostSave.ts', source)).toEqual([]);
  });

  it('allows a direct call to the shared helper', async () => {
    const source = "import { errorText } from '../error-text.js';\nexport const render = (error: unknown) => errorText(error);";
    expect(await restrictions('src/agent/settle-run.ts', source)).toEqual([]);
  });
});
