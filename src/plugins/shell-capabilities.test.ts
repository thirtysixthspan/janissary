import { describe, expect, it, vi } from 'vitest';
import type { Managers } from '../managers.js';
import { fakeNotificationsHost } from '../notifications/tab-test-fixture.js';
import { NotificationQueue } from '../notifications/queue.js';
import {
  TAB_PLUGIN_API_VERSION,
  type TabPluginActivation,
  type TabPluginCapabilityName,
  type TabPluginDeclaration,
  type TabPluginResources,
  type TabPluginServerCapabilities,
} from './api.js';
import { createPluginContext } from './context.js';
import { completeCommandLine } from '../completion/index.js';

vi.mock('../completion/index.js', () => ({
  completeCommandLine: vi.fn(() => ({ matches: [], newInput: 'l', newCursor: 1 })),
}));

// The capabilities added for the shell tab: where the command came from, what a line means, what the
// bar would complete it to, and whether the terminal behind a tab is still there. Each is a narrow
// read or a single round trip through the application's own machinery, so none of them is a way to
// reach past it.
function declaration(
  capabilities: readonly TabPluginCapabilityName[],
): TabPluginDeclaration {
  return {
    id: 'shell', version: '1.0.0', apiVersion: TAB_PLUGIN_API_VERSION,
    payloadSchemaVersion: 1, tabLabelPrefix: 'shell', fileExtensions: {},
    capabilities,
  };
}

function activationFor(): TabPluginActivation {
  return { isPayload: () => true, intent: () => null, opener: { inline: () => {}, external: () => {} } };
}

function makeManagers(extra: Partial<Managers> = {}) {
  const tabs = [{ label: 'janus', dotColor: '#fff', log: [] }];
  const byLabel = vi.fn((label: string) => (label === 'janus' ? { label } : undefined));
  const managers = {
    tab: {
      tabs,
      append: vi.fn(),
      closeTab: vi.fn(),
      openPluginTab: vi.fn(),
      cur: () => tabs[0],
      launchDir: '/repo',
      cwdOf: vi.fn(() => '/repo'),
      workingDirOf: (label: string) => managers.tab.cwdOf(label) ?? managers.tab.launchDir,
      ...fakeNotificationsHost(tabs),
      // After the fixture, because it supplies its own `byLabel` over the tab array and these cases
      // need to answer with a tab record carrying fields a bare array entry does not have.
      byLabel,
    },
    openFile: { runAs: vi.fn(async () => {}) },
    notifications: new NotificationQueue(),
    ...extra,
  } as unknown as Managers;
  return { byLabel, managers, tabs };
}

function contextFor(capabilities: readonly TabPluginCapabilityName[], managers: Managers) {
  return createPluginContext(
    managers, declaration(capabilities), activationFor(), { label: 'janus', command: 'shell' },
    () => true,
  );
}

describe('originTab', () => {
  it('reports the tab a command was invoked from, with the directory it works in', () => {
    const { managers } = makeManagers();

    expect(contextFor(['originTab'], managers).originTab()).toEqual({ label: 'janus', cwd: '/repo', root: '/repo' });
  });

  it('reports the workspace clone and its offline flag when the tab has one', () => {
    const { byLabel, managers } = makeManagers();
    byLabel.mockReturnValue({ label: 'janus', workspaceDir: '/clone', offline: true } as never);

    expect(contextFor(['originTab'], managers).originTab()).toEqual({
      label: 'janus', cwd: '/repo', root: '/repo', workspace: { dir: '/clone', offline: true, label: 'clone', display: '$workspace/clone' },
    });
  });

  it('omits the workspace entirely for a tab that has no clone', () => {
    const { byLabel, managers } = makeManagers();
    byLabel.mockReturnValue({ label: 'janus', workspaceDir: undefined, offline: false } as never);

    expect(contextFor(['originTab'], managers).originTab()?.workspace).toBeUndefined();
  });

  it('reports a tab whose session runs on another host as remote', () => {
    const { byLabel, managers } = makeManagers({ remote: { workspaceOf: () => '/srv/work' } } as never);
    byLabel.mockReturnValue({ label: 'janus', remote: { address: 'box', host: 'box' } } as never);

    expect(contextFor(['originTab'], managers).originTab()).toEqual({
      label: 'janus', cwd: '/repo', root: '/repo', remote: true,
      workspace: {
        dir: '/srv/work', offline: false, label: 'work', display: '$workspace/work', ride: 'janus', host: 'box',
      },
    });
  });

  it('reports a remote tab whose far-side workspace has not answered as provisioning', () => {
    const { byLabel, managers } = makeManagers({ remote: { workspaceOf: vi.fn() } } as never);
    byLabel.mockReturnValue({ label: 'janus', remote: { address: 'box', host: 'box' } } as never);

    expect(contextFor(['originTab'], managers).originTab()).toEqual({
      label: 'janus', cwd: '/repo', root: '/repo', remote: true, provisioning: true,
    });
  });

  it('omits the remote flag entirely for a local tab', () => {
    const { managers } = makeManagers();

    expect(contextFor(['originTab'], managers).originTab()).not.toHaveProperty('remote');
  });

  it('answers nothing for a tab that has gone, rather than inventing one', () => {
    const { byLabel, managers } = makeManagers();
    byLabel.mockReturnValue(undefined);
    const capabilities = createPluginContext(
      managers, declaration(['originTab']), activationFor(), { label: 'ghost', command: 'shell' },
      () => true,
    );

    expect(capabilities.originTab()).toBeNull();
  });

  it('answers nothing at all once the plugin has been disabled', () => {
    const { managers } = makeManagers();
    const capabilities = createPluginContext(
      managers, declaration(['originTab']), activationFor(), { label: 'janus', command: 'shell' },
      () => false,
    );

    expect(capabilities.originTab()).toBeNull();
  });
});

describe('dispatchLineWithOutput', () => {
  function withDispatcher(dispatched = true, result?: unknown) {
    const dispatchLineWithOutput = vi.fn(async () => (dispatched
      ? { dispatched: true, output: 'response', ...(result !== undefined && { result }) }
      : { dispatched: false, output: '' }));
    const { byLabel, managers } = makeManagers({ command: { dispatchLineWithOutput } as never });
    return { byLabel, managers, dispatchLineWithOutput };
  }

  it('runs a line in the invoking tab when no tab is answering it', async () => {
    const { managers, dispatchLineWithOutput } = withDispatcher();

    await expect(contextFor(['dispatchLineWithOutput'], managers).dispatchLineWithOutput('theme'))
      .resolves.toEqual({ dispatched: true, output: 'response' });
    // With no answering tab — a command or selection action — the line runs where the plugin was
    // invoked from, which is the only tab such a call has.
    expect(dispatchLineWithOutput).toHaveBeenCalledWith('janus', 'theme');
  });

  it('falls back to the invoking tab when the answering tab has closed', async () => {
    const { byLabel, managers, dispatchLineWithOutput } = withDispatcher();
    byLabel.mockReturnValue(undefined);
    const capabilities = createPluginContext(
      managers, declaration(['dispatchLineWithOutput']), activationFor(), { label: 'janus', command: 'shell' },
      () => true, { answeringLabel: 'shell1' },
    );

    await capabilities.dispatchLineWithOutput('theme');

    // Addressing a label with no tab behind it would drop the command's output silently.
    expect(dispatchLineWithOutput).toHaveBeenCalledWith('janus', 'theme');
  });

  it('reports a line nothing claimed as unclaimed, so the shell can have it', async () => {
    const { managers } = withDispatcher(false);

    await expect(contextFor(['dispatchLineWithOutput'], managers).dispatchLineWithOutput('ls -la'))
      .resolves.toEqual({ dispatched: false, output: '' });
  });

  it('returns the application command output from the answering tab', async () => {
    const { byLabel, managers, dispatchLineWithOutput } = withDispatcher();
    byLabel.mockReturnValue({ label: 'shell1' } as never);
    const capabilities = createPluginContext(
      managers, declaration(['dispatchLineWithOutput']), activationFor(), { label: 'janus', command: 'shell' },
      () => true, { answeringLabel: 'shell1' },
    );

    await expect(capabilities.dispatchLineWithOutput('help')).resolves.toEqual({
      dispatched: true, output: 'response',
    });
    expect(dispatchLineWithOutput).toHaveBeenCalledWith('shell1', 'help');
  });

  it('forwards a structured command result without adding invocation ownership to the plugin API', async () => {
    const structuredResult = { status: 'completed', response: 'done', cleanupWarnings: [] };
    const { managers } = withDispatcher(true, structuredResult);
    const capabilities = contextFor(['dispatchLineWithOutput'], managers);

    await expect(capabilities.dispatchLineWithOutput('agent execute task.md')).resolves.toEqual({
      dispatched: true, output: 'response', result: structuredResult,
    });
    expect(Object.keys(capabilities)).not.toContain('invocationId');
    expect(Object.keys(capabilities)).not.toContain('runId');
  });

  it('forwards a disabled-command refusal as a claimed line', async () => {
    const dispatchLineWithOutput = vi.fn(async () => ({
      dispatched: true, output: 'Command is disabled: clear.',
    }));
    const { managers } = makeManagers({ command: { dispatchLineWithOutput } as never });

    await expect(contextFor(['dispatchLineWithOutput'], managers).dispatchLineWithOutput('clear'))
      .resolves.toEqual({ dispatched: true, output: 'Command is disabled: clear.' });
  });

  it('returns no output after the plugin has been disabled', async () => {
    const { managers, dispatchLineWithOutput } = withDispatcher();
    const capabilities = createPluginContext(
      managers, declaration(['dispatchLineWithOutput']), activationFor(), { label: 'janus', command: 'shell' },
      () => false,
    );

    await expect(capabilities.dispatchLineWithOutput('help')).resolves.toEqual({
      dispatched: false, output: '',
    });
    expect(dispatchLineWithOutput).not.toHaveBeenCalled();
  });
});

describe('spawnTerminal as a declared resource', () => {
  // The gate lives where the resources are handed over rather than in `restrictToDeclared`, which
  // walks the capability set and cannot see a resource.
  function spawnThrough(managers: Managers, spawnTerminal: boolean | undefined) {
    const seen: TabPluginResources[] = [];
    const opened = managers.tab.openPluginTab as ReturnType<typeof vi.fn>;
    opened.mockImplementation((
      _id: string, _prefix: string, _key: string, _schema: number, _source: string,
      factory: (resources: TabPluginResources) => TabPluginPayload,
    ) => { factory({ registerFile: vi.fn(), spawnTerminal: vi.fn() }); });
    const declared = {
      ...declaration(['openOrFocusTab']),
      ...(spawnTerminal !== undefined && { spawnTerminal }),
    };
    createPluginContext(
      managers, declared, activationFor(), { label: 'janus', command: 'shell' }, () => true,
    ).openOrFocusTab('shell-1', (resources: TabPluginResources) => {
      seen.push(resources);
      return { title: 'shell', payload: {} };
    });
    return seen[0];
  }

  it('hands a plugin that asked for it a working spawnTerminal', () => {
    const { managers } = makeManagers();
    const resources = spawnThrough(managers, true);
    const spawn = resources.spawnTerminal as unknown as ReturnType<typeof vi.fn>;

    spawn({ cwd: '/repo', shell: '/bin/zsh', args: [] });

    expect(spawn).toHaveBeenCalledTimes(1);
  });

  it('refuses one that did not, rather than handing over a resource that does nothing', () => {
    const { managers } = makeManagers();

    const resources = spawnThrough(managers, false);

    expect(() => (resources.spawnTerminal as (o: unknown) => unknown)({ cwd: '/repo' }))
      .toThrow(/without declaring it/);
  });
});

describe('completeLine', () => {
  it('completes against the answering shell while another tab is selected', () => {
    const { managers, byLabel, tabs } = makeManagers();
    tabs.push({ label: 'shell', dotColor: '#aaa', log: [] });
    byLabel.mockImplementation((label) => tabs.find((tab) => tab.label === label));
    managers.tab.allLabelOrAliasNames = () => tabs.map((tab) => tab.label);
    vi.mocked(managers.tab.cwdOf).mockImplementation((label) => label === 'shell' ? '/repo/clone/subdir' : '/repo');
    managers.connection = { completionConnections: vi.fn(() => []) } as unknown as Managers['connection'];
    managers.monitor = { namesFor: vi.fn(() => []) } as unknown as Managers['monitor'];
    const capabilities = createPluginContext(
      managers, declaration(['completeLine', 'originTab']), activationFor(),
      { label: 'janus', command: 'shell' }, () => true, { answeringLabel: 'shell' },
    );
    capabilities.completeLine('l', 1);
    expect(completeCommandLine).toHaveBeenLastCalledWith(
      'l', 1, '/repo/clone/subdir', {
        labels: ['janus', 'shell'],
        connections: [],
        monitor: expect.any(Object),
        systemSchedule: { names: [], scripts: [], activeRecurringNames: [], pausedNames: [] },
        files: expect.objectContaining({ labels: ['janus', 'shell'], navigators: [], workingDirOf: expect.any(Function) }),
        modelsFor: expect.any(Function),
        policy: expect.objectContaining({ allows: expect.any(Function), names: expect.any(Array) }),
        fileReadRoot: '/repo',
        hostNames: expect.any(Function),
        readDirectory: undefined,
      },
    );
    expect(managers.connection.completionConnections).toHaveBeenCalledWith('shell');
    expect(capabilities.originTab()).toEqual({ label: 'shell', cwd: '/repo/clone/subdir', root: '/repo' });
  });
  it('answers with an empty result rather than calling through once the plugin has been disabled', () => {
    const { managers } = makeManagers();
    const capabilities = createPluginContext(
      managers, declaration(['completeLine']), activationFor(), { label: 'janus', command: 'shell' },
      () => false,
    );

    // The line and cursor come back untouched, so a disabled plugin's bar still has something coherent
    // to show rather than a completion for text it never sent.
    expect(capabilities.completeLine('l', 1)).toEqual({ matches: [], newInput: 'l', newCursor: 1 });
  });
});

describe('completeLineAsync', () => {
  function completingManagers() {
    const made = makeManagers();
    made.tabs.push({ label: 'shell', dotColor: '#aaa', log: [] });
    made.byLabel.mockImplementation((label) => made.tabs.find((tab) => tab.label === label));
    made.managers.tab.allLabelOrAliasNames = () => made.tabs.map((tab) => tab.label);
    vi.mocked(made.managers.tab.cwdOf).mockImplementation((label) => label === 'shell' ? '/repo/clone/subdir' : '/repo');
    made.managers.connection = { completionConnections: vi.fn(() => []) } as unknown as Managers['connection'];
    made.managers.monitor = { namesFor: vi.fn(() => []) } as unknown as Managers['monitor'];
    return made;
  }

  it('completes against the answering shell, outside the handler\'s deadline', async () => {
    const { managers } = completingManagers();
    const exempt = vi.fn(async <Value>(work: () => Promise<Value>) => work());
    const capabilities = createPluginContext(
      managers, declaration(['completeLineAsync']), activationFor(),
      { label: 'janus', command: 'shell' }, () => true, { answeringLabel: 'shell', deadline: { exempt } },
    );

    await expect(capabilities.completeLineAsync('l', 1)).resolves.toEqual({ matches: [], newInput: 'l', newCursor: 1 });
    expect(exempt).toHaveBeenCalledTimes(1);
    expect(completeCommandLine).toHaveBeenLastCalledWith(
      'l', 1, '/repo/clone/subdir', {
        labels: ['janus', 'shell'],
        connections: [],
        monitor: expect.any(Object),
        systemSchedule: expect.any(Object),
        files: expect.any(Object),
        modelsFor: expect.any(Function),
        policy: expect.any(Object),
        fileReadRoot: '/repo',
        hostNames: expect.any(Function),
        readDirectory: undefined,
      },
    );
    expect(managers.connection.completionConnections).toHaveBeenCalledWith('shell');
  });

  it('answers the line unchanged without calling through once the plugin has been disabled', async () => {
    const { managers } = makeManagers();
    vi.mocked(completeCommandLine).mockClear();
    const capabilities = createPluginContext(
      managers, declaration(['completeLineAsync']), activationFor(), { label: 'janus', command: 'shell' },
      () => false,
    );

    await expect(capabilities.completeLineAsync('ls d', 4)).resolves.toEqual({ matches: [], newInput: 'ls d', newCursor: 4 });
    expect(completeCommandLine).not.toHaveBeenCalled();
  });
});

describe('terminalRunning', () => {
  // The labels the plugin's own tabs hold, which is what the answer is scoped to. A plugin tab of its
  // own is what `openPluginTab` would have minted, and what `PseudoterminalManager.adopt` re-points a
  // spawned terminal at.
  function withPluginTabs(pty: { isRunningFor: unknown }, tabs: { label: string; pluginId?: string }[]) {
    const { managers, ...rest } = makeManagers();
    (managers.tab as unknown as { tabs: unknown }).tabs = tabs.map((tab) => ({
      label: tab.label, ...(tab.pluginId && { plugin: { id: tab.pluginId, instanceKey: tab.label } }),
    }));
    Object.assign(managers, { pty });
    return { managers: managers as Managers, ...rest };
  }

  function ptyFor(running: Record<string, boolean>) {
    return {
      isRunningFor: vi.fn((ptyId: string, labels: readonly string[]) =>
        running[ptyId] === true && labels.length > 0),
    };
  }

  it('answers truthfully for a terminal one of the plugin\'s own tabs holds', () => {
    const { managers } = withPluginTabs(ptyFor({ pty7: true }), [{ label: 'shell1', pluginId: 'shell' }]);

    expect(contextFor(['terminalRunning'], managers).terminalRunning('pty7')).toBe(true);
  });

  // Pty ids come from a plain counter, so an unscoped answer lets a plugin enumerate them and learn
  // which other processes in the window are alive.
  it('refuses an id belonging to a tab of another plugin', () => {
    const { managers } = withPluginTabs(ptyFor({ pty7: true }), [{ label: 'image1', pluginId: 'image' }]);

    expect(contextFor(['terminalRunning'], managers).terminalRunning('pty7')).toBe(false);
  });

  it('answers for any of the plugin\'s own tabs, not only the most recent one', () => {
    const { managers } = withPluginTabs(ptyFor({ pty7: true }), [
      { label: 'image1', pluginId: 'image' }, { label: 'shell1', pluginId: 'shell' }, { label: 'shell2', pluginId: 'shell' },
    ]);

    expect(contextFor(['terminalRunning'], managers).terminalRunning('pty7')).toBe(true);
  });

  it('reports a terminal that has gone as not running', () => {
    const { managers } = withPluginTabs(ptyFor({}), [{ label: 'shell1', pluginId: 'shell' }]);

    expect(contextFor(['terminalRunning'], managers).terminalRunning('pty7')).toBe(false);
  });

  it('answers nothing at all once the plugin has been disabled', () => {
    const { managers } = makeManagers({ pty: { isRunningFor: vi.fn(() => true) } as never });
    const capabilities = createPluginContext(
      managers, declaration(['terminalRunning']), activationFor(), { label: 'janus', command: 'shell' },
      () => false,
    );

    expect(capabilities.terminalRunning('pty7')).toBe(false);
  });
});

// `shell1` is one of the shell plugin's own tabs, `image1` belongs to another plugin, and `janus` is
// a shell tab. The queue and directory capabilities may change only the first.
function withOwnedTabs(byLabel: ReturnType<typeof makeManagers>['byLabel']) {
  const tabs = [
    { label: 'shell1', plugin: { id: 'shell', instanceKey: 'shell1' } },
    { label: 'image1', plugin: { id: 'image', instanceKey: 'image1' } },
    { label: 'janus' },
  ];
  byLabel.mockImplementation((label) => tabs.find((tab) => tab.label === label) as never);
}

describe('queueLine and nextQueuedLine', () => {
  function withQueue() {
    const enqueue = vi.fn();
    const dequeue = vi.fn((): string | undefined => 'ls');
    const { byLabel, managers } = makeManagers();
    withOwnedTabs(byLabel);
    Object.assign(managers.tab, { enqueue, dequeue });
    return { managers, enqueue, dequeue };
  }

  function answeringContext(managers: Managers, isEnabled = () => true, answeringLabel: string | null = 'shell1') {
    return createPluginContext(
      managers, declaration(['queueLine', 'nextQueuedLine']), activationFor(), { label: 'janus', command: 'shell' },
      isEnabled, { answeringLabel: answeringLabel ?? undefined },
    );
  }

  it('queues a line on the answering tab and takes the front of that same queue', () => {
    const { managers, enqueue, dequeue } = withQueue();
    const capabilities = answeringContext(managers);

    capabilities.queueLine('ls -la');

    expect(enqueue).toHaveBeenCalledWith('shell1', 'ls -la');
    expect(capabilities.nextQueuedLine()).toBe('ls');
    expect(dequeue).toHaveBeenCalledWith('shell1');
  });

  it('answers null once the queue is empty', () => {
    const { managers, dequeue } = withQueue();
    dequeue.mockReturnValue(undefined);

    expect(answeringContext(managers).nextQueuedLine()).toBeNull();
  });

  it('touches no queue after the plugin has been disabled', () => {
    const { managers, enqueue, dequeue } = withQueue();
    const capabilities = answeringContext(managers, () => false);

    capabilities.queueLine('ls');

    expect(capabilities.nextQueuedLine()).toBeNull();
    expect(enqueue).not.toHaveBeenCalled();
    expect(dequeue).not.toHaveBeenCalled();
  });

  // A command invoked from a shell tab has no answering tab, so the label falls back to the shell
  // tab; its queue holds lines the user meant to run there, and is not this plugin's to change.
  // The call is answered with a rejection naming the capability rather than dropped, so the
  // transcript says which call was turned away.
  it('refuses rather than touching the queue of the tab a command was invoked from', () => {
    const { managers, enqueue, dequeue } = withQueue();
    const capabilities = answeringContext(managers, () => true, null);

    expect(() => capabilities.queueLine('rm -rf .')).toThrow('This plugin has no open tab to queue a line in.');
    expect(() => capabilities.nextQueuedLine()).toThrow('This plugin has no open tab to take a queued line from.');
    expect(enqueue).not.toHaveBeenCalled();
    expect(dequeue).not.toHaveBeenCalled();
  });

  it('refuses rather than touching the queue of a tab another plugin owns', () => {
    const { managers, enqueue, dequeue } = withQueue();
    const capabilities = answeringContext(managers, () => true, 'image1');

    expect(() => capabilities.queueLine('ls')).toThrow('This plugin has no open tab to queue a line in.');
    expect(() => capabilities.nextQueuedLine()).toThrow('This plugin has no open tab to take a queued line from.');
    expect(enqueue).not.toHaveBeenCalled();
    expect(dequeue).not.toHaveBeenCalled();
  });
});

describe('recordCwd', () => {
  function contextWith(isEnabled: () => boolean, answeringLabel: string | null = 'shell1') {
    const setCwd = vi.fn();
    const { byLabel, managers } = makeManagers();
    withOwnedTabs(byLabel);
    Object.assign(managers.tab, { setCwd });
    const capabilities = createPluginContext(
      managers, declaration(['recordCwd']), activationFor(), { label: 'janus', command: 'shell' },
      isEnabled, { answeringLabel: answeringLabel ?? undefined },
    );
    return { capabilities, setCwd };
  }

  it('records the directory on the answering tab', () => {
    const { capabilities, setCwd } = contextWith(() => true);

    capabilities.recordCwd('/repo/src');

    expect(setCwd).toHaveBeenCalledWith('shell1', '/repo/src');
  });

  it('records nothing after the plugin has been disabled', () => {
    const { capabilities, setCwd } = contextWith(() => false);

    capabilities.recordCwd('/repo/src');

    expect(setCwd).not.toHaveBeenCalled();
  });

  // The tab's directory decides where its completion, file navigator and new shells start, so
  // a plugin command invoked from it must not move that — and the attempt is answered with a
  // rejection naming the capability rather than dropped.
  it('refuses rather than recording on the tab a command was invoked from', () => {
    const { capabilities, setCwd } = contextWith(() => true, null);

    expect(() => capabilities.recordCwd('/tmp')).toThrow('This plugin has no open tab to record a directory in.');
    expect(setCwd).not.toHaveBeenCalled();
  });

  it('refuses rather than recording on a tab another plugin owns', () => {
    const { capabilities, setCwd } = contextWith(() => true, 'image1');

    expect(() => capabilities.recordCwd('/tmp')).toThrow('This plugin has no open tab to record a directory in.');
    expect(setCwd).not.toHaveBeenCalled();
  });
});

describe('each of them is declaration-gated', () => {
  it('refuses every one the declaration did not name', () => {
    const { managers } = makeManagers();
    const capabilities: TabPluginServerCapabilities = contextFor(['note'], managers);

    expect(() => capabilities.originTab()).toThrow('used capability "originTab" without declaring it');
    expect(() => capabilities.dispatchLineWithOutput('help')).toThrow('used capability "dispatchLineWithOutput" without declaring it');
    expect(() => capabilities.completeLine('l', 1)).toThrow('used capability "completeLine" without declaring it');
    expect(() => capabilities.completeLineAsync('l', 1)).toThrow('used capability "completeLineAsync" without declaring it');
    expect(() => capabilities.terminalRunning('pty1')).toThrow('used capability "terminalRunning" without declaring it');
    expect(() => { capabilities.queueLine('ls'); }).toThrow('used capability "queueLine" without declaring it');
    expect(() => capabilities.nextQueuedLine()).toThrow('used capability "nextQueuedLine" without declaring it');
    expect(() => { capabilities.recordCwd('/repo'); }).toThrow('used capability "recordCwd" without declaring it');
  });
});
