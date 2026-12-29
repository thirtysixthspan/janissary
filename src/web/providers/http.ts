import { attemptSignal, classifyRequestError } from '../../provider-attempts/http.js';
import { ProviderRequestError, type ProviderCapability } from '../../provider-attempts/contract.js';

export async function requestJson(
  capability: ProviderCapability,
  url: string | URL,
  init: Omit<RequestInit, 'signal'>,
  timeoutMs: number,
): Promise<unknown> {
  const signal = attemptSignal(capability, timeoutMs);
  const response = await send(capability, url, init, signal, timeoutMs);
  if (!response.ok) {
    throw new ProviderRequestError(`HTTP ${response.status} ${response.statusText}`.trim());
  }
  const text = await readText(capability, response, timeoutMs);
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ProviderRequestError('invalid response');
  }
}

async function send(
  capability: ProviderCapability,
  url: string | URL,
  init: Omit<RequestInit, 'signal'>,
  signal: AbortSignal,
  timeoutMs: number,
): Promise<Response> {
  try {
    return await capability.fetch(url, { ...init, signal });
  } catch (error) {
    throw classifyRequestError(capability.signal, error, timeoutMs);
  }
}

async function readText(
  capability: ProviderCapability,
  response: Response,
  timeoutMs: number,
): Promise<string> {
  try {
    return await response.text();
  } catch (error) {
    throw classifyRequestError(capability.signal, error, timeoutMs);
  }
}
