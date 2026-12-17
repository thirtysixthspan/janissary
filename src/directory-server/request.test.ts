import { once } from 'node:events';
import { fstatSync, truncateSync, type ReadStream } from 'node:fs';
import { lstat, mkdir, mkdtemp, realpath, rename, rm, symlink, truncate, writeFile } from 'node:fs/promises';
import type * as FsPromises from 'node:fs/promises';
import { createServer, get, request as httpRequest, type IncomingHttpHeaders, type OutgoingHttpHeaders, type Server } from 'node:http';
import { constants as osConstants, tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Confinement from './confinement.js';
import { directoryConfinement } from './confinement.js';
import { createDirectoryRequestHandler } from './request.js';

vi.mock('./confinement.js', async (importOriginal) => ({
  ...await importOriginal<typeof Confinement>(),
  directoryConfinement: vi.fn(() => null),
}));

const actual = await vi.importActual<typeof Confinement>('./confinement.js');
const nativeConfinement = actual.directoryConfinement();

const files = vi.hoisted(() => ({
  beforeOpen: undefined as ((target: string) => Promise<void>) | undefined,
  afterOpen: undefined as ((handle: FsPromises.FileHandle) => void) | undefined,
  opened: [] as FsPromises.FileHandle[],
  paths: [] as string[],
}));

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof FsPromises>();
  return {
    ...actual,
    open: async (...args: Parameters<typeof actual.open>) => {
      files.paths.push(String(args[0]));
      await files.beforeOpen?.(String(args[0]));
      const handle = await actual.open(...args);
      files.opened.push(handle);
      files.afterOpen?.(handle);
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
    files.afterOpen = undefined;
    files.opened.length = 0;
    files.paths.length = 0;
    vi.mocked(directoryConfinement).mockReturnValue(null);
    if (fixture) await rm(fixture, { recursive: true, force: true });
  }
});

function request(target: string, headers: OutgoingHttpHeaders = {}, method = 'GET'): Promise<Response> {
  return new Promise((resolve, reject) => {
    const client = httpRequest({ host: '127.0.0.1', port, path: target, headers, method, agent: false }, (response) => {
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
    client.end();
  });
}

function controlStreamReads(onRead: (stream: ReadStream, read: () => void) => void): void {
  files.afterOpen = (handle) => {
    const createStream = handle.createReadStream.bind(handle);
    vi.spyOn(handle, 'createReadStream').mockImplementation((options) => {
      const stream = createStream({ ...options, highWaterMark: 4 });
      const read = stream._read.bind(stream);
      vi.spyOn(stream, '_read').mockImplementation((size) => onRead(stream, () => read(size)));
      return stream;
    });
  };
}

async function expectRecovery(): Promise<void> {
  await Promise.all(handling);
  expect(files.opened.map((handle) => handle.fd)).toEqual([-1]);
  files.afterOpen = undefined;
  const healthy = await request('/style.css');
  expect(healthy.status).toBe(200);
  expect(healthy.body.toString()).toBe('abcdefghij');
}

function expectNotFound(response: Response): void {
  expect(response.status).toBe(404);
  expect(response.body.toString()).toBe('not found');
}

async function abortLargeRequest(headers: OutgoingHttpHeaders): Promise<void> {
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
    expect(response.headers['content-length']).toBe(String(body.length));
    expect(response.body).toEqual(body);
    await Promise.all(handling);
    expect(files.opened.map((handle) => handle.fd)).toEqual([-1]);
  });

  it.each([
    ['/', '<link rel="stylesheet" href="style.css">'],
    ['/nested/', '<p>Nested page</p>'],
    ['/nested/index.html', '<p>Nested page</p>'],
  ])('serves the index of %s', async (target, body) => {
    const response = await request(target);
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toBe('text/html; charset=utf-8');
    expect(response.body.toString()).toBe(body);
  });

  it('redirects to a same-origin directory URL and serves assets relative to it', async () => {
    const directory = path.join(root, 'example site');
    await mkdir(directory);
    const index = '<link rel="stylesheet" href="style.css">';
    await writeFile(path.join(directory, 'index.html'), index);
    await writeFile(path.join(directory, 'style.css'), 'nested stylesheet');

    const redirect = await request('//example%20site?view=1&source=%2F');
    expect(redirect.status).toBe(308);
    expect(redirect.headers.location).toBe('/example%20site/?view=1&source=%2F');
    expect(redirect.body).toHaveLength(0);
    await Promise.all(handling);
    expect(files.opened.map((handle) => handle.fd)).toEqual([-1]);

    const destination = new URL(String(redirect.headers.location), `http://127.0.0.1:${port}`);
    const page = await request(destination.pathname + destination.search);
    expect(page.status).toBe(200);
    expect(page.body.toString()).toBe(index);
    const stylesheet = await request(new URL('style.css', destination).pathname);
    expect(stylesheet.status).toBe(200);
    expect(stylesheet.body.toString()).toBe('nested stylesheet');
  });

  it('returns 404 without listing a directory without a regular index', async () => {
    expectNotFound(await request('/no-index/'));
    expectNotFound(await request('/no-index?view=1'));
    await mkdir(path.join(root, 'no-index', 'index.html'));
    expectNotFound(await request('/no-index/'));
    expectNotFound(await request('/no-index'));
  });

  it('refuses an index symlink that leaves the grant', async () => {
    await symlink(path.join(outside, 'outside.txt'), path.join(root, 'no-index', 'index.html'));
    expectNotFound(await request('/no-index/'));
    expectNotFound(await request('/no-index'));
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
    await abortLargeRequest(headers);
    expect(files.opened.map((handle) => handle.fd)).toEqual([-1]);
  });

  it.each<[OutgoingHttpHeaders, string]>([[{}, 'EIO'], [{ range: 'bytes=2-5' }, 'EACCES']])(
    'returns 500 when the first body read fails for headers %o',
    async (headers, code) => {
      controlStreamReads((stream) => { stream.destroy(Object.assign(new Error('fixture read failure'), { code })); });
      const failed = await request('/style.css', headers);
      expect(failed.status).toBe(500);
      expect(failed.body.toString()).toBe('internal error');
      expect(failed.headers['content-range']).toBeUndefined();
      await expectRecovery();
    },
  );

  it('cuts off a response when a read fails after the client receives bytes', async () => {
    const openedStream = Promise.withResolvers<ReadStream>();
    let reads = 0;
    controlStreamReads((stream, read) => {
      if (++reads === 1) read();
      else openedStream.resolve(stream);
    });

    const failed = await new Promise<{ status: number | undefined; body: string; complete: boolean }>((resolve, reject) => {
      const client = get({ host: '127.0.0.1', port, path: '/style.css', agent: false }, (response) => {
        let body = '';
        response.setEncoding('utf8');
        response.on('data', (chunk: string) => { body += chunk; });
        response.once('data', async () => {
          const stream = await openedStream.promise;
          stream.destroy(new Error('fixture read failure after the first chunk'));
        });
        response.once('close', () => resolve({ status: response.statusCode, body, complete: response.complete }));
        response.on('error', () => {});
      });
      client.on('error', reject);
    });
    expect(failed).toEqual({ status: 200, body: 'abcd', complete: false });
    await expectRecovery();
  });

  it.each([{}, { range: 'bytes=2-7' }])('returns 500 on first-read EOF for headers %o', async (headers) => {
    const file = path.join(root, 'short.css');
    await writeFile(file, 'abcdefghij');
    controlStreamReads((_stream, read) => {
      truncateSync(file, 0);
      read();
    });

    const failed = await request('/short.css', headers);
    expect(failed.status).toBe(500);
    expect(failed.body.toString()).toBe('internal error');
    expect(failed.headers['content-range']).toBeUndefined();
    await expectRecovery();
  });

  it.each([
    { headers: {}, status: 200, length: '10', body: 'abcd', size: 4 },
    { headers: { range: 'bytes=2-7' }, status: 206, length: '6', body: 'cdef', size: 6 },
  ])('cuts off a $status response when EOF follows the first chunk', async ({ headers, status, length, body, size }) => {
    const file = path.join(root, 'short.css');
    await writeFile(file, 'abcdefghij');
    const finished = vi.fn();
    server.once('request', (_request, response) => { response.once('finish', finished); });
    const nextRead = Promise.withResolvers<() => void>();
    let reads = 0;
    controlStreamReads((_stream, read) => {
      if (++reads === 1) read();
      else nextRead.resolve(read);
    });

    const failed = await new Promise<Response & { complete: boolean }>((resolve, reject) => {
      const client = get({ host: '127.0.0.1', port, path: '/short.css', headers, agent: false }, (response) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => { chunks.push(chunk); });
        response.once('data', async () => {
          const read = await nextRead.promise;
          truncateSync(file, size);
          read();
        });
        response.once('close', () => resolve({
          status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks), complete: response.complete,
        }));
        response.on('error', () => {});
      });
      client.on('error', reject);
    });
    expect(failed.status).toBe(status);
    expect(failed.headers['content-length']).toBe(length);
    expect(failed.body.toString()).toBe(body);
    expect(failed.complete).toBe(false);
    await expectRecovery();
    expect(finished).not.toHaveBeenCalled();
  });

  it('closes the stream and handle if the client aborts before the first chunk', async () => {
    const openedStream = Promise.withResolvers<ReadStream>();
    controlStreamReads((stream) => { openedStream.resolve(stream); });
    const client = get({ host: '127.0.0.1', port, path: '/style.css', agent: false });
    client.on('error', () => {});
    const stream = await openedStream.promise;
    client.destroy();

    await expectRecovery();
    expect(stream.closed).toBe(true);
  });

  it.each([['HEAD', '/style.css'], ['GET', '/empty.css']])('answers %s %s without opening a body stream', async (method, target) => {
    await writeFile(path.join(root, 'empty.css'), '');
    const createStream = vi.fn(() => { throw new Error('unexpected fixture stream'); });
    files.afterOpen = (handle) => {
      vi.spyOn(handle, 'createReadStream').mockImplementation(createStream);
    };
    const response = await request(target, {}, method);
    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(0);
    expect(createStream).not.toHaveBeenCalled();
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

describe('native selection', () => {
  it.each(['ENOENT', 'EACCES'] as const)('keeps a slashless index at 404 on native %s', async (code) => {
    const open = vi.fn(async () => -osConstants.errno[code]);
    vi.mocked(directoryConfinement).mockReturnValue({ probe: () => 1, open, rootFlags: 0 });

    const response = await request('/nested?view=1');
    expectNotFound(response);
    expect(response.headers.location).toBeUndefined();
    await Promise.all(handling);
    expect(open).toHaveBeenCalledExactlyOnceWith(expect.any(Number), 'nested/index.html');
    expect(files.paths).toEqual([root]);
    expect(files.opened.map((handle) => handle.fd)).toEqual([-1]);
  });

  it.each([
    ['EACCES', 404],
    ['ENOSYS', 500],
    ['EIO', 500],
  ] as const)('keeps %s from a native request final', async (code, status) => {
    const open = vi.fn(async () => -osConstants.errno[code]);
    vi.mocked(directoryConfinement).mockReturnValue({ probe: () => 1, open, rootFlags: 0 });

    const response = await request('/style.css');
    expect(response.status).toBe(status);
    await Promise.all(handling);
    expect(open).toHaveBeenCalledExactlyOnceWith(expect.any(Number), 'style.css/index.html');
    expect(files.paths).toEqual([root]);
    expect(files.opened.map((handle) => handle.fd)).toEqual([-1]);
  });

  it('keeps a denied regular-file open final after identifying the non-directory', async () => {
    const open = vi.fn<(fd: number, relative: string) => Promise<number>>()
      .mockResolvedValueOnce(-osConstants.errno.ENOTDIR)
      .mockResolvedValueOnce(-osConstants.errno.EACCES);
    vi.mocked(directoryConfinement).mockReturnValue({ probe: () => 1, open, rootFlags: 0 });

    expectNotFound(await request('/style.css'));
    await Promise.all(handling);
    const [[rootFd]] = open.mock.calls;
    expect(open.mock.calls).toEqual([[rootFd, 'style.css/index.html'], [rootFd, 'style.css']]);
    expect(files.paths).toEqual([root]);
    expect(files.opened.map((handle) => handle.fd)).toEqual([-1]);
  });

  it('checks the acquired root descriptor identity before calling native open', async () => {
    const open = vi.fn();
    vi.mocked(directoryConfinement).mockReturnValue({ probe: () => 1, open, rootFlags: 0 });
    files.beforeOpen = async () => {
      await rename(root, path.join(fixture, 'previous-site'));
      await mkdir(root);
    };

    expectNotFound(await request('/'));
    await Promise.all(handling);
    expect(open).not.toHaveBeenCalled();
    expect(files.opened.map((handle) => handle.fd)).toEqual([-1]);
  });
});

describe.skipIf(!nativeConfinement)('installed native confinement', () => {
  const descriptors: number[] = [];

  beforeEach(() => {
    descriptors.length = 0;
    const native = nativeConfinement!;
    vi.mocked(directoryConfinement).mockReturnValue({
      probe: native.probe,
      rootFlags: native.rootFlags,
      open: async (rootFd, relative) => {
        const fd = await native.open(rootFd, relative);
        if (fd >= 0) descriptors.push(fd);
        return fd;
      },
    });
  });

  function expectClosedDescriptors(count: number): void {
    expect(descriptors).toHaveLength(count);
    for (const fd of descriptors) expect(() => fstatSync(fd)).toThrow(/EBADF/);
    expect(files.opened).toHaveLength(1);
    expect(files.opened[0].fd).toBe(-1);
    expect(files.paths).toEqual([root]);
  }

  it('redirects a contained directory alias and closes the native index descriptor', async () => {
    await symlink('nested', path.join(root, 'directory-alias'));
    const response = await request('/directory-alias?view=1');
    expect(response.status).toBe(308);
    expect(response.headers.location).toBe('/directory-alias/?view=1');
    expect(response.body).toHaveLength(0);
    await Promise.all(handling);
    expectClosedDescriptors(1);
  });

  it.each([
    ['/', '<link rel="stylesheet" href="style.css">'],
    ['/nested/', '<p>Nested page</p>'],
    ['/directory-alias/', '<p>Nested page</p>'],
    ['/nested/file-alias.css', 'abcdefghij'],
  ])('serves %s through the granted descriptor', async (target, content) => {
    await symlink('nested', path.join(root, 'directory-alias'));
    await symlink('../style.css', path.join(root, 'nested', 'file-alias.css'));
    const response = await request(target);
    expect(response.status).toBe(200);
    expect(response.body.toString()).toBe(content);
    await Promise.all(handling);
    expectClosedDescriptors(1);
  });

  it.each(['/file-alias.txt', '/no-index/'])('refuses %s when its symlink leaves the grant', async (target) => {
    await symlink(path.join(outside, 'outside.txt'), path.join(root, 'file-alias.txt'));
    await symlink(path.join(outside, 'outside.txt'), path.join(root, 'no-index', 'index.html'));
    expectNotFound(await request(target));
    await Promise.all(handling);
    expectClosedDescriptors(0);
  });

  it('closes the native descriptor for a nonregular index', async () => {
    await mkdir(path.join(root, 'no-index', 'index.html'));
    expectNotFound(await request('/no-index/'));
    await Promise.all(handling);
    expectClosedDescriptors(1);
  });

  it('sniffs and streams a range from the native descriptor', async () => {
    const response = await request('/img/chart.svg', { range: 'bytes=2-5' });
    expect(response.status).toBe(206);
    expect(response.headers['content-type']).toBe('image/png');
    expect(response.body).toEqual(png.subarray(2, 6));
    await Promise.all(handling);
    expectClosedDescriptors(1);
  });

  it('closes the native descriptor after the client aborts', async () => {
    await abortLargeRequest({ range: 'bytes=0-' });
    expectClosedDescriptors(1);
  });
});
