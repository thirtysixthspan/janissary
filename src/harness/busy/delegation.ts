import { messageBus, type Subscription } from '../../bus.js';
import type { Managers } from '../../managers.js';
import { disposeLocalDelegation } from '../delegation/local-service.js';

const subscriptions = new WeakMap<Managers, Subscription>();

export function subscribeBusyDelegation(managers: Managers): void {
  if (subscriptions.has(managers)) return;

  const subscription = messageBus.on('delegation', 'outstanding-changed', (event) => {
    queueMicrotask(() => {
      if (subscriptions.get(managers) !== subscription) return;
      const { callerIncarnation, childIncarnation, delivered } = event;
      recheck(managers, callerIncarnation, delivered === true);
      if (childIncarnation !== undefined && childIncarnation !== callerIncarnation) {
        recheck(managers, childIncarnation, false);
      }
    });
  });
  subscriptions.set(managers, subscription);
}

function recheck(managers: Managers, incarnation: string, delivered: boolean): void {
  const tab = managers.tab.tabs.find((candidate) => candidate.runtime?.incarnation === incarnation);
  tab?.runtime?.recheckBusyDelegation?.(delivered);
}

export function disposeHarnessDelegation(managers: Managers): void {
  subscriptions.get(managers)?.unsubscribe();
  subscriptions.delete(managers);
  disposeLocalDelegation(managers);
}
