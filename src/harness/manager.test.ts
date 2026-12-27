import { assert, describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { HarnessManager } from './manager.js';
import type { SpawnTabOptions } from './spawn-options.js';
import { TerminalRuntimeManager } from '../terminal-runtime/manager.js';
import { HarnessScreenReader } from './screen.js';
import { HarnessRecorder } from './recorder.js';
import { writeCaptureFile } from './capture/file.js';
import { notify } from '../notifications/index.js';
import { readHostsFile } from '../plugins/hosts/hosts-file.js';
import { autoApproveWithoutWorkspaceWarning } from './auto/approve.js';
import { hasLeftoverWorkspace, isWorkspaceRunning, removeLeftoverWorkspace } from '../launch-name/leftover.js';
import { messageBus } from '../bus.js';
import * as config from '../config.js';
import type { Managers } from '../managers.js';
import { BUNDLED_MODEL_CATALOG, type ModelCatalog } from '../models/catalog-file.js';
import type { Tab } from '../tab/types.js';
import { tabRuntime } from '../tab/runtime.js';
import { insertTab, type TabOperationsPort } from '../tab/operations.js';
import type { RemoteSessionView } from '../protocol.js';
import { byLabel, harnessTab } from '../tab/lookup.js';
import { DEFAULT_ROLES } from '../plugins/roles/default-roles.js';
import { writeRolesFile } from '../plugins/roles/roles-file.js';
import type { Role, RoleEntry } from '../plugins/roles/shared.js';
import { RunService } from './delegation/run/service.js';
import { CHILD_EXITED_REASON, CHILD_TAB_CLOSED_REASON } from './delegation/run/launch-outcome.js';
import { LocalLaunch } from './delegation/local/launch.js';
import { delegationServiceFor, localDelegationService } from './delegation/local/service.js';

vi.mock('./capture/file.js', () => ({
  writeCaptureFile: vi.fn(() => '/project/.janissary/captures/claude-now.txt'),
}));

vi.mock('./scratch-dir.js', () => ({
  claudeTmpDir: vi.fn((cwd: string) => `${cwd}/.janissary/temp`),
  harnessEnv: vi.fn((name: string, cwd: string) => (name === 'claude'
    ? { CLAUDE_CODE_TMPDIR: `${cwd}/.janissary/temp`, DISABLE_AUTOUPDATER: '1' }
    : undefined)),
  harnessSpawnEnv: vi.fn((options: { name: string; cwd: string }) => ({
    env: options.name === 'claude'
      ? { CLAUDE_CODE_TMPDIR: `${options.cwd}/.janissary/temp`, DISABLE_AUTOUPDATER: '1' }
      : undefined,
  })),
}));

vi.mock('../notifications/index.js', () => ({ notify: vi.fn() }));

vi.mock('../plugins/hosts/hosts-file.js', () => ({
  readHostsFile: vi.fn(() => ({ hosts: [], path: '', usable: true, problems: [] })),
}));

// No workspace folder exists or is held for any label unless a test says so, so a `-w` launch goes
// ahead without touching the filesystem.
vi.mock('../launch-name/leftover.js', () => ({
  isWorkspaceRunning: vi.fn(() => false),
  hasLeftoverWorkspace: vi.fn(() => false),
  removeLeftoverWorkspace: vi.fn(),
}));

// Mock the recorder so the manager's lifecycle wiring can be asserted without touching the
// filesystem; each construction records a disposable stub.
const recorderMock = vi.hoisted(() => ({ instances: [] as { dispose: ReturnType<typeof vi.fn> }[] }));
vi.mock('./recorder.js', () => ({
  HarnessRecorder: vi.fn(function () {
    const instance = { dispose: vi.fn(), recordingPath: vi.fn() };
    recorderMock.instances.push(instance);
    return instance;
  }),
}));

// Mock the transcript tailer for the same reason as the recorder: the manager's lifecycle wiring is
// what's under test here, not the tailing itself (that lives in `transcript/tailer.test.ts`).
const tailerMock = vi.hoisted(() => ({ instances: [] as { dispose: ReturnType<typeof vi.fn>; transcriptFile: ReturnType<typeof vi.fn> }[] }));
vi.mock('./transcript/tailer.js', () => ({
  HarnessTranscriptTailer: vi.fn(function () {
    const instance = { dispose: vi.fn(), transcriptFile: vi.fn(), entriesAfter: vi.fn(() => []) };
    tailerMock.instances.push(instance);
    return instance;
  }),
}));

const terminalRuntimeManagers: TerminalRuntimeManager[] = [];
afterEach(() => {
  for (const manager of terminalRuntimeManagers) manager.dispose();
  terminalRuntimeManagers.length = 0;
});

function makeManagers(
  modelCatalog: ModelCatalog = BUNDLED_MODEL_CATALOG,
  launchDir = '/project',
): {
  managers: Managers; tabs: Tab[]; edit: ReturnType<typeof vi.fn>; scheduleSet: ReturnType<typeof vi.fn>;
  scheduleCancel: ReturnType<typeof vi.fn>; appended: { label: string; entry: Tab['log'][number] }[];
  pendingQuestion: ReturnType<typeof vi.fn>;
} {
  const tabs: Tab[] = [];
  const creator = { label: 'janus', log: [] } as unknown as Tab;
  tabs.push(creator);
  const edit = vi.fn();
  const scheduleSet = vi.fn();
  const scheduleCancel = vi.fn();
  const appended: { label: string; entry: Tab['log'][number] }[] = [];
  const append = vi.fn((label: string, entry: Tab['log'][number]) => { appended.push({ label, entry }); });
  const pendingQuestion = vi.fn(() => {});
  const busy = new Set<string>();
  const modelsFor = (harness: string) => (modelCatalog[harness] ?? [])
    .filter((record) => record.disabled !== true)
    .map((record) => record.id);
  const managers = {
    models: {
      modelsFor,
      isKnownModel: (harness: string, model: string) => modelsFor(harness).includes(model),
      reload: vi.fn(),
    },
    tab: {
      tabs,
      launchDir,
      cur: () => creator,
      allLabels: () => tabs.map((tab) => tab.label),
      cwdOf: () => '/project',
      setCwd: () => {},
      insertTabInGroup: (tab: Tab) => { tabs.push(tab); },
      isBusy: (label: string) => busy.has(label),
      addBusy: vi.fn((label: string) => { busy.add(label); }),
      deleteBusy: vi.fn((label: string) => { busy.delete(label); }),
      markUnread: vi.fn(),
      clearUnread: vi.fn(),
      findIndex: (label: string) => tabs.findIndex((tab) => tab.label === label),
      // Delegates to the real lookup over the same array rather than re-implementing the scan, so
      // the fake cannot answer differently from the manager it stands in for.
      harnessTab: (label: string) => harnessTab(tabs, label),
      byLabel: (label: string) => byLabel(tabs, label),
      setActiveTab: vi.fn((index: number) => { managers.tab.activeTab = index; }),
      append,
      appendForInvocation: append,
      activeTab: 0,
      // Runs the harness release the real close walk performs before dropping the tab, so a
      // close through the tab manager settles a delegated run the way the application does.
      closeTab: vi.fn((index: number) => {
        const tab = tabs[index];
        if (!tab) return;
        managers.harness?.closeTab(tab.label);
        tabs.splice(index, 1);
      }),
    },
    pty: {
      spawn: vi.fn(() => 'pty-1'),
      spawnDimensions: () => ({ cols: 80, rows: 24 }),
      input: vi.fn(),
      // Stands in for the rule `ownsTerminal` already applies: a plugin tab's own PTY is found by
      // label, which is the only way a shell tab's recorder can be reached.
      terminalIdFor: vi.fn(() => 'pty-1'),
      isRunningFor: vi.fn(() => true),
    },
    workspace: { create: () => ({ dir: '/workspace/claude' }), preflight: vi.fn() },
    openFile: { edit },
    schedule: { set: scheduleSet, cancel: scheduleCancel, add: vi.fn() },
    questions: { pendingFor: pendingQuestion },
    sessions: { view: vi.fn(() => []), recordForProcess: vi.fn() },
  } as unknown as Managers;
  const terminalRuntime = new TerminalRuntimeManager(managers);
  terminalRuntimeManagers.push(terminalRuntime);
  Object.assign(managers, { terminalRuntime });
  return { managers, tabs, edit, scheduleSet, scheduleCancel, appended, pendingQuestion };
}

describe('harness capture', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    recorderMock.instances.length = 0;
  });

  afterEach(() => {
    messageBus.emit('pty', { type: 'exit', id: 'pty-1', exitCode: 0 });
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('errors when no tab has the label', () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness capture nope')).toBe('No tab labeled "nope".');
  });

  it('errors when the tab is not a harness tab', () => {
    const { managers, tabs } = makeManagers();
    const manager = new HarnessManager(managers);
    tabs.push({ label: 'plain' } as unknown as Tab);
    expect(manager.run('harness capture plain')).toBe('"plain" is not a harness tab.');
  });

  it('reports no capture for a harness-payload tab with no reader (the ssh case)', () => {
    const { managers, tabs } = makeManagers();
    const manager = new HarnessManager(managers);
    tabs.push({ label: 'ssh', harness: { name: 'ssh', program: 'ssh', ptyId: 'pty-ssh', status: 'running' } } as unknown as Tab);
    expect(manager.run('harness capture ssh')).toBe('No capture available for "ssh" yet.');
  });

  it('reports no capture before the harness has produced settled output', () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude')).toBeUndefined();
    expect(manager.run('harness capture claude')).toBe('No capture available for "claude" yet.');
  });

  it('writes the latest capture to a file and opens it in the editor', async () => {
    const { managers, edit } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude')).toBeUndefined();
    messageBus.emit('pty', { type: 'data', id: 'pty-1', data: 'screen contents' });
    await vi.advanceTimersByTimeAsync(1001);
    expect(manager.run('harness capture claude')).toBeUndefined();
    expect(writeCaptureFile).toHaveBeenCalledWith('claude', expect.any(Number), 'screen contents');
    expect(edit).toHaveBeenCalledWith('harness capture claude', '/project/.janissary/captures/claude-now.txt', 'janus');
  });
});

describe('harness transcript', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    tailerMock.instances.length = 0;
  });

  afterEach(() => {
    messageBus.emit('pty', { type: 'exit', id: 'pty-1', exitCode: 0 });
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('errors when no tab has the label', () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness transcript nope')).toBe('No tab labeled "nope".');
  });

  it('errors when the tab is not a harness tab', () => {
    const { managers, tabs } = makeManagers();
    const manager = new HarnessManager(managers);
    tabs.push({ label: 'plain' } as unknown as Tab);
    expect(manager.run('harness transcript plain')).toBe('"plain" is not a harness tab.');
  });

  it('reports no transcript for an ssh tab, which has a harness payload but no tailer', () => {
    const { managers, tabs } = makeManagers();
    const manager = new HarnessManager(managers);
    tabs.push({ label: 'ssh', harness: { name: 'ssh', program: 'ssh', ptyId: 'pty-ssh', status: 'running' } } as unknown as Tab);
    expect(manager.run('harness transcript ssh')).toBe('No transcript available for "ssh" yet.');
  });

  it('reports no transcript before the tailer has written a file', () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude')).toBeUndefined();
    expect(manager.run('harness transcript claude')).toBe('No transcript available for "claude" yet.');
  });

  it('opens the transcript file in the editor once one exists', () => {
    const { managers, edit } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude')).toBeUndefined();
    tailerMock.instances[0].transcriptFile.mockReturnValue('/project/.janissary/transcripts/harness/claude-now.txt');
    expect(manager.run('harness transcript claude')).toBeUndefined();
    expect(edit).toHaveBeenCalledWith(
      'harness transcript claude',
      '/project/.janissary/transcripts/harness/claude-now.txt',
      'janus',
    );
  });
});

describe('HarnessManager recorder lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    recorderMock.instances.length = 0;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('creates a recorder when a harness tab spawns', () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude')).toBeUndefined();
    expect(recorderMock.instances).toHaveLength(1);
  });

  it('disposes the recorder when its PTY exits', async () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    manager.run('harness claude');
    messageBus.emit('pty', { type: 'exit', id: 'pty-1', exitCode: 0 });
    await Promise.resolve();
    expect(recorderMock.instances[0].dispose).toHaveBeenCalledOnce();
  });
});

describe('HarnessManager transcript tailer lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    tailerMock.instances.length = 0;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('creates a tailer when a harness tab spawns and exposes it by label', () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude')).toBeUndefined();
    expect(tailerMock.instances).toHaveLength(1);
    expect(manager.transcriptTailer('claude')).toBe(tailerMock.instances[0]);
  });

  it('has no tailer for an ssh tab, which shares the harness-view shape but runs no harness', () => {
    const { managers, tabs } = makeManagers();
    const manager = new HarnessManager(managers);
    tabs.push({ label: 'ssh', harness: { name: 'ssh', program: 'ssh', ptyId: 'pty-ssh', status: 'running' } } as unknown as Tab);
    expect(manager.transcriptTailer('ssh')).toBeUndefined();
    expect(tailerMock.instances).toHaveLength(0);
  });

  it('disposes the tailer when its PTY exits', async () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    manager.run('harness claude');
    messageBus.emit('pty', { type: 'exit', id: 'pty-1', exitCode: 0 });
    await Promise.resolve();
    expect(tailerMock.instances[0].dispose).toHaveBeenCalledOnce();
    expect(manager.transcriptTailer('claude')).toBeUndefined();
  });
});

describe('HarnessManager PTY runtime lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    recorderMock.instances.length = 0;
    tailerMock.instances.length = 0;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('disposes every resource owned by a PTY runtime when the PTY exits', async () => {
    const { managers } = makeManagers();
    const readerDispose = vi.spyOn(HarnessScreenReader.prototype, 'dispose');
    const manager = new HarnessManager(managers);
    manager.run('harness claude');

    messageBus.emit('pty', { type: 'exit', id: 'pty-1', exitCode: 0 });
    await Promise.resolve();

    expect(readerDispose).toHaveBeenCalledWith();
    expect(recorderMock.instances[0].dispose).toHaveBeenCalledOnce();
    expect(tailerMock.instances[0].dispose).toHaveBeenCalledOnce();
    expect(manager.transcriptTailer('claude')).toBeUndefined();
  });
});

describe('HarnessManager disposal', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    recorderMock.instances.length = 0;
    tailerMock.instances.length = 0;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('leaves observer disposal to TerminalRuntimeManager', async () => {
    const { managers } = makeManagers();
    const readerDispose = vi.spyOn(HarnessScreenReader.prototype, 'dispose');
    const manager = new HarnessManager(managers);
    manager.run('harness claude -w -y');
    vi.clearAllMocks();

    manager.dispose();
    manager.dispose();

    expect(recorderMock.instances[0].dispose).not.toHaveBeenCalled();
    expect(readerDispose).not.toHaveBeenCalled();
    managers.terminalRuntime.dispose();

    expect(readerDispose).toHaveBeenCalledOnce();
    expect(recorderMock.instances[0].dispose).toHaveBeenCalledOnce();
    expect(tailerMock.instances[0].dispose).toHaveBeenCalledOnce();
    expect(manager.latestScreenText('claude')).toBeUndefined();
    expect(manager.transcriptTailer('claude')).toBeUndefined();

    messageBus.emit('pty', {
      type: 'data',
      id: 'pty-1',
      data: 'Do you want to proceed?\r\n ❯ 1. Yes\r\n   2. No\r\n\r\n Esc to cancel',
    });
    await vi.advanceTimersByTimeAsync(1001);
    expect(managers.pty.input).not.toHaveBeenCalled();
  });
});

describe('HarnessManager tab release', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    recorderMock.instances.length = 0;
    tailerMock.instances.length = 0;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('disposes a harness tab\'s runtime when the tab closes, even with no PTY exit', () => {
    const { managers } = makeManagers();
    const readerDispose = vi.spyOn(HarnessScreenReader.prototype, 'dispose');
    const manager = new HarnessManager(managers);
    manager.run('harness claude');

    managers.terminalRuntime.closeTab('claude');
    managers.terminalRuntime.closeTab('claude');
    manager.closeTab('claude');

    expect(readerDispose).toHaveBeenCalledOnce();
    expect(recorderMock.instances[0].dispose).toHaveBeenCalledOnce();
    expect(tailerMock.instances[0].dispose).toHaveBeenCalledOnce();
    expect(manager.latestScreenText('claude')).toBeUndefined();
    expect(manager.transcriptTailer('claude')).toBeUndefined();
    manager.dispose();
  });

  it('disposes nothing twice when the closed tab\'s PTY exits afterwards', () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    manager.run('harness claude');
    managers.terminalRuntime.closeTab('claude');
    manager.closeTab('claude');

    messageBus.emit('pty', { type: 'exit', id: 'pty-1', exitCode: 0 });

    expect(recorderMock.instances[0].dispose).toHaveBeenCalledOnce();
    expect(tailerMock.instances[0].dispose).toHaveBeenCalledOnce();
    manager.dispose();
  });

  it('leaves another tab\'s runtime running', () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    manager.run('harness claude');

    managers.terminalRuntime.closeTab('janus');
    manager.closeTab('janus');

    expect(recorderMock.instances[0].dispose).not.toHaveBeenCalled();
    expect(manager.transcriptTailer('claude')).toBe(tailerMock.instances[0]);
    manager.dispose();
  });

  it('releases an ssh tab\'s observers when its tab closes', () => {
    const { managers, tabs } = makeManagers();
    const manager = new HarnessManager(managers);
    tabs.push({ label: 'devbox', harness: { name: 'ssh', program: 'ssh', ptyId: 'pty-9', status: 'running' } } as unknown as Tab);
    managers.terminalRuntime.registerSshObservers('pty-9', 'devbox', 'ssh devbox');

    managers.terminalRuntime.closeTab('devbox');
    manager.closeTab('devbox');

    expect(recorderMock.instances[0].dispose).toHaveBeenCalledOnce();
    manager.dispose();
  });

  it('disposes the runtime already held under a PTY id before a new spawn takes that id', () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    manager.run('harness claude');
    manager.run('harness codex');

    expect(recorderMock.instances).toHaveLength(2);
    expect(recorderMock.instances[0].dispose).toHaveBeenCalledOnce();
    expect(recorderMock.instances[1].dispose).not.toHaveBeenCalled();

    manager.closeTab('claude');

    expect(recorderMock.instances[1].dispose).not.toHaveBeenCalled();
    manager.dispose();
  });
});

describe('HarnessManager.latestScreenText', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    recorderMock.instances.length = 0;
  });

  afterEach(() => {
    messageBus.emit('pty', { type: 'exit', id: 'pty-1', exitCode: 0 });
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('returns undefined for a missing tab', () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.latestScreenText('nope')).toBeUndefined();
  });

  it('returns undefined for a non-harness tab', () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.latestScreenText('janus')).toBeUndefined();
  });

  it('returns undefined for a harness tab with no capture yet', () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    manager.run('harness claude');
    expect(manager.latestScreenText('claude')).toBeUndefined();
  });

  it('returns the reader\'s latest capture once the harness has produced settled output', async () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    manager.run('harness claude');
    messageBus.emit('pty', { type: 'data', id: 'pty-1', data: 'on screen' });
    await vi.advanceTimersByTimeAsync(1001);
    expect(manager.latestScreenText('claude')?.text).toBe('on screen');
  });
});

describe('TerminalRuntimeManager.registerSshObservers', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    recorderMock.instances.length = 0;
  });

  afterEach(() => {
    messageBus.emit('pty', { type: 'exit', id: 'pty-1', exitCode: 0 });
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('lets latestScreenText read a PTY not spawned via run/spawnTab (the ssh case)', async () => {
    const { managers, tabs } = makeManagers();
    const manager = new HarnessManager(managers);
    // `view` is what `SshManager.open` actually builds (through `makeHarnessTab`); the fixture used
    // to omit it, which the old payload-only `tab?.harness` check tolerated.
    tabs.push({
      label: 'ssh', view: 'harness', harness: { name: 'ssh', program: 'ssh', ptyId: 'pty-1', status: 'running' },
    } as unknown as Tab);
    managers.terminalRuntime.registerSshObservers('pty-1', 'ssh', 'ssh host');
    messageBus.emit('pty', { type: 'data', id: 'pty-1', data: 'ssh screen' });
    await vi.advanceTimersByTimeAsync(1001);
    expect(manager.latestScreenText('ssh')?.text).toBe('ssh screen');
  });

  it('records the session, passing the label and the verbatim invocation to the recorder', () => {
    const { managers, tabs } = makeManagers();
    tabs.push({ label: 'devbox', harness: { name: 'ssh', program: 'ssh', ptyId: 'pty-1', status: 'running' } } as unknown as Tab);

    managers.terminalRuntime.registerSshObservers('pty-1', 'devbox', 'ssh -p 2222 admin@host');

    expect(recorderMock.instances).toHaveLength(1);
    expect(vi.mocked(HarnessRecorder).mock.calls[0].slice(0, 5))
      .toEqual(['pty-1', 'devbox', 'ssh -p 2222 admin@host', 80, 24]);
  });

  it('disposes both observers and drops the runtime when the ssh PTY exits', async () => {
    const { managers, tabs } = makeManagers();
    const manager = new HarnessManager(managers);
    tabs.push({ label: 'devbox', harness: { name: 'ssh', program: 'ssh', ptyId: 'pty-1', status: 'running' } } as unknown as Tab);
    managers.terminalRuntime.registerSshObservers('pty-1', 'devbox', 'ssh devbox');
    messageBus.emit('pty', { type: 'data', id: 'pty-1', data: 'ssh screen' });
    await vi.advanceTimersByTimeAsync(1001);

    messageBus.emit('pty', { type: 'exit', id: 'pty-1', exitCode: 0 });
    await Promise.resolve();

    expect(recorderMock.instances[0].dispose).toHaveBeenCalledOnce();
    expect(manager.latestScreenText('devbox')).toBeUndefined();
  });

  it('creates no transcript tailer, so an ssh tab stays distinguishable from a harness tab', () => {
    const { managers, tabs } = makeManagers();
    const manager = new HarnessManager(managers);
    tabs.push({ label: 'devbox', harness: { name: 'ssh', program: 'ssh', ptyId: 'pty-1', status: 'running' } } as unknown as Tab);

    managers.terminalRuntime.registerSshObservers('pty-1', 'devbox', 'ssh devbox');

    expect(manager.transcriptTailer('devbox')).toBeUndefined();
  });
});

describe('TerminalRuntimeManager.registerShellObservers', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    recorderMock.instances.length = 0;
  });

  afterEach(() => {
    messageBus.emit('pty', { type: 'exit', id: 'pty-1', exitCode: 0 });
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  // A shell tab, which is the whole reason this registration exists: a plugin tab carrying the
  // payload rather than a harness view, so the harness-view lookups cannot see it at all.
  function shellTab(label: string): Tab {
    return { label, view: 'plugin', plugin: { id: 'shell', instanceKey: label, schemaVersion: 2, payload: {}, fileRefs: [] } } as unknown as Tab;
  }

  it('records the session under the tab label and the shell program as the header command', () => {
    const { managers, tabs } = makeManagers();
    tabs.push(shellTab('devbox'));

    managers.terminalRuntime.registerShellObservers('pty-1', 'devbox');

    expect(recorderMock.instances).toHaveLength(1);
    // The header's `command` is what tells a shell recording apart from a harness or ssh one in the
    // shared recordings directory, so it names the shell rather than the tab.
    expect(vi.mocked(HarnessRecorder).mock.calls[0].slice(0, 5))
      .toEqual(['pty-1', 'devbox', '/bin/zsh', 80, 24]);
  });

  it('creates no transcript tailer, so a shell tab stays out of the monitor transcript feed', () => {
    const { managers, tabs } = makeManagers();
    const manager = new HarnessManager(managers);
    tabs.push(shellTab('devbox'));

    managers.terminalRuntime.registerShellObservers('pty-1', 'devbox');

    expect(manager.transcriptTailer('devbox')).toBeUndefined();
  });

  it('names the tab\'s own recording once the recorder opens a file, and keeps it after the PTY exits', async () => {
    const { managers, tabs } = makeManagers();
    const manager = new HarnessManager(managers);
    const tab = shellTab('devbox');
    tabs.push(tab);
    // The recorder reports the path it opened, as the real one does through its `onOpened` callback.
    let report: ((path: string) => void) | undefined;
    vi.mocked(HarnessRecorder).mockImplementationOnce(function (
      _id: string, _label: string, _command: string, _cols: number, _rows: number,
      _onFailure: () => void, onOpened?: (path: string) => void,
    ) {
      report = onOpened;
      return { dispose: vi.fn(), recordingPath: vi.fn(() => '/project/.janissary/recordings/devbox-a.cast') };
    } as never);
    managers.terminalRuntime.registerShellObservers('pty-1', 'devbox');

    expect(manager.recordingPathOf('devbox')).toBeUndefined();
    report?.('/project/.janissary/recordings/devbox-a.cast');
    expect(manager.recordingPathOf('devbox')).toBe('/project/.janissary/recordings/devbox-a.cast');
    expect(managers.terminalRuntime.liveRecordingPathOf('devbox')).toBe('/project/.janissary/recordings/devbox-a.cast');

    // The file outlives the process, so the tab's own record is what still names it — which is what
    // keeps a harness or shell tab's flag pressable after its session has ended.
    messageBus.emit('pty', { type: 'exit', id: 'pty-1', exitCode: 0 });
    await vi.advanceTimersByTimeAsync(1);
    expect(managers.terminalRuntime.liveRecordingPathOf('devbox')).toBeUndefined();
    expect(manager.recordingPathOf('devbox')).toBe('/project/.janissary/recordings/devbox-a.cast');
  });
});

describe('HarnessManager auto-approve', () => {
  const GATE = ' Do you want to proceed?\r\n ❯ 1. Yes\r\n   2. No\r\n\r\n Esc to cancel';
  const CODEX_GATE = ' Would you like to run the following command?\r\n\r\n   npm test\r\n\r\n › 1. Yes, proceed\r\n   2. No\r\n\r\n Press Enter to confirm · Esc to cancel';

  beforeEach(() => {
    vi.useFakeTimers();
    recorderMock.instances.length = 0;
  });

  afterEach(() => {
    messageBus.emit('pty', { type: 'exit', id: 'pty-1', exitCode: 0 });
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('injects the approval keystroke and notifies when a gate is detected with -y', async () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude -w -y')).toBeUndefined();
    messageBus.emit('pty', { type: 'data', id: 'pty-1', data: GATE });
    await vi.advanceTimersByTimeAsync(1001);
    expect(managers.pty.input).toHaveBeenCalledWith('pty-1', '\r');
    expect(notify).toHaveBeenCalledWith(
      managers, 'auto-approve', 'claude', 'Auto-approved a permission prompt',
      { openFile: '/project/.janissary/captures/claude-now.txt' },
    );
  });

  it('injects the approval keystroke and notifies when a codex overlay is detected with -y', async () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness codex -w -y')).toBeUndefined();
    messageBus.emit('pty', { type: 'data', id: 'pty-1', data: CODEX_GATE });
    await vi.advanceTimersByTimeAsync(1001);
    expect(managers.pty.input).toHaveBeenCalledWith('pty-1', '\r');
    expect(notify).toHaveBeenCalledWith(
      managers, 'auto-approve', 'codex', 'Auto-approved a permission prompt',
      { openFile: '/project/.janissary/captures/claude-now.txt' },
    );
  });

  it('writes a capture file and links it on the notification when the notifications tab is open', async () => {
    const { managers, tabs } = makeManagers();
    tabs.push({ label: 'notifications', view: 'notifications' } as unknown as Tab);
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude -w -y')).toBeUndefined();
    messageBus.emit('pty', { type: 'data', id: 'pty-1', data: GATE });
    await vi.advanceTimersByTimeAsync(1001);
    expect(writeCaptureFile).toHaveBeenCalledWith('claude', expect.any(Number), expect.any(String));
    expect(notify).toHaveBeenCalledWith(
      managers, 'auto-approve', 'claude', 'Auto-approved a permission prompt',
      { openFile: '/project/.janissary/captures/claude-now.txt' },
    );
  });

  // The approval's own notification opens the feed, so the capture is written for the approval that
  // opens it rather than only for the ones after.
  it('writes the capture file with the notifications tab closed too', async () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude -w -y')).toBeUndefined();
    messageBus.emit('pty', { type: 'data', id: 'pty-1', data: GATE });
    await vi.advanceTimersByTimeAsync(1001);
    expect(writeCaptureFile).toHaveBeenCalledWith('claude', expect.any(Number), expect.any(String));
  });

  it('never injects into a gate when -y is not given', async () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude -w --no-auto-approve')).toBeUndefined();
    messageBus.emit('pty', { type: 'data', id: 'pty-1', data: GATE });
    await vi.advanceTimersByTimeAsync(1001);
    expect(managers.pty.input).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalledWith(managers, 'auto-approve', expect.anything(), expect.anything());
  });
});

describe('HarnessManager no-workspace auto-approve warning', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    recorderMock.instances.length = 0;
  });

  afterEach(() => {
    messageBus.emit('pty', { type: 'exit', id: 'pty-1', exitCode: 0 });
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  // A harness tab renders its PTY rather than its transcript, so the warning is reported as a
  // notification — the feed, a toast, and the record file — instead of appended to a log the tab
  // never shows.
  it('reports the warning as a notification for a --no-workspace -y launch', () => {
    const { managers, tabs } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude --no-workspace -y')).toBeUndefined();
    expect(notify).toHaveBeenCalledWith(
      managers, 'auto-approve-no-workspace', 'claude', autoApproveWithoutWorkspaceWarning(true),
    );
    expect(tabs.at(-1)?.log).toEqual([]);
  });

  it('reports nothing when auto-approve is off', () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude --no-workspace --no-auto-approve')).toBeUndefined();
    expect(notify).not.toHaveBeenCalled();
  });

  it('reports nothing for a workspaced -y launch, where the clone confines the harness', () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude -w -y')).toBeUndefined();
    expect(notify).not.toHaveBeenCalledWith(
      managers, 'auto-approve-no-workspace', expect.anything(), expect.anything(),
    );
  });
});

describe('HarnessManager launch dialog view', () => {
  let root: string;
  let home: string;
  let project: string;

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'harness-launch-roles-'));
    home = path.join(root, 'home');
    project = path.join(root, 'project');
    vi.stubEnv('HOME', home);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  });

  const role = (name: string, entries: RoleEntry[]): Role => ({ name, description: '', commands: [], entries });
  const defaultEntries = () => DEFAULT_ROLES.map((r) => r.entries.map(({ harness, model }) => ({ harness, model })));

  it('returns null while the dialog is closed', () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.harnessLaunchView()).toBeNull();
  });

  it('returns the harness names and per-harness model catalog while open', () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    manager.openLaunchDialog();
    const view = manager.harnessLaunchView();
    expect(view).not.toBeNull();
    expect(view!.names).toEqual(['claude', 'opencode', 'codex']);
    // Every name has a (possibly empty) model list, built from the catalog.
    expect(Object.keys(view!.models)).toEqual(['claude', 'opencode', 'codex']);
    for (const name of view!.names) expect(Array.isArray(view!.models[name])).toBe(true);
  });

  it('omits disabled models from launch choices', () => {
    const { managers } = makeManagers({ claude: [{ id: 'enabled' }, { id: 'disabled', disabled: true }] });
    const manager = new HarnessManager(managers);
    manager.openLaunchDialog();

    expect(manager.harnessLaunchView()!.models.claude).toEqual(['enabled']);
  });

  it('delivers the harnesses that accept auto-approve while open', () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    manager.openLaunchDialog();
    expect(manager.harnessLaunchView()!.autoApprove).toEqual(['claude', 'opencode', 'codex']);
  });

  it('delivers the harnesses that accept auto-resume while open', () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    manager.openLaunchDialog();
    expect(manager.harnessLaunchView()!.autoResume).toEqual(['opencode', 'codex']);
  });

  it('returns null again after the dialog is closed', () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    manager.openLaunchDialog();
    manager.closeLaunchDialog();
    expect(manager.harnessLaunchView()).toBeNull();
  });

  it('carries role entries in role and entry order, without effort', () => {
    const { managers } = makeManagers(BUNDLED_MODEL_CATALOG, project);
    writeRolesFile(path.join(managers.tab.launchDir, '.janissary', 'roles.json'), [
      role('first', [
        { harness: 'claude', model: 'opus', effort: 'high' },
        { harness: 'codex', model: 'gpt-6' },
      ]),
      role('second', [{ harness: 'opencode', model: 'glm' }]),
    ]);
    const manager = new HarnessManager(managers);
    manager.openLaunchDialog();

    expect(manager.harnessLaunchView()!.roleEntries).toEqual([
      [{ harness: 'claude', model: 'opus' }, { harness: 'codex', model: 'gpt-6' }],
      [{ harness: 'opencode', model: 'glm' }],
    ]);
  });

  it('uses the default roles when no roles file exists and creates no file', () => {
    const { managers } = makeManagers(BUNDLED_MODEL_CATALOG, project);
    const manager = new HarnessManager(managers);
    manager.openLaunchDialog();

    expect(manager.harnessLaunchView()!.roleEntries).toEqual(defaultEntries());
    expect(existsSync(path.join(home, '.janissary', 'roles.json'))).toBe(false);
    expect(existsSync(path.join(project, '.janissary', 'roles.json'))).toBe(false);
  });

  it('reads the entries once per open, so a mid-dialog edit waits for the next open', () => {
    const file = path.join(project, '.janissary', 'roles.json');
    writeRolesFile(file, [role('only', [{ harness: 'claude', model: 'before' }])]);
    const { managers } = makeManagers(BUNDLED_MODEL_CATALOG, project);
    const manager = new HarnessManager(managers);
    manager.openLaunchDialog();
    expect(manager.harnessLaunchView()!.roleEntries).toEqual([[{ harness: 'claude', model: 'before' }]]);

    writeRolesFile(file, [role('only', [{ harness: 'claude', model: 'after' }])]);
    expect(manager.harnessLaunchView()!.roleEntries).toEqual([[{ harness: 'claude', model: 'before' }]]);

    manager.closeLaunchDialog();
    manager.openLaunchDialog();
    expect(manager.harnessLaunchView()!.roleEntries).toEqual([[{ harness: 'claude', model: 'after' }]]);
  });

  it('drops the stored entries on close so a fresh open reads the file again', () => {
    const file = path.join(project, '.janissary', 'roles.json');
    writeRolesFile(file, [role('only', [{ harness: 'claude', model: 'stored' }])]);
    const { managers } = makeManagers(BUNDLED_MODEL_CATALOG, project);
    const manager = new HarnessManager(managers);
    manager.openLaunchDialog();
    expect(manager.harnessLaunchView()!.roleEntries).toEqual([[{ harness: 'claude', model: 'stored' }]]);

    rmSync(file);
    manager.closeLaunchDialog();
    manager.openLaunchDialog();
    expect(manager.harnessLaunchView()!.roleEntries).toEqual(defaultEntries());
  });

  it('carries launchable role names in file order and stored spelling, keeping only single-token roles with an enabled entry', () => {
    const catalog = {
      claude: [{ id: 'enabled' }, { id: 'disabled', disabled: true }],
      opencode: [{ id: 'glm' }],
      codex: [{ id: 'gpt' }],
    };
    writeRolesFile(path.join(project, '.janissary', 'roles.json'), [
      role('First Role', [
        { harness: 'claude', model: 'disabled' },
        { harness: 'claude', model: 'enabled' },
      ]),
      role('absent', [{ harness: 'claude', model: 'missing' }]),
      role('empty', []),
      role('second', [{ harness: 'codex', model: 'gpt' }]),
    ]);
    const { managers } = makeManagers(catalog, project);
    const manager = new HarnessManager(managers);
    manager.openLaunchDialog();

    expect(manager.harnessLaunchView()!.launchableRoleNames).toEqual(['second']);
  });

  it('carries no launchable role names when no role qualifies', () => {
    writeRolesFile(path.join(project, '.janissary', 'roles.json'), [
      role('absent', [{ harness: 'claude', model: 'missing' }]),
      role('empty', []),
    ]);
    const { managers } = makeManagers({ claude: [{ id: 'enabled' }] }, project);
    const manager = new HarnessManager(managers);
    manager.openLaunchDialog();

    expect(manager.harnessLaunchView()!.launchableRoleNames).toEqual([]);
  });

  it('reads the launchable role names once per open, so a mid-dialog edit waits for the next open', () => {
    const file = path.join(project, '.janissary', 'roles.json');
    writeRolesFile(file, [role('only', [{ harness: 'claude', model: 'before' }])]);
    const catalog = { claude: [{ id: 'before' }, { id: 'after' }] };
    const { managers } = makeManagers(catalog, project);
    const manager = new HarnessManager(managers);
    manager.openLaunchDialog();
    expect(manager.harnessLaunchView()!.launchableRoleNames).toEqual(['only']);

    writeRolesFile(file, [role('renamed', [{ harness: 'claude', model: 'after' }])]);
    expect(manager.harnessLaunchView()!.launchableRoleNames).toEqual(['only']);

    manager.closeLaunchDialog();
    manager.openLaunchDialog();
    expect(manager.harnessLaunchView()!.launchableRoleNames).toEqual(['renamed']);
  });
});

describe('HarnessManager model/effort', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    recorderMock.instances.length = 0;
  });

  afterEach(() => {
    messageBus.emit('pty', { type: 'exit', id: 'pty-1', exitCode: 0 });
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('rejects an unknown --model for a harness with a populated catalog before spawning', () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness opencode --model not-a-real-model')).toBe(
      'Unknown model "not-a-real-model" for harness "opencode" — add it to known-models.json.',
    );
    expect(managers.pty.spawn).not.toHaveBeenCalled();
  });

  it('refuses a disabled --model with the established unknown-model message', () => {
    const { managers } = makeManagers({ opencode: [{ id: 'disabled', disabled: true }] });
    const manager = new HarnessManager(managers);

    expect(manager.run('harness opencode --model disabled')).toBe(
      'Unknown model "disabled" for harness "opencode" — add it to known-models.json.',
    );
    expect(managers.pty.spawn).not.toHaveBeenCalled();
  });

  it('passes a valid --model and its --effort to opencode as its config model and variant', () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness opencode --no-workspace --model opencode-go/glm-5.2 --effort high')).toBeUndefined();
    expect(managers.pty.spawn).toHaveBeenCalledWith(
      'opencode', 'opencode',
      `OPENCODE_CONFIG_CONTENT='{"model":"opencode-go/glm-5.2#high"}' opencode $(opencode --help 2>/dev/null | grep -q -e --standalone && echo --standalone)`,
      '/project', undefined, false, undefined,
      { harness: true },
    );
  });

  it('refuses an opencode --effort without --model before spawning', () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness opencode --no-workspace --effort high')).toBe(
      'OpenCode effort is a model variant and requires --model.',
    );
    expect(managers.pty.spawn).not.toHaveBeenCalled();
  });

  it('checks an unknown opencode --model before its effort', () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness opencode --model not-a-real-model --effort high')).toBe(
      'Unknown model "not-a-real-model" for harness "opencode" — add it to known-models.json.',
    );
  });

  it('passes --effort through without --model when only --effort is given', () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude --no-workspace --no-auto-approve --effort high')).toBeUndefined();
    expect(managers.pty.spawn).toHaveBeenCalledWith(
      'claude', 'claude', "claude --effort 'high'", '/project', undefined, false,
      { CLAUDE_CODE_TMPDIR: '/project/.janissary/temp', DISABLE_AUTOUPDATER: '1' },
      { harness: true },
    );
  });

  it('disables Claude Code autoupdates for a plain Claude launch', () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude --no-workspace --no-auto-approve')).toBeUndefined();
    expect(managers.pty.spawn).toHaveBeenCalledWith(
      'claude', 'claude', 'claude', '/project', undefined, false,
      { CLAUDE_CODE_TMPDIR: '/project/.janissary/temp', DISABLE_AUTOUPDATER: '1' },
      { harness: true },
    );
  });

  it('carries the launch model and effort onto the harness payload', () => {
    const { managers, tabs } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness opencode --model opencode-go/glm-5.2 --effort high')).toBeUndefined();
    expect(tabs.at(-1)!.harness).toMatchObject({ model: 'opencode-go/glm-5.2', effort: 'high' });
  });

  it('leaves model and effort undefined on the payload when neither is given', () => {
    const { managers, tabs } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude --no-workspace --no-auto-approve')).toBeUndefined();
    const { harness } = tabs.at(-1)!;
    expect(harness!.model).toBeUndefined();
    expect(harness!.effort).toBeUndefined();
  });
});

describe('HarnessManager busy/ready status', () => {
  const CLAUDE_BUSY = '\u{1B}]0;⠂ Write a haiku\u{7}';
  const CLAUDE_READY = '\u{1B}]0;✳ Claude Code\u{7}';
  const CLEAR = '\u{1B}[2J\u{1B}[H';
  const GATE = ' Do you want to proceed?\r\n ❯ 1. Yes\r\n   2. No\r\n\r\n Esc to cancel';

  beforeEach(() => {
    vi.useFakeTimers();
    recorderMock.instances.length = 0;
  });

  afterEach(() => {
    messageBus.emit('pty', { type: 'exit', id: 'pty-1', exitCode: 0 });
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  // Emit PTY data and advance past the reader's 1s capture delay so the capture fires.
  async function settle(data: string): Promise<void> {
    messageBus.emit('pty', { type: 'data', id: 'pty-1', data });
    await vi.advanceTimersByTimeAsync(1001);
  }

  it('tracks claude busy/ready from the title with no -y, debouncing the ready transition', async () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude')).toBeUndefined();
    vi.clearAllMocks();
    await settle(`${CLAUDE_BUSY}thinking`);
    expect(managers.tab.addBusy).toHaveBeenCalledWith('claude');
    await settle(CLAUDE_READY);
    expect(managers.tab.deleteBusy).not.toHaveBeenCalled();
    await settle(CLAUDE_READY);
    expect(managers.tab.deleteBusy).toHaveBeenCalledWith('claude');
    await settle(`${CLAUDE_BUSY}more work`);
    expect(managers.tab.addBusy).toHaveBeenCalledTimes(2);
  });

  it('clears busy and marks unread when a gate shows without auto-approve', async () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude --no-workspace --no-auto-approve')).toBeUndefined();
    vi.clearAllMocks();
    await settle(GATE);
    expect(managers.tab.deleteBusy).toHaveBeenCalledWith('claude');
    expect(managers.tab.markUnread).toHaveBeenCalledWith('claude');
  });

  it('with -y, badges the tab only once auto-approve stands down on a stuck gate', async () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude -w -y')).toBeUndefined();
    vi.clearAllMocks();
    await settle(CLEAR + GATE);
    expect(managers.pty.input).toHaveBeenCalledWith('pty-1', '\r');
    expect(managers.tab.deleteBusy).toHaveBeenCalledWith('claude');
    expect(managers.tab.markUnread).not.toHaveBeenCalled();
    await settle(CLEAR + GATE);
    await settle(CLEAR + GATE);
    expect(managers.pty.input).toHaveBeenCalledTimes(3);
    expect(managers.tab.markUnread).not.toHaveBeenCalled();
    await settle(CLEAR + GATE);
    expect(managers.tab.markUnread).toHaveBeenCalledWith('claude');
    expect(managers.tab.clearUnread).not.toHaveBeenCalled();
    await settle(`${CLEAR}${CLAUDE_BUSY}working`);
    expect(managers.tab.addBusy).toHaveBeenCalledWith('claude');
    expect(managers.tab.clearUnread).toHaveBeenCalledWith('claude');
  });

  it('drives opencode busy/ready from screen text, badging unread once idle (no distinct gate detection)', async () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness opencode')).toBeUndefined();
    vi.clearAllMocks();
    await settle('⬝⬝⬝⬝■■■■');
    expect(managers.tab.addBusy).toHaveBeenCalledWith('opencode');
    await settle(`${CLEAR} △ Permission required`);
    expect(managers.tab.markUnread).not.toHaveBeenCalled();
    await settle(`${CLEAR} △ Permission required`);
    expect(managers.tab.deleteBusy).toHaveBeenCalledWith('opencode');
    expect(managers.tab.markUnread).toHaveBeenCalledWith('opencode');
  });

  it('drives codex busy/ready from its spinner-led title with no -y', async () => {
    const { managers } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness codex')).toBeUndefined();
    vi.clearAllMocks();
    await settle('\u{1B}]0;⠹ scratchpad\u{7}working');
    expect(managers.tab.addBusy).toHaveBeenCalledWith('codex');
    await settle('\u{1B}]0;scratchpad\u{7}');
    await settle('\u{1B}]0;scratchpad\u{7}');
    expect(managers.tab.deleteBusy).toHaveBeenCalledWith('codex');
  });
});

describe('HarnessManager launch with prompt', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    recorderMock.instances.length = 0;
  });

  afterEach(() => {
    messageBus.emit('pty', { type: 'exit', id: 'pty-1', exitCode: 0 });
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('sets one one-shot schedule entry carrying the prompt on the new tab', () => {
    const { managers, scheduleSet } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude with fix the failing tests')).toBeUndefined();
    expect(scheduleSet).toHaveBeenCalledTimes(1);
    expect(scheduleSet).toHaveBeenCalledWith('claude', [
      { id: 'run-1', command: 'fix the failing tests', spec: 'once', nextRun: expect.any(Number), recurring: false },
    ]);
  });

  it('sets no schedule entry when the launch has no prompt', () => {
    const { managers, scheduleSet } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude')).toBeUndefined();
    expect(scheduleSet).not.toHaveBeenCalled();
  });

  it('attaches the one-shot to the de-duplicated label', () => {
    const { managers, tabs, scheduleSet } = makeManagers();
    tabs.push({ label: 'claude' } as unknown as Tab);
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude with say hi')).toBeUndefined();
    expect(scheduleSet).toHaveBeenCalledWith('claude-2', [
      expect.objectContaining({ id: 'run-1', command: 'say hi' }),
    ]);
  });
});

// A `-w` launch whose workspace clone is still pending — asserted against directly via the
// returned `resolve`/`reject`, rather than letting `makeManagers()`'s default synchronous stub
// resolve it immediately (as every other describe block in this file relies on).
function pendingWorkspaceLaunch(): { managers: Managers; tabs: Tab[]; resolve: () => void; reject: (message: string) => void } {
  const { managers, tabs } = makeManagers();
  const { promise, resolve, reject } = Promise.withResolvers<void>();
  (managers.workspace as unknown as { create: () => { dir: string; ready: Promise<void> } }).create =
    () => ({ dir: '/workspace/claude', ready: promise });
  return { managers, tabs, resolve, reject: (message) => reject(new Error(message)) };
}

describe('HarnessManager workspace provisioning', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    recorderMock.instances.length = 0;
  });

  afterEach(() => {
    messageBus.emit('pty', { type: 'exit', id: 'pty-1', exitCode: 0 });
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('creates the tab immediately as a provisioning placeholder with no PTY while the clone is pending', () => {
    const { managers, tabs } = pendingWorkspaceLaunch();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude -w')).toBeUndefined();
    expect(tabs.at(-1)!.harness).toMatchObject({ ptyId: '', status: 'provisioning' });
    expect(managers.pty.spawn).not.toHaveBeenCalled();
  });

  it('marks a harness tab not recording from creation when logEnabled is false', () => {
    const spy = vi.spyOn(config, 'getConfig').mockReturnValue({ ...config.getConfig(), logEnabled: false });
    try {
      const { managers, tabs } = pendingWorkspaceLaunch();
      const manager = new HarnessManager(managers);
      expect(manager.run('harness claude -w')).toBeUndefined();
      expect(tabs.at(-1)!.harness).toMatchObject({ status: 'provisioning' });
      expect(tabs.at(-1)!.recordingOff).toBe(true);
    } finally { spy.mockRestore(); }
  });

  it('leaves a harness tab unmarked when logEnabled is true', () => {
    const { managers, tabs } = pendingWorkspaceLaunch();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude -w')).toBeUndefined();
    expect(tabs.at(-1)!.recordingOff).toBeUndefined();
  });

  it('spawns the PTY and marks the tab running once the clone resolves', async () => {
    const { managers, tabs, resolve } = pendingWorkspaceLaunch();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude -w')).toBeUndefined();
    resolve();
    await vi.advanceTimersByTimeAsync(0);
    expect(managers.pty.spawn).toHaveBeenCalledTimes(1);
    expect(tabs.at(-1)!.harness).toMatchObject({ ptyId: 'pty-1', status: 'running' });
  });

  it('does not spawn a PTY once the tab has been removed before the clone resolves', async () => {
    const { managers, tabs, resolve } = pendingWorkspaceLaunch();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude -w')).toBeUndefined();
    tabs.splice(tabs.findIndex((t) => t.label === 'claude'), 1);
    resolve();
    await vi.advanceTimersByTimeAsync(0);
    expect(managers.pty.spawn).not.toHaveBeenCalled();
  });

  it('sets provisionError and does not spawn a PTY when the clone rejects', async () => {
    const { managers, tabs, reject } = pendingWorkspaceLaunch();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude -w')).toBeUndefined();
    reject('no origin remote');
    await vi.advanceTimersByTimeAsync(0);
    expect(tabs.at(-1)!.harness?.provisionError).toBe('no origin remote');
    expect(managers.pty.spawn).not.toHaveBeenCalled();
  });

  it('closes the tab after the fixed delay once the clone rejects', async () => {
    const { managers, tabs, reject } = pendingWorkspaceLaunch();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude -w')).toBeUndefined();
    reject('boom');
    await vi.advanceTimersByTimeAsync(0);
    expect(managers.tab.closeTab).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(3000);
    expect(managers.tab.closeTab).toHaveBeenCalledTimes(1);
    expect(tabs.some((t) => t.label === 'claude')).toBe(false);
  });
});

const DELEGATED_RUN_ID = '3f104f01-327c-4a5b-82dd-0123456789ab';
const DELEGATED_CHILD_LABEL = '0123456789ab';
const SUFFIXED_CHILD_LABEL = `${DELEGATED_CHILD_LABEL}-2`;

// A delegated child: the run is published first, then the local launch opens an ordinary
// background harness tab for it. The workspace clone is held pending so each case can choose when
// it resolves, rejects, or is cancelled. `options` reaches the local launch, so a case can name an
// explicit label the launch-name check then refuses. `prepare` runs before the launch, so a case can
// stage other tabs and the user's active one.
function delegatedLaunch(options: { label?: string } = {}, prepare?: (managers: Managers, tabs: Tab[]) => void): {
  managers: Managers;
  tabs: Tab[];
  service: RunService;
  resolveWorkspace: () => void;
  rejectWorkspace: (message: string) => void;
  cancelWorkspace: ReturnType<typeof vi.fn>;
} {
  const { managers, tabs } = makeManagers();
  const creator = tabs[0] as unknown as { group?: number; groupName?: string };
  creator.group = 3;
  creator.groupName = 'Review';
  (managers as unknown as { mcp: unknown }).mcp = {
    localLaunch: () => ({ url: 'http://127.0.0.1:51234/mcp', token: 'tok-123' }),
    registerScope: vi.fn(),
  };
  const { promise, resolve, reject } = Promise.withResolvers<void>();
  const cancelWorkspace = vi.fn();
  (managers.workspace as unknown as { create: unknown; cancel: unknown }).create = vi.fn(() => ({
    dir: '/workspace/claude', ready: promise, cancel: cancelWorkspace,
  }));
  (managers.workspace as unknown as { cancel: unknown }).cancel = cancelWorkspace;
  prepare?.(managers, tabs);
  const harness = new HarnessManager(managers);
  Object.assign(managers, { harness });
  const service = new RunService({
    newRunId: () => DELEGATED_RUN_ID,
    capabilities: {
      isKnownModel: (harness, model) => managers.models.isKnownModel(harness, model),
    },
    startRun: (record, _launch, retireChild) => { new LocalLaunch(managers, retireChild).start(record, { harness: 'claude', ...options }); },
  });
  expect(service.launch({ label: 'janus', incarnation: 'janus-incarnation' }, { harness: 'claude', command: 'go' }))
    .toHaveProperty('receipt');
  return {
    managers, tabs, service, cancelWorkspace,
    resolveWorkspace: resolve,
    rejectWorkspace: (message) => reject(new Error(message)),
  };
}

describe('HarnessManager delegated launch', () => {
  const services: RunService[] = [];

  beforeEach(() => {
    vi.useFakeTimers();
    recorderMock.instances.length = 0;
  });

  afterEach(() => {
    for (const service of services) service.dispose();
    services.length = 0;
    messageBus.emit('pty', { type: 'exit', id: 'pty-1', exitCode: 0 });
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  function start(options: { label?: string } = {}, prepare?: (managers: Managers, tabs: Tab[]) => void): ReturnType<typeof delegatedLaunch> {
    const launched = delegatedLaunch(options, prepare);
    services.push(launched.service);
    return launched;
  }

  it('creates a fresh workspace clone in the caller group and leaves the active tab alone', async () => {
    const { managers, tabs, resolveWorkspace } = start();
    await vi.advanceTimersByTimeAsync(0);

    expect(managers.workspace.create).toHaveBeenCalledTimes(1);
    expect(managers.tab.setActiveTab).not.toHaveBeenCalled();
    expect((managers.tab as unknown as { activeTab: number }).activeTab).toBe(0);
    expect(tabs.at(-1)).toMatchObject({ label: DELEGATED_CHILD_LABEL, group: 3, groupName: 'Review' });
    expect(tabs.at(-1)!.harness).toMatchObject({ status: 'provisioning', ptyId: '' });
    expect(managers.pty.spawn).not.toHaveBeenCalled();

    resolveWorkspace();
    await vi.advanceTimersByTimeAsync(0);
    expect(managers.pty.spawn).toHaveBeenCalledTimes(1);
  });

  it('nests the child under its live caller while provisioning and after it starts', async () => {
    const { tabs, resolveWorkspace } = start({}, (_managers, strip) => {
      tabRuntime(strip[0]!).incarnation = 'janus-incarnation';
    });
    await vi.advanceTimersByTimeAsync(0);

    expect(tabs.at(-1)).toMatchObject({ parentIncarnation: 'janus-incarnation' });
    expect(tabs.at(-1)!.harness).toMatchObject({ status: 'provisioning', ptyId: '' });

    resolveWorkspace();
    await vi.advanceTimersByTimeAsync(0);
    expect(tabs.at(-1)).toMatchObject({ parentIncarnation: 'janus-incarnation' });
    expect(tabs.at(-1)!.harness).toMatchObject({ status: 'running' });
  });

  it('publishes a delegated child in its caller pane and group while focus is in the other pane', async () => {
    const { managers, tabs, resolveWorkspace } = start({}, (staged, strip) => {
      const caller = strip[0]!;
      tabRuntime(caller).incarnation = 'janus-incarnation';
      caller.pane = 'right';
      strip.push({ label: 'left-focus', group: 1 } as unknown as Tab);
      const tabManager = staged.tab as unknown as { activeTab: number; insertTabInGroup: (tab: Tab) => void };
      tabManager.activeTab = 1;
      tabManager.insertTabInGroup = (tab) => {
        const port = {
          tabs: [...strip],
          activeTab: tabManager.activeTab,
          findIndex: (label: string) => port.tabs.findIndex((entry) => entry.label === label),
        } as unknown as TabOperationsPort;
        insertTab(port, tab);
        strip.splice(0, strip.length, ...port.tabs);
        tabManager.activeTab = port.activeTab;
      };
    });
    await vi.advanceTimersByTimeAsync(0);

    const child = tabs.find((candidate) => candidate.label === DELEGATED_CHILD_LABEL);
    expect(child).toMatchObject({
      pane: 'right', group: 3, groupName: 'Review', parentIncarnation: 'janus-incarnation',
    });
    expect(managers.tab.setActiveTab).not.toHaveBeenCalled();
    expect(tabs[(managers.tab as unknown as { activeTab: number }).activeTab]?.label).toBe('left-focus');

    resolveWorkspace();
    await vi.advanceTimersByTimeAsync(0);
    expect(tabs.find((candidate) => candidate.label === DELEGATED_CHILD_LABEL)?.pane).toBe('right');
  });

  it('leaves the child a root when the caller incarnation no longer matches the creator tab', async () => {
    const { tabs } = start();
    await vi.advanceTimersByTimeAsync(0);

    expect(tabs.at(-1)?.parentIncarnation).toBeUndefined();
  });

  it('adds a numeric suffix when the generated child label is already taken', async () => {
    const { service, tabs, resolveWorkspace } = start({}, (_managers, strip) => {
      strip.push({ label: DELEGATED_CHILD_LABEL } as Tab);
    });
    await vi.advanceTimersByTimeAsync(0);

    expect(tabs.map((tab) => tab.label)).toEqual(['janus', DELEGATED_CHILD_LABEL, SUFFIXED_CHILD_LABEL]);
    resolveWorkspace();
    await vi.advanceTimersByTimeAsync(0);
    expect(service.get(DELEGATED_RUN_ID)).toMatchObject({ status: 'running', childLabel: SUFFIXED_CHILD_LABEL });
  });

  // The fake strip appends, which cannot show an insert landing mid-strip, so this case routes the
  // insert through the real `insertTab` over the same array: with the user on a tab in a later group,
  // the child splices in before it and the user's tab must stay the active one.
  it('keeps the user on a tab in a later group when the child joins the caller group', async () => {
    const { managers, tabs } = start({}, (staged, strip) => {
      strip.push({ label: 'later', group: 4 } as unknown as Tab);
      const tabManager = staged.tab as unknown as { activeTab: number; insertTabInGroup: (tab: Tab) => void };
      tabManager.activeTab = 1;
      tabManager.insertTabInGroup = (tab) => {
        const port = {
          tabs: [...strip],
          activeTab: tabManager.activeTab,
          findIndex: (label: string) => port.tabs.findIndex((entry) => entry.label === label),
        } as unknown as TabOperationsPort;
        insertTab(port, tab);
        strip.splice(0, strip.length, ...port.tabs);
        tabManager.activeTab = port.activeTab;
      };
    });
    await vi.advanceTimersByTimeAsync(0);

    expect(tabs.map((tab) => tab.label)).toEqual(['janus', DELEGATED_CHILD_LABEL, 'later']);
    expect(managers.tab.setActiveTab).not.toHaveBeenCalled();
    expect(tabs[(managers.tab as unknown as { activeTab: number }).activeTab]?.label).toBe('later');
  });

  it('launches the child with browser, MCP, memory, Auto-approve, and Auto-resume on', async () => {
    const { tabs } = start();
    await vi.advanceTimersByTimeAsync(0);
    expect(tabs.at(-1)).toMatchObject({
      browser: true, mcp: true, memory: true, autoApprove: true, autoResume: true,
    });
  });

  it('records the exact tab and PTY identities on the run', async () => {
    const { service, resolveWorkspace } = start();
    await vi.advanceTimersByTimeAsync(0);
    resolveWorkspace();
    await vi.advanceTimersByTimeAsync(0);
    expect(service.get(DELEGATED_RUN_ID)).toMatchObject({
      status: 'running', childLabel: DELEGATED_CHILD_LABEL, childProcessId: 'pty-1',
    });
  });

  it('records the child tab incarnation at start and retires it when the child tab closes', async () => {
    const { managers, tabs, service, resolveWorkspace } = start();
    await vi.advanceTimersByTimeAsync(0);
    resolveWorkspace();
    await vi.advanceTimersByTimeAsync(0);

    const childTab = tabs.at(-1)!;
    const incarnation = tabRuntime(childTab).incarnation;
    expect(incarnation).toEqual(expect.any(String));
    expect(service.get(DELEGATED_RUN_ID)?.childIncarnation).toBe(incarnation);

    managers.harness.closeTab(DELEGATED_CHILD_LABEL);
    await vi.advanceTimersByTimeAsync(0);
    expect(service.get(DELEGATED_RUN_ID)).toMatchObject({ status: 'cancelled', reason: CHILD_TAB_CLOSED_REASON });
    expect(service.get(DELEGATED_RUN_ID)).not.toHaveProperty('childIncarnation');
  });

  it('closes the child tab and releases its workspace when the child completes', async () => {
    const { tabs, service, resolveWorkspace, cancelWorkspace } = start();
    await vi.advanceTimersByTimeAsync(0);
    resolveWorkspace();
    await vi.advanceTimersByTimeAsync(0);
    const record = service.get(DELEGATED_RUN_ID)!;
    const identity = { label: record.childLabel!, incarnation: record.childIncarnation! };

    expect(service.complete(DELEGATED_RUN_ID, identity, 'done')).toHaveProperty('record');
    await vi.advanceTimersByTimeAsync(0);

    expect(tabs.some((tab) => tab.label === DELEGATED_CHILD_LABEL)).toBe(false);
    expect(cancelWorkspace).toHaveBeenCalledWith(DELEGATED_CHILD_LABEL);
    await expect(service.result(DELEGATED_RUN_ID)).resolves.toMatchObject({
      result: { status: 'completed', answer: 'done', runLink: `harness://runs/${DELEGATED_RUN_ID}` },
    });
  });

  it('records the child tab label while the clone is still provisioning', async () => {
    const { service } = start();
    await vi.advanceTimersByTimeAsync(0);
    const record = service.get(DELEGATED_RUN_ID)!;
    expect(record).toMatchObject({ status: 'provisioning', childLabel: DELEGATED_CHILD_LABEL });
    expect(record).not.toHaveProperty('childProcessId');
  });

  it('settles the run failed with the provisioning error', async () => {
    const { service, rejectWorkspace } = start();
    await vi.advanceTimersByTimeAsync(0);
    rejectWorkspace('no origin remote');
    await vi.advanceTimersByTimeAsync(0);
    expect(service.get(DELEGATED_RUN_ID)).toMatchObject({ status: 'failed', reason: 'no origin remote' });
  });

  // The launch-name check refuses a taken explicit label before any tab or workspace is made, and
  // its line is the only explanation the caller gets: the run must settle on that line, not sit
  // provisioning with no child until its deadline.
  it('settles the run failed with the refusal when the explicit label is taken, and opens no tab', async () => {
    const { tabs, service } = start({ label: 'janus' });
    await vi.advanceTimersByTimeAsync(0);
    expect(service.get(DELEGATED_RUN_ID)).toMatchObject({
      status: 'failed', reason: 'Cannot launch "janus": a tab named "janus" is already open.',
    });
    expect(tabs.map((tab) => tab.label)).toEqual(['janus']);
  });

  // The caller tab can be gone by the time the queued child start runs; the launch is refused then
  // too, with no tab to report and no name check to explain it.
  it('settles the run failed when the caller tab is gone, and opens no tab', async () => {
    const { tabs, service } = start();
    tabs.shift();
    await vi.advanceTimersByTimeAsync(0);
    expect(service.get(DELEGATED_RUN_ID)).toMatchObject({ status: 'failed', reason: 'The caller tab is no longer open.' });
    expect(tabs).toHaveLength(0);
  });

  it('cancels a pending clone and spawns nothing when cancelled before the PTY starts', async () => {
    const { managers, tabs, service, cancelWorkspace } = start();
    await vi.advanceTimersByTimeAsync(0);

    expect(service.cancel(DELEGATED_RUN_ID)).toBe('cancelled');
    expect(cancelWorkspace).toHaveBeenCalledTimes(1);
    expect(managers.pty.spawn).not.toHaveBeenCalled();
    expect(tabs.some((tab) => tab.label === DELEGATED_CHILD_LABEL)).toBe(false);
  });

  it('cancels a provisioning run and its pending clone when the harness manager is disposed', async () => {
    const { managers } = makeManagers();
    const creator = managers.tab.tabs[0] as unknown as { group?: number; groupName?: string };
    creator.group = 3;
    creator.groupName = 'Review';
    (managers as unknown as { mcp: unknown }).mcp = {
      localLaunch: () => ({ url: 'http://127.0.0.1:51234/mcp', token: 'tok-123' }),
      registerScope: vi.fn(),
    };
    const cancelWorkspace = vi.fn();
    (managers.workspace as unknown as { create: unknown; cancel: unknown }).create = vi.fn(() => ({
      dir: '/workspace/claude', ready: new Promise<void>(() => {}), cancel: cancelWorkspace,
    }));
    (managers.workspace as unknown as { cancel: unknown }).cancel = cancelWorkspace;
    const harness = new HarnessManager(managers);
    Object.assign(managers, { harness });
    const service = localDelegationService(managers);
    const outcome = service.launch({ label: 'janus', incarnation: 'janus-incarnation' }, { harness: 'claude', command: 'go' });
    assert('receipt' in outcome, 'launch refused');
    const record = service.get(outcome.receipt.runId)!;
    await vi.advanceTimersByTimeAsync(0);
    expect(record.status).toBe('provisioning');

    harness.dispose();

    expect(record.status).toBe('cancelled');
    expect(record.reason).toBe('Server shutdown.');
    expect(cancelWorkspace).toHaveBeenCalledWith(outcome.receipt.runId.slice(-12));
    expect(delegationServiceFor(managers)).toBeUndefined();
  });

  it('settles cancelled with Child tab closed. when the child tab closes during provisioning', async () => {
    const { managers, service } = start();
    await vi.advanceTimersByTimeAsync(0);
    expect(service.get(DELEGATED_RUN_ID)).toMatchObject({ childLabel: DELEGATED_CHILD_LABEL });
    managers.harness.closeTab(DELEGATED_CHILD_LABEL);
    await vi.advanceTimersByTimeAsync(0);
    expect(service.get(DELEGATED_RUN_ID)).toMatchObject({ status: 'cancelled', reason: CHILD_TAB_CLOSED_REASON });
    expect(service.get(DELEGATED_RUN_ID)).not.toHaveProperty('childLabel');
    expect(service.get(DELEGATED_RUN_ID)).not.toHaveProperty('childProcessId');
  });

  it('settles cancelled with Child tab closed. when the child tab closes after startup', async () => {
    const { managers, service, resolveWorkspace } = start();
    await vi.advanceTimersByTimeAsync(0);
    resolveWorkspace();
    await vi.advanceTimersByTimeAsync(0);
    managers.harness.closeTab(DELEGATED_CHILD_LABEL);
    await vi.advanceTimersByTimeAsync(0);
    expect(service.get(DELEGATED_RUN_ID)).toMatchObject({ status: 'cancelled', reason: CHILD_TAB_CLOSED_REASON });
    expect(service.get(DELEGATED_RUN_ID)).not.toHaveProperty('childLabel');
    expect(service.get(DELEGATED_RUN_ID)).not.toHaveProperty('childProcessId');
  });

  // The controller's pty-exit listener is subscribed before the run's own and closes the tab
  // synchronously, so the tab-close walk reaches HarnessManager.closeTab during the same emit.
  // The exit must own the outcome even then.
  it('settles failed, not cancelled, when the exit closes the tab through the controller path', async () => {
    const { managers, service, resolveWorkspace } = start();
    const controller = messageBus.on('pty', 'exit', (event) => {
      if (event.type !== 'exit' || event.id !== 'pty-1') return;
      managers.tab.closeTab(managers.tab.findIndex(DELEGATED_CHILD_LABEL));
    });
    await vi.advanceTimersByTimeAsync(0);
    resolveWorkspace();
    await vi.advanceTimersByTimeAsync(0);

    messageBus.emit('pty', { type: 'exit', id: 'pty-1', exitCode: 1 });
    await vi.advanceTimersByTimeAsync(0);
    controller.unsubscribe();

    expect(service.get(DELEGATED_RUN_ID)).toMatchObject({ status: 'failed', reason: CHILD_EXITED_REASON });
  });

  it('settles failed on an unexpected child exit, and a later close changes nothing', async () => {
    const { managers, service, resolveWorkspace } = start();
    await vi.advanceTimersByTimeAsync(0);
    resolveWorkspace();
    await vi.advanceTimersByTimeAsync(0);
    expect(service.get(DELEGATED_RUN_ID)).toMatchObject({ childLabel: DELEGATED_CHILD_LABEL, childProcessId: 'pty-1' });

    messageBus.emit('pty', { type: 'exit', id: 'pty-1', exitCode: 1 });
    expect(service.get(DELEGATED_RUN_ID)).toMatchObject({ status: 'failed', reason: CHILD_EXITED_REASON });
    expect(service.get(DELEGATED_RUN_ID)).not.toHaveProperty('childLabel');
    expect(service.get(DELEGATED_RUN_ID)).not.toHaveProperty('childProcessId');

    managers.harness.closeTab(DELEGATED_CHILD_LABEL);
    expect(service.get(DELEGATED_RUN_ID)).toMatchObject({ status: 'failed', reason: CHILD_EXITED_REASON });
  });

  // The workspace stub has no pending clone, so the PTY spawn throws synchronously inside the
  // launch's own try block and reaches the teardown after the tab event has already named the
  // suffixed child. Tearing down must use that name, never the base one another tab holds.
  it('tears down the child tab, not one holding the base name, when the PTY spawn throws', async () => {
    const { managers, tabs, service, cancelWorkspace } = start();
    tabs.push({ label: DELEGATED_CHILD_LABEL } as unknown as Tab);
    (managers.workspace as unknown as { create: unknown }).create = vi.fn(() => ({
      dir: '/workspace/claude', cancel: cancelWorkspace,
    }));
    vi.mocked(managers.pty.spawn).mockImplementation(() => { throw new Error('spawn boom'); });
    await vi.advanceTimersByTimeAsync(0);

    expect(tabs.map((tab) => tab.label)).toEqual(['janus', DELEGATED_CHILD_LABEL]);
    expect(cancelWorkspace).toHaveBeenCalledWith(SUFFIXED_CHILD_LABEL);
    expect(service.get(DELEGATED_RUN_ID)).toMatchObject({ status: 'failed', reason: 'spawn boom' });
  });

  it('closes nothing when the launch throws before a tab is created', async () => {
    const { managers, tabs, service, cancelWorkspace } = start();
    tabs.push({ label: DELEGATED_CHILD_LABEL } as unknown as Tab);
    (managers.workspace as unknown as { create: unknown }).create = vi.fn(() => { throw new Error('clone boom'); });
    await vi.advanceTimersByTimeAsync(0);

    expect(tabs.map((tab) => tab.label)).toEqual(['janus', DELEGATED_CHILD_LABEL]);
    expect(cancelWorkspace).not.toHaveBeenCalled();
    expect(service.get(DELEGATED_RUN_ID)).toMatchObject({ status: 'failed', reason: 'clone boom' });
  });

  it('closes the child tab when the PTY spawn throws after its workspace is ready', async () => {
    const { managers, tabs, service, resolveWorkspace } = start();
    tabs.push({ label: DELEGATED_CHILD_LABEL } as unknown as Tab);
    vi.mocked(managers.pty.spawn).mockImplementation(() => { throw new Error('spawn boom'); });
    await vi.advanceTimersByTimeAsync(0);
    resolveWorkspace();
    await vi.advanceTimersByTimeAsync(0);

    expect(service.get(DELEGATED_RUN_ID)).toMatchObject({ status: 'failed', reason: 'spawn boom' });
    expect(tabs.map((tab) => tab.label)).toEqual(['janus', DELEGATED_CHILD_LABEL, SUFFIXED_CHILD_LABEL]);

    await vi.advanceTimersByTimeAsync(3000);
    expect(tabs.map((tab) => tab.label)).toEqual(['janus', DELEGATED_CHILD_LABEL]);
  });
});

// The tab-creation options travel as one object, so each of these pins a field that shares a type
// with its neighbour — the pairs a positional argument list could once have transposed silently.
describe('HarnessManager spawn options', () => {
  it('keeps offline and autoApprove apart when only offline is given', () => {
    const { managers, tabs } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude -w --offline --no-auto-approve')).toBeUndefined();
    expect(tabs.at(-1)).toMatchObject({ offline: true, autoApprove: false });
  });

  it('keeps offline and autoApprove apart when only autoApprove is given', () => {
    const { managers, tabs } = makeManagers();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude -w -y')).toBeUndefined();
    expect(tabs.at(-1)).toMatchObject({ offline: false, autoApprove: true });
  });

  it('creates and reuses a named group for harness launches', () => {
    const { managers, tabs } = makeManagers();
    const manager = new HarnessManager(managers);

    expect(manager.run('harness claude in group Review')).toBeUndefined();
    expect(tabs.at(-1)).toMatchObject({ group: 2, groupName: 'Review' });
    expect(manager.run('harness opencode in group review')).toBeUndefined();
    expect(tabs.at(-1)).toMatchObject({ group: 2, groupName: 'Review', groupColor: tabs.at(-2)?.groupColor });
  });
});

// A remote launch: no local clone is created at all, the tab opens immediately attached to the ssh
// session's PTY (so ssh's own prompts are answerable in it), and the harness process is registered
// as a remote `PtySession` once the far side reports its workspace ready.
type RemoteHandlers = {
  onReady: (dir: string, notice?: string, cleaned?: string) => void;
  onFailed: (message: string) => void;
  onClosed: () => void;
  onNameRefused?: (frame: { type: 'name-in-use'; label: string; path?: string; reason?: string }) => void;
};

function remoteLaunch(): {
  managers: Managers; tabs: Tab[]; append: ReturnType<typeof vi.fn>;
  createWorkspace: ReturnType<typeof vi.fn>; registerRemotePty: ReturnType<typeof vi.fn>;
  ready: (dir: string, notice?: string, cleaned?: string) => void; fail: (message: string) => void; drop: () => void;
  refuse: (path?: string, reason?: string) => void; launchedLabels: () => string[];
} {
  const { managers, tabs } = makeManagers();
  const channel = { ptyId: 'ssh-pty-1', attached: true, send: vi.fn() };
  let handlers: RemoteHandlers | undefined;
  const createWorkspace = vi.fn(() => ({ dir: '/workspace/claude', ready: Promise.resolve() }));
  const registerRemotePty = vi.fn(() => 'rpty1');
  const append = vi.fn();
  (managers.workspace as unknown as { create: unknown }).create = createWorkspace;
  (managers.pty as unknown as { registerRemotePty: unknown }).registerRemotePty = registerRemotePty;
  (managers.tab as unknown as { append: unknown }).append = append;
  const launched: string[] = [];
  (managers as unknown as { remote: unknown }).remote = {
    create: vi.fn((label: string, _address: unknown, _cwd: string, h: RemoteHandlers) => {
      launched.push(label);
      handlers = h;
      return channel;
    }),
    get: vi.fn(() => channel),
    transcriptSource: vi.fn(() => ({ poll: () => [], resolved: () => false })),
  };
  return {
    managers, tabs, append, createWorkspace, registerRemotePty,
    ready: (dir, notice, cleaned) => handlers!.onReady(dir, notice, cleaned),
    fail: (message) => handlers!.onFailed(message),
    drop: () => handlers!.onClosed(),
    // The latest launch's host answering `name-in-use` for the label it was asked to provision.
    refuse: (path, reason) => handlers!.onNameRefused!({
      type: 'name-in-use', label: launched.at(-1)!, ...(path !== undefined && { path, reason }),
    }),
    launchedLabels: () => [...launched],
  };
}

describe('HarnessManager remote launch', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    recorderMock.instances.length = 0;
    vi.mocked(readHostsFile).mockReturnValue({ hosts: [], path: '', usable: true, problems: [] });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('inserts a provisioning placeholder immediately, with no local workspace created', () => {
    const { managers, tabs, createWorkspace } = remoteLaunch();
    const manager = new HarnessManager(managers);

    expect(manager.run('harness claude on admin@devbox:/srv/proj')).toBeUndefined();

    expect(createWorkspace).not.toHaveBeenCalled();
    expect(managers.pty.spawn).not.toHaveBeenCalled();
    expect(tabs.at(-1)!.harness).toMatchObject({ status: 'provisioning', ptyId: 'ssh-pty-1' });
  });

  it('asks the host for a clone ten commits deep', () => {
    const { managers } = remoteLaunch();
    const manager = new HarnessManager(managers);

    expect(manager.run('harness claude on admin@devbox:/srv/proj')).toBeUndefined();

    expect(vi.mocked(managers.remote.create).mock.calls[0]?.[5]).toEqual({ depth: 10 });
  });

  it('marks the tab remote and leaves workspaceDir unset, so nothing local is ever deleted', () => {
    const { managers, tabs } = remoteLaunch();
    const manager = new HarnessManager(managers);

    expect(manager.run('harness claude on admin@devbox:/srv/proj')).toBeUndefined();

    expect(tabs.at(-1)).toMatchObject({
      remote: { address: 'admin@devbox:/srv/proj', host: 'devbox' },
      workspaceDir: undefined,
    });
  });

  it('opens the channel and the placeholder with the resolved saved endpoint', () => {
    const { managers, tabs } = remoteLaunch();
    vi.mocked(readHostsFile).mockReturnValue({
      hosts: [{ name: 'lab', host: 'devbox', user: 'admin', port: 2222, path: '/srv/proj' }],
      path: '', usable: true, problems: [],
    });
    const manager = new HarnessManager(managers);

    expect(manager.run('harness claude on lab')).toBeUndefined();
    expect(vi.mocked(managers.remote.create).mock.calls[0]?.[1]).toMatchObject({
      address: 'admin@devbox:/srv/proj', destination: 'admin@devbox', host: 'devbox', port: 2222, hostName: 'lab',
    });
    expect(tabs.at(-1)).toMatchObject({
      remote: { address: 'admin@devbox:/srv/proj', host: 'devbox', hostName: 'lab' },
    });
  });

  it('keeps the resolved endpoint on a name-refusal retry even if the catalog changes', async () => {
    const { managers, tabs, refuse, launchedLabels } = remoteLaunch();
    vi.mocked(readHostsFile).mockReturnValue({
      hosts: [{ name: 'lab', host: 'devbox', port: 2222 }], path: '', usable: true, problems: [],
    });
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude on lab')).toBeUndefined();
    const first = vi.mocked(managers.remote.create).mock.calls[0]?.[1];

    vi.mocked(readHostsFile).mockReturnValue({
      hosts: [{ name: 'lab', host: 'otherbox', port: 9999 }], path: '', usable: true, problems: [],
    });
    refuse();
    await vi.advanceTimersByTimeAsync(0);

    expect(launchedLabels()).toEqual(['claude', 'claude-2']);
    expect(readHostsFile).toHaveBeenCalledTimes(1);
    expect(vi.mocked(managers.remote.create).mock.calls[1]?.[1]).toEqual(first);
    expect(first).toMatchObject({ address: 'devbox', host: 'devbox', port: 2222, hostName: 'lab' });
    expect(tabs.at(-1)).toMatchObject({ remote: { address: 'devbox', host: 'devbox', hostName: 'lab' } });
  });

  it('promotes the tab to running with a remote PtySession once the workspace is ready', async () => {
    const { managers, tabs, ready, registerRemotePty } = remoteLaunch();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude on devbox')).toBeUndefined();

    ready('/srv/proj/.janissary/workspace/claude');
    await vi.advanceTimersByTimeAsync(0);

    expect(registerRemotePty).toHaveBeenCalledWith('claude', expect.anything(), expect.objectContaining({
      program: 'claude', harness: 'claude',
    }), undefined);
    expect(managers.pty.spawn).not.toHaveBeenCalled();
    expect(tabs.at(-1)!.harness).toMatchObject({ ptyId: 'rpty1', status: 'running' });
  });

  it('shows the remote host\'s own isolation notice rather than this machine\'s', async () => {
    const { managers, ready, append } = remoteLaunch();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude on devbox')).toBeUndefined();

    ready('/srv/ws', 'workspace isolation off: sandbox-exec unavailable');
    await vi.advanceTimersByTimeAsync(0);

    expect(append).toHaveBeenCalledWith('claude', {
      input: '', output: 'workspace isolation off: sandbox-exec unavailable',
    });
  });

  it('appends nothing when the remote reports no notice', async () => {
    const { managers, ready, append } = remoteLaunch();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude on devbox')).toBeUndefined();

    ready('/srv/ws');
    await vi.advanceTimersByTimeAsync(0);

    expect(append).not.toHaveBeenCalled();
  });

  it('sets provisionError and closes the tab after the existing delay when provisioning fails', async () => {
    const { managers, tabs, fail } = remoteLaunch();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude on devbox')).toBeUndefined();

    fail('/srv/proj is not a git repository.');
    await vi.advanceTimersByTimeAsync(0);
    expect(tabs.at(-1)!.harness?.provisionError).toBe('/srv/proj is not a git repository.');
    expect(managers.tab.closeTab).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(3000);
    expect(managers.tab.closeTab).toHaveBeenCalledTimes(1);
  });

  it('closes the tab when the channel drops before the workspace is ready', async () => {
    const { managers, tabs, drop } = remoteLaunch();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude on devbox')).toBeUndefined();

    drop();
    await vi.advanceTimersByTimeAsync(0);
    expect(tabs.at(-1)!.harness?.provisionError).toContain('devbox');

    await vi.advanceTimersByTimeAsync(3000);
    expect(managers.tab.closeTab).toHaveBeenCalledTimes(1);
  });

  it('refuses an explicit name the host reports running, closing the placeholder at once', async () => {
    const { managers, tabs, refuse } = remoteLaunch();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude as foo on devbox')).toBeUndefined();

    refuse();
    await vi.advanceTimersByTimeAsync(0);

    expect(tabs.map((t) => t.label)).toEqual(['janus']);
    expect(notify).toHaveBeenCalledWith(managers, 'launch-refused', 'janus', 'Cannot launch "foo": "foo" is already running on devbox.');
  });

  it('retries a default name under the next one, silently, over a fresh launch', async () => {
    const { managers, tabs, refuse, launchedLabels } = remoteLaunch();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude on devbox')).toBeUndefined();

    refuse();
    await vi.advanceTimersByTimeAsync(0);

    expect(launchedLabels()).toEqual(['claude', 'claude-2']);
    expect(tabs.map((t) => t.label)).toEqual(['janus', 'claude-2']);
    expect(notify).not.toHaveBeenCalled();
  });

  it('retries a scheduled remote name past all tried and occupied suffixes as the original creator', async () => {
    const { managers, tabs, refuse, launchedLabels } = remoteLaunch();
    const creator = {
      label: 'caller', log: [], group: 6, groupName: 'Creator group', groupColor: '#123456',
    } as unknown as Tab;
    tabs.push(creator, { label: 'claude-2' } as unknown as Tab);
    const invocation = {
      runId: 'run', invocationId: 'invocation',
      caller: { label: 'caller', cwd: '/captured/remote-cwd', context: [] },
      signal: new AbortController().signal,
      systemSchedule: { kind: 'system-schedule' as const, scheduleKey: 'owned-schedule' },
    };
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude on devbox', invocation)).toBeUndefined();

    refuse();
    await vi.advanceTimersByTimeAsync(0);
    expect(launchedLabels()).toEqual(['claude', 'claude-3']);
    refuse();
    await vi.advanceTimersByTimeAsync(0);

    expect(launchedLabels()).toEqual(['claude', 'claude-3', 'claude-4']);
    expect(tabs.at(-1)).toMatchObject({ label: 'claude-4', group: 6, groupName: 'Creator group' });
    expect((managers.remote as unknown as { create: ReturnType<typeof vi.fn> }).create.mock.calls
      .map((call) => call[2])).toEqual(['/captured/remote-cwd', '/captured/remote-cwd', '/captured/remote-cwd']);
    expect(notify).not.toHaveBeenCalled();
  });

  it('gives up on a default name after five attempts with one refusal', async () => {
    const { managers, tabs, refuse, launchedLabels } = remoteLaunch();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude on devbox')).toBeUndefined();

    for (let attempt = 0; attempt < 5; attempt++) {
      refuse();
      await vi.advanceTimersByTimeAsync(0);
    }

    expect(launchedLabels()).toEqual(['claude', 'claude-2', 'claude-3', 'claude-4', 'claude-5']);
    expect(tabs.map((t) => t.label)).toEqual(['janus']);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(managers, 'launch-refused', 'janus',
      'Cannot launch "claude": "claude" through "claude-5" are already running on devbox.');
  });

  it('refuses at once when the host could not remove a leftover', async () => {
    const { managers, tabs, refuse, launchedLabels } = remoteLaunch();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude on devbox')).toBeUndefined();

    refuse('/srv/proj/.janissary/workspace/claude', 'EACCES: permission denied');
    await vi.advanceTimersByTimeAsync(0);

    expect(launchedLabels()).toEqual(['claude']);
    expect(tabs.map((t) => t.label)).toEqual(['janus']);
    expect(notify).toHaveBeenCalledWith(managers, 'launch-refused', 'janus',
      'Cannot launch "claude": could not remove leftover workspace "claude" on devbox ($workspace/claude) — EACCES: permission denied.');
  });

  it('posts the check-unanswered refusal on an early channel end and keeps today\'s provisionError', async () => {
    const { managers, tabs, drop } = remoteLaunch();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude on devbox')).toBeUndefined();

    drop();
    await vi.advanceTimersByTimeAsync(0);

    expect(tabs.at(-1)!.harness?.provisionError).toBe('Remote session to devbox ended before its workspace was ready.');
    expect(notify).toHaveBeenCalledWith(managers, 'launch-refused', 'janus',
      'Cannot launch "claude": could not check devbox for an existing "claude" — Remote session to devbox ended before its workspace was ready.');
  });

  it('posts the cleanup notice when the host removed a leftover first', async () => {
    const { managers, ready } = remoteLaunch();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude on devbox')).toBeUndefined();

    ready('/srv/ws/claude', undefined, '/srv/ws/claude');
    await vi.advanceTimersByTimeAsync(0);

    expect(notify).toHaveBeenCalledWith(managers, 'launch-workspace-cleaned', 'janus',
      'Removed leftover workspace "claude" on devbox ($workspace/claude) before launching.');
  });

  it('closes the tab when the channel drops after the harness is running', async () => {
    const { managers, ready, drop } = remoteLaunch();
    const manager = new HarnessManager(managers);
    expect(manager.run('harness claude on devbox')).toBeUndefined();
    ready('/srv/ws');
    await vi.advanceTimersByTimeAsync(0);

    drop();

    expect(managers.tab.closeTab).toHaveBeenCalledTimes(1);
  });

});

describe('HarnessManager system-schedule naming', () => {
  function scheduleInvocation(label: string, cwd: string): {
    runId: string; invocationId: string; caller: { label: string; cwd: string; context: string[] }; signal: AbortSignal;
    systemSchedule: { kind: 'system-schedule'; scheduleKey: string };
  } {
    return {
      runId: 'run', invocationId: 'invocation', caller: { label, cwd, context: [] },
      signal: new AbortController().signal,
      systemSchedule: { kind: 'system-schedule', scheduleKey: 'owned-schedule' },
    };
  }

  it('uses the captured creator and cwd while suffixing a scheduled clash', () => {
    const { managers, tabs } = makeManagers();
    const creator = {
      label: 'caller', log: [], group: 7, groupName: 'Creator group', groupColor: '#abcdef',
    } as unknown as Tab;
    tabs.push(creator, { label: 'claude' } as unknown as Tab);
    const manager = new HarnessManager(managers);

    expect(manager.run('harness claude --no-workspace', scheduleInvocation('caller', '/captured/cwd'))).toBeUndefined();

    expect(tabs.at(-1)).toMatchObject({ label: 'claude-2', group: 7, groupName: 'Creator group', groupColor: '#abcdef' });
    expect(managers.pty.spawn).toHaveBeenCalledWith(
      'claude-2', 'claude', 'claude', '/captured/cwd', undefined, false, expect.anything(),
      { harness: true },
    );
  });

  it('keeps typed and profile explicit-name clashes as refusals', () => {
    const { managers, tabs } = makeManagers();
    tabs.push({ label: 'quality' } as unknown as Tab);
    const manager = new HarnessManager(managers);

    expect(manager.run('harness claude as quality')).toBeUndefined();
    expect(manager.run('harness claude as quality --no-workspace', scheduleInvocation('janus', '/project'))).toBeUndefined();

    expect(tabs.filter((tab) => tab.label.startsWith('quality'))).toHaveLength(2);
    expect(tabs.at(-1)?.label).toBe('quality-2');
    expect(notify).toHaveBeenCalledWith(
      managers, 'launch-refused', 'janus', 'Cannot launch "quality": a tab named "quality" is already open.',
    );
  });
});

describe('HarnessManager launch-name clashes', () => {
  afterEach(() => {
    messageBus.emit('pty', { type: 'exit', id: 'pty-1', exitCode: 0 });
    vi.clearAllMocks();
  });

  function withTabs(labels: string[], rows: RemoteSessionView[] = []): ReturnType<typeof makeManagers> {
    const made = makeManagers();
    for (const label of labels) made.tabs.push({ label, log: [] } as unknown as Tab);
    vi.mocked(made.managers.sessions.view).mockReturnValue(rows);
    return made;
  }

  function row(label: string, state: RemoteSessionView['state']): RemoteSessionView {
    return { label, state, kind: 'harness', host: 'devbox' } as RemoteSessionView;
  }

  it('refuses `harness claude as foo` while a tab named foo is open, opening nothing', () => {
    const { managers, tabs } = withTabs(['foo']);
    const manager = new HarnessManager(managers);

    expect(manager.run('harness claude as foo --no-workspace')).toBeUndefined();

    expect(notify).toHaveBeenCalledWith(managers, 'launch-refused', 'janus', 'Cannot launch "foo": a tab named "foo" is already open.');
    expect(tabs.map((t) => t.label)).toEqual(['janus', 'foo']);
    expect(managers.pty.spawn).not.toHaveBeenCalled();
  });

  it('moves a bare `harness claude` past an open claude tab and a detached claude-2 row', () => {
    const { managers, tabs } = withTabs(['claude'], [row('claude-2', 'detached')]);
    const manager = new HarnessManager(managers);

    expect(manager.run('harness claude --no-workspace')).toBeUndefined();

    expect(tabs.at(-1)?.label).toBe('claude-3');
    expect(notify).not.toHaveBeenCalledWith(managers, 'launch-refused', expect.anything(), expect.anything());
  });

  it('lets a terminated row\'s name be taken again', () => {
    const { managers, tabs } = withTabs([], [row('foo', 'terminated')]);
    const manager = new HarnessManager(managers);

    expect(manager.run('harness claude as foo --no-workspace')).toBeUndefined();

    expect(tabs.at(-1)?.label).toBe('foo');
  });

  it('refuses a `-w` label that climbs out of the workspace base before any cleanup or clone', () => {
    const { managers, tabs } = withTabs([]);
    const create = vi.fn();
    (managers.workspace as unknown as { create: typeof create }).create = create;
    const manager = new HarnessManager(managers);

    expect(manager.run('harness claude as ../victim -w')).toBeUndefined();

    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(managers, 'launch-refused', 'janus', expect.stringMatching(
      /^Cannot launch "\.\.\/victim": a workspace name must be a single folder name/));
    expect(isWorkspaceRunning).not.toHaveBeenCalled();
    expect(hasLeftoverWorkspace).not.toHaveBeenCalled();
    expect(removeLeftoverWorkspace).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
    expect(tabs.map((t) => t.label)).toEqual(['janus']);
  });

  it('keeps a -w leftover when the project has no origin to clone, reporting the create error as before', () => {
    const { managers, tabs } = withTabs([]);
    const error = 'Failed to create workspace: no origin remote';
    Object.assign(managers.workspace, { preflight: () => error, create: () => ({ error }) });
    vi.mocked(hasLeftoverWorkspace).mockReturnValueOnce(true);
    const manager = new HarnessManager(managers);

    expect(manager.run('harness claude as bob -w')).toBe(error);

    expect(removeLeftoverWorkspace).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
    expect(tabs.map((t) => t.label)).toEqual(['janus']);
  });

  it('keeps a slash-bearing label for a launch that makes no workspace', () => {
    const { managers, tabs } = withTabs([]);
    const manager = new HarnessManager(managers);

    expect(manager.run('harness claude as a/b --no-workspace')).toBeUndefined();

    expect(tabs.at(-1)?.label).toBe('a/b');
    expect(notify).not.toHaveBeenCalledWith(managers, 'launch-refused', expect.anything(), expect.anything());
  });
});

describe('HarnessManager interactive role walk', () => {
  const ROLE_CLEAR = '\u{1B}[2J\u{1B}[H';
  const ROLE_SIGN_IN = `${ROLE_CLEAR}Welcome to Codex\n> 1. Sign in with ChatGPT\nPress enter to continue`;
  const ROLE_CODEX_LIMIT = `${ROLE_CLEAR}■ You’ve hit your usage limit. Upgrade to Pro, or try again at 1:20 PM.`;
  const ROLE_OPENCODE_LIMIT = `${ROLE_CLEAR}Usage limit reached. It will reset in 1 hour.`;
  const ROLE_CLAUDE_LIMIT = `${ROLE_CLEAR}Claude usage limit reached. Your limit will reset at 1:20 PM.`;
  const ROLE_CATALOG: ModelCatalog = {
    claude: [{ id: 'claude-model' }], codex: [{ id: 'codex-model' }], opencode: [{ id: 'opencode-model' }],
  };

  let root: string;
  let home: string;
  let project: string;

  beforeEach(() => {
    vi.useFakeTimers();
    recorderMock.instances.length = 0;
    root = mkdtempSync(path.join(tmpdir(), 'harness-role-walk-'));
    home = path.join(root, 'home');
    project = path.join(root, 'project');
    vi.stubEnv('HOME', home);
    vi.mocked(readHostsFile).mockReturnValue({ hosts: [], path: '', usable: true, problems: [] });
  });

  afterEach(() => {
    messageBus.emit('pty', { type: 'exit', id: 'pty-1', exitCode: 0 });
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  function setup(roles: Role[]) {
    const made = makeManagers(ROLE_CATALOG, project);
    writeRolesFile(path.join(project, '.janissary', 'roles.json'), roles);
    const manager = new HarnessManager(made.managers);
    Object.assign(made.managers, { harness: manager });
    return { ...made, manager, labels: () => made.tabs.map((tab) => tab.label) };
  }

  const planning = (entries: RoleEntry[]): Role[] =>
    [{ name: 'planning', description: '', commands: [], entries }];

  async function settleData(data: string, id = 'pty-1'): Promise<void> {
    messageBus.emit('pty', { type: 'data', id, data });
    // Past the reader's 1s capture delay and the driver tick that reads it.
    await vi.advanceTimersByTimeAsync(1251);
  }

  function promptSchedules(scheduleSet: ReturnType<typeof vi.fn>): unknown[][] {
    return vi.mocked(scheduleSet).mock.calls.filter((call) =>
      (call[1] as { command: string }[]).some((entry) => entry.command === 'fix it'));
  }

  it('closes a sign-in attempt with no prompt ever scheduled to it, opens the next entry, and commits on busy after the prompt', async () => {
    const { managers, manager, scheduleSet, appended, labels } = setup(planning([
      { harness: 'codex', model: 'codex-model' }, { harness: 'claude', model: 'claude-model' },
    ]));
    expect(manager.run('harness --role planning with fix it')).toBeUndefined();
    expect(labels()).toEqual(['janus', 'codex']);
    expect(promptSchedules(scheduleSet)).toEqual([]);

    await settleData(ROLE_SIGN_IN);
    expect(labels()).toEqual(['janus', 'claude']);
    expect(promptSchedules(scheduleSet)).toEqual([]);
    expect(managers.pty.input).not.toHaveBeenCalledWith('pty-1', expect.stringContaining('fix it'));

    await settleData('ready composer');
    (managers.tab.deleteBusy as ReturnType<typeof vi.fn>)('claude');
    await vi.advanceTimersByTimeAsync(250);
    expect(promptSchedules(scheduleSet)).toEqual([['claude', [
      { id: 'run-1', command: 'fix it', spec: 'once', nextRun: expect.any(Number), recurring: false },
    ]]]);

    (managers.tab.addBusy as ReturnType<typeof vi.fn>)('claude');
    await vi.advanceTimersByTimeAsync(250);
    await settleData(ROLE_CLAUDE_LIMIT);
    await vi.advanceTimersByTimeAsync(500);
    expect(labels()).toEqual(['janus', 'claude']);
    expect(appended.filter((entry) => entry.label === 'janus')).toEqual([]);
    expect(vi.mocked(notify).mock.calls.filter((call) => call[1] === 'launch-refused')).toEqual([]);
  });

  it('stamps the role and the serving entry model and effort on each attempt tab', async () => {
    const { managers, manager, labels } = setup(planning([
      { harness: 'codex', model: 'codex-model', effort: 'low' }, { harness: 'claude', model: 'claude-model' },
    ]));
    expect(manager.run('harness --role planning with fix it')).toBeUndefined();
    expect(managers.tab.harnessTab('codex')?.harness).toMatchObject({
      role: 'planning', model: 'codex-model', effort: 'low',
    });

    await settleData(ROLE_SIGN_IN);
    expect(labels()).toEqual(['janus', 'claude']);
    expect(managers.tab.harnessTab('claude')?.harness).toMatchObject({
      role: 'planning', model: 'claude-model',
    });
    expect(managers.tab.harnessTab('claude')?.harness.effort).toBeUndefined();
  });

  it('advances on a limit after prompt release but before busy, and re-carries the prompt afresh', async () => {
    const { managers, manager, scheduleSet, scheduleCancel, labels } = setup(planning([
      { harness: 'codex', model: 'codex-model' }, { harness: 'claude', model: 'claude-model' },
    ]));
    expect(manager.run('harness --role planning with fix it')).toBeUndefined();

    await settleData('ready composer');
    (managers.tab.deleteBusy as ReturnType<typeof vi.fn>)('codex');
    await vi.advanceTimersByTimeAsync(250);
    expect(promptSchedules(scheduleSet)).toHaveLength(1);

    await settleData(ROLE_CODEX_LIMIT);
    expect(labels()).toEqual(['janus', 'claude']);
    expect(scheduleCancel).toHaveBeenCalledWith('codex', 'auto-resume');
    expect(promptSchedules(scheduleSet)).toHaveLength(1);

    await settleData('ready composer');
    (managers.tab.deleteBusy as ReturnType<typeof vi.fn>)('claude');
    await vi.advanceTimersByTimeAsync(250);
    expect(promptSchedules(scheduleSet)).toEqual([
      ['codex', [expect.objectContaining({ command: 'fix it' })]],
      ['claude', [expect.objectContaining({ command: 'fix it' })]],
    ]);
  });

  it('commits on a pending question and on the first ready capture of a no-prompt launch', async () => {
    const asked = setup(planning([{ harness: 'claude', model: 'claude-model' }]));
    expect(asked.manager.run('harness --role planning with fix it')).toBeUndefined();
    await settleData('ready composer');
    (asked.managers.tab.deleteBusy as ReturnType<typeof vi.fn>)('claude');
    await vi.advanceTimersByTimeAsync(250);
    vi.mocked(asked.pendingQuestion).mockReturnValue({ id: 'question-1' } as never);
    await vi.advanceTimersByTimeAsync(250);
    vi.mocked(asked.pendingQuestion).mockReturnValue(undefined as never);
    await settleData(ROLE_CLAUDE_LIMIT);
    await vi.advanceTimersByTimeAsync(500);
    expect(asked.labels()).toEqual(['janus', 'claude']);
    expect(asked.appended.filter((entry) => entry.label === 'janus')).toEqual([]);

    const silent = setup(planning([{ harness: 'claude', model: 'claude-model' }]));
    expect(silent.manager.run('harness --role planning')).toBeUndefined();
    await settleData('ready composer');
    (silent.managers.tab.deleteBusy as ReturnType<typeof vi.fn>)('claude');
    await vi.advanceTimersByTimeAsync(250);
    await settleData(ROLE_CLAUDE_LIMIT);
    await vi.advanceTimersByTimeAsync(500);
    expect(silent.labels()).toEqual(['janus', 'claude']);
    expect(silent.appended.filter((entry) => entry.label === 'janus')).toEqual([]);
    expect(promptSchedules(silent.scheduleSet)).toEqual([]);
  });

  it('stops the walk when the person closes the attempt tab, opening and posting nothing', async () => {
    const { managers, manager, scheduleSet, appended, labels } = setup(planning([
      { harness: 'codex', model: 'codex-model' }, { harness: 'claude', model: 'claude-model' },
    ]));
    expect(manager.run('harness --role planning with fix it')).toBeUndefined();
    managers.tab.closeTab(managers.tab.findIndex('codex'));
    await vi.advanceTimersByTimeAsync(2000);
    expect(labels()).toEqual(['janus']);
    expect(promptSchedules(scheduleSet)).toEqual([]);
    expect(appended.filter((entry) => entry.label === 'janus')).toEqual([]);
    expect(vi.mocked(notify).mock.calls.filter((call) => call[1] === 'launch-refused')).toEqual([]);
  });

  it('stops the walk when the person closes a provisioning placeholder', async () => {
    const { managers, manager, scheduleSet, appended, labels } = setup(planning([
      { harness: 'codex', model: 'codex-model' }, { harness: 'claude', model: 'claude-model' },
    ]));
    const { promise, resolve } = Promise.withResolvers<void>();
    (managers.workspace as unknown as { create: unknown }).create = vi.fn(() => ({ dir: '/workspace/codex', ready: promise }));
    expect(manager.run('harness --role planning with fix it')).toBeUndefined();
    expect(labels()).toEqual(['janus', 'codex']);
    expect(managers.tab.harnessTab('codex')?.harness.status).toBe('provisioning');

    managers.tab.closeTab(managers.tab.findIndex('codex'));
    resolve();
    await vi.advanceTimersByTimeAsync(2000);
    expect(labels()).toEqual(['janus']);
    expect(promptSchedules(scheduleSet)).toEqual([]);
    expect(appended.filter((entry) => entry.label === 'janus')).toEqual([]);
  });

  it('ends silently on an unexplained exit before commit, opening and posting nothing', async () => {
    const { managers, manager, scheduleSet, appended, labels } = setup(planning([
      { harness: 'codex', model: 'codex-model' }, { harness: 'claude', model: 'claude-model' },
    ]));
    expect(manager.run('harness --role planning with fix it')).toBeUndefined();
    messageBus.emit('pty', { type: 'exit', id: 'pty-1', exitCode: 1 });
    managers.tab.closeTab(managers.tab.findIndex('codex'));
    await vi.advanceTimersByTimeAsync(2000);
    expect(labels()).toEqual(['janus']);
    expect(promptSchedules(scheduleSet)).toEqual([]);
    expect(appended.filter((entry) => entry.label === 'janus')).toEqual([]);
    expect(vi.mocked(notify).mock.calls.filter((call) => call[1] === 'launch-refused')).toEqual([]);
  });

  it('reports a provisioning failure verbatim as a startup refusal and advances without waiting out the close delay', async () => {
    const { managers, manager, labels } = setup(planning([
      { harness: 'codex', model: 'codex-model' }, { harness: 'claude', model: 'claude-model' },
    ]));
    const { promise, reject } = Promise.withResolvers<void>();
    let creates = 0;
    (managers.workspace as unknown as { create: unknown }).create = vi.fn(() => {
      creates += 1;
      return creates === 1 ? { dir: '/workspace/codex', ready: promise } : { dir: '/workspace/claude' };
    });
    expect(manager.run('harness --role planning')).toBeUndefined();
    expect(managers.tab.harnessTab('codex')?.harness.status).toBe('provisioning');

    reject(new Error('fixture provisioning message'));
    await vi.advanceTimersByTimeAsync(0);
    expect(managers.tab.harnessTab('codex')?.harness.provisionError).toBe('fixture provisioning message');
    await vi.advanceTimersByTimeAsync(250);
    expect(labels()).toEqual(['janus', 'claude']);
  });

  it('leaves no walk tab open on exhaustion by mixed endings, posting the walker account to the creator transcript and notifications', async () => {
    const { managers, manager, appended, labels } = setup(planning([
      { harness: 'codex', model: 'codex-model' },
      { harness: 'opencode', model: 'opencode-model' },
      { harness: 'claude', model: 'claude-model' },
    ]));
    let creates = 0;
    (managers.workspace as unknown as { create: unknown }).create = vi.fn(() => {
      creates += 1;
      return creates === 3
        ? { dir: '/workspace/claude', ready: Promise.reject(new Error('fixture provisioning message')) }
        : { dir: '/workspace/x' };
    });
    expect(manager.run('harness --role planning with fix it')).toBeUndefined();

    await settleData(ROLE_SIGN_IN);
    expect(labels()).toEqual(['janus', 'opencode']);
    await settleData(ROLE_OPENCODE_LIMIT);
    await vi.advanceTimersByTimeAsync(1000);

    const account = [
      'every model in the planning role failed.',
      '- codex codex-model: Codex requires sign-in on the host running this harness.',
      '- opencode opencode-model: Usage limit reached.',
      '- claude claude-model: fixture provisioning message',
    ].join('\n');
    expect(labels()).toEqual(['janus']);
    expect(appended.filter((entry) => entry.label === 'janus')).toEqual([{ label: 'janus', entry: { input: '', output: account } }]);
    expect(vi.mocked(notify).mock.calls.filter((call) => call[1] === 'launch-refused'))
      .toEqual([[managers, 'launch-refused', 'janus', account]]);
  });

  it('returns unknown and empty role reasons from run with no tab and no schedule entry', () => {
    const { manager, scheduleSet, labels } = setup([
      { name: 'planning', description: '', commands: [], entries: [{ harness: 'codex', model: 'codex-model' }] },
      { name: 'empty', description: '', commands: [], entries: [{ harness: 'codex', model: 'not-in-catalog' }] },
    ]);
    expect(manager.run('harness --role missing')).toBe('Unknown role "missing".');
    expect(manager.run('harness --role empty')).toBe('Role "empty" lists no models.');
    expect(labels()).toEqual(['janus']);
    expect(scheduleSet).not.toHaveBeenCalled();
  });

  it('returns the support error and opens no tab when an explicitly requested --auto-resume has no supporting entry', () => {
    const { manager, scheduleSet, labels } = setup(planning([{ harness: 'claude', model: 'claude-model' }]));
    expect(manager.run('harness --role planning --auto-resume'))
      .toBe('--auto-resume is only supported for the opencode and codex harnesses.');
    expect(labels()).toEqual(['janus']);
    expect(scheduleSet).not.toHaveBeenCalled();
  });

  it('closes the attempt tab when spawning it throws, reports the refusal, and advances synchronously', () => {
    const { managers, manager, labels } = setup(planning([
      { harness: 'codex', model: 'codex-model' }, { harness: 'claude', model: 'claude-model' },
    ]));
    vi.mocked(managers.pty.spawn).mockImplementationOnce(() => { throw new Error('spawn boom'); });
    expect(manager.run('harness --role planning')).toBeUndefined();
    expect(labels()).toEqual(['janus', 'claude']);
    expect(managers.tab.harnessTab('claude')?.harness).toMatchObject({ ptyId: 'pty-1', status: 'running' });
  });

  it('closes the prepared label when spawnTab throws after inserting the tab', () => {
    const { managers, tabs } = makeManagers();
    class ThrowingSpawnManager extends HarnessManager {
      protected spawnTab(options: SpawnTabOptions): void {
        this.managers.tab.insertTabInGroup({ label: options.label, log: [] } as unknown as Tab);
        throw new Error('spawn boom');
      }
    }
    const manager = new ThrowingSpawnManager(managers);

    const result = manager.openRoleAttempt({
      name: 'claude', workspace: false, offline: false, autoApprove: true, autoResume: true,
      browser: true, mcp: true, memory: true,
    });

    expect(result).toEqual({ error: 'spawn boom' });
    expect(tabs.map((tab) => tab.label)).toEqual(['janus']);
  });

  it('settles silently when the attempt tab is left in exited status, watching it no further', async () => {
    const { managers, manager, appended, labels } = setup(planning([
      { harness: 'codex', model: 'codex-model' }, { harness: 'claude', model: 'claude-model' },
    ]));
    expect(manager.run('harness --role planning with fix it')).toBeUndefined();
    const tab = managers.tab.harnessTab('codex');
    expect(tab).toBeDefined();
    tab!.harness.status = 'exited';
    await vi.advanceTimersByTimeAsync(250);
    await settleData(ROLE_CODEX_LIMIT);
    await vi.advanceTimersByTimeAsync(500);
    expect(labels()).toEqual(['janus', 'codex']);
    expect(appended.filter((entry) => entry.label === 'janus')).toEqual([]);
  });

  it('walks remote attempts resolved locally, re-acquires after a name refusal, and advances once on a limit', async () => {
    const { managers, manager, appended, labels } = setup(planning([
      { harness: 'claude', model: 'claude-model' }, { harness: 'codex', model: 'codex-model' },
    ]));
    const channel = { ptyId: 'ssh-pty-1', attached: true, send: vi.fn() };
    let handlers: RemoteHandlers | undefined;
    const launched: string[] = [];
    const createWorkspace = vi.fn(() => ({ dir: '/workspace/x' }));
    (managers.workspace as unknown as { create: unknown }).create = createWorkspace;
    (managers.pty as unknown as { registerRemotePty: unknown }).registerRemotePty = vi.fn(() => 'rpty1');
    (managers as unknown as { remote: unknown }).remote = {
      create: vi.fn((label: string, _address: unknown, _cwd: string, h: RemoteHandlers) => {
        launched.push(label);
        handlers = h;
        return channel;
      }),
      get: vi.fn(() => channel),
      transcriptSource: vi.fn(() => ({ poll: () => [], resolved: () => false })),
    };

    expect(manager.run('harness --role planning on devbox')).toBeUndefined();
    expect(labels()).toEqual(['janus', 'claude']);
    expect(vi.mocked((managers as unknown as { remote: { create: ReturnType<typeof vi.fn> } }).remote.create).mock.calls[0]?.[1])
      .toMatchObject({ address: 'devbox', host: 'devbox' });
    expect(createWorkspace).not.toHaveBeenCalled();

    const attemptHandlers = handlers;
    expect(manager.run('harness claude on devbox')).toBeUndefined();
    expect(labels()).toEqual(['janus', 'claude', 'claude-2']);

    attemptHandlers!.onNameRefused!({ type: 'name-in-use', label: 'claude' });
    await vi.advanceTimersByTimeAsync(0);
    expect(labels()).toEqual(['janus', 'claude-2', 'claude-3']);

    handlers!.onReady('/srv/ws');
    await vi.advanceTimersByTimeAsync(0);
    // One tick re-acquires the replacement tab, the next builds its remote reader.
    await vi.advanceTimersByTimeAsync(500);
    await settleData(ROLE_CLAUDE_LIMIT, 'rpty1');
    expect(labels()).toEqual(['janus', 'claude-2', 'codex']);

    handlers!.onReady('/srv/ws');
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(250);
    await settleData(ROLE_CODEX_LIMIT, 'rpty1');
    await vi.advanceTimersByTimeAsync(500);

    const account = [
      'every model in the planning role failed.',
      '- claude claude-model: Usage limit reached.',
      '- codex codex-model: Usage limit reached.',
    ].join('\n');
    expect(launched).toEqual(['claude', 'claude-2', 'claude-3', 'codex']);
    expect(labels()).toEqual(['janus', 'claude-2']);
    expect(appended.filter((entry) => entry.label === 'janus')).toEqual([{ label: 'janus', entry: { input: '', output: account } }]);
    expect(vi.mocked(notify).mock.calls.filter((call) => call[1] === 'launch-refused'))
      .toEqual([[managers, 'launch-refused', 'janus', account]]);
  });

  it('adopts no manual same-harness tab when a remote attempt is closed by the person', async () => {
    const { managers, manager, scheduleSet, appended, labels } = setup(planning([
      { harness: 'claude', model: 'claude-model' }, { harness: 'codex', model: 'codex-model' },
    ]));
    const channel = { ptyId: 'ssh-pty-1', attached: true, send: vi.fn() };
    let handlers: RemoteHandlers | undefined;
    const launched: string[] = [];
    (managers.workspace as unknown as { create: unknown }).create = vi.fn(() => ({ dir: '/workspace/x' }));
    (managers.pty as unknown as { registerRemotePty: unknown }).registerRemotePty = vi.fn(() => 'rpty1');
    (managers as unknown as { remote: unknown }).remote = {
      create: vi.fn((label: string, _address: unknown, _cwd: string, h: RemoteHandlers) => {
        launched.push(label);
        handlers = h;
        return channel;
      }),
      get: vi.fn(() => channel),
      transcriptSource: vi.fn(() => ({ poll: () => [], resolved: () => false })),
    };

    expect(manager.run('harness --role planning on devbox')).toBeUndefined();
    expect(manager.run('harness claude on devbox')).toBeUndefined();
    expect(labels()).toEqual(['janus', 'claude', 'claude-2']);

    managers.tab.closeTab(managers.tab.findIndex('claude'));
    await vi.advanceTimersByTimeAsync(250);
    handlers!.onReady('/srv/ws');
    await vi.advanceTimersByTimeAsync(250);
    await settleData(ROLE_CLAUDE_LIMIT, 'rpty1');
    await vi.advanceTimersByTimeAsync(500);

    expect(labels()).toEqual(['janus', 'claude-2']);
    expect(launched).toEqual(['claude', 'claude-2']);
    expect(promptSchedules(scheduleSet)).toEqual([]);
    expect(appended.filter((entry) => entry.label === 'janus')).toEqual([]);
    expect(vi.mocked(notify).mock.calls.filter((call) => call[1] === 'launch-refused')).toEqual([]);
  });

  it('adopts neither candidate when a manual tab and the relaunch both match a remote attempt', async () => {
    const { managers, manager, appended, labels } = setup(planning([
      { harness: 'claude', model: 'claude-model' }, { harness: 'codex', model: 'codex-model' },
    ]));
    const channel = { ptyId: 'ssh-pty-1', attached: true, send: vi.fn() };
    let handlers: RemoteHandlers | undefined;
    const launched: string[] = [];
    (managers.workspace as unknown as { create: unknown }).create = vi.fn(() => ({ dir: '/workspace/x' }));
    (managers.pty as unknown as { registerRemotePty: unknown }).registerRemotePty = vi.fn(() => 'rpty1');
    (managers as unknown as { remote: unknown }).remote = {
      create: vi.fn((label: string, _address: unknown, _cwd: string, h: RemoteHandlers) => {
        launched.push(label);
        handlers = h;
        return channel;
      }),
      get: vi.fn(() => channel),
      transcriptSource: vi.fn(() => ({ poll: () => [], resolved: () => false })),
    };

    expect(manager.run('harness --role planning on devbox')).toBeUndefined();
    const attemptHandlers = handlers;
    expect(manager.run('harness claude on devbox --model claude-model')).toBeUndefined();
    const manualHandlers = handlers;
    expect(labels()).toEqual(['janus', 'claude', 'claude-2']);

    attemptHandlers!.onNameRefused!({ type: 'name-in-use', label: 'claude' });
    await vi.advanceTimersByTimeAsync(0);
    expect(labels()).toEqual(['janus', 'claude-2', 'claude-3']);

    await vi.advanceTimersByTimeAsync(500);
    manualHandlers!.onReady('/srv/ws');
    handlers!.onReady('/srv/ws');
    await vi.advanceTimersByTimeAsync(250);
    await settleData(ROLE_CLAUDE_LIMIT, 'rpty1');
    await vi.advanceTimersByTimeAsync(500);

    expect(labels()).toEqual(['janus', 'claude-2', 'claude-3']);
    expect(launched).toEqual(['claude', 'claude-2', 'claude-3']);
    expect(appended.filter((entry) => entry.label === 'janus')).toEqual([]);
    expect(vi.mocked(notify).mock.calls.filter((call) => call[1] === 'launch-refused')).toEqual([]);
  });
});
