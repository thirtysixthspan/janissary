import { once } from 'node:events';
import { lstat, mkdir, mkdtemp, realpath, rename, rm, symlink, truncate, writeFile } from 'node:fs/promises';
import type * as FsPromises from 'node:fs/promises';
import { createServer, get, type IncomingHttpHeaders, type OutgoingHttpHeaders, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDirectoryRequestHandler } from './request.js';

const files = vi.hoisted(() => ({
  beforeOpen: undefined as ((target: string) => Promise<void>) | undefined,
  opened: [] as FsPromises.FileHandle[],
}));

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof FsPromises>();
  return {
    ...actual,
    open: async (...args: Parameters<typeof actual.open>) => {
      await files.beforeOpen?.(String(args[0]));
      const handle = await actual.open(...args);
      files.opened.push(handle);
      return handle;
    },
  };
});

type Response = { status: number | undefined; headers: IncomingHttpHeaders; body: Buffer };

const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const outsideText = 'outside fixture';
let fixture: string;
let root: string;
let outside: string;
let server: Server;
let port: number;
const handling: Promise<void>[] = [];

beforeEach(async () => {
  fixture = await mkdtemp(path.join(tmpdir(), 'janus-directory-request-'));
  root = path.join(await realpath(fixture), 'site');
  outside = path.join(path.dirname(root), 'site-other');
  await Promise.all(['img', 'nested', 'no-index', '.private'].map((dir) => mkdir(path.join(root, dir), { recursive: true })));
  await mkdir(outside);
  await Promise.all([
    writeFile(path.join(root, 'index.html'), '<link rel="stylesheet" href="style.css">'),
    writeFile(path.join(root, 'nested', 'index.html'), '<p>Nested page</p>'),
    writeFile(path.join(root, 'no-index', 'unlisted.txt'), 'should not appear in a listing'),
    writeFile(path.join(root, 'style.css'), 'abcdefghij'),
    writeFile(path.join(root, 'img', 'chart.svg'), png),
    writeFile(path.join(root, 'app.MJS'), 'export const ready = true;'),
    writeFile(path.join(root, 'font.woff2'), 'font fixture'),
    writeFile(path.join(root, 'with space.txt'), 'decoded once'),
    writeFile(path.join(root, '%2ehidden.txt'), 'literal percent escape'),
    writeFile(path.join(root, '.env'), 'hidden file'),
    writeFile(path.join(root, '.private', 'note.txt'), 'hidden directory'),
    writeFile(path.join(outside, 'outside.txt'), outsideText),
  ]);

  const { dev, ino } = await lstat(root, { bigint: true });
  const handle = createDirectoryRequestHandler({ root, dev, ino });
  server = createServer((request, response) => { handling.push(handle(request, response)); });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing loopback fixture port');
  port = address.port;
});

afterEach(async () => {
  try {
    if (server?.listening) {
      const closed = once(server, 'close');
      server.close();
      server.closeAllConnections();
      await closed;
    }
    await Promise.all(handling);
  } finally {
    handling.length = 0;
    files.beforeOpen = undefined;
    files.opened.length = 0;
    if (fixture) await rm(fixture, { recursive: true, force: true });
  }
});

function request(target: string, headers: OutgoingHttpHeaders = {}): Promise<Response> {
  return new Promise((resolve, reject) => {
    const client = get({ host: '127.0.0.1', port, path: target, headers, agent: false }, (response) => {
      const chunks: Buffer[] = [];
      response.on('data', (chunk: Buffer) => { chunks.push(chunk); });
      response.on('error', reject);
      response.on('end', () => resolve({
        status: response.statusCode,
        headers: response.headers,
        body: Buffer.concat(chunks),
      }));
    });
    client.on('error', reject);
  });
}

function expectNotFound(response: Response): void {
  expect(response.status).toBe(404);
  expect(response.body.toString()).toBe('not found');
}

describe('directory request handler', () => {
  it.each([
    ['/style.css', 'text/css', Buffer.from('abcdefghij')],
    ['/img/chart.svg', 'image/png', png],
    ['/app.MJS', 'text/javascript', Buffer.from('export const ready = true;')],
    ['/font.woff2', 'font/woff2', Buffer.from('font fixture')],
    ['/with%20space.txt?ignored=%ZZ', 'text/plain; charset=utf-8', Buffer.from('decoded once')],
    ['/%252ehidden.txt', 'text/plain; charset=utf-8', Buffer.from('literal percent escape')],
  ])('serves %s with the correct type and exact bytes', async (target, contentType, body) => {
    const response = await request(target);
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toBe(contentType);
    expect(response.body).toEqual(body);
    await Promise.all(handling);
    expect(files.opened.map((handle) => handle.fd)).toEqual([-1]);
  });

  it.each([
    ['/', '<link rel="stylesheet" href="style.css">'],
    ['/nested/', '<p>Nested page</p>'],
  ])('serves the index of %s', async (target, body) => {
    const response = await request(target);
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toBe('text/html; charset=utf-8');
    expect(response.body.toString()).toBe(body);
  });

  it('returns 404 without listing a directory without a regular index', async () => {
    expectNotFound(await request('/no-index/'));
    await mkdir(path.join(root, 'no-index', 'index.html'));
    expectNotFound(await request('/no-index/'));
  });

  it('refuses an index symlink that leaves the grant', async () => {
    await symlink(path.join(outside, 'outside.txt'), path.join(root, 'no-index', 'index.html'));
    expectNotFound(await request('/no-index/'));
  });

  it.each([
    '/../site-other/outside.txt',
    '/%2e%2e/site-other/outside.txt',
    '/.env',
    '/%2eprivate/note.txt',
    '/img%2fchart.svg',
    '/img%5cchart.svg',
    String.raw`/img\chart.svg`,
    '/missing.txt',
  ])('refuses %s', async (target) => {
    expectNotFound(await request(target));
    expect(files.opened).toHaveLength(0);
  });

  it.each(['/%ZZ', '/%00', 'http://localhost/style.css'])('returns 400 for %s', async (target) => {
    const response = await request(target);
    expect(response.status).toBe(400);
    expect(files.opened).toHaveLength(0);
  });

  it('serves a contained symlink and refuses escaping or dangling symlinks', async () => {
    await symlink('style.css', path.join(root, 'alias.css'));
    await symlink(path.join(outside, 'outside.txt'), path.join(root, 'escape.txt'));
    await symlink('missing.txt', path.join(root, 'dangling.txt'));
    const response = await request('/alias.css');
    expect(response.status).toBe(200);
    expect(response.body.toString()).toBe('abcdefghij');
    expectNotFound(await request('/escape.txt'));
    expectNotFound(await request('/dangling.txt'));
  });

  it('refuses when a contained link changes during open and closes the acquired handle', async () => {
    const alias = path.join(root, 'alias.css');
    await symlink('style.css', alias);
    await symlink(path.join(outside, 'outside.txt'), path.join(root, 'replacement.css'));
    files.beforeOpen = async () => { await rename(path.join(root, 'replacement.css'), alias); };

    expectNotFound(await request('/alias.css'));
    await Promise.all(handling);
    expect(files.opened.map((handle) => handle.fd)).toEqual([-1]);
  });

  it('refuses a resolved regular file replaced by another file during open', async () => {
    await writeFile(path.join(root, 'replacement.css'), 'replacement fixture');
    files.beforeOpen = async (target) => { await rename(path.join(root, 'replacement.css'), target); };
    expectNotFound(await request('/style.css'));
    await Promise.all(handling);
    expect(files.opened.map((handle) => handle.fd)).toEqual([-1]);
  });

  it('refuses a replaced grant root without reading the replacement index', async () => {
    await rename(root, path.join(fixture, 'previous-site'));
    await mkdir(root);
    await writeFile(path.join(root, 'index.html'), 'replacement fixture');
    expectNotFound(await request('/'));
    expect(files.opened).toHaveLength(0);
  });

  it('serves a byte window with range and safety headers', async () => {
    const response = await request('/style.css', { range: 'bytes=2-5' });
    expect(response.status).toBe(206);
    expect(response.body.toString()).toBe('cdef');
    expect(response.headers).toMatchObject({
      'accept-ranges': 'bytes',
      'content-range': 'bytes 2-5/10',
      'content-length': '4',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
    });
    expect(response.headers['content-security-policy']).toBeUndefined();
    await Promise.all(handling);
    expect(files.opened.map((handle) => handle.fd)).toEqual([-1]);
  });

  it('returns 416 with the file size and closes the handle for an unsatisfiable range', async () => {
    const response = await request('/style.css', { range: 'bytes=20-30' });
    expect(response.status).toBe(416);
    expect(response.body).toHaveLength(0);
    expect(response.headers['content-range']).toBe('bytes */10');
    await Promise.all(handling);
    expect(files.opened.map((handle) => handle.fd)).toEqual([-1]);
  });

  it.each([{ host: 'example.invalid' }, { origin: 'https://example.invalid' }])(
    'returns 403 for foreign request headers %o before parsing the URL',
    async (headers) => {
      const validPath = await request('/', headers);
      const invalidPath = await request('/%ZZ', headers);
      expect(validPath.status).toBe(403);
      expect(invalidPath.status).toBe(403);
      expect(files.opened).toHaveLength(0);
    },
  );

  it.each([{}, { range: 'bytes=0-' }])('closes the handle after a client aborts with headers %o', async (headers) => {
    const large = path.join(root, 'large.bin');
    await writeFile(large, '');
    await truncate(large, 16 * 1024 * 1024);

    await new Promise<void>((resolve, reject) => {
      const client = get({ host: '127.0.0.1', port, path: '/large.bin', headers, agent: false }, (response) => {
        response.once('data', () => {
          response.destroy();
          resolve();
        });
        response.on('error', reject);
      });
      client.on('error', reject);
    });
    await Promise.all(handling);
    expect(files.opened.map((handle) => handle.fd)).toEqual([-1]);
  });

  it('isolates an unexpected open failure and serves the next request', async () => {
    files.beforeOpen = async () => { throw Object.assign(new Error('fixture I/O failure'), { code: 'EIO' }); };
    const failed = await request('/style.css');
    expect(failed.status).toBe(500);
    expect(failed.body.toString()).toBe('internal error');
    files.beforeOpen = undefined;
    const healthy = await request('/style.css');
    expect(healthy.status).toBe(200);
    expect(healthy.body.toString()).toBe('abcdefghij');
  });
});
