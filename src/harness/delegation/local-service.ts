import type { Managers } from '../../managers.js';
import { CallerWrites } from './caller-writes.js';
import { LocalLaunch } from './local-launch.js';
import { RunService } from './run-service.js';

// One run service per Managers instance, so the listener and every relay in the same app share the
// same records instead of each answering from its own empty map.
const delegationServices = new WeakMap<Managers, RunService>();

export function localDelegationService(managers: Managers): RunService {
  const existing = delegationServices.get(managers);
  if (existing !== undefined) return existing;
  const callerWrites = new CallerWrites();
  const service = new RunService({
    callerWrites,
    capabilities: {
      isKnownModel: (harness, model) => managers.models.isKnownModel(harness, model),
      variantsFor: () => {},
    },
    startRun: (record, launch, retireChild) => {
      new LocalLaunch(managers, retireChild, callerWrites).start(record, launch);
    },
  });
  delegationServices.set(managers, service);
  return service;
}

export function delegationServiceFor(managers: Managers): RunService | undefined {
  return delegationServices.get(managers);
}

// Server shutdown: cancel every outstanding run through its record, then drop the shared service.
// The entry is removed first, so a tab close during cancellation finds no service to re-enter and
// a later lookup in the same process starts clean instead of reaching a disposed one.
export function disposeLocalDelegation(managers: Managers): void {
  const service = delegationServices.get(managers);
  if (service === undefined) return;
  delegationServices.delete(managers);
  service.dispose();
}
