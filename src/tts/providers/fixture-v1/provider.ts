import type { TtsProvider } from '../contract.js';

export const provider: TtsProvider = {
  async synthesize(request, capability) {
    const url = new URL('https://fixture-v1.invalid/speak');
    url.searchParams.set('text', request.text);
    await capability.fetch(url, {
      headers: { 'xi-api-key': capability.apiKey },
      signal: capability.signal,
    });
    return new Uint8Array([1, 2, 3, 4]);
  },
};
