import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { servedContentType } from '../open/content-type.js';
import { extensionContentType } from '../open/extension-types.js';
import { serveOpenFile } from '../open/route.js';
import { originAllowed } from '../security.js';
import { openDirectoryRequestFile, parseDirectoryRequestPath, type DirectoryGrant } from './request-path.js';

const FILE_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

const NOT_FOUND_CODES = new Set(['ENOENT', 'ENOTDIR', 'ELOOP', 'EACCES', 'EPERM']);

function answerFailure(res: ServerResponse, error: unknown): void {
  if (res.destroyed) return;
  if (res.headersSent) {
    res.destroy();
    return;
  }
  if (error instanceof Error && 'code' in error && typeof error.code === 'string' && NOT_FOUND_CODES.has(error.code)) {
    res.writeHead(404).end('not found');
    return;
  }
  res.writeHead(500).end('internal error');
}

export function createDirectoryRequestHandler(directory: DirectoryGrant) {
  const grant = { ...directory };
  return async (request: IncomingMessage, res: ServerResponse): Promise<void> => {
    if (!originAllowed(request)) {
      res.writeHead(403).end('forbidden');
      return;
    }
    const target = parseDirectoryRequestPath(request.url);
    if (typeof target === 'number') {
      res.writeHead(target).end(target === 400 ? 'bad request' : 'not found');
      return;
    }

    let file: Awaited<ReturnType<typeof openDirectoryRequestFile>>;
    try {
      file = await openDirectoryRequestFile(grant, target.relative);
      if (!file) {
        res.writeHead(404).end('not found');
        return;
      }
      try {
        if (res.destroyed) return;
        if (file.isIndex && target.directoryLocation) {
          res.writeHead(308, { ...FILE_HEADERS, Location: target.directoryLocation }).end();
          return;
        }
        const extensionType = extensionContentType(path.extname(file.name).toLowerCase());
        const contentType = await servedContentType(file.handle, extensionType);
        await serveOpenFile(request, res, file, { ...FILE_HEADERS, 'content-type': contentType });
      } finally {
        await file.handle.close();
      }
    } catch (error) {
      answerFailure(res, file ? undefined : error);
    }
  };
}
