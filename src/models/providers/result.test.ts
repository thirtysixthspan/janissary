import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runProviderCommand } from './result.js';

function fakeShellPath(searchPath: string): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'janissary-provider-path-'));
  const shell = path.join(dir, 'test-shell');
  writeFileSync(shell, '#!/bin/sh\nprintf \'__JANISSARY_PATH__%s__JANISSARY_PATH__\' "$USER_PATH"\n', {
    mode: 0o755,
  });
  vi.stubEnv('SHELL', shell);
  vi.stubEnv('USER_PATH', searchPath);
  return dir;
}

function provider(dir: string, output: string): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'provider'), `#!/bin/sh\necho ${output}\n`, { mode: 0o755 });
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('runProviderCommand', () => {
  it('runs the binary from the user shell PATH, not the one on the server PATH', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'janissary-provider-path-'));
    const userBin = path.join(root, 'user');
    const serverBin = path.join(root, 'server');
    provider(userBin, 'user');
    provider(serverBin, 'server');
    fakeShellPath(userBin);
    vi.stubEnv('PATH', serverBin);

    await expect(runProviderCommand('provider', [], {
      signal: new AbortController().signal,
      timeout: 5000,
      env: { PATH: serverBin },
    })).resolves.toBe('user\n');
  });

  it('reports a missing binary as ENOENT for the caller to skip', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'janissary-provider-path-'));
    fakeShellPath(path.join(root, 'empty'));

    await expect(runProviderCommand('provider', [], {
      signal: new AbortController().signal,
      timeout: 5000,
      env: { PATH: path.join(root, 'empty') },
    })).rejects.toMatchObject({ code: 'ENOENT' });
  });
});
