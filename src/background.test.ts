import { afterEach, expect, it, vi } from 'vitest';
import { settleInBackground } from './background.js';

afterEach(() => { vi.restoreAllMocks(); });

// Every handler here runs in a microtask, and all of those have run by the next turn of the event loop.
const nextTurn = () => new Promise<void>((resolve) => { setImmediate(resolve); });

it('does not report a fulfilled task', async () => {
  const report = vi.fn();
  settleInBackground(Promise.resolve('finished'), report);
  await nextTurn();
  expect(report).not.toHaveBeenCalled();
});

it('reports the original rejection to its handler', async () => {
  const report = vi.fn();
  const failure = new Error('task failed');
  settleInBackground(Promise.reject(failure), report);
  await nextTurn();
  expect(report).toHaveBeenCalledExactlyOnceWith(failure);
});

it('writes only the first line of an unexpected rejection to stderr', async () => {
  const write = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
  settleInBackground(Promise.reject(new Error('could not finish\nprivate detail')));
  await nextTurn();
  expect(write).toHaveBeenCalledExactlyOnceWith('background task failed: could not finish\n');
});

it.each(['throws', 'rejects'])('contains a reporter that %s', async (mode) => {
  const write = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
  const unhandled = vi.fn();
  const failure = new Error('task failed');
  const reportFailure = new Error('reporter failed');
  const report = vi.fn(() => {
    if (mode === 'throws') throw reportFailure;
    return Promise.reject(reportFailure);
  });
  process.on('unhandledRejection', unhandled);
  try {
    settleInBackground(Promise.reject(failure), report);
    await nextTurn();
    expect(report).toHaveBeenCalledExactlyOnceWith(failure);
    expect(write).toHaveBeenNthCalledWith(1, 'background task failed: task failed\n');
    expect(write).toHaveBeenNthCalledWith(2, 'background task failed: reporter failed\n');
    expect(unhandled).not.toHaveBeenCalled();
  } finally {
    process.off('unhandledRejection', unhandled);
  }
});

it('leaves a quietly observed readiness promise rejected for later callers', async () => {
  const write = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
  const failure = new Error('connection dropped before readiness');
  const ready = Promise.reject(failure);
  settleInBackground(ready, () => {});
  await nextTurn();
  await expect(ready).rejects.toBe(failure);
  expect(write).not.toHaveBeenCalled();
});
