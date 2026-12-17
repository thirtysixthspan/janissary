import type { IncomingMessage, ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { containedAbsolute } from './path-containment.js';
import { servedContentType } from './open/content-type.js';
import { serveOpenFile } from './open/route.js';
import { originAllowed, tokenFromReq as tokenFromRequest, tokenMatches } from './security.js';
import { extensionContentType } from './open/extension-types.js';

// Applied to every HTTP response: defence-in-depth for the XSS path and token leak.
const SECURITY_HEADERS = {
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; frame-src https: http:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
} as const;

export type StaticFileServerOptions = {
  // The built web UI's directory. Unknown paths fall back to its `index.html`, which is what makes
  // an SPA route and a missing asset answer the same way.
  webDir: string;
  // The session token, which is what the `/open/<id>` route is guarded by.
  token: string;
  // The controller's allow-list lookup: a file id resolves to a path or to nothing, so an arbitrary
  // local path is never reachable through the route.
  openFilePath: (id: string) => string | undefined;
  // Whether the reference is held by a plain-text editor tab, which is what decides the serve-time
  // text recheck; absent for callers that serve only non-editor references.
  openFileIsEditor?: (id: string) => boolean;
};

// Everything the app answers over HTTP: the web UI's own bundle, and a file the app opened, served
// by id from the controller's allow-list. Separated from the server that wires it up so the content
// types and the security headers live beside what they govern rather than inside the boot sequence.
export function staticFileServer(options: StaticFileServerOptions) {
  const root = path.resolve(options.webDir);
  return async (request: IncomingMessage, res: ServerResponse): Promise<void> => {
    if (!originAllowed(request)) { res.writeHead(403).end('forbidden'); return; }
    const urlPath = new URL(request.url ?? '/', 'http://localhost').pathname;
    // A file explicitly opened in the app (`open <file>`). Guarded by the session token and served
    // only from the controller's allow-list — an arbitrary local path is never reachable.
    if (urlPath.startsWith('/open/')) {
      if (!tokenMatches(options.token, tokenFromRequest(request))) { res.writeHead(403).end('forbidden'); return; }
      const id = decodeURIComponent(urlPath.slice('/open/'.length));
      const filePath = options.openFilePath(id);
      if (!filePath) { res.writeHead(404).end('not found'); return; }
      const extensionType = extensionContentType(path.extname(filePath).toLowerCase());
      await serveOpenFile(request, res, filePath, {
        ...SECURITY_HEADERS,
        'content-type': await servedContentType(filePath, extensionType),
      }, options.openFileIsEditor?.(id) ?? false);
      return;
    }
    // Resolve within webDir; fall back to index.html for SPA routes / unknown assets.
    const rel = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, '').replace(/^\/+/, '');
    let file = path.resolve(root, rel || 'index.html');
    if (!containedAbsolute(root, file)) file = path.join(root, 'index.html');
    let body: Buffer;
    try {
      body = await readFile(file);
    } catch {
      try { body = await readFile(path.join(root, 'index.html')); file = 'index.html'; }
      catch { res.writeHead(404).end('not found'); return; }
    }
    res.writeHead(200, { ...SECURITY_HEADERS, 'content-type': extensionContentType(path.extname(file)) });
    res.end(body);
  };
}
