import { createServer, type RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProviderRequestError, type ProviderCapability } from '../../provider-attempts/contract.js';
import { TTS_PROVIDER_TIMEOUT_MS } from './contract.js';
import { elevenlabsFailureReason, elevenlabsRequest, readBody } from './elevenlabs-request.js';

const URL_TEXT = 'https://api.elevenlabs.io/v1/text-to-speech/voice';
const REQUEST = {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: '{"text":"hello"}',
};

function capability(fetcher: typeof fetch, signal?: AbortSignal): ProviderCapability {
  return signal
    ? { apiKey: 'test-key', fetch: fetcher, signal }
    : { apiKey: 'test-key', fetch: fetcher };
}

function failing(status: number, statusText: string, body: string): typeof fetch {
  return async () => new Response(body, { status, statusText });
}

function rejecting(error: unknown): typeof fetch {
  return async () => {
    throw error;
  };
}

async function listen(handler: RequestListener) {
  let requests = 0;
  const server = createServer((request, response) => {
    requests += 1;
    handler(request, response);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    get requests() {
      return requests;
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

describe('elevenlabsRequest', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sends the request with the api key header, the caller headers, and a signal', async () => {
    const requests: { url: string; init: RequestInit | undefined }[] = [];
    const fetcher = vi.fn<typeof fetch>(async (input, init) => {
      requests.push({ url: String(input), init });
      return new Response('audio');
    });

    await elevenlabsRequest(capability(fetcher), URL_TEXT, REQUEST);

    const init = requests[0]?.init;
    const headers = new Headers(init?.headers);
    expect(requests[0]?.url).toBe(URL_TEXT);
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe('{"text":"hello"}');
    expect(headers.get('xi-api-key')).toBe('test-key');
    expect(headers.get('content-type')).toBe('application/json');
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(init?.redirect).toBe('error');
  });

  it('refuses a URL outside the ElevenLabs origin without calling fetch', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => new Response('audio'));

    const result = elevenlabsRequest(capability(fetcher), 'https://example.com/v1/x', REQUEST);

    await expect(result).rejects.toThrow(/^refusing to send the ElevenLabs API key to https:\/\/example\.com$/u);
    await expect(result).rejects.not.toBeInstanceOf(ProviderRequestError);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('reports a redirect as a failure without following it', async () => {
    const target = await listen((_request, response) => response.end('audio'));
    const redirecting = await listen((_request, response) => {
      response.writeHead(302, { location: `${target.url}/v1/x` }).end();
    });
    const forward: typeof fetch = (_input, init) => fetch(`${redirecting.url}/v1/x`, init);

    try {
      const result = elevenlabsRequest(capability(forward), URL_TEXT, REQUEST);

      await expect(result).rejects.toBeInstanceOf(ProviderRequestError);
      await expect(result).rejects.toThrow(/^fetch failed$/u);
      expect(target.requests).toBe(0);
    } finally {
      await Promise.all([target.close(), redirecting.close()]);
    }
  });

  it('aborts the signal fetch received when the caller signal aborts', async () => {
    const controller = new AbortController();
    let received: AbortSignal | undefined;
    const fetcher: typeof fetch = async (_input, init) => {
      received = init?.signal ?? undefined;
      return new Response('audio');
    };

    await elevenlabsRequest(capability(fetcher, controller.signal), URL_TEXT, REQUEST);
    expect(received?.aborted).toBe(false);
    controller.abort();
    expect(received?.aborted).toBe(true);
  });

  it('returns a 2xx response with its body unread', async () => {
    const response = new Response('audio');

    const result = await elevenlabsRequest(capability(async () => response), URL_TEXT, REQUEST);

    expect(result).toBe(response);
    expect(result.bodyUsed).toBe(false);
  });

  it('decodes a detail error body into a ProviderRequestError', async () => {
    const body = '{"detail":{"status":"invalid_api_key","message":"Invalid API key"}}';
    const result = elevenlabsRequest(capability(failing(401, 'Unauthorized', body)), URL_TEXT, REQUEST);

    await expect(result).rejects.toBeInstanceOf(ProviderRequestError);
    await expect(result).rejects.toThrow(/^invalid_api_key: Invalid API key$/u);
  });

  it('falls back to the HTTP status line for a body without detail', async () => {
    const fetcher = failing(500, 'Internal Server Error', '<html>oops</html>');

    await expect(elevenlabsRequest(capability(fetcher), URL_TEXT, REQUEST)).rejects.toThrow(
      /^HTTP 500 Internal Server Error$/u,
    );
  });

  it('classifies a timeout rejection from fetch', async () => {
    const result = elevenlabsRequest(
      capability(rejecting(new DOMException('deadline', 'TimeoutError'))),
      URL_TEXT,
      REQUEST,
    );

    await expect(result).rejects.toBeInstanceOf(ProviderRequestError);
    await expect(result).rejects.toThrow(/^timed out after 300 s$/u);
  });

  it('arms the request signal with the 300-second TTS deadline', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    let received: AbortSignal | undefined;
    const fetcher: typeof fetch = async (_input, init) => {
      received = init?.signal ?? undefined;
      return new Response('audio');
    };

    await elevenlabsRequest(capability(fetcher), URL_TEXT, REQUEST);

    expect(timeout).toHaveBeenCalledExactlyOnceWith(TTS_PROVIDER_TIMEOUT_MS);
    expect(received).toBe(timeout.mock.results[0]?.value);
  });

  it('classifies a timeout while reading an error body', async () => {
    const response = {
      ok: false,
      status: 500,
      statusText: 'Internal Server Error',
      text: async () => {
        throw new DOMException('deadline', 'TimeoutError');
      },
    } as unknown as Response;
    const result = elevenlabsRequest(capability(async () => response), URL_TEXT, REQUEST);

    await expect(result).rejects.toBeInstanceOf(ProviderRequestError);
    await expect(result).rejects.toThrow(/^timed out after 300 s$/u);
  });

  it('reports the first line of a network rejection', async () => {
    const fetcher = rejecting(new TypeError('fetch failed\ncause: ECONNRESET'));
    const result = elevenlabsRequest(capability(fetcher), URL_TEXT, REQUEST);

    await expect(result).rejects.toBeInstanceOf(ProviderRequestError);
    await expect(result).rejects.toThrow(/^fetch failed$/u);
  });

  it('rethrows an abort from the caller signal unchanged', async () => {
    const controller = new AbortController();
    controller.abort();
    const reason: unknown = controller.signal.reason;

    const result = elevenlabsRequest(capability(rejecting(reason), controller.signal), URL_TEXT, REQUEST);

    await expect(result).rejects.toBe(reason);
    await expect(result).rejects.not.toBeInstanceOf(ProviderRequestError);
  });
});

describe('elevenlabsFailureReason', () => {
  it.each([
    ['detail.code', '{"detail":{"type":"validation_error","code":"text_too_long","message":"Text is too long"}}', 'text_too_long: Text is too long'],
    ['legacy detail.status', '{"detail":{"status":"invalid_api_key","message":"Invalid API key"}}', 'invalid_api_key: Invalid API key'],
    ['detail.code over detail.status', '{"detail":{"code":"new_code","status":"old_status","message":"Nope"}}', 'new_code: Nope'],
    ['detail.status when detail.code is empty', '{"detail":{"code":"","status":"old_status","message":"Nope"}}', 'old_status: Nope'],
    ['detail.status when detail.code is not a string', '{"detail":{"code":7,"status":"old_status","message":"Nope"}}', 'old_status: Nope'],
    ['a trailing period', '{"detail":{"code":"text_too_long","message":"Text is too long."}}', 'text_too_long: Text is too long'],
    ['trailing punctuation', '{"detail":{"code":"quota_exceeded","message":"Out of quota!?"}}', 'quota_exceeded: Out of quota'],
    ['a two-line message', String.raw`{"detail":{"code":"bad_request","message":"First line\nSecond line"}}`, 'bad_request: First line'],
  ])('decodes a failure reason: %s', (_case, body, reason) => {
    expect(elevenlabsFailureReason(400, 'Bad Request', body)).toBe(reason);
  });

  it.each([
    ['a detail string', '{"detail":"Not found"}'],
    ['a detail array', '{"detail":[{"msg":"field required"}]}'],
    ['a detail object without message', '{"detail":{"code":"text_too_long"}}'],
    ['a detail object with an empty message', '{"detail":{"code":"text_too_long","message":""}}'],
    ['a detail object without code or status', '{"detail":{"message":"Text is too long"}}'],
    ['a detail object with an empty status', '{"detail":{"status":"","message":"Text is too long"}}'],
    ['a JSON body without detail', '{"error":"nope"}'],
    ['a JSON array body', '[{"detail":{"code":"x","message":"y"}}]'],
    ['a non-JSON body', '<html>oops</html>'],
    ['an empty body', ''],
  ])('falls back to the HTTP status line for %s', (_case, body) => {
    expect(elevenlabsFailureReason(500, 'Internal Server Error', body)).toBe('HTTP 500 Internal Server Error');
  });

  it('omits an empty status text', () => {
    expect(elevenlabsFailureReason(502, '', '')).toBe('HTTP 502');
  });
});

describe('readBody', () => {
  it('returns the value of the read', async () => {
    const fetcher: typeof fetch = async () => new Response('audio');

    await expect(readBody(capability(fetcher), new Response('body text'), (r) => r.text())).resolves.toBe(
      'body text',
    );
  });

  it('classifies a timeout while reading as a timeout', async () => {
    const fetcher: typeof fetch = async () => new Response('audio');
    const read = async (): Promise<ArrayBuffer> => {
      throw new DOMException('deadline', 'TimeoutError');
    };

    const result = readBody(capability(fetcher), new Response('audio'), read);

    await expect(result).rejects.toBeInstanceOf(ProviderRequestError);
    await expect(result).rejects.toThrow(/^timed out after 300 s$/u);
  });

  it('rethrows a read error unchanged once the caller signal has aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    const reason: unknown = controller.signal.reason;
    const fetcher: typeof fetch = async () => new Response('audio');
    const read = async (): Promise<string> => {
      throw reason;
    };

    await expect(readBody(capability(fetcher, controller.signal), new Response('audio'), read)).rejects.toBe(
      reason,
    );
  });
});
