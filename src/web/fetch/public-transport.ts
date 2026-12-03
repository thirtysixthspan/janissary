import {
  request as httpRequest,
  type ClientRequest,
  type IncomingMessage,
  type OutgoingHttpHeaders,
  type RequestOptions,
} from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP, type LookupFunction } from 'node:net';
import { Readable } from 'node:stream';
import { ProviderRequestError } from '../providers/contract.js';
import { isExcludedAddress } from './public-addresses.js';
import {
  isPublicFetchDestination,
  PUBLIC_FETCH_REFUSAL,
  resolveHostAddresses,
  type DestinationResolver,
} from './public-destination.js';

export type PublicRequest = (url: URL, options: RequestOptions) => ClientRequest;

export type CreatePublicFetchDeps = {
  resolve?: DestinationResolver;
  request?: PublicRequest;
};

function hostOf(url: URL): string {
  const host = url.hostname;
  return host.startsWith('[') ? host.slice(1, -1) : host;
}

function outgoingHeaders(headers: HeadersInit | undefined): OutgoingHttpHeaders | undefined {
  if (headers === undefined) return undefined;
  if (headers instanceof Headers) return Object.fromEntries(headers.entries());
  if (Array.isArray(headers)) return Object.fromEntries(headers);
  return headers;
}

function requestedFamily(family: number | string | undefined): number {
  if (family === 'IPv4') return 4;
  if (family === 'IPv6') return 6;
  return typeof family === 'number' ? family : 0;
}

function guardedLookup(resolve: DestinationResolver, hostname: string): LookupFunction {
  return (_hostname, options, callback) => {
    void (async () => {
      let answers: readonly string[];
      try {
        answers = await resolve(hostname);
      } catch (error) {
        callback(error as NodeJS.ErrnoException, '', 0);
        return;
      }
      if (answers.length === 0 || answers.some((answer) => isExcludedAddress(answer))) {
        callback(new ProviderRequestError(PUBLIC_FETCH_REFUSAL), '', 0);
        return;
      }
      const requested = requestedFamily(options.family);
      const selected = answers
        .map((address) => ({ address, family: isIP(address) === 6 ? 6 : 4 }))
        .filter((entry) => requested === 0 || entry.family === requested);
      if (selected.length === 0) {
        callback(new Error('no address of the requested family'), '', 0);
        return;
      }
      if (options.all === true) {
        callback(null, selected, 0);
        return;
      }
      const first = selected[0];
      if (first === undefined) {
        callback(new Error('no address of the requested family'), '', 0);
        return;
      }
      callback(null, first.address, first.family);
    })();
  };
}

const NO_BODY_STATUSES = new Set([204, 205, 304]);

function toResponse(message: IncomingMessage): Response {
  const headers = new Headers();
  for (const [name, value] of Object.entries(message.headers)) {
    if (value === undefined) continue;
    const values = Array.isArray(value) ? value : [value];
    for (const item of values) headers.append(name, item);
  }
  const status = message.statusCode ?? 200;
  const body = NO_BODY_STATUSES.has(status)
    ? null
    : Readable.toWeb(message) as BodyInit;
  return new Response(body, { status, statusText: message.statusMessage, headers });
}

function nodeRequest(url: URL, options: RequestOptions): ClientRequest {
  const send = url.protocol === 'https:' ? httpsRequest : httpRequest;
  return send(url, options);
}

export function createPublicFetch(deps: CreatePublicFetchDeps = {}): typeof fetch {
  const resolve = deps.resolve ?? resolveHostAddresses;
  const request = deps.request ?? nodeRequest;
  return async (input, init) => {
    const value = String(input);
    if (!(await isPublicFetchDestination(value, resolve))) {
      throw new ProviderRequestError(PUBLIC_FETCH_REFUSAL);
    }
    const url = new URL(value);
    const hostname = hostOf(url);
    const options: RequestOptions = {
      method: init?.method ?? 'GET',
      headers: outgoingHeaders(init?.headers),
      lookup: guardedLookup(resolve, hostname),
      ...(url.protocol === 'https:' && { servername: hostname }),
    };
    return await new Promise<Response>((resolveResponse, rejectResponse) => {
      if (init?.signal?.aborted === true) {
        rejectResponse(init.signal.reason);
        return;
      }
      let handle: ClientRequest;
      try {
        handle = request(url, options);
      } catch (error) {
        rejectResponse(error);
        return;
      }
      const abort = () => handle.destroy(init?.signal?.reason);
      init?.signal?.addEventListener('abort', abort, { once: true });
      handle.on('error', (error: Error) => {
        init?.signal?.removeEventListener('abort', abort);
        rejectResponse(error);
      });
      handle.on('response', (message: IncomingMessage) => {
        init?.signal?.removeEventListener('abort', abort);
        resolveResponse(toResponse(message));
      });
      handle.end();
    });
  };
}
