import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Duplex } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { contentType } from './content-type.js';
import { errorMessage, logLine, requestMessage } from './log.js';
import { errorPage, listingPage, statusPhrase } from './pages.js';
import { indexFile, listingEntries, resolveTarget } from './target.js';
import { normalizedTarget, targetPath, translatePath, unquote } from './translate-path.js';

// The request handler: CPython's `SimpleHTTPRequestHandler` for `GET` and `HEAD` (`send_head`), with
// conditional GET left out and symbolic links and dot-names refused, and its `501` for every other
// method. Each response is logged as python logs it, an error line first for an error status.

export type Write = (text: string) => void;

const NOT_FOUND = 'File not found';
const NO_FOLLOW = constants.O_NOFOLLOW ?? 0;

type Exchange = {
  request: IncomingMessage;
  response: ServerResponse;
  target: string;
  write: Write;
};

function log(exchange: Exchange, message: string): void {
  const address = exchange.request.socket.remoteAddress ?? '-';
  exchange.write(logLine(address, message, new Date()));
}

function requestLine(exchange: Exchange): string {
  const { request } = exchange;
  return `${request.method ?? ''} ${request.url ?? ''} HTTP/${request.httpVersion}`;
}

function sendHead(exchange: Exchange, status: number, headers: Record<string, string | number>): void {
  log(exchange, requestMessage(requestLine(exchange), status));
  exchange.response.writeHead(status, headers);
}

function sendBody(exchange: Exchange, body: string | Buffer): void {
  exchange.response.end(exchange.request.method === 'HEAD' ? undefined : body);
}

function sendError(exchange: Exchange, status: number, message = statusPhrase(status)): void {
  log(exchange, errorMessage(status, message));
  const body = Buffer.from(errorPage(status, message), 'utf8');
  sendHead(exchange, status, { Connection: 'close', 'Content-Type': 'text/html;charset=utf-8', 'Content-Length': body.length });
  sendBody(exchange, body);
}

async function sendListing(exchange: Exchange, directory: string): Promise<void> {
  let entries;
  try {
    entries = await listingEntries(directory);
  } catch {
    sendError(exchange, 404, 'No permission to list directory');
    return;
  }
  const body = Buffer.from(listingPage(unquote(targetPath(exchange.target)), entries), 'utf8');
  sendHead(exchange, 200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': body.length });
  sendBody(exchange, body);
}

async function sendFile(exchange: Exchange, filePath: string): Promise<void> {
  let handle;
  try {
    handle = await open(filePath, constants.O_RDONLY | NO_FOLLOW);
  } catch {
    sendError(exchange, 404, NOT_FOUND);
    return;
  }
  const stats = await handle.stat();
  sendHead(exchange, 200, { 'Content-Type': contentType(filePath), 'Content-Length': stats.size });
  if (exchange.request.method === 'HEAD') {
    await handle.close();
    exchange.response.end();
    return;
  }
  await pipeline(handle.createReadStream(), exchange.response);
}

function redirectToDirectory(exchange: Exchange): void {
  const [beforeQuery, ...query] = exchange.target.split('#', 1)[0].split('?');
  const location = `${beforeQuery}/${query.length > 0 ? `?${query.join('?')}` : ''}`;
  sendHead(exchange, 301, { Location: location, 'Content-Length': 0 });
  exchange.response.end();
}

function endsWithSlash(urlPath: string): boolean {
  return urlPath.endsWith('/') || urlPath.toLowerCase().endsWith('%2f');
}

async function sendHeadOrGet(exchange: Exchange, root: string): Promise<void> {
  const translated = translatePath(exchange.target);
  const target = translated.refused ? undefined : await resolveTarget(root, translated.words);
  if (target === undefined) {
    sendError(exchange, 404, NOT_FOUND);
    return;
  }
  if (target.kind === 'file') {
    if (translated.trailingSlash) sendError(exchange, 404, NOT_FOUND);
    else await sendFile(exchange, target.path);
    return;
  }
  if (!endsWithSlash(targetPath(exchange.target))) {
    redirectToDirectory(exchange);
    return;
  }
  const index = await indexFile(target.path);
  await (index === undefined ? sendListing(exchange, target.path) : sendFile(exchange, index));
}

async function handle(exchange: Exchange, root: string): Promise<void> {
  const method = exchange.request.method ?? '';
  if (method !== 'GET' && method !== 'HEAD') {
    sendError(exchange, 501, `Unsupported method ('${method}')`);
    return;
  }
  try {
    await sendHeadOrGet(exchange, root);
  } catch {
    if (exchange.response.headersSent) exchange.response.destroy();
    else sendError(exchange, 500);
  }
}

// `node:http` routes `CONNECT` to the server's `connect` event with a bare socket, so its `501` is
// written by hand, with the same lines, headers, and page `sendError` gives every other method.
export function connectHandler(write: Write) {
  return (request: IncomingMessage, socket: Duplex): void => {
    const address = request.socket.remoteAddress ?? '-';
    const message = "Unsupported method ('CONNECT')";
    write(logLine(address, errorMessage(501, message), new Date()));
    write(logLine(address, requestMessage(`CONNECT ${request.url ?? ''} HTTP/${request.httpVersion}`, 501), new Date()));
    const body = Buffer.from(errorPage(501, message), 'utf8');
    const head = [
      `HTTP/1.1 501 ${statusPhrase(501)}`,
      `Date: ${new Date().toUTCString()}`,
      'Connection: close',
      'Content-Type: text/html;charset=utf-8',
      `Content-Length: ${body.length}`,
    ];
    socket.end(Buffer.concat([Buffer.from(`${head.join('\r\n')}\r\n\r\n`, 'latin1'), body]));
  };
}

export function requestHandler(root: string, write: Write) {
  return async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    await handle({ request, response, target: normalizedTarget(request.url ?? '/'), write }, root);
  };
}
