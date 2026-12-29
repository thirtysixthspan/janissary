import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Managers } from '../managers.js';
import type { Tab } from '../tab/types.js';
import type { AggregatedScheduleView, DatabaseResultView, RemoteSessionView } from '../protocol.js';
import type { CommandSettingsSnapshot } from '../native-commands/settings-types.js';
import { initDbDir } from '../connections.js';
import { DatabaseManager } from '../database/manager.js';
import { NativeCommandSettingsManager } from '../native-commands/manager.js';
import {
  TAB_PLUGIN_API_VERSION,
  type TabPluginCapabilityName,
  type TabPluginDeclaration,
  type TabPluginTopicAction,
  type TabPluginNotificationTopic,
} from './api/index.js';
import { createPluginContext } from './context.js';
import { emptyTopicData, readTopicData, runTopicAction, subscribeTopic } from './topics.js';
import { emitSessionsChanged } from '../remote/attach.js';
import { messageBus } from '../bus.js';

const ROWS: AggregatedScheduleView[] = [
  { tab: 'agent-1', id: 'fetch', spec: 'every 5m', next: 'Jan 1 3:00pm', recurring: true, command: 'echo hi' },
];

// Two rows offering disjoint verbs, which is what the list actually composes: a live launching row
// carries `focus` and `detach`, a parked one carries `attach`, `end`, and `forget`. A single row
// claiming every verb would let a topic action pass no matter which arm authorised it.
const SESSION_ROWS: RemoteSessionView[] = [
  {
    id: 'claude', host: 'devbox', name: 'claude', kind: 'harness', state: 'active',
    activity: 1000, destination: 'devbox', workspace: '/srv/ws', joined: false,
    actions: ['focus', 'detach'], label: 'claude', session: 'session-1',
  },
  {
    id: 'bekir', host: 'devbox', name: 'bekir', kind: 'agent', state: 'active',
    activity: 950, destination: 'devbox', workspace: '/srv/ws', joined: true,
    actions: ['focus', 'close', 'diff'], label: 'bekir', session: 'session-1',
  },
  {
    id: 'session-1:rpty1', host: 'devbox', name: 'parked', kind: 'harness', state: 'detached',
    activity: 900, destination: 'devbox', workspace: '/srv/ws', joined: false,
    actions: ['attach', 'terminate', 'forget'], label: 'parked', session: 'session-1',
  },
];

const origin = { label: 'janus', command: 'schedules' };

function declaration(
  capabilities: readonly TabPluginCapabilityName[],
  notifications?: readonly TabPluginNotificationTopic[],
): TabPluginDeclaration {
  return {
    id: 'fixture', version: '1.0.0', apiVersion: TAB_PLUGIN_API_VERSION, payloadSchemaVersion: 1,
    tabLabelPrefix: 'fixture', fileExtensions: {}, notifications, capabilities,
  };
}

function makeManagers(rows: AggregatedScheduleView[] = ROWS) {
  const cancel = vi.fn();
  const clearAll = vi.fn();
  const cancelByKey = vi.fn(() => ({ ok: true as const }));
  const pauseByKey = vi.fn(() => ({ ok: true as const }));
  const resumeByKey = vi.fn(() => ({ ok: true as const }));
  const clearSystem = vi.fn(() => ({ ok: true as const }));
  const systemRows: { id: string; key: string }[] = [];
  const setActiveTab = vi.fn();
  const tabs = [{ label: 'janus', log: [] }, { label: 'agent-1', log: [] }];
  const managers = {
    tab: {
      tabs,
      workingDirOf: () => '/repo',
      findIndex: (label: string) => tabs.findIndex((tab) => tab.label === label),
      setActiveTab,
    },
    // The `tabs` topic's rows are built by the activity reader, which asks these two beside the tab
    // list — so a stub for that topic has to answer them.
    questions: { pendingFor: (): unknown => undefined },
    launchDir: undefined,
    schedule: { aggregatedView: () => rows, cancel, clearAll },
    systemSchedule: { list: () => systemRows, cancelByKey, pauseByKey, resumeByKey, clear: clearSystem },
    systemShell: { ensure: vi.fn(async () => ({ status: 'failed' as const, reason: 'unavailable' })) },
    conversations: {
      view: vi.fn(() => ({ summaries: [], windows: [], models: [] })),
      create: vi.fn(), load: vi.fn(), loadOlder: vi.fn(), send: vi.fn(), cancel: vi.fn(),
      openFiles: vi.fn(), launchShell: vi.fn(), selectModel: vi.fn(), rename: vi.fn(),
      delete: vi.fn(),
    },
    models: {
      view: vi.fn(() => ({ groups: [], refreshing: false })),
      reload: vi.fn(),
      refresh: vi.fn(() => Promise.resolve()),
      delete: vi.fn(() => Promise.resolve<string | undefined>(undefined)),
    },
    sessions: {
      view: vi.fn(() => SESSION_ROWS),
      // The real predicate's shape: a row has to name the target *and* offer the verb.
      offers: vi.fn((verb: string, { label, session }: { label?: string; session?: string }) => SESSION_ROWS.find(
        (row) => row.actions.includes(verb as RemoteSessionView['actions'][number])
          && (label === undefined || row.label === label)
          && (session === undefined || row.session === session),
      )),
      refresh: vi.fn(), detach: vi.fn(), attach: vi.fn(), terminate: vi.fn(), forget: vi.fn(),
      focus: vi.fn(), close: vi.fn(),
    },
    database: {
      readView: vi.fn(() => ({ databases: [{ name: 'shop', exists: true, open: true }], results: [], lastOpened: 'shop' })),
      browseCreate: vi.fn(), browseSchema: vi.fn(), browseQuery: vi.fn(), browseRun: vi.fn(),
      browseUpdateCell: vi.fn(), browseInsertRow: vi.fn(), browseDeleteRow: vi.fn(),
      browseExport: vi.fn(), browseRecord: vi.fn(),
    },
    plugins: { openSibling: vi.fn(() => Promise.resolve()) },
    remote: { entryForSession: vi.fn() },
    acpRecords: { rows: vi.fn(() => []) },
  } as unknown as Managers;
  return { cancel, cancelByKey, clearAll, clearSystem, managers, pauseByKey, resumeByKey, setActiveTab, systemRows };
}

function contextFor(
  managers: Managers,
  capabilities: readonly TabPluginCapabilityName[] = ['topicData', 'topicAction'],
  notifications: readonly TabPluginNotificationTopic[] = ['schedules'],
  enabled: () => boolean = () => true,
) {
  return createPluginContext(
    managers,
    declaration(capabilities, notifications),
    { isPayload: () => true, intent: () => null, opener: { inline: () => {}, external: () => {} } },
    origin,
    enabled,
  );
}

describe('the conversations topic source', () => {
  it('reads the manager view and routes every action', () => {
    const { managers } = makeManagers();
    expect(readTopicData(managers, 'conversations')).toEqual({
      summaries: [], windows: [], models: [],
    });
    const actions: TabPluginTopicAction[] = [
      { topic: 'conversations', action: 'create', id: 'one' },
      { topic: 'conversations', action: 'load', id: 'one' },
      { topic: 'conversations', action: 'loadOlder', id: 'one' },
      { topic: 'conversations', action: 'send', id: 'one', query: 'hello' },
      { topic: 'conversations', action: 'send', id: 'one', query: 'hello', context: 'selection' },
      { topic: 'conversations', action: 'cancel', id: 'one' },
      {
        topic: 'conversations', action: 'selectModel', id: 'one',
        harness: 'claude', model: 'sonnet',
      },
      { topic: 'conversations', action: 'rename', id: 'one', title: 'Parser notes' },
      { topic: 'conversations', action: 'delete', id: 'one' },
    ];
    for (const action of actions) runTopicAction(managers, action);
    expect(managers.conversations.create).toHaveBeenCalledWith('one');
    expect(managers.conversations.load).toHaveBeenCalledWith('one');
    expect(managers.conversations.loadOlder).toHaveBeenCalledWith('one');
    expect(managers.conversations.send).toHaveBeenCalledWith('one', 'hello', undefined);
    expect(managers.conversations.send).toHaveBeenCalledWith('one', 'hello', 'selection');
    expect(managers.conversations.cancel).toHaveBeenCalledWith('one');
    expect(managers.conversations.selectModel).toHaveBeenCalledWith(
      'one', { harness: 'claude', model: 'sonnet' },
    );
    expect(managers.conversations.rename).toHaveBeenCalledWith('one', 'Parser notes');
    expect(managers.conversations.delete).toHaveBeenCalledWith('one');
  });

  it('refuses a conversations action when the plugin did not declare the topic', () => {
    const { managers } = makeManagers();
    const capabilities = contextFor(managers, ['topicAction'], []);
    expect(() => capabilities.topicAction({
      topic: 'conversations', action: 'delete', id: 'one',
    })).toThrow('used topic "conversations" without declaring it');
    expect(managers.conversations.delete).not.toHaveBeenCalled();
  });

  it('routes workspace actions through the conversations manager', () => {
    const { managers } = makeManagers();
    runTopicAction(managers, { topic: 'conversations', action: 'openFiles', id: 'one' });
    runTopicAction(managers, { topic: 'conversations', action: 'launchShell', id: 'one' });
    expect(managers.conversations.openFiles).toHaveBeenCalledWith('one');
    expect(managers.conversations.launchShell).toHaveBeenCalledWith('one');
  });
});

describe('the databases topic source', () => {
  it('reads the browser view and routes every one of the eight actions', () => {
    const { managers } = makeManagers();
    expect(readTopicData(managers, 'databases')).toEqual({
      databases: [{ name: 'shop', exists: true, open: true }], results: [], lastOpened: 'shop',
    });
    const query = { object: 'orders', filters: [], order: [], limit: 100, offset: 0 };
    const actions: TabPluginTopicAction[] = [
      { topic: 'databases', action: 'create', database: 'shop', requestId: 'a' },
      { topic: 'databases', action: 'schema', database: 'shop', requestId: 'b' },
      { topic: 'databases', action: 'query', database: 'shop', requestId: 'c', query },
      { topic: 'databases', action: 'run', database: 'shop', requestId: 'd', sql: 'SELECT 1', returnsRows: true },
      { topic: 'databases', action: 'updateCell', database: 'shop', requestId: 'e', row: 'r1', column: 'status', value: null },
      { topic: 'databases', action: 'insertRow', database: 'shop', requestId: 'f', object: 'orders', cells: [{ column: 'id', value: null }] },
      { topic: 'databases', action: 'deleteRow', database: 'shop', requestId: 'g', row: 'r1' },
      { topic: 'databases', action: 'stats', database: 'shop', requestId: 'h', object: 'orders' },
      { topic: 'databases', action: 'export', database: 'shop', requestId: 'i', query, format: 'json' },
    ];
    for (const action of actions) runTopicAction(managers, action);
    expect(managers.database.browseCreate).toHaveBeenCalledWith('shop', 'a');
    expect(managers.database.browseSchema).toHaveBeenCalledWith('shop', 'b');
    expect(managers.database.browseQuery).toHaveBeenCalledWith('shop', 'c', query);
    expect(managers.database.browseRun).toHaveBeenCalledWith('shop', 'd', 'SELECT 1', true);
    expect(managers.database.browseUpdateCell).toHaveBeenCalledWith('shop', 'e', 'r1', 'status', null);
    expect(managers.database.browseInsertRow).toHaveBeenCalledWith('shop', 'f', 'orders', [{ column: 'id', value: null }]);
    expect(managers.database.browseDeleteRow).toHaveBeenCalledWith('shop', 'g', 'r1');
    expect(managers.database.browseExport).toHaveBeenCalledWith('shop', 'i', query, 'json');
  });

  // The request id is minted by the plugin and echoed by the host, and that round trip is the whole
  // addressing scheme: an answer stamped with an id of the host's own devising can never be matched
  // to the request that asked for it. Routing above proves each id reaches the manager; this proves
  // it survives the manager and comes back out on the answer.
  it('echoes the id the plugin minted back on the answer it produces', () => {
    const project = mkdtempSync(path.join(tmpdir(), 'janus-topics-'));
    initDbDir(project);
    const managers = { database: new DatabaseManager() } as unknown as Managers;
    try {
      runTopicAction(managers, { topic: 'databases', action: 'create', database: 'shop', requestId: 'plugin-1' });
      runTopicAction(managers, { topic: 'databases', action: 'schema', database: 'shop', requestId: 'plugin-2' });
      const results = managers.database.readView().results;
      expect(results.map((result) => result.requestId)).toEqual(['plugin-2', 'plugin-1']);
      expect(results[1]?.kind).toBe('schema');
    } finally {
      managers.database.closeAll();
      rmSync(project, { recursive: true, force: true });
    }
  });

  it('records one refusal under the plugin request id when the remote session is gone', () => {
    const { managers } = makeManagers();
    runTopicAction(managers, {
      topic: 'databases', action: 'schema', database: 'memory', requestId: 'remote-1',
      remote: { session: 'session-1', process: 'r1', request: 'remote-1' },
    });

    expect(managers.database.browseRecord).toHaveBeenCalledExactlyOnceWith({
      kind: 'schema', requestId: 'remote-1', database: 'memory', objects: [], error: 'Remote connection unavailable.',
    });
    expect(managers.database.browseSchema).not.toHaveBeenCalled();
  });

  function remoteReplyFixture(result: DatabaseResultView, staged = false) {
    const { managers } = makeManagers();
    const reply = staged ? { result, stagedPath: true } : { result };
    const requestSql = vi.fn(async () => reply);
    vi.mocked(managers.remote.entryForSession).mockReturnValue({ channel: { requestSql } } as never);
    return { managers, requestSql };
  }

  it('withholds the far-host path from a remote export reply', async () => {
    const { managers, requestSql } = remoteReplyFixture({
      kind: 'export', requestId: 'remote-1', database: 'memory',
      path: '/srv/ws/orders.csv', name: 'orders.csv', size: '12 B', rows: 2,
    });

    runTopicAction(managers, {
      topic: 'databases', action: 'export', database: 'memory', requestId: 'remote-1',
      query: { object: 'orders', filters: [], order: [], limit: 100, offset: 0 }, format: 'csv',
      remote: { session: 'session-1', process: 'r1', request: 'remote-1' },
    });

    await vi.waitFor(() => expect(managers.database.browseRecord).toHaveBeenCalledOnce());
    expect(requestSql).toHaveBeenCalledExactlyOnceWith(
      { session: 'session-1', process: 'r1', request: 'remote-1' },
      'memory',
      { action: 'export', query: { object: 'orders', filters: [], order: [], limit: 100, offset: 0 }, format: 'csv' },
    );
    expect(managers.database.browseRecord).toHaveBeenCalledExactlyOnceWith({
      kind: 'export', requestId: 'remote-1', database: 'memory',
      path: '', name: 'orders.csv', size: '12 B', rows: 2,
    });
    expect(JSON.stringify(vi.mocked(managers.database.browseRecord).mock.calls[0]?.[0]))
      .not.toContain('/srv/ws/orders.csv');
  });

  it('withholds the far-host file from a remote console result', async () => {
    const { managers } = remoteReplyFixture({
      kind: 'query', requestId: 'remote-2', database: 'memory',
      grid: {
        sql: 'SELECT 1', parameters: [], columns: ['n'], rows: [],
        total: 0, unfilteredTotal: 0, offset: 0, limit: 100, order: [],
      },
      report: { text: 'Query returned 0 rows.', file: '/srv/ws/result.txt' },
    });

    runTopicAction(managers, {
      topic: 'databases', action: 'query', database: 'memory', requestId: 'remote-2',
      query: { object: 'orders', filters: [], order: [], limit: 100, offset: 0 },
      remote: { session: 'session-1', process: 'r1', request: 'remote-2' },
    });

    await vi.waitFor(() => expect(managers.database.browseRecord).toHaveBeenCalledOnce());
    const result = vi.mocked(managers.database.browseRecord).mock.calls[0]?.[0];
    expect(result).toMatchObject({
      kind: 'query', requestId: 'remote-2',
      report: { text: 'Query returned 0 rows.', file: '' },
    });
    expect(JSON.stringify(result)).not.toContain('/srv/ws/result.txt');
  });

  it('publishes the locally staged export path from a completed remote export', async () => {
    const staged = path.join(tmpdir(), 'janus-topics-export', 'orders.csv');
    const { managers } = remoteReplyFixture({
      kind: 'export', requestId: 'remote-3', database: 'memory',
      path: staged, name: 'orders.csv', size: '12 B', rows: 2,
    }, true);

    runTopicAction(managers, {
      topic: 'databases', action: 'export', database: 'memory', requestId: 'remote-3',
      query: { object: 'orders', filters: [], order: [], limit: 100, offset: 0 }, format: 'csv',
      remote: { session: 'session-1', process: 'r1', request: 'remote-3' },
    });

    await vi.waitFor(() => expect(managers.database.browseRecord).toHaveBeenCalledOnce());
    expect(managers.database.browseRecord).toHaveBeenCalledExactlyOnceWith({
      kind: 'export', requestId: 'remote-3', database: 'memory',
      path: staged, name: 'orders.csv', size: '12 B', rows: 2,
    });
  });

  it('publishes the locally staged console result file that the notification links to', async () => {
    const staged = path.join(tmpdir(), 'janus-topics-console', 'result.txt');
    const { managers } = remoteReplyFixture({
      kind: 'query', requestId: 'remote-4', database: 'memory',
      grid: {
        sql: 'SELECT 1', parameters: [], columns: ['n'], rows: [],
        total: 0, unfilteredTotal: 0, offset: 0, limit: 100, order: [],
      },
      report: { text: 'Query returned 0 rows.', file: staged },
    }, true);

    runTopicAction(managers, {
      topic: 'databases', action: 'query', database: 'memory', requestId: 'remote-4',
      query: { object: 'orders', filters: [], order: [], limit: 100, offset: 0 },
      remote: { session: 'session-1', process: 'r1', request: 'remote-4' },
    });

    await vi.waitFor(() => expect(managers.database.browseRecord).toHaveBeenCalledOnce());
    expect(managers.database.browseRecord).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      kind: 'query', requestId: 'remote-4',
      report: { text: 'Query returned 0 rows.', file: staged },
    }));
  });

  it('subscribes to the databases change signal rather than the state broadcast', () => {
    const { managers } = makeManagers();
    const fire = vi.fn();
    const subscription = subscribeTopic(managers, 'databases', fire);
    messageBus.emit('databases', { type: 'changed' });
    expect(fire).toHaveBeenCalledTimes(1);
    subscription.unsubscribe();
  });

  // An action is fire-and-forget, so the emit after it is the whole of how an answer gets back to
  // the plugin that asked. Without it a request would be issued and never heard from again.
  it('emits the change signal once per action, whatever the action was', () => {
    const { managers } = makeManagers();
    const fire = vi.fn();
    const subscription = subscribeTopic(managers, 'databases', fire);
    runTopicAction(managers, { topic: 'databases', action: 'schema', database: 'shop', requestId: 'a' });
    runTopicAction(managers, {
      topic: 'databases', action: 'query', database: 'shop', requestId: 'b',
      query: { object: 'orders', filters: [], order: [], limit: 100, offset: 0 },
    });
    expect(fire).toHaveBeenCalledTimes(2);
    subscription.unsubscribe();
  });

  it('refuses a databases action when the plugin did not declare the topic', () => {
    const { managers } = makeManagers();
    const capabilities = contextFor(managers, ['topicAction'], []);
    expect(() => capabilities.topicAction({
      topic: 'databases', action: 'schema', database: 'shop', requestId: 'a',
    })).toThrow('used topic "databases" without declaring it');
    expect(managers.database.browseSchema).not.toHaveBeenCalled();
  });

  it('gives a disabled plugin the topic own zero value rather than an array it never declared', () => {
    const { managers } = makeManagers();
    const capabilities = createPluginContext(
      managers,
      declaration(['topicData'], ['databases']),
      { isPayload: () => true, intent: () => null, opener: { inline: () => {}, external: () => {} } },
      origin,
      () => false,
    );
    expect(capabilities.topicData('databases')).toEqual({ databases: [], results: [], lastOpened: null });
  });
});

describe('the sessions topic source', () => {
  it('reads the manager\'s row view', () => {
    const { managers } = makeManagers();
    expect(readTopicData(managers, 'sessions')).toEqual(SESSION_ROWS);
  });

  it('subscribes to the sessions change signal rather than the state broadcast', () => {
    const { managers } = makeManagers();
    const fire = vi.fn();
    const subscription = subscribeTopic(managers, 'sessions', fire);
    messageBus.emit('sessions', { type: 'changed' });
    expect(fire).toHaveBeenCalledTimes(1);
    subscription.unsubscribe();
  });

  // What makes an open list live rather than merely correct at the moment it was drawn: the channel
  // lifecycle raises the same signal the row actions do, so a launch, a join, or a lost transport
  // reaches the tab without anyone pressing Refresh.
  it('fires for a channel lifecycle signal, not only for a row action', () => {
    const { managers } = makeManagers();
    const fire = vi.fn();
    const subscription = subscribeTopic(managers, 'sessions', fire);
    emitSessionsChanged();
    expect(fire).toHaveBeenCalledTimes(1);
    subscription.unsubscribe();
  });

  it.each([
    { action: { topic: 'sessions', action: 'detach', label: 'claude' }, method: 'detach' },
    { action: { topic: 'sessions', action: 'focus', label: 'claude' }, method: 'focus' },
    { action: { topic: 'sessions', action: 'close', label: 'bekir' }, method: 'close' },
    { action: { topic: 'sessions', action: 'attach', session: 'session-1' }, method: 'attach' },
    { action: { topic: 'sessions', action: 'terminate', session: 'session-1' }, method: 'terminate' },
    { action: { topic: 'sessions', action: 'forget', session: 'session-1' }, method: 'forget' },
  ] as const)('routes $method to the manager', ({ action, method }) => {
    const { managers } = makeManagers();
    runTopicAction(managers, action as TabPluginTopicAction);
    expect(managers.sessions[method]).toHaveBeenCalledOnce();
  });

  it('opens the workspace diff once for a live row offering diff', () => {
    const { managers } = makeManagers();
    runTopicAction(managers, { topic: 'sessions', action: 'diff', label: 'bekir' });
    expect(managers.plugins.openSibling).toHaveBeenCalledExactlyOnceWith('diff', { label: 'bekir', command: 'diff' });
  });

  it('refuses diff for a parked row that does not offer it', () => {
    const { managers } = makeManagers();
    runTopicAction(managers, { topic: 'sessions', action: 'diff', label: 'parked' });
    expect(managers.plugins.openSibling).not.toHaveBeenCalled();
  });

  // Refresh re-reads local state and opens no ssh connection, so it needs no row to act on.
  it('routes refresh without naming any row', () => {
    const { managers } = makeManagers();
    runTopicAction(managers, { topic: 'sessions', action: 'refresh' });
    expect(managers.sessions.refresh).toHaveBeenCalledOnce();
  });

  // The narrowing `focusOwner` already applies, extended to every session verb: a plugin may act on
  // what the host agreed to show it, and on nothing else.
  it.each([
    { what: 'a tab the view does not hold', action: { topic: 'sessions', action: 'detach', label: 'ghost' }, method: 'detach' },
    { what: 'a tab the view does not hold', action: { topic: 'sessions', action: 'close', label: 'ghost' }, method: 'close' },
    { what: 'a session the view does not hold', action: { topic: 'sessions', action: 'attach', session: 'ghost' }, method: 'attach' },
    { what: 'a session the view does not hold', action: { topic: 'sessions', action: 'terminate', session: 'ghost' }, method: 'terminate' },
    { what: 'a session the view does not hold', action: { topic: 'sessions', action: 'forget', session: 'ghost' }, method: 'forget' },
  ] as const)('refuses $method naming $what', ({ action, method }) => {
    const { managers } = makeManagers();
    runTopicAction(managers, action as TabPluginTopicAction);
    expect(managers.sessions[method]).not.toHaveBeenCalled();
  });

  // Naming a row the view holds is not enough — the row has to offer the verb. A parked row's label
  // is a recorded name belonging to no live tab, so `close` on one used to reach whatever tab
  // happened to share it, even though that row offers only `attach`.
  it.each([
    { what: 'close on a parked row', action: { topic: 'sessions', action: 'close', label: 'parked' }, method: 'close' },
    { what: 'detach on a parked row', action: { topic: 'sessions', action: 'detach', label: 'parked' }, method: 'detach' },
    { what: 'close on a launching row', action: { topic: 'sessions', action: 'close', label: 'claude' }, method: 'close' },
    { what: 'detach on a joined row', action: { topic: 'sessions', action: 'detach', label: 'bekir' }, method: 'detach' },
  ] as const)('refuses $what, which that row does not offer', ({ action, method }) => {
    const { managers } = makeManagers();
    runTopicAction(managers, action as TabPluginTopicAction);
    expect(managers.sessions[method]).not.toHaveBeenCalled();
  });
});

describe('the tabs topic source', () => {
  it('reads the activity rows the host already computes', () => {
    const { managers } = makeManagers();
    expect(readTopicData(managers, 'tabs').map((row) => row.label)).toEqual(['janus', 'agent-1']);
  });

  // A rail click is navigation: the row's label is resolved to a tab and made active, which is also
  // the route that starts the unread dwell — so nothing client-side clears a badge.
  it('focuses the tab a row names', () => {
    const { managers, setActiveTab } = makeManagers();

    runTopicAction(managers, { topic: 'tabs', action: 'focus', label: 'agent-1' });

    expect(setActiveTab).toHaveBeenCalledWith(1);
  });

  // The closed-target case: a tab that closed between the click and its answer has no row to focus, and
  // the action does nothing rather than moving focus somewhere unintended.
  it('does nothing for a label with no open tab', () => {
    const { managers, setActiveTab } = makeManagers();
    expect(readTopicData(managers, 'tabs').some((tab) => tab.label === 'closed-tab')).toBe(false);

    runTopicAction(managers, { topic: 'tabs', action: 'focus', label: 'closed-tab' });

    expect(setActiveTab).not.toHaveBeenCalled();
  });
});

describe('the schedules topic source', () => {
  it('reads the aggregated rows the host already computes', () => {
    const { managers } = makeManagers();
    expect(readTopicData(managers, 'schedules')).toEqual(ROWS);
  });

  it('routes tab cancel and each owner\'s clear to that owner alone', () => {
    const { cancel, clearAll, clearSystem, managers } = makeManagers();

    runTopicAction(managers, { topic: 'schedules', action: 'cancel', tab: 'agent-1', id: 'fetch' });
    runTopicAction(managers, { topic: 'schedules', action: 'clear', owner: 'system' });
    expect(cancel).toHaveBeenCalledWith('agent-1', 'fetch');
    expect(clearSystem).toHaveBeenCalledOnce();
    expect(clearAll).not.toHaveBeenCalled();

    runTopicAction(managers, { topic: 'schedules', action: 'clear', owner: 'tab' });
    expect(clearAll).toHaveBeenCalledOnce();
    expect(clearSystem).toHaveBeenCalledOnce();
  });

  it('cancels one current system key and refuses stale keys or owner mismatches', () => {
    const systemRow: AggregatedScheduleView = {
      tab: 'system', id: 'build', spec: 'at 9am', next: 'later', recurring: false,
      command: 'script build', owner: 'system', key: 'key-a',
    };
    const fixture = makeManagers([systemRow]);
    fixture.systemRows.push({ id: 'build', key: 'key-a' }, { id: 'build', key: 'key-b' });

    runTopicAction(fixture.managers, {
      topic: 'schedules', action: 'cancel', tab: 'system', id: 'build', owner: 'system', key: 'key-a',
    });
    runTopicAction(fixture.managers, {
      topic: 'schedules', action: 'cancel', tab: 'system', id: 'build', owner: 'system', key: 'stale',
    });
    runTopicAction(fixture.managers, {
      topic: 'schedules', action: 'cancel', tab: 'system', id: 'build',
    });

    expect(fixture.cancelByKey).toHaveBeenCalledExactlyOnceWith('key-a');
  });

  it('returns a failed keyed-cancel save without changing the owner', () => {
    const systemRow: AggregatedScheduleView = {
      tab: 'system', id: 'build', spec: 'at 9am', next: 'later', recurring: false,
      command: 'script build', owner: 'system', key: 'key-a',
    };
    const fixture = makeManagers([systemRow]);
    fixture.systemRows.push({ id: 'build', key: 'key-a' });
    fixture.cancelByKey.mockReturnValue({ ok: false, error: 'could not save system schedules' } as never);

    expect(runTopicAction(fixture.managers, {
      topic: 'schedules', action: 'cancel', tab: 'system', id: 'build', owner: 'system', key: 'key-a',
    })).toBe('could not save system schedules');
    expect(fixture.cancelByKey).toHaveBeenCalledWith('key-a');
  });

  it('pauses and resumes one current recurring system key', () => {
    const systemRow: AggregatedScheduleView = {
      tab: 'system', id: 'build', spec: 'every 5m', next: 'later', recurring: true,
      command: 'script build', owner: 'system', key: 'key-a',
    };
    const fixture = makeManagers([systemRow]);

    expect(runTopicAction(fixture.managers, {
      topic: 'schedules', action: 'pause', tab: 'system', id: 'build', owner: 'system', key: 'key-a',
    })).toBeUndefined();
    expect(runTopicAction(fixture.managers, {
      topic: 'schedules', action: 'resume', tab: 'system', id: 'build', owner: 'system', key: 'key-a',
    })).toBeUndefined();
    expect(fixture.pauseByKey).toHaveBeenCalledExactlyOnceWith('key-a');
    expect(fixture.resumeByKey).toHaveBeenCalledExactlyOnceWith('key-a');
  });

  it('refuses pause and resume for a stale key or a one-shot row without calling the owner', () => {
    const recurring: AggregatedScheduleView = {
      tab: 'system', id: 'build', spec: 'every 5m', next: 'later', recurring: true,
      command: 'script build', owner: 'system', key: 'key-a',
    };
    const oneShot: AggregatedScheduleView = {
      tab: 'system', id: 'ping', spec: 'at 9am', next: 'later', recurring: false,
      command: 'script ping', owner: 'system', key: 'one-shot',
    };
    const fixture = makeManagers([recurring, oneShot]);

    for (const action of ['pause', 'resume'] as const) {
      expect(runTopicAction(fixture.managers, {
        topic: 'schedules', action, tab: 'system', id: 'build', owner: 'system', key: 'stale',
      })).toBeUndefined();
      expect(runTopicAction(fixture.managers, {
        topic: 'schedules', action, tab: 'system', id: 'ping', owner: 'system', key: 'one-shot',
      })).toBeUndefined();
    }
    expect(fixture.pauseByKey).not.toHaveBeenCalled();
    expect(fixture.resumeByKey).not.toHaveBeenCalled();
  });

  it('returns a failed pause or resume save through topicAction', () => {
    const systemRow: AggregatedScheduleView = {
      tab: 'system', id: 'build', spec: 'every 5m', next: 'later', recurring: true,
      command: 'script build', owner: 'system', key: 'key-a',
    };
    const fixture = makeManagers([systemRow]);
    fixture.pauseByKey.mockReturnValue({ ok: false, error: 'could not save system schedules' } as never);
    fixture.resumeByKey.mockReturnValue({ ok: false, error: 'could not save system schedules' } as never);

    expect(runTopicAction(fixture.managers, {
      topic: 'schedules', action: 'pause', tab: 'system', id: 'build', owner: 'system', key: 'key-a',
    })).toBe('could not save system schedules');
    expect(runTopicAction(fixture.managers, {
      topic: 'schedules', action: 'resume', tab: 'system', id: 'build', owner: 'system', key: 'key-a',
    })).toBe('could not save system schedules');
  });

  it('reports a failed system clear and leaves tab schedules untouched', () => {
    const fixture = makeManagers();
    fixture.clearSystem.mockReturnValue({ ok: false, error: 'could not save system schedules' } as never);

    expect(runTopicAction(fixture.managers, { topic: 'schedules', action: 'clear', owner: 'system' }))
      .toBe('could not save system schedules');
    expect(fixture.clearAll).not.toHaveBeenCalled();
  });

  it('focuses the tab a row belongs to', () => {
    const { managers, setActiveTab } = makeManagers();

    runTopicAction(managers, { topic: 'schedules', action: 'focusOwner', tab: 'agent-1' });

    expect(setActiveTab).toHaveBeenCalledWith(1);
  });

  // The narrowing that keeps `focusOwner` from being a focus-anything grant: a tab that owns no row
  // in the topic's own data is not something the plugin is showing, so it is not something it can
  // reach for.
  it('refuses to focus a tab that owns no row', () => {
    const { managers, setActiveTab } = makeManagers([]);

    runTopicAction(managers, { topic: 'schedules', action: 'focusOwner', tab: 'agent-1' });

    expect(setActiveTab).not.toHaveBeenCalled();
  });
});

describe('the runscripts topic source', () => {
  const projects: string[] = [];

  afterEach(() => {
    for (const project of projects) rmSync(project, { recursive: true, force: true });
    projects.length = 0;
  });

  function runscriptProject(names: string[], scheduled: { script: string }[] = []) {
    const root = mkdtempSync(path.join(tmpdir(), 'topics-runscripts-'));
    projects.push(root);
    const directory = path.join(root, '.janissary', 'scripts');
    if (names.length > 0) mkdirSync(directory, { recursive: true });
    for (const name of names) writeFileSync(path.join(directory, `${name}.rs`), 'echo hi\n');
    const { managers } = makeManagers();
    const scoped = {
      ...managers,
      tab: { ...managers.tab, launchDir: root },
      systemSchedule: { list: () => scheduled },
    } as unknown as Managers;
    return { root, directory, managers: scoped };
  }

  it('reads one row per runscript, sorted by name, with its schedule count and whether it is open', () => {
    const { directory, managers } = runscriptProject(['beta', 'alpha'], [{ script: 'alpha' }, { script: 'alpha' }]);
    managers.tab.tabs.push({
      label: 'editor', log: [], editor: { name: 'alpha.rs', path: path.join(directory, 'alpha.rs'), size: '1 B', url: '/open/1' },
    } as Tab);

    expect(readTopicData(managers, 'runscripts')).toEqual({
      rows: [
        { name: 'alpha', schedules: 2, open: true },
        { name: 'beta', schedules: 0, open: false },
      ],
    });
  });

  it('delivers each runscripts change signal to a subscriber', () => {
    const { managers } = makeManagers();
    const fire = vi.fn();
    const subscription = subscribeTopic(managers, 'runscripts', fire);
    messageBus.emit('runscripts', { type: 'changed' });
    expect(fire).toHaveBeenCalledTimes(1);
    subscription.unsubscribe();
  });

  it('routes a runscripts action to the runscript action module', () => {
    const { directory, managers } = runscriptProject(['deploy']);

    runTopicAction(managers, { topic: 'runscripts', action: 'delete', name: 'deploy', origin: 'janus' });

    expect(existsSync(path.join(directory, 'deploy.rs'))).toBe(false);
  });

  it('refuses a runscripts action when the plugin did not declare the topic', () => {
    const { root, managers } = runscriptProject([]);
    const capabilities = contextFor(managers, ['topicAction'], []);

    expect(() => capabilities.topicAction({ topic: 'runscripts', action: 'ensureDirectory', origin: 'janus' }))
      .toThrow('used topic "runscripts" without declaring it');
    expect(existsSync(path.join(root, '.janissary'))).toBe(false);
  });

  it('performs a runscripts action for a plugin that declared the topic', () => {
    const { root, managers } = runscriptProject([]);
    const capabilities = contextFor(managers, ['topicAction'], ['runscripts']);

    capabilities.topicAction({ topic: 'runscripts', action: 'ensureDirectory', origin: 'janus' });

    expect(existsSync(path.join(root, '.janissary', 'scripts'))).toBe(true);
  });
});

describe('the commands topic source', () => {
  const roots: string[] = [];

  afterEach(() => {
    for (const root of roots) rmSync(root, { recursive: true, force: true });
    roots.length = 0;
  });

  function commandsFixture(): {
    home: string; managers: Managers; root: string; settings: NativeCommandSettingsManager;
  } {
    const base = mkdtempSync(path.join(tmpdir(), 'topics-commands-'));
    roots.push(base);
    const root = path.join(base, 'project');
    const home = path.join(base, 'home');
    mkdirSync(root);
    mkdirSync(home);
    const settings = new NativeCommandSettingsManager(root, home);
    const { managers } = makeManagers();
    const scoped = { ...managers, nativeCommandSettings: settings } as unknown as Managers;
    return { home, managers: scoped, root, settings };
  }

  function put(file: string, content: string): void {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, content);
  }

  function snapshotOf(managers: Managers): CommandSettingsSnapshot {
    return readTopicData(managers, 'commands') as CommandSettingsSnapshot;
  }

  it('reads the current snapshot and declares an empty slice with no rows', () => {
    const { managers, settings } = commandsFixture();

    expect(readTopicData(managers, 'commands')).toBe(settings.current());
    expect(emptyTopicData('commands')).toEqual({ commands: [], source: 'default', path: '' });
  });

  it('re-reads the effective file on refresh, publishes once, and returns synchronously', () => {
    const { managers, root } = commandsFixture();
    put(path.join(root, '.janissary', 'commands.json'), '{"clear":{"enabled":false}}');
    const fire = vi.fn();
    const subscription = subscribeTopic(managers, 'commands', fire);
    try {
      const result = runTopicAction(managers, { topic: 'commands', action: 'refresh' });

      expect(result).toBeUndefined();
      expect(result).not.toBeInstanceOf(Promise);
      expect(fire).toHaveBeenCalledOnce();
      expect(snapshotOf(managers)).toMatchObject({ source: 'project' });
      expect(snapshotOf(managers).commands.find(({ name }) => name === 'clear')?.enabled).toBe(false);
    } finally {
      subscription.unsubscribe();
    }
  });

  it('fires once per publication and stops after unsubscribe', async () => {
    const { managers, settings } = commandsFixture();
    const fire = vi.fn();
    const subscription = subscribeTopic(managers, 'commands', fire);

    settings.refresh();
    expect(fire).toHaveBeenCalledTimes(1);
    await settings.edit({ name: 'clear', setting: { enabled: false } });
    expect(fire).toHaveBeenCalledTimes(2);

    subscription.unsubscribe();
    settings.refresh();
    expect(fire).toHaveBeenCalledTimes(2);
  });

  it('awaits one toggle, publishes the edited snapshot, and returns undefined', async () => {
    const { home, managers } = commandsFixture();
    const fire = vi.fn();
    const subscription = subscribeTopic(managers, 'commands', fire);
    try {
      const result = runTopicAction(managers, {
        topic: 'commands', action: 'set', name: 'clear', setting: 'enabled', value: false,
      });

      expect(result).toBeInstanceOf(Promise);
      await expect(result).resolves.toBeUndefined();
      expect(fire).toHaveBeenCalledOnce();
      const clear = snapshotOf(managers).commands.find(({ name }) => name === 'clear');
      expect(clear).toMatchObject({ enabled: false, effectiveEnabled: false });
      const persisted: unknown = JSON.parse(readFileSync(path.join(home, '.janissary', 'commands.json'), 'utf8'));
      expect(persisted).toHaveProperty('clear.enabled', false);
    } finally {
      subscription.unsubscribe();
    }
  });

  it('resolves the service refusal for an unknown command, an unusable file, and a failed write', async () => {
    const unknown = commandsFixture();
    await expect(runTopicAction(unknown.managers, {
      topic: 'commands', action: 'set', name: 'not-a-command', setting: 'enabled', value: false,
    })).resolves.toBe('Unknown application command: not-a-command.');
    await expect(runTopicAction(unknown.managers, {
      topic: 'commands', action: 'set', name: 'browser content extra', setting: 'enabled', value: false,
    })).resolves.toBe('Unknown application command: browser content extra.');
    await expect(runTopicAction(unknown.managers, {
      topic: 'commands', action: 'set', name: 'exit now', setting: 'agentAccess', value: false,
    })).resolves.toBe('Unknown application command: exit now.');

    const unusable = commandsFixture();
    const unusablePath = path.join(unusable.root, '.janissary', 'commands.json');
    put(unusablePath, '{ bad');
    await expect(runTopicAction(unusable.managers, {
      topic: 'commands', action: 'set', name: 'clear', setting: 'enabled', value: false,
    })).resolves.toBe(`commands.json at ${unusablePath} is unusable — fix the file before editing commands.`);

    const unwritable = commandsFixture();
    writeFileSync(path.join(unwritable.home, '.janissary'), '');
    await expect(runTopicAction(unwritable.managers, {
      topic: 'commands', action: 'set', name: 'clear', setting: 'enabled', value: false,
    })).resolves.toBe(`Could not write commands.json at ${path.join(unwritable.home, '.janissary', 'commands.json')}.`);
  });

  it('refuses agent access for a non-native command without calling edit', async () => {
    const { managers, settings } = commandsFixture();
    const edit = vi.spyOn(settings, 'edit');

    const result = runTopicAction(managers, {
      topic: 'commands', action: 'set', name: 'exit', setting: 'agentAccess', value: false,
    });

    expect(result).toBeInstanceOf(Promise);
    await expect(result).resolves.toBe('Not a native ACP command: close.');
    expect(edit).not.toHaveBeenCalled();
  });

  it('changes agent access on a native command', async () => {
    const { managers } = commandsFixture();

    await expect(runTopicAction(managers, {
      topic: 'commands', action: 'set', name: 'db sqlite list', setting: 'agentAccess', value: false,
    })).resolves.toBeUndefined();

    expect(snapshotOf(managers).commands.find(({ name }) => name === 'db sqlite list'))
      .toMatchObject({ agentAccess: false, effectiveAgentAccess: false });
  });

  it('refuses agent access for the parentless tts row without calling edit', async () => {
    const { managers, settings } = commandsFixture();
    const edit = vi.spyOn(settings, 'edit');

    const result = runTopicAction(managers, {
      topic: 'commands', action: 'set', name: 'tts', setting: 'agentAccess', value: false,
    });

    await expect(result).resolves.toBe('Not a native ACP command: tts.');
    expect(edit).not.toHaveBeenCalled();
  });

  it('changes agent access on the native tts text row', async () => {
    const { managers } = commandsFixture();

    await expect(runTopicAction(managers, {
      topic: 'commands', action: 'set', name: 'tts text', setting: 'agentAccess', value: false,
    })).resolves.toBeUndefined();

    expect(snapshotOf(managers).commands.find(({ name }) => name === 'tts text'))
      .toMatchObject({ agentAccess: false, effectiveAgentAccess: false });
  });

  it('gives a disabled plugin the empty slice and resolved no-ops without touching the manager', async () => {
    const { managers, settings } = commandsFixture();
    const refresh = vi.spyOn(settings, 'refresh');
    const edit = vi.spyOn(settings, 'edit');
    const capabilities = contextFor(managers, ['topicData', 'topicAction'], ['commands'], () => false);

    expect(capabilities.topicData('commands')).toEqual({ commands: [], source: 'default', path: '' });
    expect(capabilities.topicAction({ topic: 'commands', action: 'refresh' })).toBeUndefined();
    await expect(capabilities.topicAction({
      topic: 'commands', action: 'set', name: 'clear', setting: 'enabled', value: false,
    })).resolves.toBeUndefined();
    expect(refresh).not.toHaveBeenCalled();
    expect(edit).not.toHaveBeenCalled();
  });
});

describe('the topicData and topicAction capabilities', () => {
  it('hand a declared topic\'s current data to the plugin', () => {
    const { managers } = makeManagers();
    expect(contextFor(managers).topicData('schedules')).toEqual(ROWS);
  });

  it('perform a declared topic\'s named action', () => {
    const { clearAll, clearSystem, managers } = makeManagers();

    contextFor(managers).topicAction({ topic: 'schedules', action: 'clear', owner: 'tab' });
    expect(clearAll).toHaveBeenCalledOnce();
    expect(clearSystem).not.toHaveBeenCalled();

    contextFor(managers).topicAction({ topic: 'schedules', action: 'clear', owner: 'system' });
    expect(clearSystem).toHaveBeenCalledOnce();
    expect(clearAll).toHaveBeenCalledOnce();
  });

  it('returns a schedules persistence error through the topicAction capability', () => {
    const { clearSystem, managers } = makeManagers();
    clearSystem.mockReturnValue({ ok: false, error: 'could not save system schedules' } as never);

    expect(contextFor(managers).topicAction({ topic: 'schedules', action: 'clear', owner: 'system' }))
      .toBe('could not save system schedules');
  });

  it('keeps existing schedule and connection action results synchronous', () => {
    const { clearSystem, managers } = makeManagers();
    clearSystem.mockReturnValue({ ok: false, error: 'could not save system schedules' } as never);

    const scheduleResult = contextFor(managers).topicAction({
      topic: 'schedules', action: 'clear', owner: 'system',
    });
    const connectionResult = runTopicAction(managers, {
      topic: 'connections', action: 'load', id: 'missing',
    });

    expect(scheduleResult).toBe('could not save system schedules');
    expect(connectionResult).toBeUndefined();
    expect(scheduleResult).not.toBeInstanceOf(Promise);
    expect(connectionResult).not.toBeInstanceOf(Promise);
  });

  it('reads, subscribes to, and acts on the models topic', async () => {
    const { managers } = makeManagers();
    const view = {
      groups: [{ key: 'claude', heading: 'Anthropic', records: [{ id: 'sonnet', name: 'Sonnet' }] }],
      refreshing: true,
    };
    vi.mocked(managers.models.view).mockReturnValue(view);
    const fire = vi.fn();
    const subscription = subscribeTopic(managers, 'models', fire);
    try {
      expect(readTopicData(managers, 'models')).toEqual(view);
      expect(emptyTopicData('models')).toEqual({ groups: [], refreshing: false });
      messageBus.emit('models', { type: 'changed' });
      expect(fire).toHaveBeenCalledOnce();
    } finally {
      subscription.unsubscribe();
    }
    messageBus.emit('models', { type: 'changed' });
    expect(fire).toHaveBeenCalledOnce();

    const refresh = runTopicAction(managers, { topic: 'models', action: 'refresh' });
    expect(refresh).toBeUndefined();
    expect(managers.models.refresh).toHaveBeenCalledOnce();
    runTopicAction(managers, { topic: 'models', action: 'reload' });
    expect(managers.models.reload).toHaveBeenCalledOnce();

    const successfulDeletion = runTopicAction(managers, {
      topic: 'models', action: 'delete', harness: 'claude', id: 'sonnet',
    });
    await expect(successfulDeletion).resolves.toBeUndefined();

    vi.mocked(managers.models.delete).mockResolvedValueOnce('no model "claude gone"');
    const deletion = runTopicAction(managers, {
      topic: 'models', action: 'delete', harness: 'claude', id: 'gone',
    });
    expect(deletion).toBeInstanceOf(Promise);
    await expect(deletion).resolves.toBe('no model "claude gone"');
  });

  it('returns and awaits the Models Delete refusal through the declared topic capability', async () => {
    const { managers } = makeManagers();
    vi.mocked(managers.models.delete).mockResolvedValueOnce('no model "claude gone"');
    const capabilities = contextFor(managers, ['topicData', 'topicAction'], ['models']);

    await expect(capabilities.topicAction({
      topic: 'models', action: 'delete', harness: 'claude', id: 'gone',
    })).resolves.toBe('no model "claude gone"');
  });

  it('resolves a disabled plugin Models Delete without calling the manager', async () => {
    const { managers } = makeManagers();
    const action = { topic: 'models', action: 'delete', harness: 'claude', id: 'gone' } as const;
    const context = contextFor(managers, ['topicData', 'topicAction'], ['models'], () => false);

    await expect(context.topicAction(action)).resolves.toBeUndefined();
    expect(managers.models.delete).not.toHaveBeenCalled();
  });

  // Reaching for a topic the manifest never named is a plugin-authoring mistake, exactly like using
  // an undeclared capability, so it fails the same way rather than answering the caller.
  it('throw for a topic the declaration never named', () => {
    const { clearAll, managers } = makeManagers();
    const capabilities = contextFor(managers, ['topicData', 'topicAction'], []);
    const action: TabPluginTopicAction = { topic: 'schedules', action: 'clear', owner: 'tab' };

    expect(() => capabilities.topicData('schedules'))
      .toThrow('used topic "schedules" without declaring it');
    expect(() => { capabilities.topicAction(action); })
      .toThrow('used topic "schedules" without declaring it');
    expect(() => capabilities.topicData('models'))
      .toThrow('used topic "models" without declaring it');
    expect(() => capabilities.topicAction({
      topic: 'models', action: 'delete', harness: 'claude', id: 'gone',
    })).toThrow('used topic "models" without declaring it');
    expect(() => capabilities.topicData('commands'))
      .toThrow('used topic "commands" without declaring it');
    expect(() => capabilities.topicAction({
      topic: 'commands', action: 'set', name: 'clear', setting: 'enabled', value: false,
    })).toThrow('used topic "commands" without declaring it');
    expect(clearAll).not.toHaveBeenCalled();
  });

  it('throw when the capability itself was not declared', () => {
    const { managers } = makeManagers();
    const capabilities = contextFor(managers, []);

    expect(() => capabilities.topicData('schedules'))
      .toThrow('used capability "topicData" without declaring it');
    expect(() => { capabilities.topicAction({ topic: 'schedules', action: 'clear' }); })
      .toThrow('used capability "topicAction" without declaring it');
  });
});
