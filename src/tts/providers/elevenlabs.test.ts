import { describe, expect, it, vi } from 'vitest';
import { ProviderRequestError, type ProviderCapability } from '../../provider-attempts/contract.js';
import type { TtsSynthesisRequest } from './contract.js';
import { ELEVENLABS_DEFAULT_MODEL, ELEVENLABS_DEFAULT_VOICE_ID, provider } from './elevenlabs.js';

type Call = { url: URL; init: RequestInit | undefined };

const AUDIO = new Uint8Array([0x49, 0x44, 0x33, 0x04, 0x00, 0xff]);

function capability(fetcher: typeof fetch): ProviderCapability {
  return { apiKey: 'test-key', fetch: fetcher };
}

function stub(options: { voices?: Record<string, unknown>[]; convert?: () => Response } = {}) {
  const calls: Call[] = [];
  const fetcher = vi.fn<typeof fetch>(async (input, init) => {
    const url = new URL(String(input));
    calls.push({ url, init });
    if (url.pathname === '/v2/voices') {
      return Response.json({ voices: options.voices ?? [], has_more: false, next_page_token: null });
    }
    if (url.pathname.startsWith('/v1/text-to-speech/')) {
      return options.convert ? options.convert() : new Response(AUDIO);
    }
    throw new Error(`unexpected request to ${url.href}`);
  });
  return { fetcher, calls };
}

async function synthesize(request: TtsSynthesisRequest, fetcher: typeof fetch) {
  return provider.synthesize(request, capability(fetcher));
}

describe('the ElevenLabs provider', () => {
  it('posts to the convert URL with the API key header', async () => {
    const { fetcher, calls } = stub();

    await synthesize({ text: 'Hi', format: 'mp3' }, fetcher);

    expect(calls).toHaveLength(1);
    expect(calls[0]?.url.href).toBe(
      'https://api.elevenlabs.io/v1/text-to-speech/JBFqnCBsd6RMkjVDRZzb?output_format=mp3_44100_128',
    );
    expect(calls[0]?.init?.method).toBe('POST');
    expect(new Headers(calls[0]?.init?.headers).get('xi-api-key')).toBe('test-key');
  });

  it('sends a JSON body of exactly the text and model ID', async () => {
    const { fetcher, calls } = stub();

    await synthesize({ text: 'Hi', format: 'mp3' }, fetcher);

    expect(new Headers(calls[0]?.init?.headers).get('content-type')).toBe('application/json');
    expect(String(calls[0]?.init?.body)).toBe('{"text":"Hi","model_id":"eleven_multilingual_v2"}');
  });

  it('maps each format onto its output_format', async () => {
    const { fetcher, calls } = stub();

    await synthesize({ text: 'Hi', format: 'wav' }, fetcher);
    await synthesize({ text: 'Hi', format: 'mp3' }, fetcher);

    expect(calls.map((call) => call.url.searchParams.get('output_format')))
      .toEqual(['wav_24000', 'mp3_44100_128']);
  });

  it('defaults the model and passes a given model through unchanged', async () => {
    const { fetcher, calls } = stub();

    await synthesize({ text: 'Hi', format: 'mp3' }, fetcher);
    await synthesize({ text: 'Hi', format: 'mp3', model: 'eleven_flash_v2_5' }, fetcher);

    const models = calls.map((call) => (JSON.parse(String(call.init?.body)) as { model_id: string }).model_id);
    expect(ELEVENLABS_DEFAULT_MODEL).toBe('eleven_multilingual_v2');
    expect(models).toEqual(['eleven_multilingual_v2', 'eleven_flash_v2_5']);
  });

  it('uses George by default with no voices request', async () => {
    const { fetcher, calls } = stub();

    await synthesize({ text: 'Hi', format: 'wav' }, fetcher);

    expect(ELEVENLABS_DEFAULT_VOICE_ID).toBe('JBFqnCBsd6RMkjVDRZzb');
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(calls[0]?.url.pathname).toBe('/v1/text-to-speech/JBFqnCBsd6RMkjVDRZzb');
  });

  it('passes a voice ID straight into the path with no voices request', async () => {
    const { fetcher, calls } = stub();

    await synthesize({ text: 'Hi', format: 'wav', voice: { id: 'voice-123' } }, fetcher);

    expect(calls.map((call) => call.url.pathname)).toEqual(['/v1/text-to-speech/voice-123']);
  });

  it('encodes a voice ID as one path segment', async () => {
    const { fetcher, calls } = stub();

    await synthesize({ text: 'Hi', format: 'wav', voice: { id: 'a/b c' } }, fetcher);

    expect(calls.map((call) => call.url.pathname)).toEqual(['/v1/text-to-speech/a%2Fb%20c']);
  });

  it.each(['', '.', '..'])('refuses the voice ID "%s" without sending a request', async (id) => {
    const { fetcher } = stub();

    const attempt = synthesize({ text: 'Hi', format: 'wav', voice: { id } }, fetcher);

    await expect(attempt).rejects.toBeInstanceOf(ProviderRequestError);
    await expect(attempt).rejects.toThrow(`invalid voice id "${id}"`);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('refuses a resolved voice name whose ID is ..', async () => {
    const { fetcher, calls } = stub({ voices: [{ name: 'Dots', voice_id: '..' }] });

    const attempt = synthesize({ text: 'Hi', format: 'mp3', voice: { name: 'Dots' } }, fetcher);

    await expect(attempt).rejects.toBeInstanceOf(ProviderRequestError);
    await expect(attempt).rejects.toThrow('invalid voice id ".."');
    expect(calls.map((call) => call.url.pathname)).toEqual(['/v2/voices']);
  });

  it('resolves a voice name before the convert call and uses its ID', async () => {
    const { fetcher, calls } = stub({ voices: [{ name: 'Rachel', voice_id: 'rachel-id' }] });

    await synthesize({ text: 'Hi', format: 'mp3', voice: { name: 'Rachel' } }, fetcher);

    expect(calls.map((call) => call.url.pathname)).toEqual(['/v2/voices', '/v1/text-to-speech/rachel-id']);
    expect(calls[1]?.init?.method).toBe('POST');
  });

  it('rejects with the lookup error and sends no convert request when no voice matches', async () => {
    const { fetcher, calls } = stub({ voices: [{ name: 'Rachel', voice_id: 'rachel-id' }] });

    const attempt = synthesize({ text: 'Hi', format: 'mp3', voice: { name: 'Nobody' } }, fetcher);

    await expect(attempt).rejects.toBeInstanceOf(ProviderRequestError);
    await expect(attempt).rejects.toThrow('no voice named "Nobody"');
    expect(calls.some((call) => call.init?.method === 'POST')).toBe(false);
  });

  it('resolves to the response body as a Uint8Array', async () => {
    const { fetcher } = stub();

    const bytes = await synthesize({ text: 'Hi', format: 'mp3' }, fetcher);

    expect(bytes).toBeInstanceOf(Uint8Array);
    expect([...bytes]).toEqual([...AUDIO]);
  });

  it('reports an unknown model through the decoded detail', async () => {
    const detail = { code: 'model_not_found', message: 'A model with model ID nope does not exist.' };
    const { fetcher } = stub({ convert: () => Response.json({ detail }, { status: 400 }) });

    const attempt = synthesize({ text: 'Hi', format: 'mp3', model: 'nope' }, fetcher);

    await expect(attempt).rejects.toBeInstanceOf(ProviderRequestError);
    await expect(attempt).rejects.toThrow(
      new ProviderRequestError('model_not_found: A model with model ID nope does not exist'),
    );
  });
});
