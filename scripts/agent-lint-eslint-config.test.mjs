import path from 'node:path';
import { ESLint } from 'eslint';
import { beforeAll, describe, expect, it } from 'vitest';

const agentLintDir = path.resolve('agent-lint');
const eslint = new ESLint({
  cwd: agentLintDir,
  overrideConfigFile: path.join(agentLintDir, 'eslint.config.mjs'),
});

describe('agent-lint ESLint config', () => {
  // ESLint loads eslint.config.mjs lazily on the first call, so the whole config
  // would otherwise be billed to whichever case runs first.
  beforeAll(async () => {
    await eslint.isPathIgnored(path.join(agentLintDir, 'src/rule.ts'));
  });

  it('ignores build output under dist/', async () => {
    await expect(eslint.isPathIgnored(path.join(agentLintDir, 'dist/rule.js'))).resolves.toBe(true);
  });

  it('does not ignore source files', async () => {
    await expect(eslint.isPathIgnored(path.join(agentLintDir, 'src/rule.ts'))).resolves.toBe(false);
  });
});
