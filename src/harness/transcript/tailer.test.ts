import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PassThrough } from 'node:stream';
import { HarnessTranscriptTailer } from './tailer.js';
import { ensureHarnessTranscriptDirectory, harnessTranscriptPath } from '../transcript-file.js';
import { createWriteStream } from 'node:fs';
import { MAX_PENDING_APPEND_BYTES } from '../../bounded-append-file.js';
import type { TranscriptSource } from './source.js';

vi.mock('../transcript-file.js', () => ({
  ensureHarnessTranscriptDirectory: vi.fn(),
  harnessTranscriptPath: vi.fn((label: string) => `/project/.janissary/transcripts/harness/${label}-now.txt`),
}));

const streamMock = vi.hoisted(() => ({ writes: [] as string[], ended: 0 }));
vi.mock('node:fs', () => ({
  createWriteStream: vi.fn(() => {
    const stream = new PassThrough();
    return Object.assign(stream, {
      write: vi.fn((chunk: string) => { streamMock.writes.push(chunk); }),
      end: vi.fn(() => { streamMock.ended += 1; stream.emit('close'); }),
      destroy: vi.fn(),
    });
  }),
}));

// A source under the test's control: `queue` is drained one poll at a time, and `resolves` decides
// whether the tailer ever considers the session found.
function fakeSource(queue: string[][], resolves = true): TranscriptSource {
  return {
    poll: () => queue.shift() ?? [],
    resolved: () => resolves && queue.length === 0,
  };
}

const POLL_MS = 2000;
const DEADLINE_MS = 120_000;

beforeEach(() => {
  vi.useFakeTimers();
  streamMock.writes.length = 0;
  streamMock.ended = 0;
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('HarnessTranscriptTailer', () => {
  it('creates no file and holds no entries before the first record', () => {
    const tailer = new HarnessTranscriptTailer('claude', fakeSource([[]]), vi.fn(), true);
    vi.advanceTimersByTime(POLL_MS * 3);
    expect(tailer.entriesAfter(0)).toEqual([]);
    expect(tailer.transcriptFile()).toBeUndefined();
    expect(createWriteStream).not.toHaveBeenCalled();
    expect(ensureHarnessTranscriptDirectory).not.toHaveBeenCalled();
    tailer.dispose();
  });

  it('accumulates entries and appends them to one lazily opened stream', () => {
    const tailer = new HarnessTranscriptTailer('claude', fakeSource([['user: hello'], ['assistant: hi']]), vi.fn(), true);
    vi.advanceTimersByTime(POLL_MS);
    expect(tailer.entriesAfter(0)).toEqual(['user: hello']);
    expect(tailer.transcriptFile()).toBe('/project/.janissary/transcripts/harness/claude-now.txt');
    vi.advanceTimersByTime(POLL_MS);
    expect(tailer.entriesAfter(0)).toEqual(['user: hello', 'assistant: hi']);
    expect(createWriteStream).toHaveBeenCalledTimes(1);
    expect(streamMock.writes).toEqual(['user: hello\n\n', 'assistant: hi\n\n']);
    expect(harnessTranscriptPath).toHaveBeenCalledWith('claude', expect.any(Number));
    tailer.dispose();
  });

  it('writes each tab to its own file', () => {
    const claude = new HarnessTranscriptTailer('claude', fakeSource([['claude: hi']]), vi.fn(), true);
    const codex = new HarnessTranscriptTailer('codex', fakeSource([['codex: yo']]), vi.fn(), true);
    vi.advanceTimersByTime(POLL_MS);
    expect(createWriteStream).toHaveBeenCalledTimes(2);
    expect(createWriteStream).toHaveBeenCalledWith('/project/.janissary/transcripts/harness/claude-now.txt', { flags: 'a' });
    expect(createWriteStream).toHaveBeenCalledWith('/project/.janissary/transcripts/harness/codex-now.txt', { flags: 'a' });
    expect(harnessTranscriptPath).toHaveBeenCalledTimes(2);
    expect(harnessTranscriptPath).toHaveBeenCalledWith('claude', expect.any(Number));
    expect(harnessTranscriptPath).toHaveBeenCalledWith('codex', expect.any(Number));
    expect(claude.transcriptFile()).toBe('/project/.janissary/transcripts/harness/claude-now.txt');
    expect(codex.transcriptFile()).toBe('/project/.janissary/transcripts/harness/codex-now.txt');
    claude.dispose();
    codex.dispose();
  });

  it('reports a directory failure once and still collects later entries', () => {
    vi.mocked(ensureHarnessTranscriptDirectory).mockImplementationOnce(() => { throw new Error('read only'); });
    const onUnavailable = vi.fn();
    const onFileFailure = vi.fn();
    const tailer = new HarnessTranscriptTailer(
      'claude', fakeSource([['first'], ['later']]), onUnavailable, true, onFileFailure,
    );
    vi.advanceTimersByTime(POLL_MS * 2);
    expect(tailer.entriesAfter(0)).toEqual(['first', 'later']);
    expect(onFileFailure).toHaveBeenCalledOnce();
    expect(onUnavailable).not.toHaveBeenCalled();
    expect(ensureHarnessTranscriptDirectory).toHaveBeenCalledOnce();
    expect(createWriteStream).not.toHaveBeenCalled();
    expect(tailer.transcriptFile()).toBeUndefined();
    tailer.dispose();
  });

  it('abandons a failed stream once and retains the path to earlier entries', () => {
    const onFileFailure = vi.fn();
    const tailer = new HarnessTranscriptTailer(
      'claude', fakeSource([['first'], ['later']]), vi.fn(), true, onFileFailure,
    );
    vi.advanceTimersByTime(POLL_MS);
    const stream = vi.mocked(createWriteStream).mock.results[0]?.value;
    stream.emit('error', new Error('disk full'));
    stream.emit('error', new Error('disk full'));
    vi.advanceTimersByTime(POLL_MS);
    expect(stream.destroy).toHaveBeenCalledOnce();
    expect(onFileFailure).toHaveBeenCalledOnce();
    expect(createWriteStream).toHaveBeenCalledOnce();
    expect(streamMock.writes).toEqual(['first\n\n']);
    expect(tailer.transcriptFile()).toBe('/project/.janissary/transcripts/harness/claude-now.txt');
    expect(tailer.entriesAfter(0)).toEqual(['first', 'later']);
    tailer.dispose();
  });

  it('abandons a batch that exceeds the pending byte limit', () => {
    const oversized = 'x'.repeat(MAX_PENDING_APPEND_BYTES);
    const onFileFailure = vi.fn();
    const tailer = new HarnessTranscriptTailer(
      'claude', fakeSource([[oversized], ['later']]), vi.fn(), true, onFileFailure,
    );
    vi.advanceTimersByTime(POLL_MS * 2);
    expect(onFileFailure).toHaveBeenCalledOnce();
    expect(streamMock.writes).toEqual([]);
    expect(tailer.entriesAfter(1)).toEqual(['later']);
    tailer.dispose();
  });

  it('serves entries after a caller\'s own index', () => {
    const tailer = new HarnessTranscriptTailer('claude', fakeSource([['one', 'two'], ['three']]), vi.fn(), true);
    vi.advanceTimersByTime(POLL_MS * 2);
    expect(tailer.entriesAfter(2)).toEqual(['three']);
    expect(tailer.entriesAfter(3)).toEqual([]);
    tailer.dispose();
  });

  it('notifies exactly once at the resolve deadline and stops polling', () => {
    const onUnavailable = vi.fn();
    const poll = vi.fn(() => []);
    const tailer = new HarnessTranscriptTailer('claude', { poll, resolved: () => false }, onUnavailable, true);
    vi.advanceTimersByTime(DEADLINE_MS);
    expect(onUnavailable).toHaveBeenCalledTimes(1);
    const pollsAtDeadline = poll.mock.calls.length;
    vi.advanceTimersByTime(DEADLINE_MS);
    expect(onUnavailable).toHaveBeenCalledTimes(1);
    expect(poll).toHaveBeenCalledTimes(pollsAtDeadline);
    tailer.dispose();
  });

  it('never notifies while the source has resolved', () => {
    const onUnavailable = vi.fn();
    const tailer = new HarnessTranscriptTailer('claude', fakeSource([['user: hello']]), onUnavailable, true);
    vi.advanceTimersByTime(DEADLINE_MS * 2);
    expect(onUnavailable).not.toHaveBeenCalled();
    tailer.dispose();
  });

  it('reports a fatal read once, stops polling, and retains the blocks it received', () => {
    const onUnavailable = vi.fn();
    const dispose = vi.fn();
    const poll = vi.fn<TranscriptSource['poll']>()
      .mockReturnValueOnce(['already read'])
      .mockReturnValue({ error: 'no such column: data', blocks: ['last buffered entry'] });
    const tailer = new HarnessTranscriptTailer('opencode', { poll, resolved: () => true, dispose }, onUnavailable, false);

    vi.advanceTimersByTime(POLL_MS);
    expect(onUnavailable).not.toHaveBeenCalled();
    vi.advanceTimersByTime(POLL_MS);
    expect(onUnavailable).toHaveBeenCalledExactlyOnceWith('no such column: data');
    expect(tailer.entriesAfter(0)).toEqual(['already read', 'last buffered entry']);

    vi.advanceTimersByTime(DEADLINE_MS * 2);
    tailer.dispose();
    expect(poll).toHaveBeenCalledTimes(2);
    expect(dispose).toHaveBeenCalledOnce();
    expect(onUnavailable).toHaveBeenCalledOnce();
  });

  it('stops polling and closes the stream on dispose', () => {
    const poll = vi.fn(() => ['user: hello']);
    const tailer = new HarnessTranscriptTailer('claude', { poll, resolved: () => true }, vi.fn(), true);
    vi.advanceTimersByTime(POLL_MS);
    tailer.dispose();
    const pollsAtDispose = poll.mock.calls.length;
    vi.advanceTimersByTime(POLL_MS * 5);
    expect(poll).toHaveBeenCalledTimes(pollsAtDispose);
    expect(streamMock.ended).toBe(1);
  });

  it('disables itself when the source throws instead of escalating', () => {
    const poll = vi.fn(() => { throw new Error('unreadable'); });
    const tailer = new HarnessTranscriptTailer('claude', { poll, resolved: () => false }, vi.fn(), true);
    expect(() => { vi.advanceTimersByTime(POLL_MS * 4); }).not.toThrow();
    expect(poll).toHaveBeenCalledTimes(1);
    tailer.dispose();
  });

  it('keeps entries in memory without a file when persist is false', () => {
    const tailer = new HarnessTranscriptTailer('claude', fakeSource([['user: hello'], ['assistant: hi']]), vi.fn(), false);
    vi.advanceTimersByTime(POLL_MS * 2);
    expect(tailer.entriesAfter(0)).toEqual(['user: hello', 'assistant: hi']);
    expect(tailer.transcriptFile()).toBeUndefined();
    expect(createWriteStream).not.toHaveBeenCalled();
    expect(ensureHarnessTranscriptDirectory).not.toHaveBeenCalled();
    expect(harnessTranscriptPath).not.toHaveBeenCalled();
    tailer.dispose();
  });

  it('still notifies once at the resolve deadline when persist is false', () => {
    const onUnavailable = vi.fn();
    const poll = vi.fn(() => []);
    const tailer = new HarnessTranscriptTailer('claude', { poll, resolved: () => false }, onUnavailable, false);
    vi.advanceTimersByTime(DEADLINE_MS);
    expect(onUnavailable).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(DEADLINE_MS);
    expect(onUnavailable).toHaveBeenCalledTimes(1);
    tailer.dispose();
  });
});
