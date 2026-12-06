import type { AuthInfo } from '@modelcontextprotocol/server';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { bearerToken, originAllowed, tokenMatches } from '../security.js';

export type NodeHandler = (request: IncomingMessage, response: ServerResponse) => Promise<void>;

export type ScopedBearer = { token: string; sourceId: string };
export type ScopedBearers = ReadonlyMap<string, ScopedBearer>;

type AuthedRequest = IncomingMessage & { auth?: AuthInfo & { sourceId: string } };

function scopedBearerFor(scoped: ScopedBearers, provided: string): ScopedBearer | undefined {
  for (const entry of scoped.values()) {
    if (tokenMatches(entry.token, provided)) return entry;
  }
  return undefined;
}

function isJsonPost(request: IncomingMessage): boolean {
  if (request.method !== 'POST') return true;
  const contentType = request.headers['content-type'];
  return contentType?.split(';', 1)[0]?.trim().toLowerCase() === 'application/json';
}

export function guard(handler: NodeHandler, token: string, scoped?: ScopedBearers): NodeHandler {
  return async (request, response) => {
    if (!originAllowed(request)) {
      response.writeHead(403);
      response.end('Forbidden');
      return;
    }
    const provided = bearerToken(request);
    if (!tokenMatches(token, provided)) {
      const match = provided === null || scoped === undefined ? undefined : scopedBearerFor(scoped, provided);
      if (match === undefined) {
        response.writeHead(401);
        response.end('Unauthorized');
        return;
      }
      (request as AuthedRequest).auth = {
        token: match.token,
        clientId: match.sourceId,
        scopes: [],
        sourceId: match.sourceId,
      };
    }
    if (!isJsonPost(request)) {
      response.writeHead(415);
      response.end('Unsupported Media Type');
      return;
    }
    await handler(request, response);
  };
}
