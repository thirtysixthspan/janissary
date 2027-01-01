import { describe, expect, it } from 'vitest';
import { aggregatedScheduleView, scheduleView } from './views.js';
import type { ScheduleEntry } from './types.js';
import type { SystemScheduleEntry } from './system/types.js';

const entry = (id: string, command: string, nextRun: number): ScheduleEntry => ({
  id, command, spec: 'at 9am', nextRun, recurring: false,
});

const systemEntry = (id: string, key: string, nextRun: number): SystemScheduleEntry => ({
  ...entry(id, `script ${id}`, nextRun), key, script: id,
});

describe('scheduleView', () => {
  it('shows the local month, day and clock for a run just after midnight', () => {
    const nextRun = new Date(2026, 8, 3, 0, 5).getTime();
    const timer = { ...entry('backup', 'backup', nextRun), spec: 'at 12:05am' };
    expect(scheduleView([timer])[0].next).toBe('Sep 3 12:05am');
  });
});

describe('aggregatedScheduleView', () => {
  it('merges tab and system rows by raw time while keeping equal-time source order', () => {
    const tabs = [
      { label: 'agent', runtime: { scheduleEntries: [entry('same', 'build', 20), entry('tie-tab', 'test', 10)] } },
      { label: 'system', runtime: { scheduleEntries: [entry('system', 'in system', 10)] } },
    ];

    const rows = aggregatedScheduleView(
      tabs as never,
      [systemEntry('same', 'schedule-key', 10)],
    );

    expect(rows.map(({ id, owner, key }) => [id, owner, key])).toEqual([
      ['tie-tab', undefined, undefined],
      ['system', undefined, undefined],
      ['same', 'system', 'schedule-key'],
      ['same', undefined, undefined],
    ]);
    expect(rows[0]?.tab).toBe('agent');
    expect(rows[1]?.tab).toBe('system');
    expect(rows[2]).toMatchObject({ tab: 'system', command: 'script same' });
  });

  it('includes system rows when the managed system tab is absent', () => {
    expect(aggregatedScheduleView([], [systemEntry('build', 'key', 1)])).toMatchObject([
      { tab: 'system', id: 'build', command: 'script build', owner: 'system', key: 'key' },
    ]);
  });

  it('marks a paused system row without moving it from its stored-time position', () => {
    const paused = { ...systemEntry('build', 'build-key', 5), paused: true as const };
    const rows = aggregatedScheduleView(
      [{ label: 'agent', runtime: { scheduleEntries: [entry('fetch', 'echo hi', 10)] } }] as never,
      [paused, systemEntry('early', 'early-key', 20)],
    );

    expect(rows.map(({ id }) => id)).toEqual(['build', 'fetch', 'early']);
    expect(rows[0]).toMatchObject({
      tab: 'system', id: 'build', owner: 'system', key: 'build-key', paused: true, next: 'paused',
    });
    expect(rows[1]).not.toHaveProperty('paused');
    expect(rows[2]).not.toHaveProperty('paused');
  });
});
