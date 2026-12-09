import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { locateUserCommand, withoutDependencyBins } from './user-path.js';

function fakeShellPath(searchPath: string): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'janissary-user-path-'));
  const shell = path.join(dir, 'test-shell');
  writeFileSync(shell, '#!/bin/sh\nprintf \'__JANISSARY_PATH__%s__JANISSARY_PATH__\' "$USER_PATH"\n', {
    mode: 0o755,
  });
  vi.stubEnv('SHELL', shell);
  vi.stubEnv('USER_PATH', searchPath);
  return dir;
}

function executable(dir: string, name: string): string {
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, name);
  writeFileSync(file, '#!/bin/sh\necho called\n', { mode: 0o755 });
  return file;
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('withoutDependencyBins', () => {
  it('drops dependency .bin directories but keeps ordinary PATH entries', () => {
    const installBin = path.join('/opt', 'janissary', 'node_modules', '.bin');
    const projectBin = path.join('/work', 'repo', 'node_modules', '.bin');

    expect(withoutDependencyBins([installBin, '/usr/local/bin', projectBin, '', '/opt/homebrew/bin'].join(':')))
      .toBe('/usr/local/bin:/opt/homebrew/bin');
  });
});

describe('locateUserCommand', () => {
  it('resolves a bare name from the user shell PATH instead of the server PATH', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'janissary-user-path-'));
    const userBin = path.join(root, 'user', 'bin');
    const serverBin = path.join(root, 'server', 'bin');
    const expected = executable(userBin, 'codex');
    executable(serverBin, 'codex');
    fakeShellPath(`${path.join('/opt', 'janissary', 'node_modules', '.bin')}:${userBin}`);
    const env = { PATH: serverBin };

    const located = locateUserCommand('codex', env);

    expect(located.command).toBe(expected);
    expect(located.env.PATH).toBe(userBin);
    expect(env.PATH).toBe(serverBin);
  });

  it('leaves the command and environment alone when only the caller PATH has the binary', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'janissary-user-path-'));
    fakeShellPath(path.join(root, 'empty'));
    const available = executable(path.join(root, 'server'), 'codex');
    const env = { PATH: path.dirname(available) };

    expect(locateUserCommand('codex', env)).toEqual({ command: 'codex', env });
  });

  it('leaves an explicit path unchanged', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'janissary-user-path-'));
    fakeShellPath(path.join(root, 'empty'));
    const env = { PATH: '/usr/bin' };

    expect(locateUserCommand('/usr/local/bin/codex', env)).toEqual({ command: '/usr/local/bin/codex', env });
  });
});
