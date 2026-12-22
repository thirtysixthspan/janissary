import type { ProjectTokens } from '../project/tokens.js';
import type { ReportDisabled } from '../web/providers/attempt-guards.js';
import type { WebSearchCapability } from '../web/providers/contract.js';
import { formatFailures } from '../web/providers/failure-lines.js';
import type { ProviderFailure } from '../web/providers/failure-lines.js';
import type { TtsCommand } from './command.js';
import { audioDurationSeconds } from './duration.js';
import type { TtsFormat } from './format.js';
import { resolveTtsOutput, ttsOutputFormat, ttsOutputRefusal } from './output-path.js';
import { ttsProviderApiKey } from './providers/configured.js';
import type { TtsProviderManifest, TtsSynthesisRequest } from './providers/contract.js';
import { ttsProviderRegistry } from './providers/default-registry.js';
import type { TtsProviderRegistry } from './providers/registry.js';
import { TTS_FAILURE_HEADINGS } from './providers/resolution.js';
import { ttsText } from './read-text.js';
import { writeTtsClip } from './write-clip.js';

export type TtsRunDeps = {
  tokens: ProjectTokens;
  fetch: typeof fetch;
  signal?: AbortSignal;
  reportDisabled?: ReportDisabled;
  now?: () => Date;
  registry?: TtsProviderRegistry;
};

export type TtsOutcome =
  | { kind: 'ok'; text: string; path: string }
  | { kind: 'failure'; text: string };

type Prepared = { format: TtsFormat; text: string; manifests: TtsProviderManifest[] };

type Synthesized = { bytes: Uint8Array; duration: number };

function failure(text: string): TtsOutcome {
  return { kind: 'failure', text };
}

function prepare(
  root: string,
  command: TtsCommand,
  deps: TtsRunDeps,
  registry: TtsProviderRegistry,
): Prepared | { error: string } {
  const format = ttsOutputFormat(command);
  const refusal = ttsOutputRefusal(command, format);
  if (refusal !== undefined) return { error: refusal };
  if (command.output !== undefined) {
    const output = resolveTtsOutput(root, command.output);
    if ('error' in output) return output;
  }
  const read = ttsText(root, command);
  if ('error' in read) return read;
  const resolution = registry.resolveAttempts(command.provider, format, deps.tokens);
  if (resolution.kind === 'line') return { error: resolution.line };
  return { format, text: read.text, manifests: resolution.manifests };
}

function synthesisRequest(command: TtsCommand, prepared: Prepared): TtsSynthesisRequest {
  const request: TtsSynthesisRequest = { text: prepared.text, format: prepared.format };
  if (command.model !== undefined) request.model = command.model;
  if (command.voice !== undefined) request.voice = command.voice;
  return request;
}

async function synthesize(
  command: TtsCommand,
  prepared: Prepared,
  deps: TtsRunDeps,
  registry: TtsProviderRegistry,
): Promise<Synthesized | ProviderFailure[]> {
  const request = synthesisRequest(command, prepared);
  const failures: ProviderFailure[] = [];
  for (const manifest of prepared.manifests) {
    deps.signal?.throwIfAborted();
    const capability: WebSearchCapability = {
      apiKey: ttsProviderApiKey(manifest, deps.tokens),
      fetch: deps.fetch,
      signal: deps.signal,
    };
    const outcome = await registry.runAttempt(manifest, request, capability, deps.reportDisabled);
    if (outcome.kind === 'aborted') throw outcome.error;
    if (outcome.kind !== 'audio') {
      failures.push({ name: manifest.id, reason: outcome.reason });
      continue;
    }
    const duration = audioDurationSeconds(prepared.format, outcome.bytes);
    if (duration !== undefined && duration > 0) return { bytes: outcome.bytes, duration };
    failures.push({ name: manifest.id, reason: 'invalid response' });
  }
  return failures;
}

export async function runTts(root: string, command: TtsCommand, deps: TtsRunDeps): Promise<TtsOutcome> {
  deps.signal?.throwIfAborted();
  const registry = deps.registry ?? ttsProviderRegistry;
  const prepared = prepare(root, command, deps, registry);
  if ('error' in prepared) return failure(prepared.error);
  const synthesized = await synthesize(command, prepared, deps, registry);
  deps.signal?.throwIfAborted();
  if (Array.isArray(synthesized)) return failure(formatFailures(synthesized, TTS_FAILURE_HEADINGS));
  const now = deps.now?.() ?? new Date();
  const written = writeTtsClip(root, command, prepared.format, now, synthesized.bytes);
  if ('error' in written) return failure(written.error);
  const seconds = synthesized.duration.toFixed(2);
  return { kind: 'ok', text: `Wrote ${written.path} (${seconds} s).`, path: written.path };
}
