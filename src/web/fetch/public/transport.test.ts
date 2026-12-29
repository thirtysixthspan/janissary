import type { ClientRequest, IncomingMessage, RequestOptions } from 'node:http';
import { IncomingMessage as Message } from 'node:http';
import { Socket } from 'node:net';
import { describe, expect, it, vi } from 'vitest';
import type { BrowserProfile } from '../../../user-agent.js';
import { ProviderRequestError } from '../../../provider-attempts/contract.js';
import { LOCAL_MAX_BODY_BYTES, readCappedBody } from '../../providers/local-body.js';
import { createLocalProvider } from '../../providers/local.js';
import { acceptedContentType, decodeBody } from '../../providers/local-rules.js';
import { PUBLIC_FETCH_REFUSAL } from './destination.js';
import { createPublicFetch, type PublicRequest } from './transport.js';

const PROFILE: BrowserProfile = {
  userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/149.0.0.0 Safari/537.36',
  platform: 'macOS',
  locale: 'en-GB',
  timezoneId: 'Europe/London',
  viewport: { width: 1440, height: 900 },
};

const PUBLIC_ADDRESS = '93.184.216.34';

type Recorded = { url: URL; options: RequestOptions };

type Responder = (record: Recorded) => IncomingMessage | Promise<IncomingMessage>;

function incoming(body: string, headers: Record<string, string>, status = 200): IncomingMessage {
  const message = new Message(new Socket());
  message.statusCode = status;
  message.statusMessage = status === 200 ? 'OK' : 'Found';
  message.headers = headers;
  for (const chunk of [body, null]) message.push(chunk);
  return message;
}

function harness(
  answers: readonly string[] | ((call: number) => readonly string[]),
  respond: Responder,
) {
  const calls: Recorded[] = [];
  const handles: { end: ReturnType<typeof vi.fn>; destroy: ReturnType<typeof vi.fn> }[] = [];
  let resolveCalls = 0;
  const resolve = vi.fn(async () => {
    const current = typeof answers === 'function' ? answers(resolveCalls) : answers;
    resolveCalls += 1;
    return current;
  });
  const request: PublicRequest = (url, options) => {
    const record = { url, options };
    calls.push(record);
    const events = new EventTarget();
    const emit = (event: string, detail: unknown) => {
      events.dispatchEvent(new CustomEvent(event, { detail }));
    };
    const destroy = vi.fn((error?: Error) => {
      queueMicrotask(() => emit('error', error ?? new Error('request destroyed')));
    });
    const handle = {
      on: (event: string, listener: (...args: unknown[]) => void) => {
        events.addEventListener(event, ((native: Event) => {
          listener((native as CustomEvent).detail);
        }) as EventListener);
        return handle;
      },
      setHeader: vi.fn(),
      end: vi.fn(() => {
        void Promise.try(() => respond(record)).then(
          (message) => emit('response', message),
          (error) => emit('error', error),
        );
      }),
      destroy,
    };
    handles.push(handle);
    return handle as unknown as ClientRequest;
  };
  return { guarded: createPublicFetch({ resolve, request }), calls, handles, resolve };
}

async function runLookup(options: RequestOptions, all = true): Promise<string[]> {
  const lookup = options.lookup;
  if (lookup === undefined) throw new Error('the request has no connection lookup');
  return await new Promise<string[]>((resolveLookup, rejectLookup) => {
    lookup('example.com', { all }, (error, addresses) => {
      if (error !== null) {
        rejectLookup(error);
        return;
      }
      resolveLookup(Array.isArray(addresses) ? addresses.map((entry) => entry.address) : [addresses]);
    });
  });
}

describe('createPublicFetch', () => {
  it('checks the URL before any request is issued', async () => {
    const { guarded, calls, resolve } = harness([PUBLIC_ADDRESS], () => incoming('ok', {}));

    await expect(guarded('http://127.0.0.1/')).rejects.toBeInstanceOf(ProviderRequestError);
    await expect(guarded('http://127.0.0.1/')).rejects.toThrow(PUBLIC_FETCH_REFUSAL);
    expect(calls).toHaveLength(0);
    expect(resolve).not.toHaveBeenCalled();
  });

  it('refuses a NAT64 literal before any request is issued', async () => {
    const { guarded, calls, resolve } = harness([PUBLIC_ADDRESS], () => incoming('ok', {}));

    await expect(guarded('http://[64:ff9b::7f00:1]/')).rejects.toBeInstanceOf(ProviderRequestError);
    await expect(guarded('http://[64:ff9b::a00:1]/')).rejects.toThrow(PUBLIC_FETCH_REFUSAL);
    expect(calls).toHaveLength(0);
    expect(resolve).not.toHaveBeenCalled();
  });

  it('pins the socket to a validated address and keeps the hostname for TLS', async () => {
    let pinned: string[] = [];
    const { guarded, calls } = harness([PUBLIC_ADDRESS], async ({ options }) => {
      pinned = await runLookup(options);
      expect(options.servername).toBe('example.com');
      return incoming('ok', { 'content-type': 'text/plain', 'content-length': '2' });
    });

    const response = await guarded('https://example.com/page', {
      headers: { 'X-Test': 'yes' },
      redirect: 'manual',
    });

    expect(pinned).toEqual([PUBLIC_ADDRESS]);
    expect(calls[0]?.url.href).toBe('https://example.com/page');
    expect(calls[0]?.options.headers).toEqual({ 'X-Test': 'yes' });
    expect(response.status).toBe(200);
  });

  it('answers a single-address connection lookup with one validated address', async () => {
    let pinned: string[] = [];
    const { guarded } = harness([PUBLIC_ADDRESS], async ({ options }) => {
      pinned = await runLookup(options, false);
      return incoming('ok', {});
    });

    await guarded('https://example.com/');

    expect(pinned).toEqual([PUBLIC_ADDRESS]);
  });

  it('refuses when the connection lookup turns to an excluded address', async () => {
    const { guarded, calls, resolve } = harness(
      (call) => (call === 1 ? ['127.0.0.1'] : [PUBLIC_ADDRESS]),
      async ({ options }) => {
        await runLookup(options);
        return incoming('unreachable', {});
      },
    );

    await expect(guarded('https://example.com/')).rejects.toThrow(PUBLIC_FETCH_REFUSAL);
    expect(resolve).toHaveBeenCalledTimes(2);
    expect(calls).toHaveLength(1);
  });

  it('stops a followed redirect when its connection lookup turns to an excluded address', async () => {
    const { guarded, calls } = harness(
      (call) => (call === 3 ? ['127.0.0.1'] : [PUBLIC_ADDRESS]),
      async ({ url, options }) => {
        await runLookup(options);
        if (url.pathname === '/start') return incoming('', { location: '/next' }, 302);
        return incoming('final', { 'content-type': 'text/plain' });
      },
    );
    const local = createLocalProvider({ profile: () => PROFILE });

    const result = local.fetch(
      { url: 'https://example.com/start', format: 'markdown', timeoutMs: 30_000 },
      { apiKey: '', fetch: guarded },
    );

    await expect(result).rejects.toThrow('Web fetch: only public HTTP(S) URLs are allowed');
    expect(calls).toHaveLength(2);
  });

  it('returns a streamed Response whose headers and body satisfy the local checks', async () => {
    const body = '<p>hi</p>';
    const { guarded } = harness([PUBLIC_ADDRESS], () =>
      incoming(body, { 'content-type': 'text/html', 'content-length': String(body.length) }),
    );

    const response = await guarded('https://example.com/', { headers: {} });

    expect(response.body).toBeInstanceOf(ReadableStream);
    expect(response.headers.get('content-type')).toBe('text/html');
    expect(response.headers.get('content-length')).toBe(String(body.length));
    expect(acceptedContentType(response.headers.get('content-type'))).toBe('text/html');
    const bytes = await readCappedBody(response, LOCAL_MAX_BODY_BYTES);
    expect(decodeBody(bytes, response.headers.get('content-type'))).toBe(body);
  });

  it('aborts the request with the caller signal', async () => {
    const controller = new AbortController();
    const { guarded, calls, handles } = harness(
      [PUBLIC_ADDRESS],
      () => new Promise<IncomingMessage>(() => {}),
    );

    const pending = guarded('https://example.com/', { signal: controller.signal });
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    controller.abort();

    await expect(pending).rejects.toBe(controller.signal.reason);
    expect(handles[0]?.destroy).toHaveBeenCalledWith(controller.signal.reason);
  });

  it('refuses an already aborted signal before opening a request', async () => {
    const controller = new AbortController();
    controller.abort();
    const { guarded, calls } = harness([PUBLIC_ADDRESS], () => incoming('ok', {}));

    await expect(guarded('https://example.com/', { signal: controller.signal })).rejects.toBe(
      controller.signal.reason,
    );
    expect(calls).toHaveLength(0);
  });
});
