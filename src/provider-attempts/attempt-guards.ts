import { errorFirstLine } from '../error-text.js';
import { ProviderRequestError } from './contract.js';
import type { ProviderCapability } from './contract.js';

export type DisabledReason = (id: string) => string | undefined;

export type ReportDisabled = (name: string, reason: string) => void;

export type AttemptFailure =
  | { kind: 'failed'; reason: string }
  | { kind: 'aborted'; error: unknown }
  | { kind: 'plugin-failed'; reason: string };

export type AttemptGuards = {
  disable: (
    manifest: { id: string },
    reason: string,
    reportDisabled?: ReportDisabled,
  ) => AttemptFailure;
  classifyActivationFailure: (
    manifest: { id: string },
    error: unknown,
    capability: ProviderCapability,
    reportDisabled?: ReportDisabled,
  ) => AttemptFailure;
  classifyCallFailure: (
    manifest: { id: string },
    error: unknown,
    capability: ProviderCapability,
    reportDisabled?: ReportDisabled,
  ) => AttemptFailure;
};

export function createAttemptGuards(disabled: Map<string, string>): AttemptGuards {
  function disable(
    manifest: { id: string },
    reason: string,
    reportDisabled?: ReportDisabled,
  ): AttemptFailure {
    if (!disabled.has(manifest.id)) {
      disabled.set(manifest.id, reason);
      reportDisabled?.(manifest.id, reason);
    }
    return { kind: 'plugin-failed', reason };
  }

  function classifyActivationFailure(
    manifest: { id: string },
    error: unknown,
    capability: ProviderCapability,
    reportDisabled?: ReportDisabled,
  ): AttemptFailure {
    if (capability.signal?.aborted === true) return { kind: 'aborted', error };
    return disable(manifest, `provider failed: ${errorFirstLine(error)}`, reportDisabled);
  }

  function classifyCallFailure(
    manifest: { id: string },
    error: unknown,
    capability: ProviderCapability,
    reportDisabled?: ReportDisabled,
  ): AttemptFailure {
    if (capability.signal?.aborted === true) return { kind: 'aborted', error };
    if (error instanceof ProviderRequestError) return { kind: 'failed', reason: error.message };
    return disable(manifest, `provider failed: ${errorFirstLine(error)}`, reportDisabled);
  }

  return { disable, classifyActivationFailure, classifyCallFailure };
}
