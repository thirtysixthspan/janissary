import { spawn } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { janissaryRoot } from '../janissary-root.js';

const BIN = path.join(janissaryRoot(), 'bin', 'serve-web');

let site: string;

beforeEach(async () => {
  site = await mkdtemp(path.join(os.tmpdir(), 'serve-web-bin-'));
});

afterEach(async () => {
  await rm(site, { recursive: true, force: true });
});

describe('bin/serve-web', () => {
  it('starts the server, which serves a file on the port its startup line names', async () => {
    await writeFile(path.join(site, 'a.txt'), 'hello');
    const child = spawn(process.execPath, [BIN, site, '0'], { stdio: ['ignore', 'pipe', 'inherit'] });
    try {
      const port = await new Promise<number>((resolve, reject) => {
        let output = '';
        child.stdout.on('data', (chunk: Buffer) => {
          output += chunk.toString();
          const match = /^Serving HTTP on 0\.0\.0\.0 port (\d+) /m.exec(output);
          if (match) resolve(Number(match[1]));
        });
        child.on('exit', (code) => reject(new Error(`exited ${code}: ${output}`)));
      });
      const response = await fetch(`http://127.0.0.1:${port}/a.txt`);
      expect(await response.text()).toBe('hello');
    } finally {
      const exited = new Promise((resolve) => child.on('exit', resolve));
      child.kill('SIGTERM');
      await exited;
    }
  }, 30_000);

  it('passes the usage line and status 2 through', async () => {
    const PATH = [path.dirname(process.execPath), process.env.PATH].filter(Boolean).join(path.delimiter);
    const child = spawn(BIN, [], { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, PATH } });
    let output = '';
    child.stdout.on('data', (chunk: Buffer) => { output += chunk.toString(); });
    const code = await new Promise((resolve, reject) => {
      child.on('error', reject);
      child.on('close', resolve);
    });
    expect(output).toBe('Usage: serve-web <directory> [<port>]\n');
    expect(code).toBe(2);
  }, 30_000);

  it('reports the program it could not start and exits 1', async () => {
    const install = path.join(site, 'install');
    const emptyPath = path.join(site, 'empty-path');
    await mkdir(path.join(install, 'bin'), { recursive: true });
    await mkdir(emptyPath);
    await writeFile(path.join(install, 'package.json'), '{"type":"module"}');
    const launcher = path.join(install, 'bin', 'serve-web');
    await copyFile(BIN, launcher);
    const child = spawn(process.execPath, [launcher, site], {
      stdio: ['ignore', 'ignore', 'pipe'],
      env: { ...process.env, PATH: emptyPath },
    });
    let errors = '';
    child.stderr.on('data', (chunk: Buffer) => { errors += chunk.toString(); });
    const code = await new Promise((resolve, reject) => {
      child.on('error', reject);
      child.on('close', resolve);
    });
    expect(errors).toBe('serve-web: cannot start npx: spawn npx ENOENT\n');
    expect(code).toBe(1);
  }, 30_000);
});
