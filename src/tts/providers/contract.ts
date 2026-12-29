// The versioned provider contract for `tts`. One provider is one plugin: a static manifest the
// registry reads without importing anything, and a lazily activated module whose `provider`
// implements `synthesize`. A provider sees only the request and the narrow `ProviderCapability`
// shared with the web providers: its own API key (empty for a tokenless provider), a `fetch`, and
// the abort signal. It never reads token files, `Managers`, or any other host state.
//
// Declaration rules: a manifest with no `token` is always configured, with an empty `apiKey`; and
// `formats` lists every format the provider can synthesize.
//
// Extension point rules (`ai/guidelines/plugins.md` §5):
// - Resolution: an explicit `--provider` chooses one provider by id and never falls back. `auto`
//   takes every configured, enabled provider whose `formats` include the requested format, in
//   catalog order.
// - Ordering and async: attempts run sequentially in resolution order, each awaited before the next
//   starts; they never run concurrently.
// - Returning a value: the resolved bytes are the whole audio file. The core, not the provider,
//   validates and measures them; bytes that are not a well-formed file of the requested format fail
//   the attempt with `invalid response`.
// - Errors: a thrown `ProviderRequestError` from `src/provider-attempts/contract.ts` is an expected
//   failure (HTTP status, timeout, network error, decoded API error) and carries the reason to print.
//   Providers import it from there; this contract does not redeclare it. Any other throw is a plugin
//   failure: the provider is disabled and the attempt moves on.
//
// `TTS_PROVIDER_API_VERSION` is the compatibility contract. It lives on the manifest and is checked
// before `activate` runs, so a provider written against another version is refused without its
// module being imported.

import type { ProjectTokenName } from '../../project/tokens.js';
import type { ProviderCapability } from '../../provider-attempts/contract.js';
import type { TtsFormat } from '../format.js';

export const TTS_PROVIDER_API_VERSION = 1;

// A fixed ceiling on one synthesis, because a convert endpoint returns nothing until the whole clip
// is rendered, so a long text legitimately takes minutes. If long texts outgrow it, the upgrade path
// is to scale the timeout with the text length rather than raise this constant.
export const TTS_PROVIDER_TIMEOUT_MS = 300_000;

export type TtsVoice = { id: string } | { name: string };

export type TtsSynthesisRequest = {
  text: string;
  format: TtsFormat;
  model?: string;
  voice?: TtsVoice;
};

export type TtsProvider = {
  synthesize?: (
    request: TtsSynthesisRequest,
    capability: ProviderCapability,
  ) => Promise<Uint8Array>;
};

export type TtsProviderModule = {
  provider: TtsProvider;
};

export type TtsProviderManifest = {
  id: string;
  apiVersion: number;
  token?: ProjectTokenName;
  formats: readonly TtsFormat[];
  activate: () => Promise<TtsProviderModule>;
};
