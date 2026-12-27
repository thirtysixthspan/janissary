import { resolveRoleForLaunch } from '../../../commands/roles.js';
import type { Managers } from '../../../managers.js';
import type { NormalizedLaunch, RoleSnapshot } from '../admission.js';
import { CallerWrites } from '../caller-writes.js';
import { LocalLaunch, type LocalLaunchOptions } from './launch.js';
import { RunService } from '../run-service.js';

// One run service per Managers instance, so the listener and every relay in the same app share the
// same records instead of each answering from its own empty map.
const delegationServices = new WeakMap<Managers, RunService>();

// `roleName` is the walker role on an advance, where the per-entry launch carries the entry's
// harness, model, and effort but no snapshot travels with it. The first attempt takes the role
// from the snapshot's stored name instead, so the raw spelling a caller supplied never shows.
export function localLaunchOptionsFor(launch: NormalizedLaunch, snapshot?: RoleSnapshot, roleName?: string): LocalLaunchOptions {
  if (snapshot !== undefined) {
    const entry = snapshot.entries[0];
    if (entry === undefined) throw new Error('The role snapshot has no entries.');
    return {
      harness: entry.harness,
      model: entry.model,
      ...(entry.effort !== undefined && { effort: entry.effort }),
      role: snapshot.name,
      ...(launch.memoryId !== undefined && { memoryId: launch.memoryId }),
      ...(launch.keepAlive !== undefined && { keepAlive: launch.keepAlive }),
    };
  }
  if (launch.harness === undefined) throw new Error('The launch has no harness and no role snapshot.');
  return {
    harness: launch.harness,
    ...(launch.model !== undefined && { model: launch.model }),
    ...(launch.effort !== undefined && { effort: launch.effort }),
    ...(roleName !== undefined && { role: roleName }),
    ...(launch.memoryId !== undefined && { memoryId: launch.memoryId }),
    ...(launch.keepAlive !== undefined && { keepAlive: launch.keepAlive }),
  };
}

export function localDelegationService(managers: Managers): RunService {
  const existing = delegationServices.get(managers);
  if (existing !== undefined) return existing;
  const callerWrites = new CallerWrites();
  const service = new RunService({
    callerWrites,
    capabilities: {
      isKnownModel: (harness, model) => managers.models.isKnownModel(harness, model),
      resolveRole: (role) => resolveRoleForLaunch(managers, role),
    },
    startRun: (record, launch, retireChild, snapshot, reporter, advance) => {
      new LocalLaunch(managers, retireChild, callerWrites, reporter, advance)
        .start(record, localLaunchOptionsFor(launch, snapshot, record.roleWalk?.role));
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
