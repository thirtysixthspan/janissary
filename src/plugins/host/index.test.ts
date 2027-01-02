import { describe, expect, it, vi } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { messageBus } from '../../bus.js';
import { commands } from '../../commands/index.js';
import type { Managers } from '../../managers.js';
import { fakeNotificationsHost } from '../../notifications/tab-test-fixture.js';
import { NotificationQueue } from '../../notifications/queue.js';
import type { Tab } from '../../tab/types.js';
import type {
  TabPluginActivation,
  TabPluginDeclaration,
  TabPluginLoader,
  TabPluginLoaders,
  TabPluginServerCapabilities,
} from '../api/index.js';
import { TAB_PLUGIN_API_VERSION, TAB_PLUGIN_CAPABILITY_NAMES } from '../api/index.js';
import { tabPluginCatalog } from '../catalog.js';
import { TabPluginHost } from './index.js';
import { tabPluginLoaders } from '../loaders.js';
import { clearContributionRejections, rejectContribution } from '../rejections.js';

const origin = { label: 'janus', command: 'open fixture.test' };

function declaration(overrides: Partial<TabPluginDeclaration> = {}): TabPluginDeclaration {
  return {
    id: 'fixture', version: '1.0.0', apiVersion: TAB_PLUGIN_API_VERSION,
    payloadSchemaVersion: 1, tabLabelPrefix: 'fixture', fileExtensions: { '.fixture': 'text/plain' },
    // These cases exercise the host, not capability narrowing, so the default declaration grants
    // everything. `context.test.ts` owns the enforcement of a narrower one.
    capabilities: TAB_PLUGIN_CAPABILITY_NAMES, ...overrides,
  };
}

function activation(overrides: Partial<TabPluginActivation> = {}): TabPluginActivation {
  return {
    isPayload: () => true,
    opener: { inline: () => {}, external: () => {} },
    intent: () => null,
    ...overrides,
  };
}

function loader(value: TabPluginActivation): TabPluginLoader {
  return async () => ({ activate: () => value });
}

function makeManagers() {
  const append = vi.fn();
  const closeTab = vi.fn();
  const openPluginTab = vi.fn();
  const trackCreatedTab = vi.fn();
  const runAs = vi.fn(async () => {});
  const tabs = [{ label: 'janus', dotColor: '#fff', log: [] }];
  const managers = {
    tab: { tabs, append, closeTab, openPluginTab, cur: () => tabs[0], ...fakeNotificationsHost(tabs) },
    openFile: { runAs },
    agent: {
      trackCreatedTab,
      isAgentRun: () => true,
      beginAllocation: () => () => {},
    },
    notifications: new NotificationQueue(),
  } as unknown as Managers;
  return { append, closeTab, managers, openPluginTab, runAs, trackCreatedTab };
}

describe('tab plugin discovery', () => {
  it('keeps the catalog manifest-only and pins server loader parity', () => {
    const source = readFileSync(new URL('../catalog.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/activate\.js/u);
    expect(Object.keys(tabPluginLoaders).toSorted((a, b) => a.localeCompare(b))).toEqual(
      tabPluginCatalog.map((item) => item.id).toSorted((a, b) => a.localeCompare(b)),
    );
    expect(tabPluginCatalog.map((item) => item.id)).not.toContain('fixture-v1');
    expect(tabPluginCatalog.map((item) => item.id)).not.toContain('fixture-v2');
    expect(TAB_PLUGIN_API_VERSION).toBe(3);
    expect(tabPluginCatalog.every((item) => item.apiVersion === TAB_PLUGIN_API_VERSION)).toBe(true);
    expect(tabPluginCatalog.find((item) => item.id === 'connections')).toMatchObject({
      command: 'connections', commandAliases: ['connection'], notifications: ['connections'],
      capabilities: expect.arrayContaining(['closeOwnTab', 'originTab', 'topicAction']),
    });
    expect(tabPluginCatalog.find((item) => item.id === 'connections')?.capabilities).not.toContain('dispatchLineWithOutput');
    expect(commands.find((command) => command.name === 'tasks')?.match('tasks')).toBe(true);
    expect(tabPluginCatalog.flatMap((item) => [item.command, ...(item.commandAliases ?? [])])).not.toContain('tasks');
  });

  it('rejects duplicate plugin ids at host construction', () => {
    const { managers } = makeManagers();
    expect(() => new TabPluginHost(managers, [declaration(), declaration()], {}))
      .toThrow('Duplicate tab plugin id "fixture"');
  });

  it('starts a plugin disabled when the registries refused its claims', async () => {
    const { managers } = makeManagers();
    clearContributionRejections();
    rejectContribution('fixture', 'reserved tab plugin command claim "open"');
    const load = vi.fn(loader(activation()));
    const host = new TabPluginHost(managers, [declaration()], { fixture: load });

    expect(host.statusFor('fixture')).toEqual({
      state: 'disabled', reason: 'reserved tab plugin command claim "open"',
    });
    await host.runOpener('fixture', 'inline', '/tmp/a.fixture', origin);
    expect(load).not.toHaveBeenCalled();
    clearContributionRejections();
  });
});

describe('TabPluginHost commands', () => {
  it('returns a completed command outcome', async () => {
    const command = vi.fn();
    const { managers } = makeManagers();
    const host = new TabPluginHost(
      managers, [declaration({ command: 'fixture' })], { fixture: loader(activation({ command })) },
    );

    await expect(host.runCommandResult('fixture', 'fixture value', origin))
      .resolves.toEqual({ status: 'ok', value: undefined });
    expect(command).toHaveBeenCalledOnce();
  });

  it('returns the command rejection reason while preserving the ordinary transcript effect', async () => {
    const { append, managers } = makeManagers();
    const host = new TabPluginHost(managers, [declaration({ command: 'fixture' })], {
      fixture: loader(activation({ command: (_argument, capabilities) => capabilities.rejectRequest('zsh refused') })),
    });

    await expect(host.runCommandResult('fixture', 'fixture value', origin))
      .resolves.toEqual({ status: 'rejected', reason: 'zsh refused' });
    expect(append).toHaveBeenCalledWith('janus', { input: origin.command, output: 'zsh refused' });
    expect(host.statusFor('fixture')?.state).toBe('active');
  });

  it('returns the original handler failure and disables the plugin', async () => {
    const error = new Error('command exploded');
    const { managers } = makeManagers();
    const host = new TabPluginHost(managers, [declaration({ command: 'fixture' })], {
      fixture: loader(activation({ command: () => { throw error; } })),
    });

    const outcome = await host.runCommandResult('fixture', 'fixture value', origin);

    expect(outcome).toEqual({ status: 'failed', error });
    expect(host.statusFor('fixture')).toMatchObject({ state: 'disabled', reason: 'command exploded' });
  });

  it('returns the activation failure reason', async () => {
    const error = new Error('activation exploded');
    const { managers } = makeManagers();
    const host = new TabPluginHost(managers, [declaration({ command: 'fixture' })], {
      fixture: async () => ({ activate: () => { throw error; } }),
    });

    const outcome = await host.runCommandResult('fixture', 'fixture value', origin);

    expect(outcome).toEqual({ status: 'failed', error: 'activation exploded' });
    expect(host.statusFor('fixture')).toMatchObject({ state: 'disabled', reason: 'activation exploded' });
  });

  it('returns an explicit failure for an already-disabled plugin', async () => {
    const load = vi.fn(loader(activation()));
    const { managers } = makeManagers();
    const host = new TabPluginHost(
      managers, [declaration({ command: 'fixture', apiVersion: TAB_PLUGIN_API_VERSION + 1 })],
      { fixture: load },
    );

    const outcome = await host.runCommandResult('fixture', 'fixture value', origin);

    expect(outcome).toEqual({ status: 'failed', error: `requires tab plugin API ${TAB_PLUGIN_API_VERSION + 1}; host provides ${TAB_PLUGIN_API_VERSION}` });
    expect(load).not.toHaveBeenCalled();
    expect(host.statusFor('fixture')?.state).toBe('disabled');
  });

  it('runs the declared command and queues its claimed opens against its own opener', async () => {
    const { managers, runAs } = makeManagers();
    const command = vi.fn((argument: string, capabilities: TabPluginServerCapabilities) => {
      capabilities.openClaimedFiles(argument);
    });
    const host = new TabPluginHost(
      managers, [declaration({ command: 'fixture' })], { fixture: loader(activation({ command })) },
    );

    await host.runCommand('fixture', 'fixture  ~/clips/*.fixture', {
      label: 'janus', command: 'fixture  ~/clips/*.fixture', invocationId: 'private-invocation', runId: 'run-1',
    });

    expect(command).toHaveBeenCalledWith('~/clips/*.fixture', expect.any(Object), 'fixture');
    const capabilities = command.mock.calls[0]?.[1];
    expect(Object.keys(capabilities ?? {})).not.toContain('invocationId');
    expect(Object.keys(capabilities ?? {})).not.toContain('runId');
    expect(runAs).toHaveBeenCalledWith(
      'open ~/clips/*.fixture', 'fixture  ~/clips/*.fixture', 'janus', 'fixture', 'run-1', expect.any(Function),
      { invocationId: 'private-invocation' },
    );
    expect(host.statusFor('fixture')?.state).toBe('active');
  });

  it('tracks only plugin tabs newly allocated by a run-owned opener', async () => {
    const { managers, openPluginTab, trackCreatedTab } = makeManagers();
    openPluginTab.mockImplementation(() => {
      managers.tab.tabs.push({ label: 'fixture-1', plugin: { id: 'fixture', instanceKey: 'one' } } as Tab);
    });
    const opener = vi.fn((_file: string, capabilities: TabPluginServerCapabilities) => {
      capabilities.openOrFocusTab('one', () => ({ title: 'Fixture', payload: {} }));
    });
    const host = new TabPluginHost(
      managers, [declaration()], { fixture: loader(activation({ opener: { inline: opener, external: () => {} } })) },
    );

    await host.runOpener('fixture', 'inline', '/tmp/item.fixture', { ...origin, runId: 'run-1' });

    expect(trackCreatedTab).toHaveBeenCalledWith('run-1', 'fixture-1');
  });

  it('tracks a new plugin tab even when its run-owned handler fails', async () => {
    const { managers, openPluginTab, trackCreatedTab } = makeManagers();
    openPluginTab.mockImplementation(() => { managers.tab.tabs.push({ label: 'fixture-1', plugin: { id: 'fixture', instanceKey: 'one' } } as Tab); });
    const inline = vi.fn((_file: string, capabilities: TabPluginServerCapabilities) => {
      capabilities.openOrFocusTab('one', () => ({ title: 'Fixture', payload: {} }));
      capabilities.reportFailure('handler failed');
    });
    const host = new TabPluginHost(
      managers, [declaration()], { fixture: loader(activation({ opener: { inline, external: () => {} } })) },
    );

    await host.runOpener('fixture', 'inline', '/tmp/item.fixture', { ...origin, runId: 'run-1' });

    expect(trackCreatedTab).toHaveBeenCalledWith('run-1', 'fixture-1');
  });

  it('reports a rejection to the transcript and leaves the plugin enabled', async () => {
    const { append, managers, runAs } = makeManagers();
    const command = (_argument: string, capabilities: TabPluginServerCapabilities) =>
      capabilities.rejectRequest('Usage: fixture <path>');
    const host = new TabPluginHost(
      managers, [declaration({ command: 'fixture' })], { fixture: loader(activation({ command })) },
    );

    await host.runCommand('fixture', 'fixture', { label: 'janus', command: 'fixture' });

    expect(append).toHaveBeenCalledWith('janus', {
      input: 'fixture', output: 'Usage: fixture <path>',
    });
    expect(runAs).not.toHaveBeenCalled();
    expect(host.statusFor('fixture')?.state).toBe('active');
  });

  it('rejects rather than disabling when a claimed command has no handler', async () => {
    const { append, managers } = makeManagers();
    const host = new TabPluginHost(
      managers, [declaration({ command: 'fixture' })], { fixture: loader(activation()) },
    );

    await host.runCommand('fixture', 'fixture path', { label: 'janus', command: 'fixture path' });

    expect(append).toHaveBeenCalledWith('janus', expect.objectContaining({
      output: 'Tab plugin "fixture" claims a command but provides no handler',
    }));
    expect(host.statusFor('fixture')?.state).toBe('active');
  });

  it('does not run queued opens for a call that ended up failing', async () => {
    const { managers, runAs } = makeManagers();
    const command = (argument: string, capabilities: TabPluginServerCapabilities) => {
      capabilities.openClaimedFiles(argument);
      throw new Error('command exploded after queueing');
    };
    const host = new TabPluginHost(
      managers, [declaration({ command: 'fixture' })], { fixture: loader(activation({ command })) },
    );

    await host.runCommand('fixture', 'fixture clip', { label: 'janus', command: 'fixture clip' });

    expect(runAs).not.toHaveBeenCalled();
    expect(host.statusFor('fixture')).toMatchObject({
      state: 'disabled', reason: 'command exploded after queueing',
    });
  });
});

describe('TabPluginHost opener outcomes', () => {
  it('returns a completed opener outcome', async () => {
    const inline = vi.fn();
    const { managers } = makeManagers();
    const host = new TabPluginHost(
      managers, [declaration()], { fixture: loader(activation({ opener: { inline, external: () => {} } })) },
    );

    await expect(host.runOpenerResult('fixture', 'inline', '/tmp/a.fixture', origin))
      .resolves.toEqual({ status: 'ok', value: undefined });
    expect(inline).toHaveBeenCalledWith('/tmp/a.fixture', expect.any(Object));
    expect(host.statusFor('fixture')?.state).toBe('active');
  });

  it('does not invoke the opener when the call is cancelled while the plugin activates', async () => {
    const { append, managers, openPluginTab } = makeManagers();
    const deferred = Promise.withResolvers<{ activate(): TabPluginActivation }>();
    const inline = vi.fn((_file: string, capabilities: TabPluginServerCapabilities) => {
      capabilities.openOrFocusTab('one', () => ({ title: 'Fixture', payload: {} }));
    });
    const controller = new AbortController();
    const host = new TabPluginHost(managers, [declaration()], { fixture: async () => deferred.promise });

    const running = host.runOpenerResult('fixture', 'inline', '/tmp/a.fixture', origin, controller.signal);
    controller.abort();
    deferred.resolve({ activate: () => activation({ opener: { inline, external: () => {} } }) });

    await expect(running).resolves.toEqual({ status: 'rejected', reason: 'cancelled' });
    expect(inline).not.toHaveBeenCalled();
    expect(openPluginTab).not.toHaveBeenCalled();
    expect(append).not.toHaveBeenCalled();
    expect(host.statusFor('fixture')?.state).toBe('active');
  });

  it('does not invoke the opener for an already-cancelled call', async () => {
    const { managers, openPluginTab } = makeManagers();
    const inline = vi.fn();
    const controller = new AbortController();
    controller.abort();
    const host = new TabPluginHost(
      managers, [declaration()], { fixture: loader(activation({ opener: { inline, external: () => {} } })) },
    );

    await expect(host.runOpenerResult('fixture', 'inline', '/tmp/a.fixture', origin, controller.signal))
      .resolves.toEqual({ status: 'rejected', reason: 'cancelled' });
    expect(inline).not.toHaveBeenCalled();
    expect(openPluginTab).not.toHaveBeenCalled();
    expect(host.statusFor('fixture')?.state).toBe('active');
  });

  it('returns the opener rejection reason while leaving the plugin enabled and noting it in the originating tab', async () => {
    const { append, managers } = makeManagers();
    const host = new TabPluginHost(managers, [declaration()], {
      fixture: loader(activation({
        opener: {
          external: () => {},
          inline: (_file, capabilities) => capabilities.rejectRequest('not a fixture file'),
        },
      })),
    });

    await expect(host.runOpenerResult('fixture', 'inline', '/tmp/a.fixture', origin))
      .resolves.toEqual({ status: 'rejected', reason: 'not a fixture file' });
    expect(append).toHaveBeenCalledWith('janus', { input: origin.command, output: 'not a fixture file' });
    expect(host.statusFor('fixture')?.state).toBe('active');
  });

  it('returns the opener failure and disables the plugin', async () => {
    const error = new Error('opener exploded');
    const { managers } = makeManagers();
    const host = new TabPluginHost(managers, [declaration()], {
      fixture: loader(activation({
        opener: {
          external: () => {},
          inline: () => { throw error; },
        },
      })),
    });

    const outcome = await host.runOpenerResult('fixture', 'inline', '/tmp/a.fixture', origin);

    expect(outcome).toEqual({ status: 'failed', error });
    expect(host.statusFor('fixture')).toMatchObject({ state: 'disabled', reason: 'opener exploded' });
  });

  it('returns the activation failure reason', async () => {
    const error = new Error('activation exploded');
    const { managers } = makeManagers();
    const host = new TabPluginHost(managers, [declaration()], {
      fixture: async () => ({ activate: () => { throw error; } }),
    });

    const outcome = await host.runOpenerResult('fixture', 'inline', '/tmp/a.fixture', origin);

    expect(outcome).toEqual({ status: 'failed', error: 'activation exploded' });
    expect(host.statusFor('fixture')).toMatchObject({ state: 'disabled', reason: 'activation exploded' });
  });

  it('returns an explicit failure for an already-disabled plugin', async () => {
    const load = vi.fn(loader(activation()));
    const { managers } = makeManagers();
    const host = new TabPluginHost(
      managers, [declaration({ apiVersion: TAB_PLUGIN_API_VERSION + 1 })],
      { fixture: load },
    );

    const outcome = await host.runOpenerResult('fixture', 'inline', '/tmp/a.fixture', origin);

    expect(outcome).toEqual({ status: 'failed', error: `requires tab plugin API ${TAB_PLUGIN_API_VERSION + 1}; host provides ${TAB_PLUGIN_API_VERSION}` });
    expect(load).not.toHaveBeenCalled();
    expect(host.statusFor('fixture')?.state).toBe('disabled');
  });

  it('rejects its promise only for an undeclared plugin id', async () => {
    const { managers } = makeManagers();
    const host = new TabPluginHost(managers, [declaration()], { fixture: loader(activation()) });

    await expect(host.runOpenerResult('ghost', 'inline', '/tmp/a.fixture', origin))
      .rejects.toThrow('Unknown tab plugin "ghost"');
  });
});

describe('the runscripts change signal', () => {
  function projectWithScript(): string {
    const root = mkdtempSync(path.join(tmpdir(), 'host-runscripts-'));
    mkdirSync(path.join(root, '.janissary', 'scripts'), { recursive: true });
    writeFileSync(path.join(root, '.janissary', 'scripts', 'deploy.rs'), 'echo deploy\n');
    return root;
  }

  function hostFor(root: string, declared: TabPluginDeclaration): TabPluginHost {
    const { managers } = makeManagers();
    const scoped = {
      ...managers,
      tab: { ...managers.tab, launchDir: root },
      systemSchedule: { list: () => [] },
    } as unknown as Managers;
    scoped.tab.tabs.push({ label: 'fixture-1', plugin: { id: 'fixture', instanceKey: 'one' } } as Tab);
    return new TabPluginHost(scoped, [declared], { fixture: loader(activation()) });
  }

  it('publishes a change on a schedules tick while a tab of a plugin that asked for runscripts is open', () => {
    const root = projectWithScript();
    const host = hostFor(root, declaration({ notifications: ['runscripts'] }));
    const published = vi.fn();
    const listener = messageBus.on('runscripts', 'changed', published);
    try {
      messageBus.emit('schedules', { type: 'tick' });
      expect(published).toHaveBeenCalledOnce();
    } finally {
      listener.unsubscribe();
      host.dispose();
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('publishes nothing on a tick when no declared plugin asked for runscripts', () => {
    const root = projectWithScript();
    const host = hostFor(root, declaration());
    const published = vi.fn();
    const listener = messageBus.on('runscripts', 'changed', published);
    try {
      messageBus.emit('schedules', { type: 'tick' });
      expect(published).not.toHaveBeenCalled();
    } finally {
      listener.unsubscribe();
      host.dispose();
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('publishes nothing once the host has been disposed', () => {
    const root = projectWithScript();
    const host = hostFor(root, declaration({ notifications: ['runscripts'] }));
    const published = vi.fn();
    const listener = messageBus.on('runscripts', 'changed', published);
    try {
      messageBus.emit('schedules', { type: 'tick' });
      host.dispose();
      writeFileSync(path.join(root, '.janissary', 'scripts', 'second.rs'), 'echo second\n');
      messageBus.emit('schedules', { type: 'tick' });
      expect(published).toHaveBeenCalledOnce();
    } finally {
      listener.unsubscribe();
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('system-shell restart authorization', () => {
  it('refuses the restart intent for an ordinary shell tab', async () => {
    const { managers } = makeManagers();
    managers.tab.tabs.push({
      label: 'shell-tab', plugin: { id: 'shell', instanceKey: 'shell-1' },
    } as Tab);
    const host = new TabPluginHost(managers, [declaration()], { fixture: loader(activation()) });

    expect(() => host.intent('shell-tab', 'restart-terminal', { ptyId: 'pty1' }))
      .toThrow('Only a managed system shell can restart its terminal');
    expect(host.statusFor('fixture')?.state).toBe('declared');
  });

  it('authorizes the restart intent only for a managed shell-plugin tab', async () => {
    const { managers } = makeManagers();
    managers.tab.tabs.push({
      label: 'system', systemShell: true, plugin: { id: 'shell', instanceKey: 'shell-1' },
    } as Tab);
    const host = new TabPluginHost(managers, [declaration()], { fixture: loader(activation()) });

    await expect(host.intent('system', 'restart-terminal', { ptyId: 'pty1' }))
      .rejects.toThrow('Unknown tab plugin "shell"');
  });
});

describe('TabPluginHost activation', () => {
  it('refuses explicit API v2 before loading behavior under v3', async () => {
    const { managers } = makeManagers();
    const load = vi.fn(loader(activation()));
    const host = new TabPluginHost(managers, [declaration({ apiVersion: 2 })], { fixture: load });

    await host.runOpener('fixture', 'inline', '/tmp/a.fixture', origin);

    expect(load).not.toHaveBeenCalled();
    expect(host.statusFor('fixture')).toEqual({ state: 'disabled', reason: 'requires tab plugin API 2; host provides 3' });
  });

  it('refuses an incompatible API before importing behavior', async () => {
    const { append, managers } = makeManagers();
    const load = vi.fn(loader(activation()));
    const manifest = declaration({ apiVersion: TAB_PLUGIN_API_VERSION + 1 });
    const host = new TabPluginHost(managers, [manifest], { fixture: load });

    await host.runOpener('fixture', 'inline', '/tmp/a.fixture', origin);

    expect(load).not.toHaveBeenCalled();
    expect(host.statusFor('fixture')).toMatchObject({ state: 'disabled', reason: expect.stringContaining('host provides') });
    expect(append).toHaveBeenCalledWith('janus', expect.objectContaining({
      output: expect.stringContaining('requires tab plugin API'),
    }));
  });

  it('rejects unknown requested capabilities', async () => {
    const { managers } = makeManagers();
    const manifest = declaration({ capabilities: ['future-capability'] as never });
    const host = new TabPluginHost(managers, [manifest], { fixture: loader(activation()) });
    await host.runOpener('fixture', 'inline', '/tmp/a.fixture', origin);
    expect(host.statusFor('fixture')).toEqual({
      state: 'disabled', reason: 'requests unknown capability "future-capability"',
    });
  });

  it('shares one activation promise across concurrent first requests', async () => {
    const { managers } = makeManagers();
    const deferred = Promise.withResolvers<{ activate(): TabPluginActivation }>();
    const activate = vi.fn(() => activation());
    const load = vi.fn(async () => deferred.promise);
    const host = new TabPluginHost(managers, [declaration()], { fixture: load });

    const first = host.runOpener('fixture', 'inline', '/tmp/a.fixture', origin);
    const second = host.runOpener('fixture', 'inline', '/tmp/b.fixture', origin);
    expect(load).toHaveBeenCalledOnce();
    deferred.resolve({ activate });
    await Promise.all([first, second]);

    expect(activate).toHaveBeenCalledOnce();
    expect(host.statusFor('fixture')).toMatchObject({ state: 'active', activationMs: expect.any(Number) });
  });

  it('records activation throws and never imports the disabled plugin again', async () => {
    const { managers } = makeManagers();
    const load = vi.fn(async () => ({ activate: () => { throw new Error('activation exploded'); } }));
    const host = new TabPluginHost(managers, [declaration()], { fixture: load });
    await host.runOpener('fixture', 'inline', '/tmp/a.fixture', origin);
    await host.runOpener('fixture', 'inline', '/tmp/a.fixture', origin);
    expect(load).toHaveBeenCalledOnce();
    expect(host.statusFor('fixture')).toEqual({ state: 'disabled', reason: 'activation exploded' });
  });

  it('times out activation and disposes a late result', async () => {
    const { managers } = makeManagers();
    const deferred = Promise.withResolvers<{ activate(): TabPluginActivation }>();
    const dispose = vi.fn(async () => { throw new Error('late disposal rejected'); });
    const host = new TabPluginHost(
      managers, [declaration()], { fixture: async () => deferred.promise }, { activationTimeoutMs: 5 },
    );

    await host.runOpener('fixture', 'inline', '/tmp/a.fixture', origin);
    expect(host.statusFor('fixture')).toEqual({
      state: 'disabled', reason: 'activation timed out after 5 ms',
    });
    deferred.resolve({ activate: () => activation({ dispose }) });
    await vi.waitFor(() => { expect(dispose).toHaveBeenCalledOnce(); });
    expect(host.statusFor('fixture')?.state).toBe('disabled');
  });

  it('disables on guarded handler failure for the rest of the process', async () => {
    const { managers } = makeManagers();
    const inline = vi.fn(() => { throw new Error('handler exploded'); });
    const load = vi.fn(loader(activation({ opener: { inline, external: () => {} } })));
    const host = new TabPluginHost(managers, [declaration()], { fixture: load });
    await host.runOpener('fixture', 'inline', '/tmp/a.fixture', origin);
    await host.runOpener('fixture', 'inline', '/tmp/b.fixture', origin);
    expect(inline).toHaveBeenCalledOnce();
    expect(load).toHaveBeenCalledOnce();
    expect(host.statusFor('fixture')).toEqual({ state: 'disabled', activationMs: expect.any(Number), reason: 'handler exploded' });
  });

  it('revokes capabilities from a handler that continues after timing out', async () => {
    const { managers, openPluginTab } = makeManagers();
    const release = Promise.withResolvers<void>();
    const continued = Promise.withResolvers<void>();
    const inline = vi.fn(async (_file, capabilities) => {
      await release.promise;
      capabilities.openOrFocusTab('late', () => ({ title: 'late', payload: {} }));
      continued.resolve();
    });
    const host = new TabPluginHost(
      managers,
      [declaration()],
      { fixture: loader(activation({ opener: { inline, external: () => {} } })) },
      { handlerTimeoutMs: 5 },
    );

    await host.runOpener('fixture', 'inline', '/tmp/a.fixture', origin);
    expect(host.statusFor('fixture')).toMatchObject({
      state: 'disabled', reason: 'handler timed out after 5 ms',
    });
    release.resolve();
    await continued.promise;
    expect(openPluginTab).not.toHaveBeenCalled();
  });

  it('disposes an active plugin exactly once on shutdown', async () => {
    const { managers } = makeManagers();
    const dispose = vi.fn();
    const host = new TabPluginHost(
      managers, [declaration()], { fixture: loader(activation({ dispose })) } as TabPluginLoaders,
    );
    await host.runOpener('fixture', 'inline', '/tmp/a.fixture', origin);
    host.dispose();
    host.dispose();
    expect(dispose).toHaveBeenCalledOnce();
  });

  it('refuses a payload schema version that is not a positive integer', async () => {
    const { append, managers } = makeManagers();
    const host = new TabPluginHost(
      managers, [declaration({ payloadSchemaVersion: 0 })],
      { fixture: loader(activation()) } as TabPluginLoaders,
    );
    await host.runOpener('fixture', 'inline', '/tmp/a.fixture', origin);
    expect(host.statusFor('fixture')).toMatchObject({
      state: 'disabled', reason: 'payload schema version must be a positive integer',
    });
    expect(append).toHaveBeenCalledWith('janus', expect.objectContaining({
      output: 'Tab plugin "fixture" disabled: payload schema version must be a positive integer.',
    }));
  });

  // A declared plugin with no loader entry cannot happen in production — `loaders.ts` is checked
  // against the catalog at compile time and again by the parity test above. It disables the plugin
  // through the ordinary failure path anyway, so the compile-time check is not the only thing
  // standing between a mistake here and an unexplained crash.
  it('disables a declared plugin that has no loader rather than throwing', async () => {
    const { managers } = makeManagers();
    const host = new TabPluginHost(managers, [declaration()], {});
    await host.runOpener('fixture', 'inline', '/tmp/a.fixture', origin);
    expect(host.statusFor('fixture')).toMatchObject({
      state: 'disabled', reason: 'has no server loader',
    });
  });

  it('discards an activation that finishes after shutdown instead of enabling it', async () => {
    const { managers } = makeManagers();
    const dispose = vi.fn();
    const release = Promise.withResolvers<void>();
    const host = new TabPluginHost(managers, [declaration()], {
      fixture: async () => {
        await release.promise;
        return { activate: () => activation({ dispose }) };
      },
    });

    const running = host.runOpener('fixture', 'inline', '/tmp/a.fixture', origin);
    host.dispose();
    release.resolve();
    await running;

    expect(host.statusFor('fixture')).toMatchObject({ state: 'declared' });
    expect(dispose).toHaveBeenCalledOnce();
  });

  it('reports the first reason when a second failure follows a disablement', async () => {
    const { append, managers } = makeManagers();
    const host = new TabPluginHost(managers, [declaration()], {
      fixture: loader(activation({
        opener: {
          external: () => {},
          inline: () => { throw new Error('first failure'); },
        },
      })),
    });

    await host.runOpener('fixture', 'inline', '/tmp/a.fixture', origin);
    append.mockClear();
    await host.runOpener('fixture', 'inline', '/tmp/b.fixture', origin);

    expect(host.statusFor('fixture')).toMatchObject({ state: 'disabled', reason: 'first failure' });
    expect(append).toHaveBeenCalledWith('janus', expect.objectContaining({
      output: 'Tab plugin "fixture" disabled: first failure.',
    }));
  });

  it('rejects a request naming a plugin the catalog never declared', async () => {
    const { managers } = makeManagers();
    const host = new TabPluginHost(managers, [declaration()], { fixture: loader(activation()) });
    await expect(host.runOpener('ghost', 'inline', '/tmp/a.fixture', origin))
      .rejects.toThrow('Unknown tab plugin "ghost"');
    await expect(host.runCommand('ghost', 'ghost arg', origin))
      .rejects.toThrow('Unknown tab plugin "ghost"');
  });

  it('answers a client failure report for a tab no plugin owns', () => {
    const { managers } = makeManagers();
    const host = new TabPluginHost(managers, [declaration()], { fixture: loader(activation()) });
    expect(() => { host.clientFailed('janus', 'render exploded'); })
      .toThrow('Plugin tab "janus" not found');
    expect(() => { host.clientFailed('nowhere', 'render exploded'); })
      .toThrow('Plugin tab "nowhere" not found');
  });

  it('answers a client failure report naming a plugin the catalog never declared', () => {
    const { managers } = makeManagers();
    managers.tab.tabs.push({
      label: 'ghost-1', plugin: { id: 'ghost', sourceLabel: 'janus' },
    } as unknown as Tab);
    const host = new TabPluginHost(managers, [declaration()], { fixture: loader(activation()) });
    expect(() => { host.clientFailed('ghost-1', 'render exploded'); })
      .toThrow('Unknown tab plugin "ghost"');
  });

  // The queued open runs after the guarded call returns, which leaves a window: a shutdown in
  // between must cancel it rather than start opening files for a host that is going away.
  it('drops queued claimed opens when the host shuts down mid-call', async () => {
    const { managers, runAs } = makeManagers();
    const release = Promise.withResolvers<void>();
    const host = new TabPluginHost(managers, [declaration({ command: 'fixture' })], {
      fixture: loader(activation({
        command: async (argument, capabilities) => {
          capabilities.openClaimedFiles(argument);
          if (argument === 'held.fixture') await release.promise;
        },
      })),
    });

    // Activate first, so the shutdown below lands after the guarded call rather than during
    // activation — otherwise this would pass for the wrong reason.
    await host.runCommand('fixture', 'fixture first.fixture', origin);
    expect(runAs).toHaveBeenCalledOnce();

    const running = host.runCommand('fixture', 'fixture held.fixture', origin);
    host.dispose();
    release.resolve();
    await running;

    expect(runAs).toHaveBeenCalledOnce();
  });

  it('drops a rejection whose originating transcript has already closed', async () => {
    const { append, managers } = makeManagers();
    const host = new TabPluginHost(managers, [declaration()], {
      fixture: loader(activation({
        opener: {
          external: () => {},
          inline: (_file, capabilities) => capabilities.rejectRequest('not a fixture file'),
        },
      })),
    });

    await host.runOpener('fixture', 'inline', '/tmp/a.fixture', { label: 'gone', command: 'open' });

    expect(append).not.toHaveBeenCalled();
    expect(host.statusFor('fixture')).toMatchObject({ state: 'active' });
  });

  // Two calls can be in flight against one plugin, so both can fail. The second must not overwrite
  // the recorded reason, re-close tabs, or dispose an activation the first already released.
  it('keeps the first reason when two in-flight calls fail together', async () => {
    const { managers } = makeManagers();
    const dispose = vi.fn();
    let attempt = 0;
    const host = new TabPluginHost(managers, [declaration()], {
      fixture: loader(activation({
        dispose,
        opener: {
          external: () => {},
          inline: () => { throw new Error(`failure ${++attempt}`); },
        },
      })),
    });

    await Promise.all([
      host.runOpener('fixture', 'inline', '/tmp/a.fixture', origin),
      host.runOpener('fixture', 'inline', '/tmp/b.fixture', origin),
    ]);

    expect(attempt).toBe(2);
    expect(host.statusFor('fixture')).toMatchObject({ state: 'disabled', reason: 'failure 1' });
    expect(dispose).toHaveBeenCalledOnce();
  });
});

describe('TabPluginHost tab-closed delivery', () => {
  it('tells an active plugin its tab closed, by instance key', async () => {
    const { managers } = makeManagers();
    const tabClosed = vi.fn(async () => {});
    const host = new TabPluginHost(managers, [declaration()], {
      fixture: loader(activation({ tabClosed })),
    });
    await host.runOpener('fixture', 'inline', '/tmp/a.fixture', origin);
    managers.tab.tabs.push({ label: 'fixture-1', plugin: { id: 'fixture', instanceKey: 'one' } } as Tab);

    host.closeTab('fixture-1');

    await vi.waitFor(() => { expect(tabClosed).toHaveBeenCalledWith('one'); });
    expect(tabClosed).toHaveBeenCalledOnce();
    expect(host.statusFor('fixture')).toMatchObject({ state: 'active' });
  });

  it('disables only the plugin whose tabClosed throws, without throwing out of closeTab', async () => {
    const { managers } = makeManagers();
    const tabClosed = vi.fn(() => { throw new Error('cleanup broke'); });
    const host = new TabPluginHost(managers, [declaration()], {
      fixture: loader(activation({ tabClosed })),
    });
    await host.runOpener('fixture', 'inline', '/tmp/a.fixture', origin);
    managers.tab.tabs.push({ label: 'fixture-1', plugin: { id: 'fixture', instanceKey: 'one' } } as Tab);

    expect(() => host.closeTab('fixture-1')).not.toThrow();

    await vi.waitFor(() => {
      expect(host.statusFor('fixture')).toMatchObject({ state: 'disabled', reason: 'cleanup broke' });
    });
  });

  it('disables only the plugin whose tabClosed rejects', async () => {
    const { managers } = makeManagers();
    const tabClosed = vi.fn(async () => { throw new Error('async cleanup broke'); });
    const host = new TabPluginHost(managers, [declaration()], {
      fixture: loader(activation({ tabClosed })),
    });
    await host.runOpener('fixture', 'inline', '/tmp/a.fixture', origin);
    managers.tab.tabs.push({ label: 'fixture-1', plugin: { id: 'fixture', instanceKey: 'one' } } as Tab);

    host.closeTab('fixture-1');

    await vi.waitFor(() => {
      expect(host.statusFor('fixture')).toMatchObject({ state: 'disabled', reason: 'async cleanup broke' });
    });
  });

  it('does nothing for an unknown label or a tab no plugin owns', async () => {
    const { managers } = makeManagers();
    const tabClosed = vi.fn();
    const host = new TabPluginHost(managers, [declaration()], {
      fixture: loader(activation({ tabClosed })),
    });
    await host.runOpener('fixture', 'inline', '/tmp/a.fixture', origin);
    managers.tab.tabs.push(
      { label: 'fixture-1', plugin: { id: 'fixture', instanceKey: 'one' } } as Tab,
      { label: 'plain' } as Tab,
    );

    expect(() => host.closeTab('missing')).not.toThrow();
    expect(() => host.closeTab('plain')).not.toThrow();
    expect(tabClosed).not.toHaveBeenCalled();
    expect(host.statusFor('fixture')).toMatchObject({ state: 'active' });
  });

  it('never activates a plugin to tell it a tab closed', () => {
    const { managers } = makeManagers();
    const load = vi.fn(loader(activation({ tabClosed: vi.fn() })));
    const host = new TabPluginHost(managers, [declaration()], { fixture: load });
    managers.tab.tabs.push({ label: 'fixture-1', plugin: { id: 'fixture', instanceKey: 'one' } } as Tab);

    host.closeTab('fixture-1');

    expect(load).not.toHaveBeenCalled();
    expect(host.statusFor('fixture')).toMatchObject({ state: 'declared' });
  });

  it('closes without error when the plugin supplies no tabClosed', async () => {
    const { managers } = makeManagers();
    const host = new TabPluginHost(managers, [declaration()], {
      fixture: loader(activation()),
    });
    await host.runOpener('fixture', 'inline', '/tmp/a.fixture', origin);
    managers.tab.tabs.push({ label: 'fixture-1', plugin: { id: 'fixture', instanceKey: 'one' } } as Tab);

    expect(() => host.closeTab('fixture-1')).not.toThrow();
    expect(host.statusFor('fixture')).toMatchObject({ state: 'active' });
  });
});
