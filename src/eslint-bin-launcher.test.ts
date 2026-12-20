import { beforeAll, describe, expect, it } from 'vitest';
import { ESLint } from 'eslint';
import path from 'node:path';

// ESLint selects files by glob, so the extension-free `bin/serve-web` launcher is linted only while
// `eslint.config.mjs` names it. Synthetic source is linted at the launcher's real path, so these
// cases pin the config's coverage of that path rather than the launcher's contents.

const LAUNCHER = path.join(process.cwd(), 'bin', 'serve-web');

const eslint = new ESLint({
  cwd: process.cwd(),
  overrideConfigFile: path.join(process.cwd(), 'eslint.config.mjs'),
});

async function launcherRuleIds(source: string) {
  const [result] = await eslint.lintText(source, { filePath: LAUNCHER });
  return result.messages.map((message) => message.ruleId);
}

describe('bin/serve-web lint coverage', () => {
  beforeAll(async () => {
    await launcherRuleIds('export {};\n');
  }, 15_000);

  it('is not ignored by the config', async () => {
    expect(await eslint.isPathIgnored(LAUNCHER)).toBe(false);
  });

  it('reports an undefined name', async () => {
    expect(await launcherRuleIds('undefinedProbe();\n')).toEqual(['no-undef']);
  });

  it('reports an unused variable', async () => {
    expect(await launcherRuleIds('const probeUnused = 1;\n')).toEqual(['@typescript-eslint/no-unused-vars']);
  });

  it('knows the Node globals', async () => {
    expect(await launcherRuleIds('process.exit(0);\n')).toEqual([]);
  });
});
