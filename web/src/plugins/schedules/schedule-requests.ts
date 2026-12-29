import type { ScheduleRow } from '@shared/plugins/schedules/shared';

type SystemRow = Extract<ScheduleRow, { owner: 'system' }>;
type TabRow = Exclude<ScheduleRow, SystemRow>;
type ScheduleIdentity = Pick<SystemRow, 'tab' | 'owner' | 'key'> | Pick<TabRow, 'tab' | 'owner' | 'key'>;

// How the server is told which schedule a request is about. System schedules can share an id, so only
// the key tells them apart.
function scheduleIdentity(entry: ScheduleRow): ScheduleIdentity {
  return entry.owner === 'system'
    ? { tab: entry.tab, owner: 'system', key: entry.key }
    : { tab: entry.tab };
}

export function focusOwnerRequest(entry: ScheduleRow) {
  return { name: 'focus-owner', payload: scheduleIdentity(entry) };
}

export function cancelRequest(entry: ScheduleRow) {
  return { name: 'cancel', payload: { ...scheduleIdentity(entry), id: entry.id } };
}

export function togglePauseRequest(entry: ScheduleRow) {
  if (entry.owner !== 'system') return;
  return {
    name: entry.paused ? 'resume' : 'pause',
    payload: { ...scheduleIdentity(entry), id: entry.id },
  };
}
