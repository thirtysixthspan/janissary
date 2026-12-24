import { describe, expect, it } from 'vitest';
import type { NormalizedLaunch } from './admission.js';
import { firstPrompt } from './delivery.js';
import { requeueRoleFirstPrompt, roleEntryLaunch } from './run-advance.js';
import { createRunRecord, type RunRecord } from './run-record.js';

const retained: NormalizedLaunch = {
  role: 'Planning',
  command: 'task',
  context: 'why',
  memoryId: '0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47',
};

function recordWithRetained(): RunRecord {
  const record = createRunRecord({
    runId: 'run-role',
    caller: { label: 'caller', incarnation: 'caller-1' },
    now: '2026-12-14T00:00:00.000Z',
  });
  record.retainedLaunch = retained;
  return record;
}

describe('role advance queue rebuild', () => {
  it('drops the still-queued original first prompt when the attempt never shifted it', () => {
    const record = recordWithRetained();
    const original = firstPrompt(record.runId, retained.command, retained.context);
    record.delivery = { prompts: [original, 'follow-up-one', 'follow-up-two'], inFlight: true };

    requeueRoleFirstPrompt(record, false);

    expect(record.delivery).toEqual({ prompts: [original, 'follow-up-one', 'follow-up-two'], inFlight: false });
  });

  it('keeps every queued follow-up when the attempt already shifted the first prompt', () => {
    const record = recordWithRetained();
    const original = firstPrompt(record.runId, retained.command, retained.context);
    record.delivery = { prompts: ['queued follow-up'], inFlight: false };

    requeueRoleFirstPrompt(record, true);

    expect(record.delivery?.prompts).toEqual([original, 'queued follow-up']);
  });

  it('installs only a fresh first prompt when there is no delivery queue', () => {
    const record = recordWithRetained();

    requeueRoleFirstPrompt(record, false);

    expect(record.delivery?.prompts).toEqual([
      firstPrompt(record.runId, retained.command, retained.context),
    ]);
  });

  it('leaves the queue untouched when the record has no retained launch', () => {
    const record = recordWithRetained();
    record.retainedLaunch = undefined;
    const delivery = { prompts: ['kept'], inFlight: false };
    record.delivery = delivery;

    requeueRoleFirstPrompt(record, false);

    expect(record.delivery).toBe(delivery);
    expect(record.delivery?.prompts).toEqual(['kept']);
  });
});

describe('role entry launch', () => {
  it('carries the entry and retained command fields and omits the receipt-level fields', () => {
    const launch = roleEntryLaunch(
      { ...retained, timeoutMs: 1000, requestId: 'req-1', events: false },
      { harness: 'claude', model: 'claude-model', effort: 'high' },
    );

    expect(launch).toEqual({
      harness: 'claude',
      model: 'claude-model',
      effort: 'high',
      command: 'task',
      context: 'why',
      memoryId: '0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47',
    });
    expect(launch).not.toHaveProperty('timeoutMs');
    expect(launch).not.toHaveProperty('requestId');
    expect(launch).not.toHaveProperty('events');
    expect(launch).not.toHaveProperty('role');
  });

  it('carries the retained keep-alive setting onto the entry launch', () => {
    const launch = roleEntryLaunch(
      { ...retained, keepAlive: { minutes: 5, limitMinutes: 20 } },
      { harness: 'claude', model: 'claude-model' },
    );

    expect(launch).toEqual({
      harness: 'claude',
      model: 'claude-model',
      command: 'task',
      context: 'why',
      memoryId: '0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47',
      keepAlive: { minutes: 5, limitMinutes: 20 },
    });
    expect(launch).not.toHaveProperty('role');
  });

  it('omits absent optional fields instead of defaulting them', () => {
    const launch = roleEntryLaunch(
      { command: 'task' },
      { harness: 'codex', model: 'codex-model' },
    );

    expect(launch).toEqual({ harness: 'codex', model: 'codex-model', command: 'task' });
    expect(launch).not.toHaveProperty('effort');
    expect(launch).not.toHaveProperty('context');
    expect(launch).not.toHaveProperty('memoryId');
    expect(launch).not.toHaveProperty('keepAlive');
  });
});
