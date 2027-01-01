import { assert, describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createController, type Controller } from './controller.js';
import { seedRootTab, seedTestTab } from './tab/root-tab-test-fixture.js';
import { initGlobalHistory, globalCommands } from './global-history.js';
import { initProfileDir } from './profiles.js';
import { messageBus } from './bus.js';
import { rpcHandlers } from './message/handler.js';
import { ActivityLogger } from './activity-log/logger.js';
import { abbreviatePath } from './paths.js';
import { initDbDir, isConnectionOpen, closeAllConnections } from './connections.js';
import * as config from './config.js';
import { openNotificationsTab } from './notifications/tab.js';
import { spawnPty } from './pty.js';
import type { PtyHandlers } from './pty.js';
import { SHELL_NAME } from './shell/manager.js';
import type { BusEvent } from './bus.js';
import { openMonitorTab } from './monitor/window.js';
import { initHarnessCaptureDirectory } from './harness/capture/file.js';
import { UNREAD_DWELL_MS } from './tab/dwell.js';
import { createControllerAdapters } from './controller/create-adapters.js';
import { seedRecordHistory } from './acp-records/history-test-fixture.js';
import { readHostsFile } from './plugins/hosts/hosts-file.js';

// The external-open path shells out to the OS image viewer; stub it so tests never launch an app.
vi.mock('./openers/os-open.js', () => ({ didOsOpen: () => true }));
// Mock spawnPty so harness tests never spawn real processes.
vi.mock('./pty.js');
vi.mock('./acp-records/store.js', () => ({
  AcpRecordStore: class {
    scan = vi.fn(() => []);
    write = vi.fn();
    delete = vi.fn();
  },
}));

// Sinks that just count state emissions; no PTY/shell spawning is exercised here.
// Every controller the tests create is tracked and shut down after each test: shutdown() clears the
// module-global messageBus the controller wired onto, so one test's controller cannot stay listening
// under the next one's emissions (see the unshrunken-teardown blowup plan), and each started
// scheduler interval is stopped instead of piling one more onto the file's run.
const liveControllers: Controller[] = [];
const liveRoots: string[] = [];
const makeController = () => {
  let states = 0;
  const c = createController({ emitState: () => { states++; }, sendPty: () => {}, sendPtyExit: () => {} });
  seedRootTab(c.managers.tab);
  liveControllers.push(c);
  return { c, get states() { return states; } };
};

afterEach(async () => {
  await Promise.all(liveControllers.map((c) => c.shutdown()));
  liveControllers.length = 0;
  for (const root of liveRoots) rmSync(root, { recursive: true, force: true });
  liveRoots.length = 0;
});

const allText = (c: Controller) => c.view().flatMap((t) => t.bufferLines).map((l) => l.text).join('\n');
const connectionPluginTabs = (c: Controller) => c.view().filter((t) => t.view === 'plugin' && t.plugin?.id === 'connections');

describe('Controller rootDir', () => {
  it('preserves default-root semantics without recovering or pruning checkout history', async () => {
    const scratchRoot = path.join(import.meta.dirname, '../temp');
    mkdirSync(scratchRoot, { recursive: true });
    const checkout = mkdtempSync(path.join(scratchRoot, 'controller-checkout-'));
    const files = seedRecordHistory(checkout);
    const cwd = vi.spyOn(process, 'cwd').mockReturnValue(checkout);
    try {
      const { c } = makeController();
      expect(c.rootDir).toBe(checkout);
      expect(c.managers.tab.launchDir).toBe(checkout);
      expect(c.managers.acpRecords.rows()).toEqual([]);
      await c.shutdown();
      for (const [file, bytes] of files) expect(readFileSync(file, 'utf8')).toBe(bytes);
    } finally {
      try {
        await Promise.all(liveControllers.map((c) => c.shutdown()));
      } finally {
        cwd.mockRestore();
        rmSync(checkout, { recursive: true, force: true });
      }
    }
  });

  it('returns the constructor-supplied projectDir', () => {
    const c = createController({ emitState: () => {}, sendPty: () => {}, sendPtyExit: () => {} }, '/some/project');
    liveControllers.push(c);
    expect(c.rootDir).toBe('/some/project');
  });

  it('falls back to process.cwd() when projectDir is omitted', () => {
    const c = createController({ emitState: () => {}, sendPty: () => {}, sendPtyExit: () => {} });
    liveControllers.push(c);
    expect(c.rootDir).toBe(process.cwd());
  });
});

// The record's own completeness is a compile error now (see `src/controller/create-adapters.ts`),
// but nothing in the type system checks that `createController` actually attaches it to the
// instance. Walk the record's keys against the controller to pin that half.
describe('Controller adapter composition', () => {
  it('exposes every method the adapter record supplies', () => {
    const { c } = makeController();
    const names = Object.keys(createControllerAdapters(c.managers));
    const members = c as unknown as Record<string, unknown>;

    expect(names.length).toBeGreaterThan(0);
    expect(names.filter((name) => typeof members[name] !== 'function')).toEqual([]);
  });
});

describe('Controller', () => {
  it('routes a built-in with output into the transcript', () => {
    const { c } = makeController();
    c.dispatch('help');
    expect(c.view()[0].bufferLines.some((l) => l.type === 'markdown')).toBe(true);
  });

  it('clears the transcript with clear', () => {
    const { c } = makeController();
    c.dispatch('help');
    c.dispatch('clear');
    expect(c.view()[0].bufferLines).toHaveLength(0);
  });

  it('caps a tab transcript at transcriptMaxLines, dropping the oldest entries', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'janus-cap-'));
    mkdirSync(path.join(root, '.janissary'), { recursive: true });
    writeFileSync(path.join(root, '.janissary', 'config.json'), JSON.stringify({ transcriptMaxLines: 3 }));
    try {
      config.loadConfig(root);
      const { c } = makeController();
      // Each unclaimed command is dispatched from janus so the transcript entry goes to janus.
      for (let index = 0; index < 6; index++) { c.dispatch(`unknown-app-command foo${index}`); c.setActiveTab(0); }
      const janus = c.view().find((t) => t.label === 'janus')!;
      const buffer = janus.bufferLines.map((l) => l.text).join('\n');
      expect(buffer).not.toContain('foo0'); // oldest entries dropped beyond the 3-entry cap
      expect(buffer).not.toContain('foo2');
      expect(buffer).toContain('foo3');
      expect(buffer).toContain('foo5');
    } finally {
      config.loadConfig(mkdtempSync(path.join(tmpdir(), 'janus-cap-reset-'))); // restore the default cap for later tests
    }
  });

  it('attributes a SQLite connection only to the tab that opened it', () => {
    initDbDir(mkdtempSync(path.join(tmpdir(), 'janus-db-')));
    const { c } = makeController();
    seedTestTab(c.managers.tab, 'bob'); // focus moves to bob
    c.setActiveTab(0);
    c.dispatch('db sqlite create panel_db'); // runs on the active tab (janus)
    try {
      const janus = c.view().find((t) => t.label === 'janus')!;
      const bob = c.view().find((t) => t.label === 'bob')!;
      expect(janus.connections.some((x) => x.text === 'sqlite:panel_db')).toBe(true);
      expect(bob.connections.some((x) => x.text === 'sqlite:panel_db')).toBe(false);
    } finally {
      closeAllConnections();
    }
  });

  // Closing the last tab exits the way `quit` does; the shutdown that exit runs closes the connections.
  it('closes all SQLite connections in the shutdown that closing the last tab requests', () => {
    initDbDir(mkdtempSync(path.join(tmpdir(), 'janus-db2-')));
    let isExited = false;
    const c = createController({ emitState() {}, sendPty() {}, sendPtyExit() {}, exit() { isExited = true; } });
    seedRootTab(c.managers.tab);
    liveControllers.push(c);
    c.dispatch('db sqlite create lastdb');
    expect(isConnectionOpen('lastdb')).toBe(true);
    c.dispatch('close');
    expect(isExited).toBe(true);
    c.shutdown();
    expect(isConnectionOpen('lastdb')).toBe(false);
  });

  it('shutdown closes all SQLite connections (quit)', () => {
    initDbDir(mkdtempSync(path.join(tmpdir(), 'janus-db3-')));
    const { c } = makeController();
    c.dispatch('db sqlite create shutdb');
    expect(isConnectionOpen('shutdb')).toBe(true);
    c.shutdown();
    expect(isConnectionOpen('shutdb')).toBe(false);
  });

  it('shutdown invokes a disposer added to any registered manager', () => {
    const { c } = makeController();
    const dispose = vi.fn();
    c.managers.connection.dispose = dispose;

    c.shutdown();

    expect(dispose).toHaveBeenCalledOnce();
  });

  // Teardown follows the stated list, not the reverse of whatever order `createManagers` happened
  // to assign in. `remote` is assigned before `profile`, `connection`, `communication`, `command`,
  // `capture`, and `monitor`, so reverse-construction order would have disposed it ahead of `pty`.
  it('shutdown disposes in the declared order rather than reverse construction order', () => {
    const { c } = makeController();
    const disposed: string[] = [];
    for (const name of ['monitor', 'connection', 'pty', 'fileNavigator', 'acp', 'remote', 'tab'] as const) {
      c.managers[name].dispose = () => { disposed.push(name); };
    }

    c.shutdown();

    expect(disposed).toEqual(['monitor', 'connection', 'pty', 'fileNavigator', 'acp', 'remote', 'tab']);
  });

  it('rename sets a display alias without changing the label', () => {
    const { c } = makeController();
    c.dispatch('rename reviewer');
    expect(c.view()[0].label).toBe('janus');
    expect(c.view()[0].title).toBe('reviewer');
  });

  it('bare rename clears the alias', () => {
    const { c } = makeController();
    c.dispatch('rename reviewer');
    c.dispatch('rename');
    expect(c.view()[0].title).toBeUndefined();
  });

  it('truncates a rename to the 50-character rename cap', () => {
    const { c } = makeController();
    c.dispatch(`rename ${'a'.repeat(60)}`);
    expect(c.view()[0].title).toBe('a'.repeat(50));
  });

  it('records a fired scheduled command in the tab history (as if typed there)', () => {
    vi.useFakeTimers();
    try {
      const { c } = makeController(); // starts the 1s scheduler interval (fake)
      c.managers.schedule.start();
      c.dispatch('schedule t1 every 1m clear'); // recurring; first run ~60s out, no shell spawn
      vi.advanceTimersByTime(61_000); // let the scheduler tick fire it
      expect(c.view().find((t) => t.label === 'janus')!.cmdHistory).toContain('clear');
    } finally {
      vi.useRealTimers();
    }
  });

  it('quit asks the host to exit', () => {
    let isExited = false;
    const c = createController({ emitState() {}, sendPty() {}, sendPtyExit() {}, exit() { isExited = true; } });
    seedRootTab(c.managers.tab);
    liveControllers.push(c);
    c.dispatch('quit');
    expect(isExited).toBe(true);
  });

  it('exit is an alias of close — with other tabs open it closes the tab, not the host', () => {
    let isExited = false;
    const c = createController({ emitState() {}, sendPty() {}, sendPtyExit() {}, exit() { isExited = true; } });
    seedRootTab(c.managers.tab);
    liveControllers.push(c);
    seedTestTab(c.managers.tab, 'bob');
    c.setActiveTab(1);
    c.dispatch('exit');
    expect(isExited).toBe(false);
    expect(c.view().map((t) => t.label)).toEqual(['janus']);
  });

  it('close removes the active tab and its connections', () => {
    const { c } = makeController();
    seedTestTab(c.managers.tab, 'bob');
    c.setActiveTab(1);
    c.dispatch('close');
    expect(c.view().map((t) => t.label)).toEqual(['janus']);
  });

  // The wire names the tab by label and the server resolves it on receipt, so the close lands on
  // the tab the user acted on wherever the list has since placed it.
  it('closeTab closes the named tab rather than the one at any position', () => {
    const { c } = makeController();
    seedTestTab(c.managers.tab, 'bob');
    seedTestTab(c.managers.tab, 'carol');
    const before = c.view().map((t) => t.label);
    c.closeTab('bob');
    expect(c.view().map((t) => t.label)).toEqual(before.filter((label) => label !== 'bob'));
  });

  it('keeps tab removal and focus synchronous when resource release fails', async () => {
    const { c } = makeController();
    seedTestTab(c.managers.tab, 'bob');
    c.setActiveTab(1);
    c.managers.shell.closeTab = () => { throw new Error('shell release failed'); };

    const closing = c.managers.tab.closeTab(1);

    expect(c.view().map((tab) => tab.label)).toEqual(['janus']);
    expect(c.view()[c.managers.tab.activeTab].label).toBe('janus');
    await expect(closing).rejects.toThrow(AggregateError);
  });

  it('closeTab for a label no longer open closes nothing', () => {
    const { c } = makeController();
    seedTestTab(c.managers.tab, 'bob');
    const labels = c.view().map((t) => t.label);
    const active = c.managers.tab.activeTab;
    c.closeTab('nobody');
    expect(c.view().map((t) => t.label)).toEqual(labels);
    expect(c.managers.tab.activeTab).toBe(active);
  });

  it('closing the last tab quits the app', () => {
    let isExited = false;
    const c = createController({ emitState() {}, sendPty() {}, sendPtyExit() {}, exit() { isExited = true; } });
    seedRootTab(c.managers.tab);
    liveControllers.push(c);
    c.dispatch('close'); // only tab open -> behaves like quit
    expect(isExited).toBe(true);
  });

  it('closing the last non-docked tab quits the app even with a docked file navigator', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'janus-last-tab-'));
    let isExited = false;
    const c = createController({ emitState() {}, sendPty() {}, sendPtyExit() {}, exit() { isExited = true; } });
    seedRootTab(c.managers.tab);
    liveControllers.push(c);
    c.dispatch(`files left ${root}`);
    c.dispatch('close'); // close the active (janus) tab — only non-docked tab
    expect(isExited).toBe(true);
  });

  it('records transcript content in the activity log', () => {
    const al = new ActivityLogger(mkdtempSync(path.join(tmpdir(), 'janus-log-')));
    try {
      const { c } = makeController();
      c.dispatch('help');
      const files = readdirSync(ActivityLogger.logDir).filter((f) => f.endsWith('.json'));
      expect(files.length).toBe(1);
      const entries = readFileSync(path.join(ActivityLogger.logDir, files[0]), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
      // The command input and its output are logged as separate entries, each timestamped HH:MM:SS.mmm.
      expect(entries.some((entry) => entry.agent === 'janus' && entry.text === 'help')).toBe(true);
      expect(entries.length).toBeGreaterThanOrEqual(2);
      expect(entries.every((entry) => /^\d{2}:\d{2}:\d{2}\.\d{3}$/.test(entry.timestamp))).toBe(true);
    } finally {
      al.unsubscribe();
    }
  });

  it('reports an unknown harness without launching a PTY', () => {
    const { c } = makeController();
    c.dispatch('harness gemini');
    expect(allText(c)).toContain('Unknown harness');
  });

  it('treats a non-interactive hist as a no-op (the picker is client-side)', () => {
    const { c } = makeController();
    c.dispatch('hist');
    expect(allText(c)).toBe('');
  });

  it('tab-completes a filesystem path for shell commands', () => {
    const { c } = makeController(); // cwd is the repo root, which has README.md
    const res = c.complete('shell READ', 10);
    expect(res.newInput).toBe('shell README.md ');
  });

  it('hides disabled commands and native children from completion', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'janus-command-completion-'));
    mkdirSync(path.join(root, '.janissary'), { recursive: true });
    writeFileSync(
      path.join(root, '.janissary', 'commands.json'),
      JSON.stringify({ send: { enabled: false }, 'browser content': { enabled: false } }),
    );
    writeFileSync(path.join(root, 'report.txt'), '');
    const c = createController({ emitState: () => {}, sendPty: () => {}, sendPtyExit: () => {} }, root);
    seedRootTab(c.managers.tab);
    liveControllers.push(c);

    try {
      expect(c.complete('bro', 3).newInput).toBe('browser ');
      expect(c.complete('send jan', 8)).toEqual({ newInput: 'send jan', newCursor: 8, matches: [] });
      expect(c.complete('browser c', 9).newInput).toBe('browser close ');
      const guarded = 'browser content rep';
      expect(c.complete(guarded, guarded.length))
        .toEqual({ newInput: guarded, newCursor: guarded.length, matches: [] });
      expect(c.complete('tab mo', 6).newInput).toBe('tab move ');
    } finally {
      await c.shutdown();
      liveControllers.splice(liveControllers.indexOf(c), 1);
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('completes a tab target using the displayed title of an open editor', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'janus-tab-target-completion-'));
    writeFileSync(path.join(root, 'space name.txt'), 'sample text\n');
    const c = createController({ emitState: () => {}, sendPty: () => {}, sendPtyExit: () => {} }, root);
    seedRootTab(c.managers.tab);
    liveControllers.push(c);

    try {
      await c.managers.openFile.run('open space name.txt', 'janus');
      expect(c.managers.tab.tabs.find((tab) => tab.view === 'editor')?.title).toBe('space name.txt');
      c.setActiveTab(c.managers.tab.findIndex('janus'));

      const input = 'tab move "space';
      expect(c.complete(input, input.length).newInput).toBe('tab move "space name.txt" ');
    } finally {
      await c.shutdown();
      liveControllers.splice(liveControllers.indexOf(c), 1);
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('completes saved names from the project catalog ahead of the home catalog', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'janus-hosts-complete-'));
    const home = mkdtempSync(path.join(tmpdir(), 'janus-hosts-home-'));
    mkdirSync(path.join(root, '.janissary'), { recursive: true });
    mkdirSync(path.join(home, '.janissary'), { recursive: true });
    const projectFile = path.join(root, '.janissary', 'hosts.json');
    writeFileSync(projectFile, JSON.stringify({ Project: { destination: 'box.local' } }));
    writeFileSync(path.join(home, '.janissary', 'hosts.json'), JSON.stringify({ Home: { destination: 'box.local' } }));
    const priorHome = process.env.HOME;
    process.env.HOME = home;
    const c = createController({ emitState: () => {}, sendPty: () => {}, sendPtyExit: () => {} }, root);
    seedRootTab(c.managers.tab);
    liveControllers.push(c);

    try {
      expect(c.complete('ssh pro', 7).newInput).toBe('ssh Project ');
      expect(c.complete('ssh hom', 7).matches).toEqual([]);
      writeFileSync(projectFile, '{not json');
      expect(c.complete('ssh hom', 7).newInput).toBe('ssh Home ');
    } finally {
      process.env.HOME = priorHome;
      await c.shutdown();
      liveControllers.splice(liveControllers.indexOf(c), 1);
      rmSync(root, { recursive: true, force: true });
      rmSync(home, { recursive: true, force: true });
    }
  });

  it('offers no names and leaves notifications alone with an unusable effective file', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'janus-hosts-unusable-'));
    const home = mkdtempSync(path.join(tmpdir(), 'janus-hosts-home-'));
    mkdirSync(path.join(root, '.janissary'), { recursive: true });
    mkdirSync(path.join(home, '.janissary'), { recursive: true });
    writeFileSync(path.join(root, '.janissary', 'hosts.json'), '{not json');
    writeFileSync(path.join(home, '.janissary', 'hosts.json'), '{not json');
    const priorHome = process.env.HOME;
    process.env.HOME = home;
    const c = createController({ emitState: () => {}, sendPty: () => {}, sendPtyExit: () => {} }, root);
    seedRootTab(c.managers.tab);
    liveControllers.push(c);

    try {
      const notify = vi.fn();
      readHostsFile(root, home, notify);
      expect(notify).toHaveBeenCalledTimes(2);
      notify.mockClear();

      expect(c.complete('ssh la', 6).matches).toEqual([]);
      expect(notify).not.toHaveBeenCalled();
      readHostsFile(root, home, notify);
      expect(notify).not.toHaveBeenCalled();
    } finally {
      process.env.HOME = priorHome;
      await c.shutdown();
      liveControllers.splice(liveControllers.indexOf(c), 1);
      rmSync(root, { recursive: true, force: true });
      rmSync(home, { recursive: true, force: true });
    }
  });

  it('cycles via UI shortcuts', () => {
    const { c } = makeController();
    seedTestTab(c.managers.tab, 'bob');
    c.setActiveTab(0);
    expect(c.managers.tab.activeTab).toBe(0);
    c.moveTab(1);
    expect(c.managers.tab.activeTab).toBe(1);
  });

  it('reorders the active tab within its group, renumbering and following the move', () => {
    const { c } = makeController();
    seedTestTab(c.managers.tab, 'bob');
    seedTestTab(c.managers.tab, 'carol'); // all three share group 1; order: janus, bob, carol
    c.setActiveTab(2); // carol
    c.reorderTab(-1);
    expect(c.view().map((t) => t.label)).toEqual(['janus', 'carol', 'bob']);
    expect(c.view()[c.managers.tab.activeTab].label).toBe('carol'); // focus follows the moved tab
    expect(c.view().map((t) => t.number)).toEqual([1, 2, 3]); // renumbered by position
  });

  it('is a no-op when reordering past the strip edge', () => {
    const { c } = makeController();
    seedTestTab(c.managers.tab, 'bob');
    c.setActiveTab(0);
    c.reorderTab(-1); // janus is already leftmost
    expect(c.view().map((t) => t.label)).toEqual(['janus', 'bob']);
    expect(c.managers.tab.activeTab).toBe(0);
  });

  it('reorders a non-active tab to an absolute position and follows it', () => {
    const { c } = makeController();
    seedTestTab(c.managers.tab, 'bob');
    seedTestTab(c.managers.tab, 'carol');
    openMonitorTab(c.managers, 'reviewer', '#fff');
    c.reorderTabTo(1, 0);
    expect(c.view().map((tab) => tab.label)).toEqual(['bob', 'janus', 'carol', 'reviewer']);
    expect(c.view()[c.managers.tab.activeTab].label).toBe('bob');
    expect(c.view().map((tab) => tab.number)).toEqual([1, 2, 3, 4]);
  });

  it('reorders reporting tabs without changing action focus', () => {
    const { c } = makeController();
    seedTestTab(c.managers.tab, 'bob');
    const activeLabel = c.view()[c.managers.tab.activeTab].label;
    openMonitorTab(c.managers, 'reviewer', '#fff');
    openMonitorTab(c.managers, 'security', '#fff');
    c.reorderTabTo(3, 2);
    expect(c.view().map((tab) => tab.label)).toEqual(['janus', 'bob', 'security', 'reviewer']);
    expect(c.view()[c.managers.tab.activeTab].label).toBe(activeLabel);
  });

  it('adds, lists, and clears scheduled commands', () => {
    const { c } = makeController();
    c.dispatch('schedule nightly every 1h echo hi');
    expect(allText(c)).toContain('Scheduled nightly');
    c.dispatch('schedule list');
    expect(allText(c)).toContain('nightly');
    c.dispatch('schedule clear');
    expect(allText(c)).toContain('Cleared 1 scheduled command');
  });

  it('exposes schedule rows (and a connections array) in the tab view', () => {
    const { c } = makeController();
    c.dispatch('schedule nightly every 1h echo hi');
    const v = c.view()[c.managers.tab.activeTab];
    expect(v.schedule.map((s) => s.id)).toContain('nightly');
    expect(v.schedule[0].next).toBeTruthy();
    expect(Array.isArray(v.connections)).toBe(true);
  });

  it('lists connections (none open) and profiles (none)', async () => {
    initProfileDir(mkdtempSync(path.join(tmpdir(), 'janus-noprof-'))); // isolate from other tests' profiles
    const { c } = makeController();
    c.dispatch('connections list');
    await vi.waitFor(() => expect(allText(c)).toContain('No open connections.'));
    c.dispatch('profile list');
    expect(allText(c)).toContain('No profiles.');
  });

  it('opens and focuses a full generated multiword ACP title through both command names', async () => {
    const { c } = makeController();
    const root = c.managers.tab.tabs[0]!;
    const recordId = c.managers.acpRecords.begin({
      kind: 'acp', model: 'provider/model', ownerLabel: root.label, ownerName: root.label,
    });
    expect(c.managers.acpRecords.prompt(recordId, 'explain  this test')).toBe(true);
    expect(c.managers.acpRecords.answer(recordId, 'answer')).toBe(true);
    expect(c.managers.acpRecords.close(recordId, 'Closed')).toBe(true);

    c.dispatch('connection ACP: explain  this test');
    await vi.waitFor(() => expect(connectionPluginTabs(c)).toHaveLength(1));
    const opened = connectionPluginTabs(c)[0]!;
    expect(opened.title).toBe(`acp:${root.label}`);
    expect(c.managers.tab.tabs.find((tab) => tab.plugin?.instanceKey === recordId)).toBeDefined();
    expect(opened.plugin?.payload).toMatchObject({
      kind: 'connection',
      record: {
        id: recordId,
        title: 'ACP: explain  this test',
        status: 'Closed',
        window: {
          totalBlocks: 1,
          offset: 0,
          hasOlder: false,
          blocks: [expect.objectContaining({ prompt: 'explain  this test', answer: 'answer' })],
        },
      },
    });

    c.setActiveTab(0);
    c.dispatch('connections ACP: explain  this test');
    await vi.waitFor(() => expect(c.managers.tab.tabs[c.managers.tab.activeTab]?.plugin?.instanceKey).toBe(recordId));
    expect(connectionPluginTabs(c)).toHaveLength(1);

    c.setActiveTab(0);
    c.dispatch('connection no such generated title exists');
    await vi.waitFor(() => expect(allText(c)).toContain('No connection matching "no such generated title exists".'));
    expect(c.managers.plugins.statusFor('connections')?.state).toBe('active');
  });

  it('shows SQLite rows as global and opens and closes them app-wide', async () => {
    const scratch = mkdtempSync(path.join(tmpdir(), 'janus-connections-global-'));
    initDbDir(scratch);
    const { c } = makeController();
    try {
      seedTestTab(c.managers.tab, 'second');
      seedTestTab(c.managers.tab, 'third');
      c.setActiveTab(c.managers.tab.findIndex('second'));
      c.dispatch('db sqlite create shared');
      c.setActiveTab(c.managers.tab.findIndex('third'));
      c.dispatch('db sqlite query shared "select 1"');
      expect(isConnectionOpen('shared')).toBe(true);

      const second = c.managers.tab.byLabel('second')!;
      const third = c.managers.tab.byLabel('third')!;
      const expectedActivity = Math.max(second.runtime?.lastActivity ?? 0, third.runtime?.lastActivity ?? 0);

      c.setActiveTab(0);
      c.dispatch('connections');
      await vi.waitFor(() => expect(connectionPluginTabs(c)).toHaveLength(1));
      const listLabel = connectionPluginTabs(c)[0]!.label;
      const listRows = () => {
        const payload = connectionPluginTabs(c)[0]?.plugin?.payload as { rows: Array<Record<string, unknown>> } | undefined;
        return payload?.rows ?? [];
      };
      const sqliteRow = () => listRows().find(
        (row) => row.type === 'live' && row.kind === 'sqlite' && row.id === 'shared',
      );

      await vi.waitFor(() => expect(sqliteRow()).toMatchObject({
        display: 'sqlite:shared', ownerName: 'global', ownerLabel: 'second', focusTarget: 'second',
      }));
      expect(listRows().filter((row) => row.type === 'live' && row.kind === 'sqlite')).toHaveLength(1);
      expect(sqliteRow()).toMatchObject({ orderingTimestamp: expectedActivity });

      await c.pluginIntent(listLabel, 'open', { kind: 'sqlite', id: 'shared', ownerLabel: 'second' });
      expect(c.managers.tab.cur().label).toBe('second');

      c.setActiveTab(0);
      c.dispatch('connection sqlite:shared');
      await vi.waitFor(() => expect(c.managers.tab.cur().label).toBe('second'));

      c.setActiveTab(0);
      c.dispatch('close second');
      await vi.waitFor(() => expect(c.managers.tab.byLabel('second')).toBeUndefined());
      c.setActiveTab(0);
      c.dispatch('close third');
      await vi.waitFor(() => expect(c.managers.tab.byLabel('third')).toBeUndefined());
      expect(isConnectionOpen('shared')).toBe(true);

      await vi.waitFor(() => expect(sqliteRow()).toMatchObject({ ownerName: 'global', ownerLabel: '' }));
      expect(sqliteRow()).not.toHaveProperty('focusTarget');
      const activeAfterCloses = c.managers.tab.activeTab;
      await c.pluginIntent(listLabel, 'open', { kind: 'sqlite', id: 'shared', ownerLabel: '' });
      expect(c.managers.tab.activeTab).toBe(activeAfterCloses);

      await c.pluginIntent(listLabel, 'close', { kind: 'sqlite', id: 'shared', ownerLabel: '' });
      await vi.waitFor(() => expect(isConnectionOpen('shared')).toBe(false));
      expect(c.managers.notifications.all.some(
        (entry) => entry.event === 'connection-closed' && entry.message === 'Closed connection sqlite:shared.',
      )).toBe(true);
      expect(c.managers.notifications.all.some(
        (entry) => entry.event === 'connection-close-failed' && entry.message.includes('sqlite:shared'),
      )).toBe(false);

      c.setActiveTab(0);
      c.dispatch('db sqlite query shared "select 1"');
      seedTestTab(c.managers.tab, 'fourth');
      c.dispatch('connections close sqlite:shared');
      await vi.waitFor(() => expect(isConnectionOpen('shared')).toBe(false));
      expect(c.managers.notifications.all.some(
        (entry) => entry.event === 'connection-closed'
          && entry.message === 'Closed connection sqlite:shared.' && entry.tabLabel === 'fourth',
      )).toBe(true);

      for (const tab of c.managers.tab.tabs) expect(c.managers.database.openDbs(tab.label)).toEqual([]);
      for (const tab of c.view()) expect(tab.connections.some((row) => row.text === 'sqlite:shared')).toBe(false);
    } finally {
      closeAllConnections();
      rmSync(scratch, { recursive: true, force: true });
    }
  });

  it('binds duplicate shell rows to their owning tab through the connections list', async () => {
    const { c } = makeController();
    seedTestTab(c.managers.tab, 'second');
    seedTestTab(c.managers.tab, 'third');
    vi.spyOn(c.managers.shell, 'has').mockImplementation((label) => label === 'second' || label === 'third');
    const closeTarget = vi.spyOn(c.managers.connection, 'closeTarget').mockResolvedValue();

    c.setActiveTab(0);
    c.dispatch('connections');
    await vi.waitFor(() => expect(connectionPluginTabs(c)).toHaveLength(1));
    const listLabel = connectionPluginTabs(c)[0]!.label;
    const listRows = () => {
      const payload = connectionPluginTabs(c)[0]?.plugin?.payload as { rows: Array<Record<string, unknown>> } | undefined;
      return payload?.rows ?? [];
    };
    const shellRows = () => listRows().filter(
      (row) => row.type === 'live' && row.kind === 'shell' && row.id === SHELL_NAME,
    );
    await vi.waitFor(() => expect(shellRows()).toHaveLength(2));

    await c.pluginIntent(listLabel, 'open', { kind: 'shell', id: SHELL_NAME, ownerLabel: 'second' });
    expect(c.managers.tab.cur().label).toBe('second');

    await c.pluginIntent(listLabel, 'close', { kind: 'shell', id: SHELL_NAME, ownerLabel: 'second' });
    expect(closeTarget).toHaveBeenCalledWith('shell', SHELL_NAME, 'second');
    expect(closeTarget).not.toHaveBeenCalledWith('shell', SHELL_NAME, 'third');
    expect(closeTarget).toHaveBeenCalledTimes(1);
    expect(c.managers.tab.byLabel('third')).toBeDefined();

    await expect(c.pluginIntent(listLabel, 'close', {
      kind: 'shell', id: SHELL_NAME, ownerLabel: 'invented',
    })).rejects.toThrow('invalid close payload');
    expect(closeTarget).toHaveBeenCalledTimes(1);
  });

  const flush = () => new Promise((r) => setTimeout(r, 0));

  it('handles browser commands without launching a browser', async () => {
    const { c } = makeController();
    c.dispatch('browser list'); // no browser launched -> "No browser windows."
    await flush();
    expect(allText(c)).toContain('No browser windows.');
  });

  it('reports usage for a malformed browser command (not the unported notice)', async () => {
    const { c } = makeController();
    c.dispatch('browser bogus');
    await flush();
    const text = allText(c);
    expect(text).toContain('Usage: browser');
    expect(text).not.toContain('not yet available');
  });
});

describe('Controller open command', () => {
  // Write a throwaway image file and return its absolute path.
  const temporaryImage = (name = 'pic.png') => {
    const file = path.join(mkdtempSync(path.join(tmpdir(), 'janus-open-')), name);
    writeFileSync(file, Buffer.alloc(10));
    return file;
  };

  // The image opener is a bundled tab plugin, so `open <image>` resolves through that plugin's
  // activation: the tab appears a turn of the event loop after `dispatch` returns.
  const imageTabs = (c: ReturnType<typeof makeController>['c']) =>
    c.view().filter((t) => t.view === 'plugin' && t.plugin?.id === 'image');

  it('open <image> creates a focused image tab titled with the file name', async () => {
    const file = temporaryImage();
    const { c } = makeController();
    c.dispatch(`open ${file}`);
    await vi.waitFor(() => expect(c.view()).toHaveLength(2));
    const img = c.view()[1];
    expect(img.view).toBe('plugin');
    expect(img.title).toBe('pic.png');
    expect(img.plugin?.id).toBe('image');
    expect(img.plugin?.payload).toMatchObject({ name: 'pic.png', path: file });
    expect(c.managers.tab.activeTab).toBe(1); // focus moves to the new image tab
  });

  it('gives each image tab a unique internal label while using the filename as display title', async () => {
    const { c } = makeController();
    c.dispatch(`open ${temporaryImage('a.png')}`);
    c.dispatch(`open ${temporaryImage('b.png')}`);
    await vi.waitFor(() => expect(imageTabs(c)).toHaveLength(2));
    const imgs = imageTabs(c);
    expect(new Set(imgs.map((t) => t.label)).size).toBe(2); // distinct labels
    expect(imgs.map((t) => t.title).toSorted((a, b) => (a ?? '').localeCompare(b ?? '')))
      .toEqual(['a.png', 'b.png']); // filenames as display names
  });

  it('open external <image> confirms without creating a tab', async () => {
    const { c } = makeController();
    c.dispatch(`open external ${temporaryImage()}`);
    await vi.waitFor(() => expect(allText(c)).toContain('Opening pic.png'));
    expect(c.view()).toHaveLength(1);
  });

  it('reports no opener for an unsupported file type in the notifications feed', () => {
    const file = temporaryImage('notes.xyz');
    const { c } = makeController();
    openNotificationsTab(c.managers);
    c.setActiveTab(c.view().findIndex((t) => t.label === 'janus'));
    c.dispatch(`open ${file}`);
    const feed = c.view().find((t) => t.view === 'notifications')!;
    expect(feed.bufferLines.map((l) => l.text).join('\n')).toContain('No opener for ".xyz" files');
    expect(c.view().find((t) => t.label === 'janus')!.bufferLines.map((l) => l.text).join('\n'))
      .not.toContain('No opener');
  });

  it('holds the unsupported-type report without opening a feed when none was open', () => {
    const file = temporaryImage('notes.xyz');
    const { c } = makeController();
    c.dispatch(`open ${file}`);
    expect(c.view().find((t) => t.view === 'notifications')).toBeUndefined();
    expect(c.managers.notifications.all.map((n) => n.message).join('\n'))
      .toContain('No opener for ".xyz" files');
  });

  it('reports a missing file before dispatching to an opener', () => {
    const { c } = makeController();
    c.dispatch('open /no/such/pic.png');
    expect(allText(c)).toContain('no such file');
    expect(c.view()).toHaveLength(1);
  });

  it('returns a missing-file open error in the dispatched command output', async () => {
    const { c } = makeController();
    const reply = await c.managers.command.dispatchLineWithOutput('janus', 'open /no/such/pic.png');
    expect(reply.dispatched).toBe(true);
    expect(reply.output).toContain('no such file');
  });

  it('returns an invalid-URL open error in the dispatched command output', async () => {
    const { c } = makeController();
    const reply = await c.managers.command.dispatchLineWithOutput('janus', 'open javascript:alert(1)');
    expect(reply.dispatched).toBe(true);
    expect(reply.output).toContain('invalid URL');
  });

  it('closeTab removes an image tab and unregisters its served file', async () => {
    const { c } = makeController();
    c.dispatch(`open ${temporaryImage()}`);
    await vi.waitFor(() => expect(c.view()).toHaveLength(2));
    const id = (c.view()[1].plugin!.payload as { url: string }).url.replace('/open/', '');
    expect(c.openFilePath(id)).toBeTruthy();
    c.closeTab(c.view()[1].label);
    expect(c.view().map((t) => t.label)).toEqual(['janus']);
    expect(c.openFilePath(id)).toBeUndefined();
  });

  it('reports which references are held by a plain-text editor tab', () => {
    const { c } = makeController();
    const markdown = path.join(tmpdir(), `controller-editor-${Date.now()}.md`);
    const editorUrl = c.managers.tab.registerFile(markdown);
    c.managers.tab.openEditorTab({ name: 'notes.md', path: markdown, size: '1 B', url: editorUrl });
    const pluginUrl = c.managers.tab.registerFile(path.join(tmpdir(), `controller-rendered-${Date.now()}.md`));

    expect(c.openFileIsEditor(editorUrl.slice('/open/'.length))).toBe(true);
    expect(c.openFileIsEditor(pluginUrl.slice('/open/'.length))).toBe(false);
  });

  // Create a temp directory with the given files and return its absolute path.
  const tmpDirWith = (names: string[]) => {
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-glob-'));
    for (const n of names) writeFileSync(path.join(dir, n), Buffer.alloc(5));
    return dir;
  };

  it('open <glob> expands via the shell and opens a tab per matching file', async () => {
    const dir = tmpDirWith(['a.png', 'b.png', 'c.png', 'notes.txt']);
    const { c } = makeController();
    c.dispatch(`open ${dir}/*.png`);
    await vi.waitFor(() => expect(imageTabs(c)).toHaveLength(3)); // the .txt is not matched by *.png
    expect(imageTabs(c).map((t) => (t.plugin!.payload as { name: string }).name)
      .toSorted((a, b) => a.localeCompare(b))).toEqual(['a.png', 'b.png', 'c.png']);
  });

  it('caps a wildcard open at 10 files and notes the overflow', async () => {
    const dir = tmpDirWith(Array.from({ length: 15 }, (_, index) => `f${index}.png`));
    const { c } = makeController();
    c.dispatch(`open ${dir}/*.png`);
    await vi.waitFor(() => expect(imageTabs(c)).toHaveLength(10));
    expect(allText(c)).toContain('first 10 of 15 matching files');
  });

  it('reports when a wildcard matches nothing', async () => {
    const dir = tmpDirWith([]);
    const { c } = makeController();
    c.dispatch(`open ${dir}/*.png`);
    await vi.waitFor(() => expect(allText(c)).toContain('no matching files'));
    expect(imageTabs(c)).toHaveLength(0);
  });
});

describe('Controller page tabs', () => {
  // The embedded page is a bundled tab plugin, so `open <url>` resolves through that plugin's
  // activation: the tab appears a turn of the event loop after `dispatch` returns.
  const pageTabs = (c: ReturnType<typeof makeController>['c']) =>
    c.view().filter((t) => t.view === 'plugin' && t.plugin?.id === 'page');

  it('open https URL creates a page tab titled with its root domain', async () => {
    const { c } = makeController();
    c.dispatch('open https://slashdot.org');
    await vi.waitFor(() => expect(pageTabs(c)).toHaveLength(1));
    const [page] = pageTabs(c);
    expect(page.title).toBe('slashdot.org');
    expect(page.plugin?.payload).toMatchObject({ url: 'https://slashdot.org/', domain: 'slashdot.org' });
  });

  it('open page <domain> creates a page tab (page keyword + bare domain)', async () => {
    const { c } = makeController();
    c.dispatch('open page slashdot.org');
    await vi.waitFor(() => expect(pageTabs(c)).toHaveLength(1));
    expect(pageTabs(c)[0].title).toBe('slashdot.org');
  });

  it('opens a second page tab for a second address, under its own label', async () => {
    const { c } = makeController();
    c.dispatch('open https://slashdot.org');
    c.dispatch('open https://example.com');
    await vi.waitFor(() => expect(pageTabs(c)).toHaveLength(2));
    const pages = pageTabs(c);
    expect(new Set(pages.map((t) => t.label)).size).toBe(2);
    expect(pages.map((t) => t.title).toSorted((a, b) => String(a).localeCompare(String(b))))
      .toEqual(['example.com', 'slashdot.org']);
  });

  // An address already open is the plugin's own instance key, so a second `open` focuses that tab
  // rather than embedding the same site twice.
  it('focuses the open tab when the same address is opened again', async () => {
    const { c } = makeController();
    c.dispatch('open https://slashdot.org');
    await vi.waitFor(() => expect(pageTabs(c)).toHaveLength(1));
    c.dispatch('open https://slashdot.org');
    await vi.waitFor(() => expect(c.managers.tab.activeTab).toBe(1));
    expect(pageTabs(c)).toHaveLength(1);
  });

  it('open external https URL confirms in transcript without creating a tab', async () => {
    const { c } = makeController();
    c.dispatch('open external https://x.com');
    await vi.waitFor(() => expect(allText(c)).toMatch(/x\.com/));
    expect(c.view()).toHaveLength(1);
  });

  it('close <label> closes the page tab from any tab', async () => {
    const { c } = makeController();
    c.dispatch('open https://slashdot.org');
    await vi.waitFor(() => expect(pageTabs(c)).toHaveLength(1));
    c.dispatch(`close ${pageTabs(c)[0].label}`);
    expect(pageTabs(c)).toHaveLength(0);
  });

  it('close <tabname> closes the named tab', () => {
    const { c } = makeController();
    seedTestTab(c.managers.tab, 'bob');
    expect(c.view().map((t) => t.label)).toContain('bob');
    c.dispatch('close bob');
    expect(c.view().map((t) => t.label)).toEqual(['janus']);
  });

  it('exit <tabname> closes the named tab (alias)', () => {
    const { c } = makeController();
    seedTestTab(c.managers.tab, 'bob');
    c.dispatch('exit bob');
    expect(c.view().map((t) => t.label)).toEqual(['janus']);
  });

  it('close <tabname> reports an error for an unknown tab name', () => {
    const { c } = makeController();
    c.dispatch('close nobody');
    expect(allText(c)).toContain('No tab named "nobody".');
  });

  it('close <tabname> is case-insensitive', () => {
    const { c } = makeController();
    seedTestTab(c.managers.tab, 'bob');
    c.dispatch('close BOB');
    expect(c.view().map((t) => t.label)).toEqual(['janus']);
  });

  // Plugin tab labels are reused as they free up, so the label a closed page released is the one the
  // next page takes — the property the old page numbering had.
  it('reuses a freed page label for the next page', async () => {
    const { c } = makeController();
    c.dispatch('open https://slashdot.org');
    await vi.waitFor(() => expect(pageTabs(c)).toHaveLength(1));
    const first = pageTabs(c)[0].label;
    c.dispatch(`close ${first}`);
    c.dispatch('open https://example.com');
    await vi.waitFor(() => expect(pageTabs(c)).toHaveLength(1));
    expect(pageTabs(c)[0].label).toBe(first);
    expect(pageTabs(c)[0].title).toBe('example.com');
  });

  it('open page with an invalid scheme reports an error', async () => {
    const { c } = makeController();
    c.dispatch('open page javascript:alert(1)');
    await vi.waitFor(() => expect(allText(c)).toContain('invalid URL'));
    expect(pageTabs(c)).toHaveLength(0);
  });

  it.each(['file:///etc/passwd', 'data:text/html,<b>x</b>', 'javascript:alert(1)'])(
    'open %s without the page keyword reports an invalid address, not a missing file',
    async (target) => {
      const { c } = makeController();
      const tabsBefore = c.view().length;
      c.dispatch(`open ${target}`);
      await vi.waitFor(() => expect(allText(c)).toContain(`open: invalid URL "${target}"`));
      expect(allText(c)).not.toContain('no such file');
      expect(c.view()).toHaveLength(tabsBefore);
    },
  );
});

describe('Controller harness view', () => {
  let capturedHandlers: PtyHandlers | null;
  let capturedKill: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    capturedHandlers = null;
    capturedKill = vi.fn();
    vi.mocked(spawnPty).mockClear();
    vi.mocked(spawnPty).mockImplementation((program, _command, _cwd, handlers) => {
      capturedHandlers = handlers;
      return { id: 'mock-pty-1', program, write: vi.fn(), resize: vi.fn(), kill: capturedKill };
    });
  });

  it('harness claude opens a harness view tab with view, title, status, and ptyId', () => {
    const { c } = makeController();
    c.dispatch('harness claude --no-workspace --no-auto-approve');
    const tab = c.view().find((t) => t.label === 'claude');
    expect(tab).toBeDefined();
    expect(tab!.view).toBe('harness');
    expect(tab!.title).toBe('claude');
    expect(tab!.harness?.status).toBe('running');
    expect(tab!.harness?.ptyId).toBe('mock-pty-1');
  });

  it('focuses the new harness tab', () => {
    const { c } = makeController();
    c.dispatch('harness claude --no-workspace --no-auto-approve');
    expect(c.view()[c.managers.tab.activeTab].label).toBe('claude');
  });

  it('harness opencode as quality opens a tab labeled quality running opencode', () => {
    const { c } = makeController();
    c.dispatch('harness opencode as quality --no-workspace');
    const tab = c.view().find((t) => t.label === 'quality');
    expect(tab).toBeDefined();
    expect(tab!.title).toBe('quality');
    expect(tab!.harness?.name).toBe('opencode');
  });

  it('a second harness claude gets a unique label', () => {
    vi.mocked(spawnPty)
      .mockImplementationOnce((program, _cmd, _cwd, handlers) => {
        capturedHandlers = handlers;
        return { id: 'mock-pty-1', program, write: vi.fn(), resize: vi.fn(), kill: vi.fn() };
      })
      .mockImplementationOnce((program, _cmd, _cwd, _handlers) => {
        return { id: 'mock-pty-2', program, write: vi.fn(), resize: vi.fn(), kill: vi.fn() };
      });
    const { c } = makeController();
    c.dispatch('harness claude --no-workspace --no-auto-approve');
    c.dispatch('harness claude --no-workspace --no-auto-approve');
    const labels = c.view().map((t) => t.label);
    expect(labels).toContain('claude');
    expect(labels).toContain('claude-2');
  });

  it('PTY exit closes the harness tab', () => {
    const { c } = makeController();
    c.dispatch('harness claude --no-workspace --no-auto-approve');
    expect(capturedHandlers).not.toBeNull();
    capturedHandlers!.onExit('mock-pty-1', 0);
    expect(c.view().map((t) => t.label)).not.toContain('claude');
  });

  it('closing a harness tab kills its PTY', () => {
    const { c } = makeController();
    c.dispatch('harness claude --no-workspace --no-auto-approve');
    c.closeTab('claude');
    expect(capturedKill).toHaveBeenCalledOnce();
    expect(c.view().map((t) => t.label)).not.toContain('claude');
  });

  it('harness claude opens with the tab marked busy', () => {
    const { c } = makeController();
    c.dispatch('harness claude --no-workspace --no-auto-approve');
    const tab = c.view().find((t) => t.label === 'claude');
    expect(tab!.busy).toBe(true);
  });

  it('closing a harness tab clears its busy flag', () => {
    const { c } = makeController();
    c.dispatch('harness claude --no-workspace --no-auto-approve');
    c.closeTab('claude');
    expect(c.managers.tab.isBusy('claude')).toBe(false);
  });

  it('unknown harness name produces an error in the transcript (not a tab)', () => {
    const { c } = makeController();
    c.dispatch('harness gemini');
    expect(allText(c)).toContain('Unknown harness');
    expect(c.view().map((t) => t.label)).not.toContain('gemini');
    expect(vi.mocked(spawnPty)).not.toHaveBeenCalled();
  });

  it('harness tab appears in the connections panel as terminal:<name>', () => {
    const { c } = makeController();
    c.dispatch('harness claude --no-workspace --no-auto-approve');
    const tab = c.view().find((t) => t.label === 'claude');
    expect(tab!.connections.some((r) => r.kind === 'terminal' && r.text.includes('claude'))).toBe(true);
  });

  it('records the harness command in the creator\'s transcript before the PTY spawns', () => {
    const { c } = makeController();
    vi.mocked(spawnPty).mockImplementationOnce((program, _command, _cwd, handlers) => {
      expect(allText(c)).toContain('harness claude');
      capturedHandlers = handlers;
      return { id: 'mock-pty-1', program, write: vi.fn(), resize: vi.fn(), kill: vi.fn() };
    });
    c.dispatch('harness claude --no-workspace --no-auto-approve');
    expect(allText(c)).toContain('harness claude');
  });
});

describe('Controller ssh tab', () => {
  let capturedHandlers: PtyHandlers | null;
  let capturedKill: ReturnType<typeof vi.fn>;
  let capturedCommand = '';

  beforeEach(() => {
    capturedHandlers = null;
    capturedKill = vi.fn();
    capturedCommand = '';
    vi.mocked(spawnPty).mockClear();
    vi.mocked(spawnPty).mockImplementation((program, command, _cwd, handlers) => {
      capturedHandlers = handlers;
      capturedCommand = command;
      return { id: 'mock-pty-1', program, write: vi.fn(), resize: vi.fn(), kill: capturedKill };
    });
  });

  it('ssh devbox opens a harness-view tab labeled devbox, running the verbatim command', () => {
    const { c } = makeController();
    c.dispatch('ssh devbox');
    const tab = c.view().find((t) => t.label === 'devbox');
    expect(tab).toBeDefined();
    expect(tab!.view).toBe('harness');
    expect(tab!.harness?.name).toBe('ssh');
    expect(tab!.harness?.destination).toBe('devbox');
    expect(capturedCommand).toBe('ssh devbox');
    expect(c.view()[c.managers.tab.activeTab].label).toBe('devbox');
  });

  it('view() for the ssh tab lists ssh:<destination> in connections and no terminal: row', () => {
    const { c } = makeController();
    c.dispatch('ssh devbox');
    const tab = c.view().find((t) => t.label === 'devbox')!;
    expect(tab.connections).toContainEqual({ text: 'ssh:devbox', kind: 'ssh' });
    expect(tab.connections.some((r) => r.kind === 'terminal')).toBe(false);
  });

  it('a second ssh devbox gets a unique label', () => {
    vi.mocked(spawnPty)
      .mockImplementationOnce((program, _command, _cwd, handlers) => {
        capturedHandlers = handlers;
        return { id: 'mock-pty-1', program, write: vi.fn(), resize: vi.fn(), kill: vi.fn() };
      })
      .mockImplementationOnce((program, _command, _cwd, _handlers) => {
        return { id: 'mock-pty-2', program, write: vi.fn(), resize: vi.fn(), kill: vi.fn() };
      });
    const { c } = makeController();
    c.dispatch('ssh devbox');
    c.dispatch('ssh devbox');
    const labels = c.view().map((t) => t.label);
    expect(labels).toContain('devbox');
    expect(labels).toContain('devbox-2');
  });

  it('PTY exit closes the ssh tab', () => {
    const { c } = makeController();
    c.dispatch('ssh devbox');
    expect(capturedHandlers).not.toBeNull();
    capturedHandlers!.onExit('mock-pty-1', 0);
    expect(c.view().map((t) => t.label)).not.toContain('devbox');
  });

  it('closing the ssh tab kills its PTY', () => {
    const { c } = makeController();
    c.dispatch('ssh devbox');
    c.closeTab('devbox');
    expect(capturedKill).toHaveBeenCalledOnce();
    expect(c.view().map((t) => t.label)).not.toContain('devbox');
  });

  it('connections close ssh:devbox from another tab kills the PTY', async () => {
    const { c } = makeController();
    c.dispatch('ssh devbox');
    c.setActiveTab(0); // dispatch from janus, not the ssh tab (which has no command bar)
    c.dispatch('connections close ssh:devbox');
    await vi.waitFor(() => expect(capturedKill).toHaveBeenCalledOnce());
  });

  it('registers a screen reader for the ssh PTY so the tab is monitorable', async () => {
    vi.useFakeTimers();
    const { c } = makeController();
    c.dispatch('ssh devbox');
    messageBus.emit('pty', { type: 'data', id: 'mock-pty-1', data: 'ssh screen' });
    await vi.advanceTimersByTimeAsync(1001);
    expect(c.managers.harness.latestScreenText('devbox')?.text).toBe('ssh screen');
    vi.useRealTimers();
  });

  it('ssh with no destination produces a usage error in the transcript (not a tab)', () => {
    const { c } = makeController();
    c.dispatch('ssh');
    expect(allText(c)).toContain('Usage');
    expect(c.view().map((t) => t.label)).not.toContain('ssh');
    expect(vi.mocked(spawnPty)).not.toHaveBeenCalled();
  });
});

describe('Controller send command', () => {
  beforeEach(() => {
    vi.mocked(spawnPty).mockClear();
    vi.mocked(spawnPty).mockImplementation((program, _command, _cwd, _handlers) => {
      return { id: 'mock-pty-1', program, write: vi.fn(), resize: vi.fn(), kill: vi.fn() };
    });
  });

  it('delivers text to a harness tab as a bracketed paste, followed by a separate Enter', async () => {
    const { c } = makeController();
    c.dispatch('harness claude --no-workspace --no-auto-approve');
    c.dispatch('send claude /standup');
    const pty = vi.mocked(spawnPty).mock.results[0].value as { write: ReturnType<typeof vi.fn> };
    expect(pty.write).toHaveBeenCalledWith('\u{1B}[200~/standup\u{1B}[201~');
    await vi.waitFor(() => expect(pty.write).toHaveBeenCalledWith('\r'));
  });

  it('errors when the target tab does not exist', () => {
    const { c } = makeController();
    c.dispatch('send nobody hi');
    expect(allText(c)).toContain('No tab named "nobody".');
  });

  it('errors when the target harness has exited', () => {
    const { c } = makeController();
    c.dispatch('harness claude --no-workspace --no-auto-approve');
    const tab = c.view().find((t) => t.label === 'claude')!;
    tab.harness!.status = 'exited';
    c.dispatch('send claude /standup');
    expect(allText(c)).toContain('is not a running harness');
  });

  it('composes with schedule: a fired scheduled send reaches the target without the comment marker', () => {
    vi.useFakeTimers();
    try {
      const { c } = makeController();
      c.managers.schedule.start();
      c.dispatch('harness claude --no-workspace --no-auto-approve');
      c.managers.tab.setActiveTab(0); // schedule owned by janus, not the harness tab it targets
      c.dispatch('schedule s1 every 1m send claude /standup');
      vi.advanceTimersByTime(61_050);
      const pty = vi.mocked(spawnPty).mock.results[0].value as { write: ReturnType<typeof vi.fn> };
      expect(pty.write).toHaveBeenCalledWith('\u{1B}[200~/standup\u{1B}[201~');
      expect(pty.write).toHaveBeenCalledWith('\r');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('Controller schedule in another tab', () => {
  beforeEach(() => {
    vi.mocked(spawnPty).mockClear();
    vi.mocked(spawnPty).mockImplementation((program, _command, _cwd, _handlers) => {
      return { id: 'mock-pty-1', program, write: vi.fn(), resize: vi.fn(), kill: vi.fn() };
    });
  });

  it('an `in <tab>` entry shows in the target tab view, not the issuing tab', () => {
    const { c } = makeController();
    seedTestTab(c.managers.tab, 'worker');
    c.setActiveTab(0);
    c.dispatch('schedule sweep in worker every 1h db vacuum');
    expect(c.view().find((t) => t.label === 'worker')!.schedule.map((s) => s.id)).toContain('sweep');
    expect(c.view().find((t) => t.label === 'janus')!.schedule).toHaveLength(0);
    expect(allText(c)).toContain('Scheduled sweep in worker');
  });

  it('submits the initial Claude prompt from a with clause once', () => {
    vi.useFakeTimers();
    try {
      const { c } = makeController();
      c.managers.schedule.start();
      c.dispatch('harness claude --no-workspace --no-auto-approve with /help');
      const pty = vi.mocked(spawnPty).mock.results[0].value as { write: ReturnType<typeof vi.fn> };
      vi.advanceTimersByTime(3000);
      expect(pty.write.mock.calls).toEqual([['\u{1B}[200~/help\u{1B}[201~'], ['\r']]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a schedule attached to a harness tab types the due command into its PTY', () => {
    vi.useFakeTimers();
    try {
      const { c } = makeController();
      c.managers.schedule.start();
      c.dispatch('harness claude --no-workspace --no-auto-approve');
      c.managers.tab.setActiveTab(0);
      c.dispatch('schedule standup in claude every 1m /standup');
      expect(c.view().find((t) => t.label === 'claude')!.schedule.map((s) => s.id)).toContain('standup');
      vi.advanceTimersByTime(61_050);
      const pty = vi.mocked(spawnPty).mock.results[0].value as { write: ReturnType<typeof vi.fn> };
      expect(pty.write).toHaveBeenCalledWith('\u{1B}[200~/standup\u{1B}[201~');
      expect(pty.write).toHaveBeenCalledWith('\r');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('Controller messageBus', () => {
  const collect = () => {
    const events: BusEvent[] = [];
    messageBus.on('transcript', ['entry:appended', 'entries:trimmed', 'tab:cleared', 'tab:removed'], (e) => { events.push(e); });
    return events;
  };

  it('emits entry:appended with correct tabLabel and entry when a command appends', () => {
    const { c } = makeController();
    const events = collect();
    c.dispatch('help');
    const appended = events.filter((e) => e.type === 'entry:appended');
    expect(appended.length).toBeGreaterThan(0);
    expect(appended[0].tabLabel).toBe('janus');
    expect(appended[0].type).toBe('entry:appended');
  });

  it('emitted entry:appended carries a tab reflecting the post-append log', () => {
    const { c } = makeController();
    const events = collect();
    c.dispatch('help');
    const appended = events.find((e) => e.type === 'entry:appended');
    assert(appended?.type === 'entry:appended', 'expected an entry:appended event');
    expect(appended.tab.log.length).toBeGreaterThan(0);
  });

  it('emits tab:cleared when the clear command runs', () => {
    const { c } = makeController();
    const events = collect();
    c.dispatch('help');
    c.dispatch('clear');
    expect(events.some((e) => e.type === 'tab:cleared' && e.tabLabel === 'janus')).toBe(true);
  });

  it('emits tab:removed when closeTab is called', () => {
    const { c } = makeController();
    seedTestTab(c.managers.tab, 'bob');
    const events = collect();
    c.closeTab('bob');
    expect(events.some((e) => e.type === 'tab:removed' && e.tabLabel === 'bob')).toBe(true);
  });

  it('emits entries:trimmed before entry:appended when cap is exceeded', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'janus-bus-cap-'));
    mkdirSync(path.join(root, '.janissary'), { recursive: true });
    writeFileSync(path.join(root, '.janissary', 'config.json'), JSON.stringify({ transcriptMaxLines: 3 }));
    try {
      config.loadConfig(root);
      const { c } = makeController();
      // `agent fooN` appended to the creator tab (janus) each time
      c.managers.tab.append('janus', { input: 'foo1', output: 'ready' });
      c.setActiveTab(0);
      c.managers.tab.append('janus', { input: 'foo2', output: 'ready' });
      c.setActiveTab(0);
      c.managers.tab.append('janus', { input: 'foo3', output: 'ready' });
      c.setActiveTab(0);
      const events: BusEvent[] = [];
      messageBus.on('transcript', ['entry:appended', 'entries:trimmed'], (e) => { events.push(e); });
      // 4th dispatch exceeds cap=3, triggering entries:trimmed then entry:appended
      c.managers.tab.append('janus', { input: 'foo4', output: 'ready' });
      const trimIdx = events.findIndex((e) => e.type === 'entries:trimmed');
      const appendIdx = events.findIndex((e) => e.type === 'entry:appended');
      expect(trimIdx).toBeGreaterThanOrEqual(0);
      expect(appendIdx).toBeGreaterThan(trimIdx);
    } finally {
      config.loadConfig(mkdtempSync(path.join(tmpdir(), 'janus-bus-cap-reset-')));
    }
  });

  it('existing controller tests are unaffected (no-subscriber safety)', () => {
    const { c } = makeController();
    // No subscriber — dispatch runs normally
    c.dispatch('help');
    expect(c.view()[0].bufferLines.some((l) => l.type === 'markdown')).toBe(true);
  });
});

describe('Controller unread badge', () => {
  it('append to a non-active tab sets hasUnread', () => {
    const { c } = makeController();
    seedTestTab(c.managers.tab, 'bob');
    c.setActiveTab(0);
    const bobIndex = c.view().findIndex((t) => t.label === 'bob');
    expect(c.managers.tab.activeTab).not.toBe(bobIndex);
    c.managers.tab.append('bob', { input: 'hello', output: 'world' });
    expect(c.view().find((t) => t.label === 'bob')!.hasUnread).toBe(true);
  });

  it('append to the active tab does not set hasUnread', () => {
    const { c } = makeController();
    c.managers.tab.append('janus', { input: 'test', output: 'out' });
    expect(c.view().find((t) => t.label === 'janus')!.hasUnread).toBe(false);
  });

  it('setActiveTab clears hasUnread on the newly active tab once it has been dwelled on', () => {
    vi.useFakeTimers();
    try {
      const { c } = makeController();
      seedTestTab(c.managers.tab, 'bob');
      c.setActiveTab(0);
      c.managers.tab.append('bob', { input: 'hello', output: 'world' });
      expect(c.view().find((t) => t.label === 'bob')!.hasUnread).toBe(true);
      const bobIndex = c.view().findIndex((t) => t.label === 'bob');
      c.managers.tab.setActiveTab(bobIndex);
      // A glance is not a read: selecting the tab starts its unread dwell rather than dropping the
      // badge, so a tab flicked through on the way to somewhere else keeps what it had to say.
      expect(c.view().find((t) => t.label === 'bob')!.hasUnread).toBe(true);
      vi.advanceTimersByTime(UNREAD_DWELL_MS);
      expect(c.view().find((t) => t.label === 'bob')!.hasUnread).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('finishRunning to a non-active tab sets hasUnread', () => {
    const { c } = makeController();
    seedTestTab(c.managers.tab, 'bob');
    c.setActiveTab(0);
    c.managers.tab.startRunning('bob', 'sleep 1');
    c.managers.tab.finishRunning('bob', 'done');
    expect(c.view().find((t) => t.label === 'bob')!.hasUnread).toBe(true);
  });

  it('dispatch records a global history entry with the tab label and strips comments', () => {
    initGlobalHistory(mkdtempSync(path.join(tmpdir(), 'janus-ghist-ctrl-')));
    const { c } = makeController();
    c.dispatch('echo hello ## scheduled ##');
    const commands = globalCommands();
    expect(commands).toContain('echo hello');
    expect(commands).not.toContain('echo hello ## scheduled ##');
  });
});

describe('Controller files tab', () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'janus-files-'));
  });

  it('files opens a new tab with view "files" and rows in view()', () => {
    mkdirSync(path.join(root, 'src'));
    writeFileSync(path.join(root, 'README.md'), '');
    const { c } = makeController();
    c.dispatch(`files ${root}`);
    const tab = c.view().find((t) => t.view === 'files');
    expect(tab).toBeDefined();
    expect(tab!.files?.root).toBe(abbreviatePath(root, { root: process.cwd() }));
    expect(tab!.files?.rows.map((r) => r.path)).toEqual(['..', 'src', 'README.md']);
  });

  it('errors into the transcript for a non-directory target, without opening a tab', () => {
    writeFileSync(path.join(root, 'file.txt'), '');
    const { c } = makeController();
    c.dispatch(`files ${path.join(root, 'file.txt')}`);
    expect(allText(c)).toContain('not a directory');
    expect(c.view().some((t) => t.view === 'files')).toBe(false);
  });

  it('fileNavigatorToggle RPC expands a directory row', () => {
    mkdirSync(path.join(root, 'src'));
    writeFileSync(path.join(root, 'src', 'index.ts'), '');
    const { c } = makeController();
    c.dispatch(`files ${root}`);
    const index = c.view().findIndex((t) => t.view === 'files');
    c.fileNavigatorToggle(c.view()[index].label, 'src');
    const tab = c.view()[index];
    expect(tab.files?.rows.some((r) => r.path === 'src/index.ts')).toBe(true);
  }, 30_000);

  it('expands only the requested tree when an earlier tab closes before the toggle arrives', () => {
    const { c } = makeController();
    liveRoots.push(root);
    for (const name of ['alpha', 'beta']) {
      const directory = path.join(root, name);
      mkdirSync(path.join(directory, 'src'), { recursive: true });
      writeFileSync(path.join(directory, 'src', `${name}.ts`), '');
      c.dispatch(`files ${directory}`);
    }
    seedTestTab(c.managers.tab, 'closing');
    c.reorderTabTo(c.managers.tab.findIndex('closing'), 0);
    const trees = c.view().filter((tab) => tab.view === 'files');
    expect(trees).toHaveLength(2);
    const [target, other] = trees;
    const position = c.view().findIndex((tab) => tab.label === target.label);
    c.closeTab('closing');
    expect(c.view()[position].label).toBe(other.label);
    rpcHandlers.fileNavigatorToggle(c, { label: target.label, path: 'src' }, () => {});

    const rows = (label: string) => c.view().find((tab) => tab.label === label)?.files?.rows.map((row) => row.path);
    expect(rows(target.label)).toEqual(['..', 'src', 'src/beta.ts']);
    expect(rows(other.label)).toEqual(['..', 'src']);
  });

  it('fileNavigatorCollapseAll RPC collapses every expanded directory', () => {
    mkdirSync(path.join(root, 'src'));
    writeFileSync(path.join(root, 'src', 'index.ts'), '');
    const { c } = makeController();
    c.dispatch(`files ${root}`);
    const index = c.view().findIndex((t) => t.view === 'files');
    c.fileNavigatorToggle(c.view()[index].label, 'src');
    c.fileNavigatorCollapseAll(c.view()[index].label);
    const tab = c.view()[index];
    expect(tab.files?.rows.some((r) => r.path === 'src/index.ts')).toBe(false);
  });

  it('fileNavigatorReroot RPC re-roots the tree to the parent directory', () => {
    mkdirSync(path.join(root, 'sub'));
    const { c } = makeController();
    c.dispatch(`files ${path.join(root, 'sub')}`);
    const index = c.view().findIndex((t) => t.view === 'files');
    c.fileNavigatorReroot(c.view()[index].label);
    const tab = c.view()[index];
    expect(tab.files?.root).toBe(abbreviatePath(root, { root: process.cwd() }));
    expect(tab.files?.rows.some((r) => r.path === 'sub')).toBe(true);
  });

  it('moveFileNavigatorItem RPC moves a file into a directory and rebuilds the tree', () => {
    mkdirSync(path.join(root, 'dest'));
    writeFileSync(path.join(root, 'notes.txt'), '');
    const { c } = makeController();
    c.dispatch(`files ${root}`);
    const index = c.view().findIndex((t) => t.view === 'files');
    c.moveFileNavigatorItem(c.view()[index].label, 'notes.txt', 'dest');
    const tab = c.view()[index];
    expect(tab.files?.rows.some((r) => r.path === 'notes.txt')).toBe(false);
  });

  it('moveFileNavigatorItem RPC on a label no open tab carries does nothing', () => {
    const { c } = makeController();
    c.dispatch(`files ${root}`);
    expect(() => c.moveFileNavigatorItem('gone', 'a', 'b')).not.toThrow();
  });

  it('deleteFileNavigatorItem RPC deletes a file and rebuilds the tree', () => {
    writeFileSync(path.join(root, 'notes.txt'), '');
    const { c } = makeController();
    c.dispatch(`files ${root}`);
    const index = c.view().findIndex((t) => t.view === 'files');
    c.deleteFileNavigatorItem(c.view()[index].label, 'notes.txt');
    const tab = c.view()[index];
    expect(tab.files?.rows.some((r) => r.path === 'notes.txt')).toBe(false);
  });

  it('deleteFileNavigatorItem RPC on a label no open tab carries does nothing', () => {
    const { c } = makeController();
    c.dispatch(`files ${root}`);
    expect(() => c.deleteFileNavigatorItem('gone', 'a')).not.toThrow();
  });

  it('fileNavigatorReroot RPC on a label no open tab carries does nothing', () => {
    const { c } = makeController();
    c.dispatch(`files ${root}`);
    expect(() => c.fileNavigatorReroot('gone')).not.toThrow();
  });

  it('closing a files tab disposes its watchers without throwing', () => {
    const { c } = makeController();
    c.dispatch(`files ${root}`);
    const { label } = c.view().find((t) => t.view === 'files')!;
    expect(() => c.closeTab(label)).not.toThrow();
    expect(c.view().some((t) => t.view === 'files')).toBe(false);
  });
});

describe('Controller sidebar docking', () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'janus-dock-'));
  });

  it('files left docks a new tab into the left sidebar without making it active', () => {
    const { c } = makeController();
    c.dispatch(`files left ${root}`);
    const index = c.view().findIndex((t) => t.view === 'files');
    expect(c.view()[index].dock).toBe('left');
    expect(c.managers.tab.activeTab).not.toBe(index);
  });

  it('setDock RPC docks an existing files tab into the right sidebar', () => {
    const { c } = makeController();
    c.dispatch(`files ${root}`);
    const index = c.view().findIndex((t) => t.view === 'files');
    c.setDock(index, 'right');
    expect(c.view()[index].dock).toBe('right');
  });

  it('docking into an occupied side displaces the previous occupant back to center', () => {
    const rootB = mkdtempSync(path.join(tmpdir(), 'janus-dock-b-'));
    const { c } = makeController();
    c.dispatch(`files left ${root}`);
    c.dispatch(`files left ${rootB}`);
    const shortened = abbreviatePath(root, { root: process.cwd() });
    const shortenedB = abbreviatePath(rootB, { root: process.cwd() });
    expect(c.view().find((t) => t.files?.root === shortened)?.dock).toBeUndefined();
    expect(c.view().find((t) => t.files?.root === shortenedB)?.dock).toBe('left');
  });

  it('bare files on a docked root undocks it to center and activates it', () => {
    const { c } = makeController();
    c.dispatch(`files left ${root}`);
    const index = c.view().findIndex((t) => t.view === 'files');
    c.dispatch(`files ${root}`);
    expect(c.view()[index].dock).toBeUndefined();
    expect(c.managers.tab.activeTab).toBe(index);
  });

  it('setActiveTab RPC undocks and selects the same full-array tab index', () => {
    const { c } = makeController();
    c.dispatch(`files left ${root}`);
    const index = c.view().findIndex((t) => t.view === 'files');
    const labels = c.view().map((tab) => tab.label);
    c.setActiveTab(index);
    expect(c.managers.tab.activeTab).toBe(index);
    expect(c.view()[index].dock).toBeUndefined();
    expect(c.view().map((tab) => tab.label)).toEqual(labels);
  });

  it('moveTab (next-tab cycling) skips a docked tab', () => {
    const { c } = makeController();
    c.dispatch(`agent bob`);
    c.dispatch(`files left ${root}`);
    c.setActiveTab(0); // janus
    c.moveTab(1);
    expect(c.view()[c.managers.tab.activeTab].dock).toBeUndefined();
  });

  it('closing a docked tab by its label works even though it is never active', () => {
    const { c } = makeController();
    c.dispatch(`files left ${root}`);
    const { label } = c.view().find((t) => t.view === 'files')!;
    expect(() => c.closeTab(label)).not.toThrow();
    expect(c.view().some((t) => t.view === 'files')).toBe(false);
  });
});

describe('Controller notifications command', () => {
  it('opens a singleton notifications tab and reuses it on a second invocation', () => {
    const { c } = makeController();
    c.dispatch('notifications');
    c.dispatch('notifications');
    expect(c.view().filter((t) => t.view === 'notifications')).toHaveLength(1);
  });

  it('notifications right docks the tab into the right sidebar', () => {
    const { c } = makeController();
    c.dispatch('notifications right');
    expect(c.view().find((t) => t.view === 'notifications')!.dock).toBe('right');
  });

  it('docking the notifications tab into a sidebar already holding a file navigator lets both share it', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'janus-notif-dock-'));
    const { c } = makeController();
    c.dispatch(`files right ${root}`);
    c.dispatch('notifications right');
    expect(c.view().find((t) => t.view === 'files')!.dock).toBe('right');
    expect(c.view().find((t) => t.view === 'notifications')!.dock).toBe('right');
  });

  it('docking a second file navigator into that side displaces only the prior file navigator, not the notifications tab', () => {
    const rootA = mkdtempSync(path.join(tmpdir(), 'janus-notif-dock-a-'));
    const rootB = mkdtempSync(path.join(tmpdir(), 'janus-notif-dock-b-'));
    const { c } = makeController();
    c.dispatch('notifications right');
    c.dispatch(`files right ${rootA}`);
    const shortenedA = abbreviatePath(rootA, { root: process.cwd() });
    const shortenedB = abbreviatePath(rootB, { root: process.cwd() });
    c.dispatch(`files right ${rootB}`);
    expect(c.view().find((t) => t.files?.root === shortenedA)?.dock).toBeUndefined();
    expect(c.view().find((t) => t.files?.root === shortenedB)?.dock).toBe('right');
    expect(c.view().find((t) => t.view === 'notifications')!.dock).toBe('right');
  });

  it('bare notifications on a docked tab undocks it to center and makes it active', () => {
    const { c } = makeController();
    c.dispatch('notifications left');
    c.dispatch('notifications');
    const index = c.view().findIndex((t) => t.view === 'notifications');
    expect(c.view()[index].dock).toBeUndefined();
    expect(c.managers.tab.activeTab).toBe(index);
  });
});

describe('Controller direct RPC delegators', () => {
  it('ptyInput/ptyResize/ptyKill/resize delegate to the pty manager without throwing on unknown ids', () => {
    const { c } = makeController();
    expect(() => c.ptyInput('ghost', 'x')).not.toThrow();
    expect(() => c.ptyResize('ghost', 10, 10)).not.toThrow();
    expect(() => c.ptyKill('ghost')).not.toThrow();
    expect(() => c.resize(100, 30)).not.toThrow();
  });

  it('renameTab RPC sets a display alias without changing the label', () => {
    const { c } = makeController();
    c.renameTab(0, 'reviewer');
    expect(c.view()[0].label).toBe('janus');
    expect(c.view()[0].title).toBe('reviewer');
  });

  it('runSuggestion RPC on an unknown id is a no-op', () => {
    const { c } = makeController();
    expect(() => c.runSuggestion('ghost')).not.toThrow();
  });

  it('rateSuggestion RPC on an unknown id is a no-op', () => {
    const { c } = makeController();
    expect(() => c.rateSuggestion('ghost', true)).not.toThrow();
  });

  it('saveFile throws for an unregistered ref (relayed as an RPC error by the caller)', () => {
    const { c } = makeController();
    expect(() => c.saveFile('/open/unknown', 'x')).toThrow(/unknown file ref/);
  });

  it('closeHarnessLaunch RPC closes the open harness launch dialog', () => {
    const { c } = makeController();
    c.dispatch('harness');
    expect(c.harnessLaunchView()).not.toBeNull();
    c.closeHarnessLaunch();
    expect(c.harnessLaunchView()).toBeNull();
  });

  it('closeScheduleLaunch RPC closes the open schedule launch dialog', () => {
    const { c } = makeController();
    c.dispatch('schedule');
    expect(c.scheduleLaunchView()).not.toBeNull();
    c.closeScheduleLaunch();
    expect(c.scheduleLaunchView()).toBeNull();
  });

  it('syncEditorBuffer RPC no-ops for an unresolvable url', () => {
    const { c } = makeController();
    expect(() => c.syncEditorBuffer('/open/ghost', 'draft')).not.toThrow();
  });

  it('resyncEditorTab RPC no-ops for an unresolvable url', () => {
    const { c } = makeController();
    expect(() => c.resyncEditorTab('/open/ghost')).not.toThrow();
  });

  it('resetMonitorContext/monitorContextSnapshot RPCs no-op for an unknown persona name', () => {
    const { c } = makeController();
    expect(() => c.resetMonitorContext('ghost')).not.toThrow();
    expect(() => c.monitorContextSnapshot('ghost')).not.toThrow();
  });

  it('undoFileNavigatorItem RPC on an empty undo stack returns no conflict', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'janus-undo-'));
    const { c } = makeController();
    c.dispatch(`files ${root}`);
    const label = c.view().find((t) => t.view === 'files')!.label;
    expect(c.undoFileNavigatorItem(label)).toEqual({});
  });

  it('openFileNavigatorFor RPC opens a file navigator rooted at the target tab\'s cwd', () => {
    const { c } = makeController();
    c.openFileNavigatorFor('janus');
    expect(c.view().some((t) => t.view === 'files')).toBe(true);
  });
});

// The remaining thin bindings on the controller itself. Each has one job — route the call to the
// manager that owns it — so what is worth pinning is the routing and the answer it hands back.
describe('Controller remote-session verb', () => {
  // One method behind two verbs. Answering whether the action ran is the point: both managers
  // already know, and discarding it left the metadata-row control with no outcome to clear its
  // spinner on, so a refusal read as an operation still in progress forever.
  it('routes a detach to the sessions manager and reports its answer', () => {
    const { c } = makeController();
    const detach = vi.fn(() => true);
    const attachTab = vi.fn(() => true);
    Object.assign(c.managers, { sessions: { detach, attachTab } });
    expect(c.remoteSession('detach', 'devbox')).toBe(true);
    expect(detach).toHaveBeenCalledExactlyOnceWith('devbox');
    expect(attachTab).not.toHaveBeenCalled();
  });

  it('routes an attach to attachTab, reporting a refusal as false', () => {
    const { c } = makeController();
    const detach = vi.fn(() => true);
    const attachTab = vi.fn(() => false);
    Object.assign(c.managers, { sessions: { detach, attachTab } });
    expect(c.remoteSession('attach', 'devbox')).toBe(false);
    expect(attachTab).toHaveBeenCalledExactlyOnceWith('devbox');
    expect(detach).not.toHaveBeenCalled();
  });
});

describe('Controller answerQuestion', () => {
  // A question id nothing is waiting on is a stale click, not a question to answer. Answering it
  // does nothing and raises no error, so a late answer to a question that is no longer pending is
  // not a failed call.
  it('does not throw for a question no tab is waiting on', () => {
    const { c } = makeController();
    expect(() => { c.answerQuestion('janus', 'no-such-question', 'yes'); }).not.toThrow();
  });

  it('does not throw when the pending question has a different id', () => {
    const { c } = makeController();
    const answer = vi.fn(() => false);
    const pendingFor = vi.fn(() => ({ id: 'q2', tab: 'janus', kind: 'ask' as const, question: 'Other?' }));
    Object.assign(c.managers, { questions: { answer, pendingFor } });
    expect(() => { c.answerQuestion('janus', 'q1', 'yes'); }).not.toThrow();
    expect(answer).toHaveBeenCalledExactlyOnceWith('janus', 'q1', 'yes');
    expect(pendingFor).toHaveBeenCalledExactlyOnceWith('janus');
  });

  it('throws question not found when the pending question refuses its own answer', () => {
    const { c } = makeController();
    const answer = vi.fn(() => false);
    const pendingFor = vi.fn(() => ({ id: 'q1', tab: 'janus', kind: 'ask' as const, question: 'Same?' }));
    Object.assign(c.managers, { questions: { answer, pendingFor } });
    expect(() => { c.answerQuestion('janus', 'q1', 'yes'); }).toThrow('question not found');
    expect(answer).toHaveBeenCalledExactlyOnceWith('janus', 'q1', 'yes');
    expect(pendingFor).toHaveBeenCalledExactlyOnceWith('janus');
  });

  it('does not throw for a question a tab is waiting on', () => {
    const { c } = makeController();
    const answer = vi.fn(() => true);
    Object.assign(c.managers, { questions: { answer } });
    expect(() => { c.answerQuestion('janus', 'q1', 'yes'); }).not.toThrow();
    expect(answer).toHaveBeenCalledExactlyOnceWith('janus', 'q1', 'yes');
  });

  it('accepts a null answer, which is how a question is dismissed', () => {
    const { c } = makeController();
    const answer = vi.fn(() => true);
    Object.assign(c.managers, { questions: { answer } });
    c.answerQuestion('janus', 'q1', null);
    expect(answer).toHaveBeenCalledExactlyOnceWith('janus', 'q1', null);
  });

  it('forwards a draft update with all four fields to the questions manager', () => {
    const { c } = makeController();
    const updateDraft = vi.fn(() => true);
    Object.assign(c.managers, { questions: { updateDraft } });
    c.updateQuestionDraft('janus', 'question-1', 1, { release: 'stable' });
    expect(updateDraft).toHaveBeenCalledExactlyOnceWith('janus', 'question-1', 1, { release: 'stable' });
  });

  // An ignored draft is a stale click, not a failed request: the wire still acknowledges it.
  it('does not throw when the manager ignores a draft update', () => {
    const { c } = makeController();
    const updateDraft = vi.fn(() => false);
    Object.assign(c.managers, { questions: { updateDraft } });
    expect(() => c.updateQuestionDraft('janus', 'stale-id', 3, {})).not.toThrow();
    expect(updateDraft).toHaveBeenCalledExactlyOnceWith('janus', 'stale-id', 3, {});
  });
});

describe('Controller transcript buttons', () => {
  const editorTabs = (c: Controller) => c.view().filter((t) => t.view === 'editor').length;

  // The capture directory is module state, and the transcript buttons write through it, so it is
  // pointed at a scratch directory here rather than left wherever an earlier test put it.
  const makeCapturing = () => {
    initHarnessCaptureDirectory(mkdtempSync(path.join(tmpdir(), 'janus-captures-')));
    return makeController();
  };

  // A harness tab has no transcript of its own to print one into, so this is a silent no-op rather
  // than an error string: there is nothing to report when there was never a question asked.
  it('openTranscriptFileFor is a silent no-op for a harness with no session record', () => {
    const { c } = makeCapturing();
    const before = editorTabs(c);
    expect(() => { c.openTranscriptFileFor('janus'); }).not.toThrow();
    expect(editorTabs(c)).toBe(before);
  });

  // Unlike the tab transcript, an empty exchange still opens — every click gives visible feedback.
  it('openAcpTranscript opens an editor tab even for an empty tab-scoped exchange', () => {
    const { c } = makeCapturing();
    const before = editorTabs(c);
    c.openAcpTranscript({ scope: 'tab', label: 'janus', role: 'ask' });
    expect(editorTabs(c)).toBe(before + 1);
  });

  // Unlike the tab transcript, an empty exchange still opens, reading the literal placeholder. That
  // is the point: a click on the transcript button always gives something visible back.
  it.each([
    ['tab', { scope: 'tab', label: 'janus', role: 'ask' } as const],
    ['monitor', { scope: 'monitor', name: 'security' } as const],
    ['persona', { scope: 'persona', persona: 'critic' } as const],
  ])('openAcpTranscript opens an editor tab for an empty %s-scoped exchange', (_scope, ref) => {
    const { c } = makeCapturing();
    const before = editorTabs(c);
    c.openAcpTranscript(ref);
    expect(editorTabs(c)).toBe(before + 1);
  });
});

describe('Controller reportLayout', () => {
  // The layout report carries no answer back; what matters is that it does not throw on a client
  // whose sidebar is at a legal extreme, since a report that throws is a dropped frame.
  it('accepts the extreme layouts a dragged sidebar can report', () => {
    const { c } = makeController();
    expect(() => { c.reportLayout({ sidebarLeft: 0, sidebarRight: 0, tabAreaPct: 0, splitPct: 15 }); }).not.toThrow();
    expect(() => { c.reportLayout({ sidebarLeft: 100, sidebarRight: 100, tabAreaPct: 100, splitPct: 85 }); }).not.toThrow();
  });
});

describe('Controller reportBlockedCommand', () => {
  const makeSettingsController = (commands: Record<string, { enabled: boolean }>) => {
    const root = mkdtempSync(path.join(tmpdir(), 'janus-blocked-command-'));
    mkdirSync(path.join(root, '.janissary'), { recursive: true });
    writeFileSync(path.join(root, '.janissary', 'commands.json'), JSON.stringify(commands));
    const c = createController({ emitState: () => {}, sendPty: () => {}, sendPtyExit: () => {} }, root);
    seedRootTab(c.managers.tab);
    liveControllers.push(c);
    liveRoots.push(root);
    return c;
  };

  // `command-disabled` is an ambient event: it needs its own toggle and a background tab.
  const withCommandDisabledNotifications = () => {
    const defaults = config.getConfig();
    return vi.spyOn(config, 'getConfig').mockReturnValue({
      ...defaults,
      osNotifications: false,
      terminalBell: false,
      notifications: {
        events: { ...defaults.notifications!.events, commandDisabled: true },
        alerts: defaults.notifications!.alerts,
      },
    });
  };

  it('does nothing for a tab that is not open', () => {
    const c = makeSettingsController({ hist: { enabled: false } });
    const notifications = withCommandDisabledNotifications();
    try {
      expect(() => { c.reportBlockedCommand('hist', 'ghost'); }).not.toThrow();
      expect(c.managers.notifications.all).toEqual([]);
    } finally {
      notifications.mockRestore();
    }
  });

  it('records the command-disabled notification for a disabled command on a background tab', () => {
    const c = makeSettingsController({ hist: { enabled: false } });
    const notifications = withCommandDisabledNotifications();
    seedTestTab(c.managers.tab, 'worker');
    c.setActiveTab(0);
    const toasts: Array<{ from: string; message: string }> = [];
    const subscription = messageBus.on('notifications', 'toast', (event) => {
      if (event.type === 'toast') toasts.push({ from: event.from, message: event.message });
    });
    try {
      c.reportBlockedCommand('hist', 'worker');
    } finally {
      subscription.unsubscribe();
      notifications.mockRestore();
    }
    expect(toasts).toEqual([{ from: 'worker', message: 'Command is disabled: hist.' }]);
    expect(c.managers.notifications.all).toEqual([
      expect.objectContaining({
        event: 'command-disabled', tabLabel: 'worker', message: 'Command is disabled: hist.',
      }),
    ]);
  });

  it('records nothing for an enabled command', () => {
    const c = makeSettingsController({ hist: { enabled: true } });
    const notifications = withCommandDisabledNotifications();
    try {
      seedTestTab(c.managers.tab, 'worker');
      c.setActiveTab(0);
      c.reportBlockedCommand('hist', 'worker');
      expect(c.managers.notifications.all).toEqual([]);
    } finally {
      notifications.mockRestore();
    }
  });
});
