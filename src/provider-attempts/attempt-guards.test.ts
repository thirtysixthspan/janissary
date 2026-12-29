import { describe, expect, it, vi } from 'vitest';
import { createAttemptGuards } from './attempt-guards.js';
import { ProviderRequestError, type ProviderCapability } from './contract.js';

const manifest = { id: 'sample' };
const capability: ProviderCapability = { apiKey: '', fetch: vi.fn<typeof fetch>() };

describe('provider attempt guards', () => {
  it('stores the first reason and reports the disablement once', () => {
    const disabled = new Map<string, string>();
    const guards = createAttemptGuards(disabled);
    const report = vi.fn();

    expect(guards.disable(manifest, 'first failure', report)).toEqual({
      kind: 'plugin-failed', reason: 'first failure',
    });
    expect(guards.disable(manifest, 'later failure', report)).toEqual({
      kind: 'plugin-failed', reason: 'later failure',
    });
    expect(disabled.get(manifest.id)).toBe('first failure');
    expect(report).toHaveBeenCalledExactlyOnceWith('sample', 'first failure');
  });

  it('records unexpected call failures without a reporter', () => {
    const disabled = new Map<string, string>();
    const guards = createAttemptGuards(disabled);
    const result = guards.classifyCallFailure(manifest, new Error('broken\nstack detail'), capability);

    expect(result).toEqual({ kind: 'plugin-failed', reason: 'provider failed: broken' });
    expect(disabled.get(manifest.id)).toBe('provider failed: broken');
  });

  it('disables a provider that throws a request error during activation', () => {
    const disabled = new Map<string, string>();
    const guards = createAttemptGuards(disabled);
    const report = vi.fn();
    const error = new ProviderRequestError('module failed');

    expect(guards.classifyActivationFailure(manifest, error, capability, report)).toEqual({
      kind: 'plugin-failed', reason: 'provider failed: module failed',
    });
    expect(disabled.get(manifest.id)).toBe('provider failed: module failed');
    expect(report).toHaveBeenCalledExactlyOnceWith('sample', 'provider failed: module failed');
  });

  it('keeps a provider available after an expected request failure', () => {
    const disabled = new Map<string, string>();
    const guards = createAttemptGuards(disabled);
    const report = vi.fn();
    const error = new ProviderRequestError('HTTP 429 Too Many Requests');

    expect(guards.classifyCallFailure(manifest, error, capability, report)).toEqual({
      kind: 'failed', reason: 'HTTP 429 Too Many Requests',
    });
    expect(disabled.size).toBe(0);
    expect(report).not.toHaveBeenCalled();
  });

  it.each(['classifyActivationFailure', 'classifyCallFailure'] as const)(
    'preserves the original error during cancellation in %s',
    (classify) => {
      const disabled = new Map<string, string>();
      const guards = createAttemptGuards(disabled);
      const report = vi.fn();
      const error = new ProviderRequestError('aborted request');
      const signal = AbortSignal.abort(new Error('caller cancelled'));

      const result = guards[classify](manifest, error, { ...capability, signal }, report);

      expect(result.kind).toBe('aborted');
      expect(result).toHaveProperty('error', error);
      expect(disabled.size).toBe(0);
      expect(report).not.toHaveBeenCalled();
    },
  );
});
