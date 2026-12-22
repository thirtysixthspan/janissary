import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CommandInvocationContext } from './types.js';
import { command } from './tts.js';

const mocks = vi.hoisted(() => ({ runTtsInTab: vi.fn() }));

vi.mock('../tts/tab-tts.js', () => ({ runTtsInTab: mocks.runTtsInTab }));

type Appended = { label: string; entry: { input: string; output: string }; invocationId?: string };

function managersWith(appended: Appended[]) {
  return {
    tab: {
      append: (label: string, entry: { input: string; output: string }) => { appended.push({ label, entry }); },
      appendForInvocation: (label: string, entry: { input: string; output: string }, invocationId: string) => {
        appended.push({ label, entry, invocationId });
      },
    },
  } as never;
}

describe('tts command match', () => {
  it('claims tts lines in any letter case and rejects other first words', () => {
    expect(command.match('tts')).toBe(true);
    expect(command.match('tts text hi')).toBe(true);
    expect(command.match('TTS file a.txt')).toBe(true);
    expect(command.match('ttsx')).toBe(false);
    expect(command.match('text hi')).toBe(false);
  });

  it('accepts each of its samples', () => {
    expect(command.samples).toHaveLength(3);
    for (const sample of command.samples) expect(command.match(sample)).toBe(true);
  });
});

describe('tts command run', () => {
  let appended: Appended[];

  beforeEach(() => {
    appended = [];
    vi.resetAllMocks();
    mocks.runTtsInTab.mockResolvedValue('Wrote /ws/.janissary/tts/a.wav (1.00 s).');
  });

  it('runs the tab service as a user and appends the input and output once', async () => {
    const managers = managersWith(appended);
    await command.run('tts text hi', { label: 'janus', index: 0 }, managers);
    expect(mocks.runTtsInTab.mock.calls).toEqual([[managers, 'janus', 'tts text hi', { caller: 'user' }]]);
    expect(appended).toEqual([
      { label: 'janus', entry: { input: 'tts text hi', output: 'Wrote /ws/.janissary/tts/a.wav (1.00 s).' } },
    ]);
  });

  it('passes a bare tts line through unchanged and appends its output', async () => {
    const managers = managersWith(appended);
    mocks.runTtsInTab.mockResolvedValue('both usage lines');
    await command.run('tts', { label: 'janus', index: 0 }, managers);
    expect(mocks.runTtsInTab.mock.calls).toEqual([[managers, 'janus', 'tts', { caller: 'user' }]]);
    expect(appended).toEqual([{ label: 'janus', entry: { input: 'tts', output: 'both usage lines' } }]);
  });

  it('passes no signal from an invocation and appends through it', async () => {
    const managers = managersWith(appended);
    const controller = new AbortController();
    const invocation = { invocationId: 'inv-1', signal: controller.signal } as CommandInvocationContext;
    await command.run('tts text hi', { label: 'janus', index: 0 }, managers, invocation);
    expect(mocks.runTtsInTab.mock.calls).toEqual([[managers, 'janus', 'tts text hi', { caller: 'user' }]]);
    expect(appended).toEqual([
      {
        label: 'janus',
        entry: { input: 'tts text hi', output: 'Wrote /ws/.janissary/tts/a.wav (1.00 s).' },
        invocationId: 'inv-1',
      },
    ]);
  });

  it('appends nothing when the tab service rejects', async () => {
    const managers = managersWith(appended);
    mocks.runTtsInTab.mockRejectedValue(new Error('boom'));
    await expect(command.run('tts text hi', { label: 'janus', index: 0 }, managers)).rejects.toThrow('boom');
    expect(appended).toEqual([]);
  });
});
