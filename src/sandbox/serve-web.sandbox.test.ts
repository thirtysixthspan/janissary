import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../config.js';
import { spawnPty, type PtySession } from '../pty.js';
import { sandboxAvailable } from './index.js';

// A workspaced `serve-web`, started by name the way a web server tab starts it, under Seatbelt: the
// install bin/ on the spawn's PATH finds it, and the carve-ins let it start and serve. A directory
// under $HOME outside them still starts, since metadata stays readable there, but none of its files is served.

type Run = { session: PtySession; output: () => string; exited: Promise<number> };

function startServer(workspaceDir: string, directory: string): Run {
  let output = '';
  const { promise: exited, resolve: resolveExit } = Promise.withResolvers<number>();
  const session = spawnPty('serve-web', '', workspaceDir, {
    onData: (_id, data) => { output += data; },
    onExit: (_id, code) => resolveExit(code),
  }, 200, 24, { workspaceDir }, undefined, { shell: 'serve-web', args: [directory, '0'] });
  return { session, output: () => output, exited };
}

async function startupPort(run: Run): Promise<number> {
  for (let attempt = 0; attempt < 300; attempt += 1) {
    const match = /Serving HTTP on 0\.0\.0\.0 port (\d+) /.exec(run.output());
    if (match) return Number(match[1]);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`no startup line: ${run.output()}`);
}

describe.skipIf(!sandboxAvailable())('serve-web under the sandbox', () => {
  let configDir: string;
  let workspaceDir: string;
  let outside: string;

  beforeEach(() => {
    configDir = mkdtempSync(path.join(tmpdir(), 'serve-web-cfg-'));
    loadConfig(configDir);
    workspaceDir = mkdtempSync(path.join(tmpdir(), 'serve-web-ws-'));
    mkdirSync(`${workspaceDir}.tmp`, { recursive: true });
    mkdirSync(path.join(workspaceDir, 'site'));
    writeFileSync(path.join(workspaceDir, 'site', 'index.html'), 'served from the clone');
    outside = mkdtempSync(path.join(homedir(), '.janissary-sandbox-test-'));
    writeFileSync(path.join(outside, 'index.html'), 'outside the carve-ins');
  });

  afterEach(() => {
    rmSync(configDir, { recursive: true, force: true });
    rmSync(workspaceDir, { recursive: true, force: true });
    rmSync(`${workspaceDir}.tmp`, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  });

  it('starts, prints its startup line, and serves a file from the clone', async () => {
    const run = startServer(workspaceDir, path.join(workspaceDir, 'site'));
    try {
      const port = await startupPort(run);
      const response = await fetch(`http://127.0.0.1:${port}/`);
      expect(await response.text()).toBe('served from the clone');
    } finally {
      run.session.kill();
    }
  }, 60_000);

  it('serves no file from a directory outside its carve-ins', async () => {
    const run = startServer(workspaceDir, outside);
    try {
      const port = await startupPort(run);
      for (const target of ['/', '/index.html']) {
        const response = await fetch(`http://127.0.0.1:${port}${target}`);
        expect(response.status).toBe(404);
        expect(await response.text()).not.toContain('outside the carve-ins');
      }
    } finally {
      run.session.kill();
    }
  }, 60_000);
});
