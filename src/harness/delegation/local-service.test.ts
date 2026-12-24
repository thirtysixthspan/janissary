import { assert, describe, expect, it } from 'vitest';
import type { Managers } from '../../managers.js';
import { delegationServiceFor, disposeLocalDelegation, localDelegationService, localLaunchOptionsFor } from './local-service.js';

function managers(): Managers {
  return {
    models: { isKnownModel: () => true },
    tab: { byLabel: () => {} },
  } as unknown as Managers;
}

describe('local delegation service', () => {
  it('shares one service per managers instance', () => {
    const app = managers();

    expect(localDelegationService(app)).toBe(localDelegationService(app));
  });

  it('cancels a provisioning run and drops its records when disposed', async () => {
    const app = managers();
    const service = localDelegationService(app);
    const outcome = service.launch(
      { label: 'caller', incarnation: 'caller-incarnation' },
      { harness: 'claude', command: 'work' },
    );
    assert('receipt' in outcome, 'launch refused');
    const record = service.get(outcome.receipt.runId)!;
    expect(record.status).toBe('provisioning');

    disposeLocalDelegation(app);
    await Promise.resolve();

    expect(record.status).toBe('cancelled');
    expect(record.reason).toBe('Server shutdown.');
    expect(record.abortController.signal.aborted).toBe(true);
    expect(service.get(outcome.receipt.runId)).toBeUndefined();
    expect(delegationServiceFor(app)).toBeUndefined();
  });

  it('builds local options from a snapshot first entry, ignoring its stored name', () => {
    const memoryId = '0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47';
    expect(localLaunchOptionsFor(
      { role: '  Planning  ', command: 'go', memoryId, keepAlive: { minutes: 5, limitMinutes: 20 } },
      {
        name: 'planning',
        entries: [
          { harness: 'claude', model: 'model-one', effort: 'high' },
          { harness: 'codex', model: 'model-two' },
        ],
      },
    )).toEqual({
      harness: 'claude', model: 'model-one', effort: 'high', role: 'planning', memoryId,
      keepAlive: { minutes: 5, limitMinutes: 20 },
    });
    expect(localLaunchOptionsFor(
      { role: 'planning', command: 'go' },
      { name: 'planning', entries: [{ harness: 'codex', model: 'model-two' }] },
    )).toEqual({ harness: 'codex', model: 'model-two', role: 'planning' });
    expect(localLaunchOptionsFor(
      { role: 'planning', command: 'go' },
      { name: 'planning', entries: [{ harness: 'codex', model: 'model-two' }] },
    )).not.toHaveProperty('keepAlive');
  });

  it('builds local options for a role advance from the walker role and the entry launch', () => {
    expect(localLaunchOptionsFor(
      { harness: 'codex', command: 'go', model: 'model-two', effort: 'low', keepAlive: { minutes: 5 } },
      undefined,
      'planning',
    )).toEqual({
      harness: 'codex', model: 'model-two', effort: 'low', role: 'planning', keepAlive: { minutes: 5 },
    });
  });

  it('builds local options from an explicit launch unchanged', () => {
    const memoryId = '0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47';
    expect(localLaunchOptionsFor({
      harness: 'opencode', command: 'go', model: 'model-one', effort: 'high', memoryId,
      keepAlive: { minutes: 10, limitMinutes: 30 },
    })).toEqual({
      harness: 'opencode', model: 'model-one', effort: 'high', memoryId, keepAlive: { minutes: 10, limitMinutes: 30 },
    });
    expect(localLaunchOptionsFor({ harness: 'claude', command: 'go' }))
      .toEqual({ harness: 'claude' });
    expect(localLaunchOptionsFor({ harness: 'claude', command: 'go' })).not.toHaveProperty('keepAlive');
  });

  it('starts a fresh service after disposal and tolerates a second disposal', () => {
    const app = managers();
    const first = localDelegationService(app);

    disposeLocalDelegation(app);
    expect(() => { disposeLocalDelegation(app); }).not.toThrow();
    const second = localDelegationService(app);

    expect(second).not.toBe(first);
    disposeLocalDelegation(app);
  });
});
