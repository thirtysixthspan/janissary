import { describe, expect, it } from 'vitest';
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
    if (!('receipt' in outcome)) throw new Error('launch refused');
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
      { role: '  Planning  ', command: 'go', memoryId },
      {
        name: 'planning',
        entries: [
          { harness: 'claude', model: 'model-one', effort: 'high' },
          { harness: 'codex', model: 'model-two' },
        ],
      },
    )).toEqual({ harness: 'claude', model: 'model-one', effort: 'high', role: 'planning', memoryId });
    expect(localLaunchOptionsFor(
      { role: 'planning', command: 'go' },
      { name: 'planning', entries: [{ harness: 'codex', model: 'model-two' }] },
    )).toEqual({ harness: 'codex', model: 'model-two', role: 'planning' });
  });

  it('builds local options for a role advance from the walker role and the entry launch', () => {
    expect(localLaunchOptionsFor(
      { harness: 'codex', command: 'go', model: 'model-two', effort: 'low' },
      undefined,
      'planning',
    )).toEqual({ harness: 'codex', model: 'model-two', effort: 'low', role: 'planning' });
  });

  it('builds local options from an explicit launch unchanged', () => {
    const memoryId = '0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47';
    expect(localLaunchOptionsFor({
      harness: 'opencode', command: 'go', model: 'model-one', effort: 'high', memoryId,
    })).toEqual({ harness: 'opencode', model: 'model-one', effort: 'high', memoryId });
    expect(localLaunchOptionsFor({ harness: 'claude', command: 'go' }))
      .toEqual({ harness: 'claude' });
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
