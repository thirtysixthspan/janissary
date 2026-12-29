import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Managers } from '../managers.js';
import { TabManager } from '../tab/manager.js';
import { messageBus } from '../bus.js';
import {
  TAB_PLUGIN_API_VERSION,
  type AggregatedScheduleView,
  type TabPluginActivation,
  type TabPluginDeclaration,
  type TabPluginNotification,
  type TabPluginNotificationTopic,
} from './api/index.js';
import { TabPluginHost } from './host/index.js';
import { ConversationResponder } from '../conversations/responder.js';
import type { ConversationSessions } from '../conversations/sessions.js';
import type { ConversationStore } from '../conversations/store.js';
import { CONVERSATION_SCHEMA_VERSION } from '../conversations/store.js';
import type { AcpSession, PromptHandlers } from '../acp/types.js';
import { NotificationQueue } from '../notifications/queue.js';
import { seedRootTab } from '../tab/root-tab-test-fixture.js';

const ROWS: AggregatedScheduleView[] = [
  { tab: 'janus', id: 's1', spec: 'every 5m', next: 'in 5m', recurring: true, command: 'ls' },
];
const CONVERSATIONS = {
  summaries: [{ id: 'first', title: 'First', updatedAt: 1 }],
  windows: [],
  models: [{ harness: 'opencode' as const, model: 'model' }],
};
const COMMANDS = { commands: [], source: 'default' as const, path: '' };
const commandSubscribers = new Set<() => void>();

beforeEach(() => {
  commandSubscribers.clear();
});

function manifest(id: string, notifications?: readonly TabPluginNotificationTopic[]): TabPluginDeclaration {
  return {
    id, version: '1.0.0', apiVersion: TAB_PLUGIN_API_VERSION, payloadSchemaVersion: 1,
    tabLabelPrefix: id, fileExtensions: { [`.${id}`]: 'text/plain' },
    ...(notifications && { notifications }),
    capabilities: ['note', 'openOrFocusTab', 'updateTab'],
  };
}

function makeManagers(): Managers {
  const managers = {} as Managers;
  managers.notifications = new NotificationQueue();
  managers.tab = new TabManager(managers);
  seedRootTab(managers.tab);
  Object.assign(managers, {
    workspace: { remove: vi.fn(), cancel: vi.fn() },
    shell: { close: vi.fn(), closeTab: vi.fn() },
    acp: { close: vi.fn(), closeTab: vi.fn() },
    browser: { closeTab: vi.fn() },
    pty: { closeTab: vi.fn() },
    harness: { closeTab: vi.fn() },
    terminalRuntime: { closeTab: vi.fn() },
    shellTranscript: { closeTab: vi.fn() },
    fileNavigator: { closeTab: vi.fn() },
    editorWatch: { closeTab: vi.fn(), watch: vi.fn() },
    schedule: { delete: vi.fn(), closeTab: vi.fn(), aggregatedView: () => ROWS },
    conversations: { view: () => CONVERSATIONS },
    questions: { cancelTab: vi.fn(), closeTab: vi.fn(), pendingFor: vi.fn() },
    communication: { closeTab: vi.fn() },
    command: { closeTab: vi.fn() },
    database: { forgetTab: vi.fn(), closeTab: vi.fn(), closeAll: vi.fn() },
    remote: { closeTab: vi.fn() },
    plugins: { closeTab: vi.fn() },
    mcp: { closeTab: vi.fn() },
    nativeCommandSettings: {
      current: () => COMMANDS,
      subscribe: (listener: () => void) => {
        commandSubscribers.add(listener);
        return () => { commandSubscribers.delete(listener); };
      },
    },
  } as unknown as Managers);
  return managers;
}

function activationFor(notify?: TabPluginActivation['notify']): TabPluginActivation {
  return {
    isPayload: () => true,
    intent: () => null,
    opener: {
      external: () => {},
      inline: (file, capabilities) => {
        capabilities.openOrFocusTab(file, () => ({ title: 'fixture', payload: { file } }));
      },
    },
    ...(notify && { notify }),
  };
}

// Nothing is awaited on a notification — the host fans out and moves on — so a test observes one by
// waiting for the delivery its handler performs rather than by awaiting the emit.
function fireSchedules(): Promise<void> {
  messageBus.emit('schedules', { type: 'changed' });
  return new Promise((resolve) => { setTimeout(resolve, 0); });
}

function fireConversations(): Promise<void> {
  messageBus.emit('conversations', { type: 'changed' });
  return new Promise((resolve) => { setTimeout(resolve, 0); });
}

function fireCommands(): Promise<void> {
  for (const listener of commandSubscribers) listener();
  return new Promise((resolve) => { setTimeout(resolve, 0); });
}

async function openTab(host: TabPluginHost, managers: Managers, id = 'fixture') {
  await host.runOpener(id, 'inline', `/tmp/a.${id}`, {
    label: managers.tab.tabs[0].label, command: `open /tmp/a.${id}`,
  });
  return managers.tab.tabs.find((tab) => tab.plugin?.id === id)!;
}

describe('tab plugin notifications', () => {
  it('delivers conversations only to a running plugin with an open tab', async () => {
    const managers = makeManagers();
    const seen: TabPluginNotification[] = [];
    const host = new TabPluginHost(managers, [manifest('fixture', ['conversations'])], {
      fixture: async () => ({ activate: () => activationFor((event) => { seen.push(event); }) }),
    });
    await fireConversations();
    expect(seen).toEqual([]);
    await openTab(host, managers);
    await fireConversations();
    expect(seen).toEqual([{
      topic: 'conversations', data: CONVERSATIONS, tabs: ['/tmp/a.fixture'],
    }]);
  });

  it('delivers one conversations notification for a burst of stream chunks', async () => {
    vi.useFakeTimers();
    const managers = makeManagers();
    const notify = vi.fn();
    const host = new TabPluginHost(managers, [manifest('fixture', ['conversations'])], {
      fixture: async () => ({ activate: () => activationFor(notify) }),
    });
    await openTab(host, managers);
    let handlers: PromptHandlers | undefined;
    const session: AcpSession = {
      prompt: (_text, value) => { handlers = value; },
      kill: vi.fn(),
      cancel: vi.fn(async () => {}),
      shutdown: vi.fn(async () => {}),
    };
    const sessions = {
      has: () => false,
      session: () => session,
      close: vi.fn(),
      dispose: vi.fn(),
    } as unknown as ConversationSessions;
    const store = {
      ensure: () => '/tmp/first',
      write: vi.fn(),
    } as unknown as ConversationStore;
    const responder = new ConversationResponder(
      store, sessions, () => 2,
      () => { messageBus.emit('conversations', { type: 'changed' }); },
      () => {},
      (harness) => harness === 'opencode' ? ['model'] : [],
    );
    responder.send({
      schemaVersion: CONVERSATION_SCHEMA_VERSION,
      id: 'first', title: 'New conversation', createdAt: 1, updatedAt: 1,
      pair: { harness: 'opencode', model: 'model' }, turns: [],
    }, 'hello');
    notify.mockClear();

    handlers?.onChunk('one');
    handlers?.onChunk('two');
    handlers?.onChunk('three');
    expect(notify).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(100);
    expect(notify).toHaveBeenCalledOnce();

    responder.dispose();
    host.dispose();
    vi.useRealTimers();
  });

  it('coalesces tab-state bursts and delivers the latest focus and unread state', async () => {
    vi.useFakeTimers();
    const managers = makeManagers();
    const notify = vi.fn();
    const host = new TabPluginHost(managers, [manifest('fixture', ['tabs'])], {
      fixture: async () => ({ activate: () => activationFor(notify) }),
    });
    try {
      const pluginTab = await openTab(host, managers);
      await vi.advanceTimersByTimeAsync(100);
      notify.mockClear();

      managers.tab.setActiveTab(0);
      managers.tab.setActiveTab(1);
      const rootTab = managers.tab.tabs[0];
      if (rootTab) rootTab.hasUnread = true;
      messageBus.emit('state', { type: 'dirty' });

      await vi.advanceTimersByTimeAsync(99);
      expect(notify).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);

      expect(notify).toHaveBeenCalledOnce();
      const event = notify.mock.calls[0]?.[0] as TabPluginNotification | undefined;
      const rootRow = event?.topic === 'tabs' ? event.data.find((row) => row.label === 'janus') : undefined;
      const activeRow = event?.topic === 'tabs' ? event.data.find((row) => row.label === pluginTab.label) : undefined;
      expect(rootRow).toMatchObject({ hasUnread: true, active: false });
      expect(activeRow?.active).toBe(true);
    } finally {
      host.dispose();
      vi.useRealTimers();
    }
  });

  it('cancels a pending tabs delivery when the host is disposed', async () => {
    vi.useFakeTimers();
    const managers = makeManagers();
    const notify = vi.fn();
    const host = new TabPluginHost(managers, [manifest('fixture', ['tabs'])], {
      fixture: async () => ({ activate: () => activationFor(notify) }),
    });
    try {
      await openTab(host, managers);
      await vi.advanceTimersByTimeAsync(100);
      notify.mockClear();
      messageBus.emit('state', { type: 'dirty' });

      host.dispose();
      await vi.advanceTimersByTimeAsync(100);

      expect(notify).not.toHaveBeenCalled();
    } finally {
      host.dispose();
      vi.useRealTimers();
    }
  });

  it('rechecks plugin eligibility when a tabs delivery is pending', async () => {
    vi.useFakeTimers();
    const managers = makeManagers();
    const notify = vi.fn();
    const host = new TabPluginHost(managers, [manifest('fixture', ['tabs'])], {
      fixture: async () => ({ activate: () => activationFor(notify) }),
    });
    try {
      const tab = await openTab(host, managers);
      await vi.advanceTimersByTimeAsync(100);
      notify.mockClear();
      messageBus.emit('state', { type: 'dirty' });

      host.clientFailed(tab.label, 'client closed');
      await vi.advanceTimersByTimeAsync(100);

      expect(host.statusFor('fixture')?.state).toBe('disabled');
      expect(notify).not.toHaveBeenCalled();
    } finally {
      host.dispose();
      vi.useRealTimers();
    }
  });

  it('delivers the current rows and the plugin\'s own instance keys', async () => {
    const managers = makeManagers();
    const seen: TabPluginNotification[] = [];
    const host = new TabPluginHost(managers, [manifest('fixture', ['schedules'])], {
      fixture: async () => ({ activate: () => activationFor((event) => { seen.push(event); }) }),
    });
    await openTab(host, managers);

    await fireSchedules();

    expect(seen).toEqual([{ topic: 'schedules', data: ROWS, tabs: ['/tmp/a.fixture'] }]);
  });

  it('delivers each subscriber only its own plugin\'s instance keys', async () => {
    const managers = makeManagers();
    const seenAlpha: TabPluginNotification[] = [];
    const seenBeta: TabPluginNotification[] = [];
    const host = new TabPluginHost(managers, [manifest('alpha', ['schedules']), manifest('beta', ['schedules'])], {
      alpha: async () => ({ activate: () => activationFor((event) => { seenAlpha.push(event); }) }),
      beta: async () => ({ activate: () => activationFor((event) => { seenBeta.push(event); }) }),
    });
    await openTab(host, managers, 'alpha');
    await openTab(host, managers, 'beta');

    await fireSchedules();

    expect(seenAlpha).toEqual([{ topic: 'schedules', data: ROWS, tabs: ['/tmp/a.alpha'] }]);
    expect(seenBeta).toEqual([{ topic: 'schedules', data: ROWS, tabs: ['/tmp/a.beta'] }]);
    host.dispose();
  });

  it('delivers commands only to an active plugin with an open tab, and never activates one', async () => {
    const managers = makeManagers();
    const notify = vi.fn();
    const loader = vi.fn(async () => ({ activate: () => activationFor(notify) }));
    const host = new TabPluginHost(managers, [manifest('fixture', ['commands'])], { fixture: loader });

    await fireCommands();

    expect(notify).not.toHaveBeenCalled();
    expect(loader).not.toHaveBeenCalled();
    expect(host.statusFor('fixture')?.state).toBe('declared');

    const tab = await openTab(host, managers);
    await fireCommands();

    expect(notify).toHaveBeenCalledOnce();
    expect(notify.mock.calls[0]?.[0]).toEqual({
      topic: 'commands', data: COMMANDS, tabs: ['/tmp/a.fixture'],
    });

    host.clientFailed(tab.label, 'client gave up');
    await fireCommands();

    expect(host.statusFor('fixture')?.state).toBe('disabled');
    expect(notify).toHaveBeenCalledOnce();
  });

  it('never reaches a subscriber with no open tab, and never activates one', async () => {
    const managers = makeManagers();
    const notify = vi.fn();
    const loader = vi.fn(async () => ({ activate: () => activationFor(notify) }));
    const host = new TabPluginHost(managers, [manifest('fixture', ['schedules'])], { fixture: loader });

    await fireSchedules();

    expect(notify).not.toHaveBeenCalled();
    expect(loader).not.toHaveBeenCalled();
    expect(host.statusFor('fixture')?.state).toBe('declared');
  });

  it('never reaches a plugin that did not declare the topic', async () => {
    const managers = makeManagers();
    const notify = vi.fn();
    const host = new TabPluginHost(managers, [manifest('fixture')], {
      fixture: async () => ({ activate: () => activationFor(notify) }),
    });
    await openTab(host, managers);

    await fireSchedules();

    expect(notify).not.toHaveBeenCalled();
  });

  it('never reaches a disabled plugin', async () => {
    const managers = makeManagers();
    const notify = vi.fn();
    const host = new TabPluginHost(managers, [manifest('fixture', ['schedules'])], {
      fixture: async () => ({ activate: () => activationFor(notify) }),
    });
    const tab = await openTab(host, managers);
    host.clientFailed(tab.label, 'client gave up');

    await fireSchedules();

    expect(notify).not.toHaveBeenCalled();
  });

  it('disables only the plugin whose handler throws', async () => {
    const managers = makeManagers();
    const healthy = vi.fn();
    const host = new TabPluginHost(
      managers,
      [manifest('broken', ['schedules']), manifest('fixture', ['schedules'])],
      {
        broken: async () => ({
          activate: () => activationFor(() => { throw new Error('handler blew up'); }),
        }),
        fixture: async () => ({ activate: () => activationFor(healthy) }),
      },
    );
    await openTab(host, managers, 'broken');
    await openTab(host, managers, 'fixture');

    await fireSchedules();

    expect(host.statusFor('broken')?.state).toBe('disabled');
    expect(host.statusFor('broken')?.reason).toContain('handler blew up');
    expect(host.statusFor('fixture')?.state).toBe('active');
    expect(healthy).toHaveBeenCalledOnce();
  });

  it('disables a handler that exceeds its budget', async () => {
    const managers = makeManagers();
    const host = new TabPluginHost(managers, [manifest('slow', ['schedules'])], {
      slow: async () => ({
        activate: () => activationFor(() => new Promise<void>(() => {})),
      }),
    }, { notifyTimeoutMs: 5 });
    await openTab(host, managers, 'slow');

    vi.useFakeTimers();
    try {
      messageBus.emit('schedules', { type: 'changed' });
      await vi.advanceTimersByTimeAsync(5);
    } finally {
      vi.useRealTimers();
    }

    expect(host.statusFor('slow')?.state).toBe('disabled');
    expect(host.statusFor('slow')?.reason).toContain('timed out');
  });

  it('ignores whatever the handler returns', async () => {
    const managers = makeManagers();
    const host = new TabPluginHost(managers, [manifest('fixture', ['schedules'])], {
      fixture: async () => ({
        activate: () => activationFor(() => 'ignored' as unknown as void),
      }),
    });
    await openTab(host, managers);

    await fireSchedules();

    expect(host.statusFor('fixture')?.state).toBe('active');
  });

  it('writes no transcript line when a handler calls note', async () => {
    const managers = makeManagers();
    const host = new TabPluginHost(managers, [manifest('fixture', ['schedules'])], {
      fixture: async () => ({
        activate: () => activationFor((_event, capabilities) => { capabilities.note('background'); }),
      }),
    });
    await openTab(host, managers);
    const before = managers.tab.tabs.map((tab) => tab.log.length);

    await fireSchedules();

    expect(managers.tab.tabs.map((tab) => tab.log.length)).toEqual(before);
  });

  it('disables a plugin that subscribes but supplies no notify handler', async () => {
    const managers = makeManagers();
    const host = new TabPluginHost(managers, [manifest('fixture', ['schedules'])], {
      fixture: async () => ({ activate: () => activationFor() }),
    });

    await host.runOpener('fixture', 'inline', '/tmp/a.fixture', { label: 'janus', command: 'open' });

    expect(host.statusFor('fixture')?.state).toBe('disabled');
    expect(host.statusFor('fixture')?.reason).toContain('subscribes to "schedules" but provides no notify handler');
  });

  it('stops delivering once the host is disposed', async () => {
    const managers = makeManagers();
    const notify = vi.fn();
    const host = new TabPluginHost(managers, [manifest('fixture', ['schedules'])], {
      fixture: async () => ({ activate: () => activationFor(notify) }),
    });
    await openTab(host, managers);
    host.dispose();

    await fireSchedules();

    expect(notify).not.toHaveBeenCalled();
  });

  it('leaves the new rows in the tab when the handler answers with updateTab', async () => {
    const managers = makeManagers();
    const host = new TabPluginHost(managers, [manifest('fixture', ['schedules'])], {
      fixture: async () => ({
        activate: () => activationFor((event, capabilities) => {
          for (const key of event.tabs) {
            capabilities.updateTab(key, () => ({ payload: { rows: event.data } }));
          }
        }),
      }),
    });
    const tab = await openTab(host, managers);

    await fireSchedules();

    expect(tab.plugin!.payload).toEqual({ rows: ROWS });
  });
});
