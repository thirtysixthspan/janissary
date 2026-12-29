import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { harnessRuntime, sshRuntime } from './observers.js';
import { HarnessScreenReader } from './screen.js';
import { captureWiring } from './capture/wire.js';
import { createTranscriptSource } from './transcript/sources.js';
import { HarnessTranscriptTailer } from './transcript/tailer.js';
import * as config from '../config.js';
import type { Managers } from '../managers.js';
import type { RemoteChannel } from '../remote/channel/index.js';
import { notify } from '../notifications/index.js';
import { HarnessRuntime } from './runtime.js';
import type { KeepAliveHandle } from './keep/alive/index.js';

// `harnessRuntime()` has no dedicated test file today (`observers.test.ts` — the wiring it does is
// only exercised indirectly through `harness/manager.test.ts`). This covers the one branch the
// auto-accept-while-detached plan adds: a remote harness tab (`channel` set) gets no local screen
// reader or capture wiring at all — gate-detection, auto-approve, and busy status run server-side for
// it now — while everything else (recorder, transcript tailer) stays exactly as it is for a local tab.

vi.mock('../notifications/index.js', () => ({ notify: vi.fn() }));
vi.mock('./capture/wire.js', () => ({ captureWiring: vi.fn(() => ({})) }));
vi.mock('./transcript/sources.js', () => ({ createTranscriptSource: vi.fn() }));

const recorderMock = vi.hoisted(() => ({ instances: [] as { dispose: ReturnType<typeof vi.fn> }[] }));
vi.mock('./recorder.js', () => ({
  HarnessRecorder: vi.fn(function () {
    const instance = { dispose: vi.fn() };
    recorderMock.instances.push(instance);
    return instance;
  }),
}));

const tailerMock = vi.hoisted(() => ({ instances: [] as { dispose: ReturnType<typeof vi.fn> }[] }));
vi.mock('./transcript/tailer.js', () => ({
  HarnessTranscriptTailer: vi.fn(function () {
    const instance = { dispose: vi.fn() };
    tailerMock.instances.push(instance);
    return instance;
  }),
}));

function makeManagers(transcriptSource?: unknown): Managers {
  return {
    tab: { tabs: [] },
    pty: { spawnDimensions: () => ({ cols: 80, rows: 24 }), input: vi.fn() },
    remote: { transcriptSource: vi.fn(() => transcriptSource) },
  } as unknown as Managers;
}

describe('harnessRuntime', () => {
  beforeEach(() => {
    recorderMock.instances.length = 0;
    tailerMock.instances.length = 0;
    vi.mocked(captureWiring).mockClear().mockReturnValue({} as never);
    vi.mocked(HarnessTranscriptTailer).mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('builds a real local screen reader and calls captureWiring for a local tab', () => {
    const managers = makeManagers();
    const runtime = harnessRuntime({
      managers, name: 'claude', label: 'claude', id: 'pty-1', cwd: '/repo', autoApprove: false, autoResume: true, channel: undefined,
    });
    try {
      expect(runtime.reader).toBeInstanceOf(HarnessScreenReader);
      expect(captureWiring).toHaveBeenCalledWith(managers, 'claude', 'claude', 'pty-1', false, true, undefined);
      expect(recorderMock.instances).toHaveLength(1);
    } finally { runtime.dispose(); }
  });

  it('builds no screen reader and skips captureWiring for a remote tab', () => {
    const managers = makeManagers('remote transcript source');
    const runtime = harnessRuntime({
      managers, name: 'claude', label: 'claude', id: 'r1', cwd: '/repo', autoApprove: true, autoResume: false,
      keepAlive: { minutes: 5 }, channel: {} as unknown as RemoteChannel,
    });
    try {
      expect(runtime.reader).toBeUndefined();
      expect(runtime.autoApprover).toBeUndefined();
      expect(runtime.keepAlive).toBeUndefined();
      expect(captureWiring).not.toHaveBeenCalled();
      // The recorder and transcript tailer are unaffected — a remote tab still asciicast-records
      // locally and still tails a transcript, just from the far side's channel instead of a local
      // dot directory.
      expect(recorderMock.instances).toHaveLength(1);
      expect(tailerMock.instances).toHaveLength(1);
      expect(managers.remote.transcriptSource).toHaveBeenCalledWith('claude', 'r1');
    } finally { runtime.dispose(); }
  });

  it('passes a local tab’s keep-alive setting to captureWiring and owns the built module', () => {
    const managers = makeManagers();
    const setting = { minutes: 5, limitMinutes: 20 };
    const keepAliveHandle = {
      isKeepAliveTurn: vi.fn(() => false),
      onCapture: vi.fn(),
      onCommittedBusy: vi.fn(),
      state: vi.fn(() => 'waiting' as const),
      dispose: vi.fn(),
    } satisfies KeepAliveHandle;
    vi.mocked(captureWiring).mockReturnValue({ keepAlive: keepAliveHandle } as never);
    const runtime = harnessRuntime({
      managers, name: 'claude', label: 'claude', id: 'pty-1', cwd: '/repo', autoApprove: false, autoResume: true,
      keepAlive: setting, channel: undefined,
    });
    try {
      expect(captureWiring).toHaveBeenCalledWith(managers, 'claude', 'claude', 'pty-1', false, true, setting);
      expect(runtime.keepAlive).toBe(keepAliveHandle);
    } finally { runtime.dispose(); }
    expect(keepAliveHandle.dispose).toHaveBeenCalledOnce();
  });

  it('disposes a directly built runtime’s keep-alive module before its reader, exactly once across two dispose calls', () => {
    const order: string[] = [];
    const reader = { dispose: vi.fn(() => { order.push('reader'); }) };
    const keepAliveHandle: KeepAliveHandle = {
      isKeepAliveTurn: vi.fn(() => false),
      onCapture: vi.fn(),
      onCommittedBusy: vi.fn(),
      state: vi.fn(() => 'active' as const),
      dispose: vi.fn(() => { order.push('keepAlive'); }),
    };
    const runtime = new HarnessRuntime(
      reader as never, undefined, undefined, undefined, undefined, undefined, keepAliveHandle);

    runtime.dispose();
    runtime.dispose();

    expect(order).toEqual(['keepAlive', 'reader']);
    expect(reader.dispose).toHaveBeenCalledOnce();
    expect(keepAliveHandle.dispose).toHaveBeenCalledOnce();
  });

  it('passes the owning workspace to the local transcript reader', () => {
    const managers = makeManagers();
    managers.tab.tabs = [{ label: 'opencode', workspaceDir: '/repo/workspace' }] as Managers['tab']['tabs'];
    const runtime = harnessRuntime({
      managers, name: 'opencode', label: 'opencode', id: 'pty-1', cwd: '/repo/workspace/subdir',
      autoApprove: false, autoResume: false, channel: undefined,
    });
    try {
      expect(createTranscriptSource).toHaveBeenCalledWith('opencode', '/repo/workspace/subdir', expect.any(Number), '/repo/workspace', undefined);
    } finally { runtime.dispose(); }
  });

  it('passes a pre-created OpenCode session id to the local transcript reader', () => {
    const managers = makeManagers();
    const runtime = harnessRuntime({
      managers, name: 'opencode', label: 'opencode', id: 'pty-1', cwd: '/repo',
      autoApprove: false, autoResume: false, channel: undefined, sessionId: 'ses-1',
    });
    try {
      expect(createTranscriptSource).toHaveBeenLastCalledWith('opencode', '/repo', expect.any(Number), undefined, 'ses-1');
    } finally { runtime.dispose(); }
  });

  it('disposes cleanly with no reader to dispose (a remote tab\'s runtime)', () => {
    const managers = makeManagers();
    const runtime = harnessRuntime({
      managers, name: 'claude', label: 'claude', id: 'r1', cwd: '/repo', autoApprove: false, autoResume: false,
      channel: {} as unknown as RemoteChannel,
    });
    expect(() => runtime.dispose()).not.toThrow();
    expect(recorderMock.instances[0]?.dispose).toHaveBeenCalledOnce();
  });

  it('passes logEnabled false to the transcript tailer', () => {
    const defaults = config.getConfig();
    vi.spyOn(config, 'getConfig').mockReturnValue({ ...defaults, logEnabled: false });
    vi.mocked(createTranscriptSource).mockReturnValueOnce({ poll: () => [], resolved: () => false });
    const managers = makeManagers();
    const runtime = harnessRuntime({
      managers, name: 'claude', label: 'claude', id: 'pty-1', cwd: '/repo', autoApprove: false, autoResume: false, channel: undefined,
    });
    try {
      expect(vi.mocked(HarnessTranscriptTailer).mock.lastCall?.[3]).toBe(false);
    } finally { runtime.dispose(); }
  });

  it('passes logEnabled true to the transcript tailer', () => {
    const defaults = config.getConfig();
    vi.spyOn(config, 'getConfig').mockReturnValue({ ...defaults, logEnabled: true });
    vi.mocked(createTranscriptSource).mockReturnValueOnce({ poll: () => [], resolved: () => false });
    const managers = makeManagers();
    const runtime = harnessRuntime({
      managers, name: 'claude', label: 'claude', id: 'pty-1', cwd: '/repo', autoApprove: false, autoResume: false, channel: undefined,
    });
    try {
      expect(vi.mocked(HarnessTranscriptTailer).mock.lastCall?.[3]).toBe(true);
    } finally { runtime.dispose(); }
  });

  it('reports transcript write failures separately from source failures', () => {
    vi.mocked(notify).mockClear();
    vi.mocked(createTranscriptSource).mockReturnValueOnce({ poll: () => [], resolved: () => false });
    const managers = makeManagers();
    const runtime = harnessRuntime({
      managers, name: 'claude', label: 'claude', id: 'pty-1', cwd: '/repo', autoApprove: false, autoResume: false, channel: undefined,
    });
    try {
      vi.mocked(HarnessTranscriptTailer).mock.lastCall?.[4]?.();
      expect(notify).toHaveBeenCalledExactlyOnceWith(managers, 'harness-transcript-failed', 'claude');
    } finally { runtime.dispose(); }
  });

  it('builds no recorder for a harness tab when logEnabled is false', () => {
    const defaults = config.getConfig();
    vi.spyOn(config, 'getConfig').mockReturnValue({ ...defaults, logEnabled: false });
    vi.mocked(createTranscriptSource).mockReturnValueOnce({ poll: () => [], resolved: () => false });
    const managers = makeManagers();
    const runtime = harnessRuntime({
      managers, name: 'claude', label: 'claude', id: 'pty-1', cwd: '/repo', autoApprove: false, autoResume: false, channel: undefined,
    });
    try {
      expect(recorderMock.instances).toHaveLength(0);
      expect(runtime.recorder).toBeUndefined();
      expect(runtime.reader).toBeInstanceOf(HarnessScreenReader);
      expect(captureWiring).toHaveBeenCalledOnce();
      expect(tailerMock.instances).toHaveLength(1);
    } finally { runtime.dispose(); }
  });

  it('builds no recorder for a remote harness tab when logEnabled is false', () => {
    const defaults = config.getConfig();
    vi.spyOn(config, 'getConfig').mockReturnValue({ ...defaults, logEnabled: false });
    const managers = makeManagers('remote transcript source');
    const runtime = harnessRuntime({
      managers, name: 'claude', label: 'claude', id: 'r1', cwd: '/repo', autoApprove: false, autoResume: false,
      channel: {} as unknown as RemoteChannel,
    });
    try {
      expect(recorderMock.instances).toHaveLength(0);
      expect(tailerMock.instances).toHaveLength(1);
    } finally { runtime.dispose(); }
  });

  it('builds a recorder for a harness tab when logEnabled is true', () => {
    const defaults = config.getConfig();
    vi.spyOn(config, 'getConfig').mockReturnValue({ ...defaults, logEnabled: true });
    const managers = makeManagers();
    const runtime = harnessRuntime({
      managers, name: 'claude', label: 'claude', id: 'pty-1', cwd: '/repo', autoApprove: false, autoResume: false, channel: undefined,
    });
    try {
      expect(recorderMock.instances).toHaveLength(1);
      expect(runtime.recorder).toBe(recorderMock.instances[0]);
    } finally { runtime.dispose(); }
  });

  it('builds no recorder for an ssh tab when logEnabled is false', () => {
    const defaults = config.getConfig();
    vi.spyOn(config, 'getConfig').mockReturnValue({ ...defaults, logEnabled: false });
    const runtime = sshRuntime(makeManagers(), 'pty-ssh', 'devbox', 'ssh devbox');
    try {
      expect(recorderMock.instances).toHaveLength(0);
      expect(runtime.recorder).toBeUndefined();
      expect(runtime.reader).toBeInstanceOf(HarnessScreenReader);
    } finally { runtime.dispose(); }
  });

  it('gates a remote tab\'s transcript file on logEnabled too', () => {
    const defaults = config.getConfig();
    vi.spyOn(config, 'getConfig').mockReturnValue({ ...defaults, logEnabled: false });
    const managers = makeManagers('remote transcript source');
    const runtime = harnessRuntime({
      managers, name: 'claude', label: 'claude', id: 'r1', cwd: '/repo', autoApprove: false, autoResume: false,
      channel: {} as unknown as RemoteChannel,
    });
    try {
      expect(vi.mocked(HarnessTranscriptTailer).mock.lastCall?.[3]).toBe(false);
    } finally { runtime.dispose(); }
  });
});
