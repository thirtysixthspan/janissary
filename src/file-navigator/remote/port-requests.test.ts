import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RemoteFilesystemArguments, RemoteFilesystemOperation } from '../../remote/protocol-frames.js';
import {
  ENDED_REASON, LONG_REQUEST_DEADLINE_MS, REQUEST_DEADLINE_MS, RemotePortRequests, TIMED_OUT_REASON, requestDeadline,
} from './port-requests.js';

function track(
  requests: RemotePortRequests, request: string, operation: RemoteFilesystemOperation, args: RemoteFilesystemArguments = {},
): Promise<unknown> {
  return requests.add(request, { operation, args });
}

// A reply can be lost without the channel closing — the transport dies mid-request and the session
// comes back, or the detached peer evicts the reply from its bounded replay buffer — so a deadline
// is the only thing that ever settles such a request.
describe('RemotePortRequests deadlines', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('rejects an unanswered read-only request once its deadline passes', async () => {
    const requests = new RemotePortRequests();
    const pending = track(requests, 'r1', 'read-directory', { path: 'src' });
    let settled = false;
    void pending.then(() => { settled = true; }, () => { settled = true; });

    await vi.advanceTimersByTimeAsync(REQUEST_DEADLINE_MS - 1);
    expect(settled).toBe(false);

    const outcome = expect(pending).rejects.toThrow(TIMED_OUT_REASON);
    await vi.advanceTimersByTimeAsync(1);
    await outcome;
    expect(settled).toBe(true);
  });

  it('answers an unanswered mutating request with its failure value once its deadline passes', async () => {
    const requests = new RemotePortRequests();
    const pending = track(requests, 'r1', 'rename', { path: 'a.txt', name: 'b.txt' });
    const outcome = expect(pending).resolves.toMatchObject({ ok: false, reason: TIMED_OUT_REASON });

    await vi.advanceTimersByTimeAsync(REQUEST_DEADLINE_MS);
    await outcome;
  });

  it('gives work the far side really does, like a pull, the long deadline', async () => {
    expect(requestDeadline('git-pull')).toBe(LONG_REQUEST_DEADLINE_MS);
    expect(requestDeadline('search')).toBe(LONG_REQUEST_DEADLINE_MS);
    expect(requestDeadline('edit-file')).toBe(LONG_REQUEST_DEADLINE_MS);
    expect(requestDeadline('apply-patch')).toBe(LONG_REQUEST_DEADLINE_MS);
    expect(requestDeadline('search-text')).toBe(LONG_REQUEST_DEADLINE_MS);
    expect(requestDeadline('web-search')).toBe(LONG_REQUEST_DEADLINE_MS);
    expect(requestDeadline('web-fetch')).toBe(LONG_REQUEST_DEADLINE_MS);
    expect(requestDeadline('tts')).toBe(LONG_REQUEST_DEADLINE_MS);
    expect(requestDeadline('read-directory')).toBe(REQUEST_DEADLINE_MS);
    expect(requestDeadline('read-lines')).toBe(REQUEST_DEADLINE_MS);
    expect(requestDeadline('glob-paths')).toBe(REQUEST_DEADLINE_MS);
    expect(requestDeadline('grep-files')).toBe(REQUEST_DEADLINE_MS);
    const requests = new RemotePortRequests();
    const pending = track(requests, 'r1', 'git-pull');
    let settled = false;
    void pending.then(() => { settled = true; }, () => { settled = true; });
    const outcome = expect(pending).rejects.toThrow(TIMED_OUT_REASON);

    await vi.advanceTimersByTimeAsync(REQUEST_DEADLINE_MS);
    expect(settled).toBe(false);

    await vi.advanceTimersByTimeAsync(LONG_REQUEST_DEADLINE_MS - REQUEST_DEADLINE_MS);
    await outcome;
    expect(settled).toBe(true);
  });

  it('settles a request answered in time exactly once, with its reply', async () => {
    const requests = new RemotePortRequests();
    const pending = track(requests, 'r1', 'read-directory', { path: 'src' });

    requests.answer('r1', ['entry'], undefined);
    await vi.advanceTimersByTimeAsync(LONG_REQUEST_DEADLINE_MS);

    await expect(pending).resolves.toEqual(['entry']);
  });

  // The peer replays what it queued once the session reattaches, so a reply can still arrive late.
  it('drops a reply that arrives after its request timed out', async () => {
    const requests = new RemotePortRequests();
    const pending = track(requests, 'r1', 'read-directory', { path: 'src' });
    const outcome = expect(pending).rejects.toThrow(TIMED_OUT_REASON);

    await vi.advanceTimersByTimeAsync(REQUEST_DEADLINE_MS);
    await outcome;

    requests.answer('r1', ['late'], undefined);
    await expect(pending).rejects.toThrow(TIMED_OUT_REASON);
  });

  it('does not time out a request a close already settled', async () => {
    const requests = new RemotePortRequests();
    const pending = track(requests, 'r1', 'read-directory', { path: 'src' });
    const outcome = expect(pending).rejects.toThrow(ENDED_REASON);

    requests.failAll(ENDED_REASON);
    await vi.advanceTimersByTimeAsync(LONG_REQUEST_DEADLINE_MS);
    await outcome;

    await expect(pending).rejects.toThrow(ENDED_REASON);
  });
});
