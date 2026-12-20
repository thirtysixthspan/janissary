import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { run } from './run.js';

let base: string;
const servers: Server[] = [];

function io() {
  const result = { output: '', codes: [] as number[] };
  return { result, io: { write: (text: string) => { result.output += text; }, exit: (code: number) => { result.codes.push(code); } } };
}

beforeEach(async () => {
  base = await mkdtemp(path.join(os.tmpdir(), 'serve-web-run-'));
});

afterEach(async () => {
  await Promise.all(servers.map((server) => new Promise((resolve) => server.close(resolve))));
  servers.length = 0;
  await rm(base, { recursive: true, force: true });
});

describe('run', () => {
  it.each([[[]], [[base, '80', 'extra']], [[base, 'abc']], [[base, '-1']]])('prints usage and exits 2 for %j', async (argv) => {
    const { result, io: runIo } = io();
    expect(await run(argv, runIo)).toBeUndefined();
    expect(result.output).toBe('Usage: serve-web <directory> [<port>]\n');
    expect(result.codes).toEqual([2]);
  });

  it('refuses a missing directory and a file', async () => {
    const file = path.join(base, 'file.txt');
    await writeFile(file, '');
    for (const directory of [path.join(base, 'missing'), file]) {
      const { result, io: runIo } = io();
      expect(await run([directory, '0'], runIo)).toBeUndefined();
      expect(result.output).toBe(`Cannot serve ${directory}: not a directory.\n`);
      expect(result.codes).toEqual([1]);
    }
  });

  it('refuses a port above 65535', async () => {
    const { result, io: runIo } = io();
    expect(await run([base, '070000'], runIo)).toBeUndefined();
    expect(result.output).toBe('Cannot listen on port 070000: not a port from 0 to 65535.\n');
    expect(result.codes).toEqual([1]);
  });

  it('prints one line and exits 1 when the port is held', async () => {
    const holder = createServer();
    servers.push(holder);
    await new Promise<void>((resolve) => holder.listen(0, '0.0.0.0', resolve));
    const port = String((holder.address() as AddressInfo).port);
    const { result, io: runIo } = io();
    expect(await run([base, port], runIo)).toBeUndefined();
    expect(result.output).toBe(`Cannot listen on port ${port}: address already in use (EADDRINUSE).\n`);
    expect(result.codes).toEqual([1]);
  });

  it('defaults to a system-assigned port and names it in the startup line', async () => {
    const { result, io: runIo } = io();
    const server = await run([base], runIo);
    servers.push(server!);
    const { port } = server!.address() as AddressInfo;
    expect(port).toBeGreaterThan(0);
    expect(result.output).toBe(`Serving HTTP on 0.0.0.0 port ${port} (http://0.0.0.0:${port}/) ...\n`);
    expect(result.codes).toEqual([]);
  });

  it('logs a server error raised after listening and keeps serving', async () => {
    const { result, io: runIo } = io();
    const server = await run([base], runIo);
    servers.push(server!);
    const { port } = server!.address() as AddressInfo;
    server!.emit('error', Object.assign(new Error('accept EMFILE'), { errno: -os.constants.errno.EMFILE, code: 'EMFILE' }));
    expect(result.codes).toEqual([]);
    expect(result.output).not.toContain('Cannot listen');
    expect(result.output).toMatch(/\n- - - \[\d{2}\/\w{3}\/\d{4} \d{2}:\d{2}:\d{2}\] Server error: too many open files \(EMFILE\)\n$/);
    const response = await fetch(`http://127.0.0.1:${port}/`);
    await response.text();
    expect(response.status).toBe(200);
  });
});
