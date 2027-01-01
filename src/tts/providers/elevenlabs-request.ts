import { errorFirstLine } from '../../error-text.js';
import { isRecord } from '../../value-guards.js';
import { attemptSignal, classifyRequestError } from '../../provider-attempts/http.js';
import { ProviderRequestError, type ProviderCapability } from '../../provider-attempts/contract.js';
import { TTS_PROVIDER_TIMEOUT_MS } from './contract.js';

// The one place the ElevenLabs host, its `xi-api-key` header, the per-request timeout, and the
// decoding of its JSON `detail` error bodies live. Every ElevenLabs request goes through
// `elevenlabsRequest`, and every body read through `readBody`, so a timeout, a network error, and
// an API error all reach the caller as a `ProviderRequestError` carrying one printable reason.
// The API key goes only to `ELEVENLABS_API_ORIGIN`: a URL on any other origin is refused before the
// key is attached, and a redirect fails instead of being followed, since fetch would forward the
// `xi-api-key` header to the redirect target.
export const ELEVENLABS_API_ORIGIN = 'https://api.elevenlabs.io';

export function elevenlabsFailureReason(status: number, statusText: string, bodyText: string): string {
  const decoded = decodeDetail(bodyText);
  return decoded === undefined ? `HTTP ${status} ${statusText}`.trim() : errorFirstLine(decoded, 'provider request failed');
}

export async function elevenlabsRequest(
  capability: ProviderCapability,
  url: string | URL,
  init: Omit<RequestInit, 'signal' | 'redirect'>,
): Promise<Response> {
  const target = new URL(url, ELEVENLABS_API_ORIGIN);
  if (target.origin !== ELEVENLABS_API_ORIGIN) {
    throw new Error(`refusing to send the ElevenLabs API key to ${target.origin}`);
  }
  const headers = new Headers(init.headers);
  headers.set('xi-api-key', capability.apiKey);
  const signal = attemptSignal(capability, TTS_PROVIDER_TIMEOUT_MS);
  let response: Response;
  try {
    response = await capability.fetch(target, { ...init, headers, signal, redirect: 'error' });
  } catch (error) {
    throw classifyRequestError(capability.signal, error, TTS_PROVIDER_TIMEOUT_MS);
  }
  if (response.ok) return response;
  const text = await readBody(capability, response, (r) => r.text());
  throw new ProviderRequestError(elevenlabsFailureReason(response.status, response.statusText, text));
}

export async function readBody<T>(
  capability: ProviderCapability,
  response: Response,
  read: (response: Response) => Promise<T>,
): Promise<T> {
  try {
    return await read(response);
  } catch (error) {
    throw classifyRequestError(capability.signal, error, TTS_PROVIDER_TIMEOUT_MS);
  }
}

function decodeDetail(bodyText: string): string | undefined {
  let body: unknown;
  try {
    body = JSON.parse(bodyText) as unknown;
  } catch {
    return undefined;
  }
  if (!isRecord(body) || !isRecord(body.detail)) return undefined;
  const { detail } = body;
  const code = nonEmpty(detail.code) ?? nonEmpty(detail.status);
  const message = nonEmpty(detail.message);
  return code === undefined || message === undefined ? undefined : `${code}: ${message}`;
}

function nonEmpty(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined;
}
