export type ProviderCapability = {
  apiKey: string;
  fetch: typeof fetch;
  signal?: AbortSignal;
};

// Thrown by a provider for one expected failure. The reason is the line the core prints unchanged,
// such as `HTTP 429 Too Many Requests`, `timed out after 30 s`, `invalid response`, or a network
// error's first line. A throw of any other type means the plugin itself failed.
export class ProviderRequestError extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = 'ProviderRequestError';
  }
}
