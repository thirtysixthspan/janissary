import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Managers } from '../../../managers.js';
import { AgentRunManager } from '../../../agent/manager.js';
import { PROVISION_FAILURE_CLOSE_DELAY_MS } from '../../../workspace/provision-wire.js';
import type { RemoteLaunchHandlers } from '../../../remote/manager.js';
import type { TabPluginDeclaration, TabPluginLaunchRequest, TabPluginLaunchStart } from '../../api/index.js';
import { TAB_PLUGIN_API_VERSION, TabPluginRejection } from '../../api/capabilities.js';
import { launchRemotePluginTab } from './remote.js';
import { launchCapabilities, type LaunchInput } from './index.js';
import { notify } from '../../../notifications/index.js';
import { readHostsFile } from '../../hosts/hosts-file.js';

vi.mock('../../../notifications/index.js', () => ({ notify: vi.fn() }));
vi.mock('../../hosts/hosts-file.js', () => ({
  readHostsFile: vi.fn(() => ({ hosts: [], path: '', usable: true, problems: [] })),
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(readHostsFile).mockReturnValue({ hosts: [], path: '', usable: true, problems: [] });
});
afterEach(() => { vi.useRealTimers(); });

const declaration: TabPluginDeclaration = {
  id: 'shell', version: '1', apiVersion: TAB_PLUGIN_API_VERSION, payloadSchemaVersion: 5, tabLabelPrefix: 'shell', fileExtensions: {},
};

function harness(options: {
  workspaceDir?: string;
  reconnecting?: boolean;
  attach?: boolean;
  cwd?: string;
  childDirectory?: string;
  sourceRemote?: { address: string; host: string };
} = {}) {
  const channels: { label: string; handlers: RemoteLaunchHandlers }[] = [];
  const opened: { label: string; start: unknown; payload: unknown; remote: unknown }[] = [];
  const tabs: { label: string; plugin?: { id: string; instanceKey: string; payload: unknown; busy?: boolean } }[] = [
    { label: 'janus', ...(options.sourceRemote && { remote: options.sourceRemote }) },
  ];
  const closeRemote = vi.fn((label: string) => {
    const index = tabs.findIndex((tab) => tab.label === label);
    if (index !== -1) tabs.splice(index, 1);
  });
  const managers = {
    models: { modelsFor: (name: string) => name === 'opencode' ? ['google/gemini-3.1-flash-lite'] : [] },
    acpRecords: { begin: vi.fn(() => 'record-id'), prompt: vi.fn(), activity: vi.fn(), answer: vi.fn(), close: vi.fn() },
    tab: {
      launchDir: '/repo', tabs, allLabels: () => tabs.map((tab) => tab.label),
      cwdOf: () => options.cwd ?? '/repo/src', workingDirOf: () => options.cwd ?? '/repo/src', byLabel: (label: string) => tabs.find((tab) => tab.label === label),
      pluginTabByInstanceKey: (id: string, key: string) => tabs.find((tab) => tab.plugin?.id === id && tab.plugin.instanceKey === key),
      openPluginTab: (request: {
        pluginId: string; instanceKey: string;
        factory: (resources: object) => unknown;
        preset: { label: string; cwd: string; remote: unknown };
      }) => {
        const naming = request.preset;
        const start = { label: naming.label, cwd: naming.cwd, connectPtyId: `connect-${channels.length - 1}`, host: 'devbox' };
        const payload = request.factory({});
        opened.push({ label: naming.label, start, payload, remote: naming.remote });
        tabs.push({ label: naming.label, plugin: { id: request.pluginId, instanceKey: request.instanceKey, payload } });
      },
      setCwd: vi.fn(),
      setPluginBusy: vi.fn((tab: { plugin?: { busy?: boolean } }, busy: boolean) => {
        if (tab.plugin) tab.plugin.busy = busy;
      }),
      findIndex: (label: string) => tabs.findIndex((tab) => tab.label === label),
      closeTab: (index: number) => {
        const [tab] = tabs.splice(index, 1);
        if (tab) closeRemote(tab.label);
      },
    },
    sessions: { view: () => [] },
    remote: {
      workspaceOf: vi.fn(() => options.workspaceDir),
      projectedChildOf: vi.fn(() => (options.childDirectory === undefined
        ? undefined
        : { processId: 'child1', label: 'janus', directory: options.childDirectory })),
      reconnectingOf: vi.fn(() => options.reconnecting ?? false),
      attach: vi.fn(() => options.attach ?? true),
      release: vi.fn(),
      create: vi.fn((label: string, _address: unknown, _cwd: string, handlers: RemoteLaunchHandlers) => {
        channels.push({ label, handlers });
        return { ptyId: `connect-${channels.length - 1}` };
      }),
      closeTab: closeRemote,
    },
  } as unknown as Managers;
  const invoked: unknown[] = [];
  const input: LaunchInput = {
    managers, declaration, origin: { label: 'janus', command: 'shell' }, isEnabled: () => true,
    validate: () => {},
    deferred: {
      invoke: async (call) => {
        invoked.push(await call({} as never));
        return { status: 'ok' };
      },
      disable: vi.fn(),
    },
  };
  return { channels, opened, tabs, managers, input, invoked };
}

function productionRun(h: ReturnType<typeof harness>) {
  const manager = new AgentRunManager(h.managers);
  h.managers.agent = manager;
  const caller = manager.captureCaller(h.managers.tab.byLabel('janus')!);
  const run = manager.create({
    caller, snapshot: { taskPath: '/task.md', taskText: '', skills: [], grants: [] },
  });
  h.input.origin = { ...h.input.origin, runId: run.id };
  return { manager, run };
}

const factory = (_resources: object, start: { label: string; cwd: string; connectPtyId?: string; host?: string }) => ({
  title: 'shell', payload: { provisioning: true, connectPtyId: start.connectPtyId, host: start.host },
});
const ready = vi.fn();

describe('launchRemotePluginTab', () => {
  it.each([false, true])('refuses reserved names before remote allocation or join (join=%s)', (join) => {
    const h = harness({ sourceRemote: { address: 'devbox', host: 'devbox' }, workspaceDir: '/remote/work' });
    const request: TabPluginLaunchRequest = { name: 'SyStEm', remote: join ? { join: true } : { address: 'devbox' } };
    expect(launchRemotePluginTab(h.input, 'fixture', request, factory, ready)).toBeUndefined();
    expect(h.managers.remote.create).not.toHaveBeenCalled();
    expect(h.managers.remote.attach).not.toHaveBeenCalled();
    expect(h.opened).toEqual([]);
    expect(notify).toHaveBeenCalledWith(h.managers, 'launch-refused', 'janus', 'Cannot use "system": that name is reserved for the system tab.');
  });

  it('refuses a join while its remote workspace is provisioning', () => {
    const h = harness({ sourceRemote: { address: 'devbox', host: 'devbox' } });

    expect(() => launchRemotePluginTab(h.input, 'shell-1', { remote: { join: true } }, factory, ready))
      .toThrow('The remote workspace is not ready yet.');
    expect(h.managers.remote.attach).not.toHaveBeenCalled();
  });

  it('reports that a reconnecting source workspace is unavailable', () => {
    const h = harness({
      sourceRemote: { address: 'devbox', host: 'devbox' }, workspaceDir: '/remote/work', reconnecting: true,
    });

    expect(launchRemotePluginTab(h.input, 'shell-1', { remote: { join: true } }, factory, ready)).toBeUndefined();
    expect(notify).toHaveBeenCalledWith(h.managers, 'manual', 'janus', 'The remote workspace is no longer available.');
    expect(h.managers.remote.attach).not.toHaveBeenCalled();
  });

  it('reports that a gone source channel cannot be joined', () => {
    const h = harness({ sourceRemote: { address: 'devbox', host: 'devbox' }, workspaceDir: '/remote/work', attach: false });

    expect(launchRemotePluginTab(h.input, 'shell-1', { remote: { join: true } }, factory, ready)).toBeUndefined();
    expect(notify).toHaveBeenCalledWith(h.managers, 'manual', 'janus', 'The remote workspace is no longer available.');
    expect(h.opened).toHaveLength(0);
  });

  it('refuses to adopt a recorded process outside the reattach hook', () => {
    const h = harness({ sourceRemote: { address: 'devbox', host: 'devbox' } });
    const request: TabPluginLaunchRequest = {
      name: 'shell-1', remote: { adopt: { ptyId: 'rpty4', cwd: '/remote/src', workspaceDir: '/remote', offline: true, host: 'devbox' } },
    };

    expect(() => launchRemotePluginTab(h.input, 'shell-1', request, factory, ready)).toThrow('only available during reattach');
    expect(h.managers.remote.attach).not.toHaveBeenCalled();
  });

  it('opens an adopted remote tab with the recorded label, workspace, cwd, and PTY id', () => {
    const h = harness({ sourceRemote: { address: 'devbox', host: 'devbox' } });
    h.input.adoptPtyId = 'rpty4';
    const adoptedFactory = vi.fn((_resources: object, start: TabPluginLaunchStart) => ({ title: 'shell', payload: start }));
    const request: TabPluginLaunchRequest = {
      name: 'shell-1', remote: { adopt: { ptyId: 'rpty4', cwd: '/remote/src', workspaceDir: '/remote', offline: true, host: 'devbox' } },
    };

    expect(launchRemotePluginTab(h.input, 'shell-1', request, adoptedFactory, ready)).toEqual({ label: 'shell-1' });
    expect(h.managers.remote.attach).toHaveBeenCalledWith('shell-1', 'janus');
    expect(adoptedFactory).toHaveBeenCalledWith(expect.anything(), {
      label: 'shell-1', cwd: '/remote/src', workspaceDir: '/remote', host: 'devbox',
    });
  });

  it('rejects a PTY id that does not match the host reattach record', () => {
    const h = harness({ sourceRemote: { address: 'devbox', host: 'devbox' } });
    h.input.adoptPtyId = 'rpty9';
    const request: TabPluginLaunchRequest = {
      name: 'shell-1', remote: { adopt: { ptyId: 'rpty4', cwd: '/remote/src', workspaceDir: '/remote', offline: true, host: 'devbox' } },
    };

    expect(() => launchRemotePluginTab(h.input, 'shell-1', request, factory, ready))
      .toThrow('must match the reattach record');
    expect(h.managers.remote.attach).not.toHaveBeenCalled();
  });

  it('refuses an explicitly named shell that clashes with an open tab', () => {
    const h = harness({ sourceRemote: { address: 'devbox', host: 'devbox' }, workspaceDir: '/remote/work' });
    h.tabs.push({ label: 'taken' });

    expect(launchRemotePluginTab(h.input, 'shell-1', { remote: { join: true }, name: 'taken' }, factory, ready))
      .toBeUndefined();
    expect(h.managers.remote.attach).not.toHaveBeenCalled();
  });

  it('starts a joined shell in the source cwd when it is inside the remote workspace', () => {
    const h = harness({
      sourceRemote: { address: 'devbox', host: 'devbox' }, workspaceDir: '/remote/work', cwd: '/remote/work/src',
    });
    const joinedFactory = vi.fn((_resources: object, start: TabPluginLaunchStart) => ({ title: 'shell', payload: start }));

    expect(launchRemotePluginTab(h.input, 'shell-1', { remote: { join: true } }, joinedFactory, ready))
      .toEqual({ label: expect.any(String) });
    expect(joinedFactory).toHaveBeenCalledWith(expect.anything(), {
      label: expect.any(String), cwd: '/remote/work/src', workspaceDir: '/remote/work', host: 'devbox',
    });
  });

  it('joins from the answering remote shell instead of the command origin', () => {
    const h = harness();
    h.tabs.push({ label: 'remote-shell', remote: { address: 'devbox', host: 'devbox' } });
    vi.mocked(h.managers.remote.workspaceOf).mockImplementation((label) => (
      label === 'remote-shell' ? '/remote/work' : undefined
    ));
    vi.mocked(h.managers.remote.attach).mockImplementation((label, sourceLabel) => {
      return sourceLabel === 'remote-shell' && label !== 'remote-shell';
    });
    Reflect.set(h.input, 'answeringLabel', 'remote-shell');

    const capabilities = launchCapabilities(h.input);
    expect(capabilities.launchTab('shell-1', { remote: { join: true } }, factory, ready))
      .toEqual({ label: expect.any(String) });
    expect(h.managers.remote.attach).toHaveBeenCalledWith(expect.any(String), 'remote-shell');
  });

  it('joins the channel the request names rather than the one the call came from', () => {
    const h = harness();
    h.tabs.push({ label: 'remote-shell', remote: { address: 'devbox', host: 'devbox' } });
    vi.mocked(h.managers.remote.workspaceOf).mockImplementation((label) => (
      label === 'remote-shell' ? '/remote/work' : undefined
    ));
    vi.mocked(h.managers.remote.attach).mockImplementation((label, sourceLabel) => (
      sourceLabel === 'remote-shell' && label !== 'remote-shell'
    ));
    const joinedFactory = vi.fn((_resources: object, start: TabPluginLaunchStart) => ({ title: 'shell', payload: start }));

    const capabilities = launchCapabilities(h.input);
    expect(capabilities.launchTab('shell-1', { remote: { join: true, label: 'remote-shell' } }, joinedFactory, ready))
      .toEqual({ label: expect.any(String) });
    expect(h.managers.remote.attach).toHaveBeenCalledWith(expect.any(String), 'remote-shell');
    expect(joinedFactory).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ workspaceDir: '/remote/work' }));
  });

  it('refuses to join a tab that rides no channel', () => {
    const h = harness();

    expect(() => launchRemotePluginTab(h.input, 'shell-1', { remote: { join: true, label: 'local-shell' } }, factory, ready))
      .toThrow(TabPluginRejection);
  });

  it('starts a joined shell at the remote workspace root when the source cwd is outside it', () => {
    const h = harness({
      sourceRemote: { address: 'devbox', host: 'devbox' }, workspaceDir: '/remote/work', cwd: '/remote/other',
    });
    const joinedFactory = vi.fn((_resources: object, start: TabPluginLaunchStart) => ({ title: 'shell', payload: start }));

    launchRemotePluginTab(h.input, 'shell-1', { remote: { join: true } }, joinedFactory, ready);

    expect(joinedFactory).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ cwd: '/remote/work' }));
  });

  it('starts a joined shell in a projected child\'s run clone, outside the entry workspace', () => {
    const h = harness({
      sourceRemote: { address: 'devbox', host: 'devbox' }, workspaceDir: '/remote/work',
      cwd: '/remote/run-1', childDirectory: '/remote/run-1',
    });
    const joinedFactory = vi.fn((_resources: object, start: TabPluginLaunchStart) => ({ title: 'shell', payload: start }));

    launchRemotePluginTab(h.input, 'shell-1', { remote: { join: true } }, joinedFactory, ready);

    expect(joinedFactory).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      cwd: '/remote/run-1', workspaceDir: '/remote/run-1',
    }));
  });

  it('starts a joined shell in a projected child\'s workspace when the source cwd is elsewhere', () => {
    const h = harness({
      sourceRemote: { address: 'devbox', host: 'devbox' }, workspaceDir: '/remote/work',
      cwd: '/remote/other', childDirectory: '/remote/run-1',
    });
    const joinedFactory = vi.fn((_resources: object, start: TabPluginLaunchStart) => ({ title: 'shell', payload: start }));

    launchRemotePluginTab(h.input, 'shell-1', { remote: { join: true } }, joinedFactory, ready);

    expect(joinedFactory).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      cwd: '/remote/run-1', workspaceDir: '/remote/run-1',
    }));
  });

  it('starts a joined shell in a directory inside a projected child\'s clone, in the child\'s workspace', () => {
    const h = harness({
      sourceRemote: { address: 'devbox', host: 'devbox' }, workspaceDir: '/remote/work',
      cwd: '/remote/run-1/src', childDirectory: '/remote/run-1',
    });
    const joinedFactory = vi.fn((_resources: object, start: TabPluginLaunchStart) => ({ title: 'shell', payload: start }));

    launchRemotePluginTab(h.input, 'shell-1', { remote: { join: true } }, joinedFactory, ready);

    expect(joinedFactory).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      cwd: '/remote/run-1/src', workspaceDir: '/remote/run-1',
    }));
  });

  it('releases the joined channel reference when the shell factory fails', () => {
    const h = harness({ sourceRemote: { address: 'devbox', host: 'devbox' }, workspaceDir: '/remote/work' });

    expect(() => launchRemotePluginTab(h.input, 'shell-1', { remote: { join: true } }, () => {
      throw new Error('factory failed');
    }, ready)).toThrow('factory failed');
    expect(h.managers.remote.release).toHaveBeenCalledWith(expect.any(String));
  });

  it('validates the address before opening a channel', () => {
    const h = harness();

    expect(() => launchRemotePluginTab(h.input, 'shell-1', { remote: { address: 'bad;host' } }, factory, ready))
      .toThrow(TabPluginRejection);
    expect(h.managers.remote.create).not.toHaveBeenCalled();
  });

  it('opens a labelled provisioning tab attached to the SSH PTY, then calls ready with the remote path and host', async () => {
    const h = harness();

    expect(launchRemotePluginTab(h.input, 'shell-1', { remote: { address: 'devbox' }, name: 'docs' }, factory, ready))
      .toEqual({ label: 'docs' });
    expect(vi.mocked(h.managers.remote.create).mock.calls[0]?.[5]).toEqual({ depth: 1 });
    expect(h.opened[0]).toMatchObject({
      label: 'docs', start: { connectPtyId: 'connect-0', host: 'devbox' },
      payload: { payload: { connectPtyId: 'connect-0', host: 'devbox' } },
    });
    const docs = h.tabs.find((tab) => tab.label === 'docs');
    expect(h.managers.tab.setPluginBusy).toHaveBeenCalledWith(docs, true);
    expect(docs?.plugin?.busy).toBe(true);

    h.channels[0]?.handlers.onReady('/remote/docs', 'sandbox notice');
    await vi.waitFor(() => expect(ready).toHaveBeenCalledOnce());
    expect(ready).toHaveBeenCalledWith(expect.objectContaining({
      workspaceDir: '/remote/docs', displayDir: '$workspace/docs', host: 'devbox', sandboxNotice: 'sandbox notice',
    }), expect.anything());
    expect(h.managers.tab.setCwd).toHaveBeenCalledWith('docs', '/remote/docs');
    expect(h.managers.tab.setPluginBusy).toHaveBeenCalledWith(docs, false);
    expect(docs?.plugin?.busy).toBe(false);
  });

  it('opens the channel and tab metadata with the resolved saved endpoint', () => {
    const h = harness();
    vi.mocked(readHostsFile).mockReturnValue({
      hosts: [{ name: 'lab', host: 'devbox', user: 'admin', port: 2222, path: '/srv/proj' }],
      path: '', usable: true, problems: [],
    });

    launchRemotePluginTab(h.input, 'shell-1', { remote: { address: 'lab' }, name: 'docs' }, factory, ready);

    expect(vi.mocked(h.managers.remote.create).mock.calls[0]?.[1]).toMatchObject({
      address: 'admin@devbox:/srv/proj', destination: 'admin@devbox', host: 'devbox', port: 2222, hostName: 'lab',
    });
    expect(h.opened[0]?.remote).toEqual({ address: 'admin@devbox:/srv/proj', host: 'devbox', hostName: 'lab' });
  });

  it('keeps the resolved endpoint on a name-refusal retry even if the catalog changes', async () => {
    const h = harness();
    vi.mocked(readHostsFile).mockReturnValue({
      hosts: [{ name: 'lab', host: 'devbox', port: 2222 }], path: '', usable: true, problems: [],
    });
    launchRemotePluginTab(h.input, 'shell-1', { remote: { address: 'lab' } }, factory, ready);
    const first = vi.mocked(h.managers.remote.create).mock.calls[0]?.[1];

    vi.mocked(readHostsFile).mockReturnValue({
      hosts: [{ name: 'lab', host: 'otherbox', port: 9999 }], path: '', usable: true, problems: [],
    });
    h.channels[0]?.handlers.onNameRefused?.({ type: 'name-in-use', label: h.channels[0]?.label ?? '' });
    await vi.waitFor(() => expect(h.channels).toHaveLength(2));

    expect(readHostsFile).toHaveBeenCalledTimes(1);
    expect(vi.mocked(h.managers.remote.create).mock.calls[1]?.[1]).toEqual(first);
    expect(first).toMatchObject({ address: 'devbox', host: 'devbox', port: 2222, hostName: 'lab' });
  });

  it('retries an unnamed pool label after the remote host reports it in use', async () => {
    const h = harness();
    const request: TabPluginLaunchRequest = { remote: { address: 'devbox' } };
    launchRemotePluginTab(h.input, 'shell-1', request, factory, ready);
    const first = h.channels[0]?.label;

    h.channels[0]?.handlers.onNameRefused?.({ type: 'name-in-use', label: first ?? '' });
    await vi.waitFor(() => expect(h.channels).toHaveLength(2));

    expect(h.channels[1]?.label).not.toBe(first);
    expect(h.tabs.some((tab) => tab.label === first)).toBe(false);
  });

  it('labels an unnamed addressed launch from its prefix alone for agentNamedTabs: false', () => {
    const h = harness();
    h.input = { ...h.input, declaration: { ...declaration, id: 'serve', tabLabelPrefix: 'serve', agentNamedTabs: false } };

    expect(launchRemotePluginTab(h.input, 'serve-1', { remote: { address: 'devbox' } }, factory, ready))
      .toEqual({ label: 'serve' });
    expect(h.channels[0]?.label).toBe('serve');
  });

  it('labels an unnamed joined launch from its prefix alone for agentNamedTabs: false', () => {
    const h = harness({ sourceRemote: { address: 'devbox', host: 'devbox' }, workspaceDir: '/remote/work' });
    h.input = { ...h.input, declaration: { ...declaration, id: 'serve', tabLabelPrefix: 'serve', agentNamedTabs: false } };

    expect(launchRemotePluginTab(h.input, 'serve-1', { remote: { join: true } }, factory, ready))
      .toEqual({ label: 'serve' });
    expect(h.managers.remote.attach).toHaveBeenCalledWith('serve', 'janus');
  });

  it('does not retry a run-owned remote launch after its run has ended', async () => {
    const h = harness();
    const { manager, run } = productionRun(h);
    launchCapabilities(h.input).launchTab('shell-1', { remote: { address: 'devbox' } }, factory, ready);
    const first = h.channels[0]?.label;
    await manager.finish(run.id, 'terminated');

    h.channels[0]?.handlers.onNameRefused?.({ type: 'name-in-use', label: first ?? '' });

    expect(h.channels).toHaveLength(1);
    expect(h.tabs.some((tab) => tab.label !== 'janus')).toBe(false);
    expect(h.tabs.some((tab) => tab.plugin?.instanceKey === 'shell-1')).toBe(false);
  });

  it('waits for an admitted retry and closes its replacement during run cleanup', async () => {
    const h = harness();
    const { manager, run } = productionRun(h);
    launchCapabilities(h.input).launchTab('shell-1', { remote: { address: 'devbox' } }, factory, ready);
    let cleanup: Promise<void> | undefined;
    const openPluginTab = h.managers.tab.openPluginTab;
    let registeredDuringCleanup = false;
    h.managers.tab.openPluginTab = (request) => {
      const result = openPluginTab(request);
      if (h.channels.length === 2) {
        const replacement = h.channels[1]?.label;
        registeredDuringCleanup = replacement !== undefined && run.createdTabs.has(replacement);
        cleanup = manager.finish(run.id, 'terminated');
      }
      return result;
    };
    const closeTab = h.managers.tab.closeTab;
    const { promise: closeStarted, resolve: signalClose } = Promise.withResolvers<void>();
    const { promise: releaseClose, resolve: allowClose } = Promise.withResolvers<void>();
    let registeredBeforeClose = false;
    h.managers.tab.closeTab = async (index: number) => {
      if (h.managers.tab.tabs[index]?.label === h.channels[1]?.label) {
        registeredBeforeClose = run.createdTabs.has(h.channels[1]?.label ?? '');
        signalClose();
        await releaseClose;
      }
      closeTab(index);
    };

    h.channels[0]?.handlers.onNameRefused?.({ type: 'name-in-use', label: h.channels[0]?.label ?? '' });

    await vi.waitFor(() => expect(h.channels).toHaveLength(2));
    expect(registeredDuringCleanup).toBe(false);
    expect(cleanup).toBeDefined();
    await closeStarted;
    expect(registeredBeforeClose).toBe(true);
    expect(h.tabs.some((tab) => tab.label === h.channels[1]?.label)).toBe(true);
    let finished = false;
    void cleanup?.then(() => { finished = true; });
    await Promise.resolve();
    expect(finished).toBe(false);
    allowClose();
    await cleanup;
    expect(run.createdTabs.size).toBe(0);
    expect(h.tabs.some((tab) => tab.label === h.channels[1]?.label)).toBe(false);
  });

  it('releases the SSH channel if the tab factory fails to open', () => {
    const h = harness();

    expect(() => launchRemotePluginTab(h.input, 'shell-1', { remote: { address: 'devbox' } }, () => {
      throw new Error('factory failed');
    }, ready)).toThrow('factory failed');
    expect(h.managers.remote.closeTab).toHaveBeenCalledWith(h.channels[0]?.label);
  });

  it('posts remote launch failures and closes the placeholder after the message is visible', async () => {
    vi.useFakeTimers();
    const h = harness();
    launchRemotePluginTab(h.input, 'shell-1', { name: 'docs', remote: { address: 'devbox' } }, factory, ready);

    h.channels[0]?.handlers.onFailed('authentication failed');
    await vi.waitFor(() => expect(notify).toHaveBeenCalledWith(
      h.managers, 'manual', 'janus', 'Failed to start "docs" on devbox: authentication failed',
    ));
    expect(h.tabs.some((tab) => tab.label === 'docs')).toBe(true);

    await vi.advanceTimersByTimeAsync(PROVISION_FAILURE_CLOSE_DELAY_MS);
    expect(h.tabs.some((tab) => tab.label === 'docs')).toBe(false);
    expect(h.managers.remote.closeTab).toHaveBeenCalledWith('docs');
  });

  it('releases the channel when its provisioning tab is closed and ignores a late ready frame', async () => {
    const h = harness();
    launchRemotePluginTab(h.input, 'shell-1', { name: 'docs', remote: { address: 'devbox' } }, factory, ready);

    h.managers.tab.closeTab(h.managers.tab.findIndex('docs'));
    h.channels[0]?.handlers.onReady('/remote/docs');
    await Promise.resolve();

    expect(h.managers.remote.closeTab).toHaveBeenCalledWith('docs');
    expect(ready).not.toHaveBeenCalled();
  });
});
