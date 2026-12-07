import { describe, expect, it } from 'vitest';
import type { Managers } from '../../managers.js';
import { delegationServiceFor, disposeLocalDelegation, localDelegationService } from './local-service.js';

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
