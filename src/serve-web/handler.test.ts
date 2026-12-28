import { chmod, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { request, type Server } from 'node:http';
import { type AddressInfo, connect } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { run } from './run.js';

let base: string;
let site: string;
let server: Server | undefined;
let output: string[];

async function start(): Promise<string> {
  output = [];
  server = await run([site, '0'], { write: (text) => { output.push(text); }, exit: () => {} });
  return `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
}

function get(url: string, init?: RequestInit): Promise<Response> {
  return fetch(url, { redirect: 'manual', ...init });
}

async function text(url: string): Promise<string> {
  const response = await get(url);
  return response.text();
}

async function status(url: string): Promise<number> {
  const response = await get(url);
  await response.arrayBuffer();
  return response.status;
}

function rawGet(target: string): Promise<{ status: number; body: string; location: string | undefined }> {
  const { port } = server!.address() as AddressInfo;
  return new Promise((resolve, reject) => {
    request({ host: '127.0.0.1', port, path: target }, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk: string) => { body += chunk; });
      response.on('end', () => { resolve({ status: response.statusCode ?? 0, body, location: response.headers.location }); });
    }).on('error', reject).end();
  });
}

function rawExchange(requestText: string): Promise<string> {
  const { port } = server!.address() as AddressInfo;
  return new Promise((resolve, reject) => {
    let reply = '';
    const socket = connect(port, '127.0.0.1', () => { socket.write(requestText); });
    socket.setEncoding('utf8');
    socket.on('data', (chunk: string) => { reply += chunk; });
    socket.on('close', () => { resolve(reply); });
    socket.on('error', reject);
  });
}

async function header(url: string, name: string): Promise<string | null> {
  const response = await get(url);
  await response.arrayBuffer();
  return response.headers.get(name);
}

beforeEach(async () => {
  base = await mkdtemp(path.join(os.tmpdir(), 'serve-web-'));
  site = path.join(base, 'site');
  await mkdir(site);
});

afterEach(async () => {
  const closed = new Promise((resolve) => (server ? server.close(resolve) : resolve(undefined)));
  // `fetch` keeps its connections alive, and `close` would otherwise wait for them to go idle.
  server?.closeAllConnections();
  await closed;
  server = undefined;
  await rm(base, { recursive: true, force: true });
});

describe('serving files', () => {
  it('names a table type without regard to letter case, and bytes for an unknown extension', async () => {
    await writeFile(path.join(site, 'page.HTML'), '<p>hi</p>');
    await writeFile(path.join(site, 'blob.xyz'), 'raw');
    const url = await start();
    const page = await get(`${url}/page.HTML`);
    expect(page.status).toBe(200);
    expect(page.headers.get('content-type')).toBe('text/html');
    expect(await page.text()).toBe('<p>hi</p>');
    expect(await header(`${url}/blob.xyz`, 'content-type')).toBe('application/octet-stream');
  });

  it('serves index.html before index.htm', async () => {
    await writeFile(path.join(site, 'index.html'), 'html');
    await writeFile(path.join(site, 'index.htm'), 'htm');
    const url = await start();
    expect(await text(`${url}/`)).toBe('html');
    await rm(path.join(site, 'index.html'));
    expect(await text(`${url}/`)).toBe('htm');
  });

  it('redirects a directory without its trailing slash, keeping the query', async () => {
    await mkdir(path.join(site, 'sub'));
    const url = await start();
    const response = await get(`${url}/sub?x=1`);
    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe('/sub/?x=1');
  });

  it('answers HEAD with the GET headers and no body', async () => {
    await writeFile(path.join(site, 'a.txt'), 'hello');
    const url = await start();
    const response = await get(`${url}/a.txt`, { method: 'HEAD' });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-length')).toBe('5');
    expect(response.headers.get('content-type')).toBe('text/plain');
    expect(await response.text()).toBe('');
  });

  it('sends no Last-Modified and ignores If-Modified-Since', async () => {
    await writeFile(path.join(site, 'a.txt'), 'hello');
    const url = await start();
    const response = await get(`${url}/a.txt`, { headers: { 'If-Modified-Since': 'Fri, 01 Jan 2100 00:00:00 GMT' } });
    expect(response.status).toBe(200);
    expect(response.headers.get('last-modified')).toBeNull();
    expect(await response.text()).toBe('hello');
  });
});

describe('the listing', () => {
  it('shows python\'s page, sorted without case, with escaped names and no links or dot-names', async () => {
    await mkdir(path.join(site, 'Beta'));
    await writeFile(path.join(site, 'alpha & <b>.txt'), '');
    await writeFile(path.join(site, 'gamma.txt'), '');
    await writeFile(path.join(site, '.env'), 'secret');
    await symlink(path.join(site, 'gamma.txt'), path.join(site, 'link.txt'));
    const url = await start();
    const response = await get(`${url}/`);
    expect(response.headers.get('content-type')).toBe('text/html; charset=utf-8');
    const body = await response.text();
    expect(body).toContain('<title>Directory listing for /</title>\n</head>');
    expect(body).toContain('<body>\n<h1>Directory listing for /</h1>\n<hr>\n<ul>\n'
      + '<li><a href="alpha%20%26%20%3Cb%3E.txt">alpha &amp; &lt;b&gt;.txt</a></li>\n'
      + '<li><a href="Beta/">Beta/</a></li>\n'
      + '<li><a href="gamma.txt">gamma.txt</a></li>\n</ul>\n<hr>\n</body>\n</html>\n');
    expect(body).not.toContain('.env');
    expect(body).not.toContain('link.txt');
  });
});

describe('errors', () => {
  it('answers a missing path with python\'s 404 page and logs the error line first', async () => {
    const url = await start();
    const response = await get(`${url}/missing.html`);
    expect(response.status).toBe(404);
    const body = await response.text();
    expect(body).toContain('<title>Error response</title>');
    expect(body).toContain('<p>Error code: 404</p>');
    expect(body).toContain('<p>Message: File not found.</p>');
    expect(body).toContain('<p>Error code explanation: 404 - Nothing matches the given URI.</p>');
    expect(output.at(-2)).toMatch(/^127\.0\.0\.1 - - \[.+\] code 404, message File not found\n$/);
    expect(output.at(-1)).toMatch(/^127\.0\.0\.1 - - \[.+\] "GET \/missing\.html HTTP\/1\.1" 404 -\n$/);
  });

  it('answers POST with 501 and the unsupported-method message, logged', async () => {
    const url = await start();
    const response = await get(`${url}/`, { method: 'POST', body: 'x' });
    expect(response.status).toBe(501);
    const body = await response.text();
    expect(body).toContain('<p>Message: Unsupported method (\'POST\').</p>');
    expect(body).toContain('<p>Error code explanation: 501 - Server does not support this operation.</p>');
    expect(output.join('')).toContain('code 501, message Unsupported method (\'POST\')');
  });

  it('answers CONNECT with 501 and the unsupported-method message, logged', async () => {
    await start();
    const reply = await rawExchange('CONNECT example.com:443 HTTP/1.1\r\nHost: example.com:443\r\n\r\n');
    const [head, body] = reply.split('\r\n\r\n');
    expect(head).toMatch(/^HTTP\/1\.1 501 Not Implemented\r\n/);
    expect(head).toContain('\r\nConnection: close');
    expect(head).toContain('\r\nContent-Type: text/html;charset=utf-8');
    expect(head).toContain(`\r\nContent-Length: ${Buffer.byteLength(body)}`);
    expect(body).toContain('<p>Message: Unsupported method (\'CONNECT\').</p>');
    expect(output.at(-2)).toMatch(/^127\.0\.0\.1 - - \[.+\] code 501, message Unsupported method \('CONNECT'\)\n$/);
    expect(output.at(-1)).toMatch(/^127\.0\.0\.1 - - \[.+\] "CONNECT example\.com:443 HTTP\/1\.1" 501 -\n$/);
  });

  it('answers a method name the parser does not know with a bare 400 and no log line', async () => {
    await start();
    const logged = output.length;
    const reply = await rawExchange('FOO / HTTP/1.1\r\nHost: localhost\r\n\r\n');
    expect(reply).toMatch(/^HTTP\/1\.1 400 /);
    expect(output).toHaveLength(logged);
  });

  it('answers a file requested with a trailing slash with 404', async () => {
    await writeFile(path.join(site, 'a.txt'), 'hello');
    const url = await start();
    expect(await status(`${url}/a.txt/`)).toBe(404);
  });

  it.skipIf(typeof process.getuid === 'function' && process.getuid() === 0)('answers an unreadable file and an unlistable directory with python\'s messages', async () => {
    await writeFile(path.join(site, 'locked.txt'), 'x');
    await chmod(path.join(site, 'locked.txt'), 0o000);
    await mkdir(path.join(site, 'closed'));
    await chmod(path.join(site, 'closed'), 0o300);
    const url = await start();
    const file = await get(`${url}/locked.txt`);
    expect(file.status).toBe(404);
    expect(await file.text()).toContain('<p>Message: File not found.</p>');
    const directory = await get(`${url}/closed/`);
    expect(directory.status).toBe(404);
    expect(await directory.text()).toContain('<p>Message: No permission to list directory.</p>');
    await chmod(path.join(site, 'closed'), 0o700);
  });
});

describe('refusals', () => {
  it('refuses a symbolic link at any component, inside or outside, and never reads its target', async () => {
    await writeFile(path.join(site, 'inside.txt'), 'inside');
    await writeFile(path.join(base, 'outside.txt'), 'outside');
    await mkdir(path.join(site, 'real'));
    await writeFile(path.join(site, 'real', 'page.txt'), 'page');
    await symlink(path.join(site, 'inside.txt'), path.join(site, 'in-link.txt'));
    await symlink(path.join(base, 'outside.txt'), path.join(site, 'out-link.txt'));
    await symlink(path.join(site, 'real'), path.join(site, 'dir-link'));
    const url = await start();
    for (const target of ['/in-link.txt', '/out-link.txt', '/dir-link/page.txt', '/dir-link/']) {
      const response = await get(`${url}${target}`);
      expect(response.status, `status for ${target}`).toBe(404);
      const body = await response.text();
      expect(body).toContain('<p>Message: File not found.</p>');
      expect(body).not.toMatch(/inside|outside|page$/);
    }
  });

  it('treats a linked index file as absent and lists the directory', async () => {
    await writeFile(path.join(base, 'secret.html'), 'secret');
    await symlink(path.join(base, 'secret.html'), path.join(site, 'index.html'));
    const url = await start();
    const body = await text(`${url}/`);
    expect(body).toContain('Directory listing for /');
    expect(body).not.toContain('secret');
  });

  it('refuses every dot-name component', async () => {
    await writeFile(path.join(site, '.env'), 'secret');
    await mkdir(path.join(site, '.git'));
    await writeFile(path.join(site, '.git', 'config'), 'secret');
    await mkdir(path.join(site, 'sub', '.hidden'), { recursive: true });
    await writeFile(path.join(site, 'sub', '.hidden', 'page.html'), 'secret');
    const url = await start();
    for (const target of ['/.env', '/.git/config', '/sub/.hidden/page.html', '/%2eenv']) {
      const response = await get(`${url}${target}`);
      expect(response.status, `status for ${target}`).toBe(404);
      expect(await response.text()).not.toContain('secret');
    }
  });

  it('keeps a path with .. inside the served directory', async () => {
    await writeFile(path.join(base, 'outside.txt'), 'outside');
    await start();
    for (const target of ['/../outside.txt', '/%2e%2e/outside.txt', '/sub/..%2f..%2foutside.txt', '/%2E%2E%2Foutside.txt']) {
      const response = await rawGet(target);
      expect(response.status, `status for ${target}`).toBe(404);
      expect(response.body, `body for ${target}`).not.toContain('outside');
      expect(output.at(-1), `log line for ${target}`).toContain(`"GET ${target} HTTP/1.1" 404 -`);
    }
  });

  it('never redirects a // target to another host', async () => {
    await start();
    const response = await rawGet('//evil.example/%2f..');
    expect(response.status).toBe(301);
    expect(response.location).toBe('/evil.example/%2f../');
    expect(output.at(-1)).toContain('"GET //evil.example/%2f.. HTTP/1.1" 301 -');
  });
});
