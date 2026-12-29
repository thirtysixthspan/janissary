import { assert, describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { buildTabView } from './index.js';
import type { BuildTabViewContext } from './index.js';
import { tabIncarnation } from '../runtime.js';
import { buildManagedTabView, buildTabViews, managerTabView, managerView } from './operations.js';
import { makeTab } from '../index.js';
import type { Managers } from '../../managers.js';
import type { ConnectionView, PendingQuestionView, ScheduleView } from '../../protocol.js';
import type { PendingBatchView } from '../../protocol/tab.js';
import type { Tab } from '../types.js';
import type { FileSystemPort } from '../../file/navigator/filesystem-port.js';
import {
  clearRemoteFileCache, forgetRemoteFilesOf, initRemoteFileCache, materializeRemoteFile,
} from '../../file/navigator/remote/file-cache.js';

const defaultContext: BuildTabViewContext = {
  busy: false,
  cwd: '/tmp',
  acp: undefined,
  connections: [],
  schedule: [],
  commandQueue: [],
  shorten: (path) => path,
};

let cacheProject: string | undefined;

afterEach(() => {
  if (cacheProject === undefined) return;
  clearRemoteFileCache();
  rmSync(cacheProject, { recursive: true, force: true });
  cacheProject = undefined;
});

function orphanedRemoteFile(): string {
  const filesystem = {} as FileSystemPort;
  cacheProject = mkdtempSync(path.join(tmpdir(), 'janus-reveal-editor-'));
  initRemoteFileCache(cacheProject);
  const file = materializeRemoteFile(
    { destination: 'devbox', workspaceRoot: '/remote/ws', workspaceLabel: 'claude' },
    'notes.txt', Buffer.from('x'),
    { filesystem, root: '/remote/ws', relPath: 'notes.txt', label: 'files' },
  );
  forgetRemoteFilesOf(filesystem);
  return file;
}

describe('buildTabView', () => {
  it('keeps the tab ACP projection on the ask session when both roles exist', () => {
    const tab = makeTab('both-roles', '#fff');
    tab.runtime = {
      busy: false, context: [], queue: [], acpRoles: {
        ask: { recordId: 'ask-record' }, tell: { recordId: 'tell-record' },
      },
    };

    const view = buildTabView(tab, { ...defaultContext, cwd: '/repo', acp: 'ask-provider/model' });

    expect(view.acp).toBe('ask-provider/model');
  });

  it('publishes a stable own identity even when the tab had no incarnation yet', () => {
    const tab = makeTab('shell', '#fff');
    expect(tab.runtime?.incarnation).toBeUndefined();

    const first = buildTabView(tab, defaultContext);
    const second = buildTabView(tab, defaultContext);

    expect(first.tabIdentity).toMatch(/^[0-9a-f]{64}$/);
    expect(second.tabIdentity).toBe(first.tabIdentity);
    expect(first.tabIdentity).toBe(createHash('sha256').update(tabIncarnation(tab)).digest('hex'));
  });

  it('publishes the parent identity matching the parent own identity, keeping the routing label', () => {
    const parent = makeTab('parent', '#fff');
    const child = makeTab('child', '#fff');
    child.parentIncarnation = tabIncarnation(parent);

    const parentView = buildTabView(parent, defaultContext);
    const childView = buildTabView(child, defaultContext);

    expect(childView.parentIdentity).toBe(parentView.tabIdentity);
    expect(childView.tabIdentity).not.toBe(parentView.tabIdentity);
    expect(childView.label).toBe('child');
  });

  it('omits the parent identity for a root tab', () => {
    const tab = makeTab('root', '#fff');

    const view = buildTabView(tab, defaultContext);

    expect(view.tabIdentity).toMatch(/^[0-9a-f]{64}$/);
    expect('parentIdentity' in view).toBe(false);
  });

  it('publishes the remembered displayed descendant identity only when the tab carries one', () => {
    const root = makeTab('root', '#fff');
    const descendant = makeTab('child', '#fff');
    const descendantIdentity = buildTabView(descendant, defaultContext).tabIdentity;
    assert(root.runtime, 'expected the root tab to have runtime state');
    root.runtime.displayedDescendantIdentity = descendantIdentity;

    expect(buildTabView(root, defaultContext).displayedDescendantIdentity).toBe(descendantIdentity);
    expect('displayedDescendantIdentity' in buildTabView(makeTab('plain', '#fff'), defaultContext)).toBe(false);
  });

  it('omits the removed response property while retaining ACP, transcript, question, busy and replies', () => {
    const tab = makeTab('shell', '#fff');
    tab.view = 'plugin';
    tab.plugin = { id: 'shell', instanceKey: 'shell', schemaVersion: 5, payload: {}, fileRefs: [] };
    const running = { input: 'working', output: '# Partial', running: true, markdown: true };
    const settled = { input: 'ask previous', output: '# Answer', markdown: true };
    tab.log = [settled, running, { input: '/ask previous ', output: '# Answer', background: 'reply' }];
    tab.runtime = {
      busy: true, context: [], queue: [], acpEntries: new WeakSet([settled, running]),
      acpRoles: { ask: {
        prompt: {
          prompt: 'working', role: 'ask', roleName: 'ask', commands: [],
          abort: new AbortController(), finish: () => {},
        },
      } },
    };
    const question = { id: 'q-shell', tab: 'shell', kind: 'ask' as const, question: 'Which?' };
    const view = buildTabView(tab, {
      ...defaultContext,
      busy: true,
      cwd: '/repo',
      acp: 'provider/model',
      pendingQuestion: question,
    });

    expect(view).not.toHaveProperty('acpResponse');
    expect(view).toMatchObject({
      acp: 'provider/model', busy: true, pendingQuestion: question,
      backgroundReplies: [{ id: 'reply', output: '# Answer', line: '/ask previous ' }],
    });
    expect(view.bufferLines).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'markdown', text: '# Partial' }),
      expect.objectContaining({ type: 'markdown', text: '# Answer' }),
    ]));
    delete tab.runtime.acpRoles?.ask;
    running.running = false;
    expect(buildTabView(tab, { ...defaultContext, cwd: '/repo', acp: 'provider/model' })).not.toHaveProperty('acpResponse');
  });

  it('broadcasts lifecycle markers only while they are true', () => {
    const tab = makeTab('system', '#fff');
    tab.hidden = true;
    tab.systemShell = true;
    const hidden = buildTabView(tab, defaultContext);
    expect(hidden).toMatchObject({ hidden: true, systemShell: true });

    delete tab.hidden;
    delete tab.systemShell;
    const visible = buildTabView(tab, defaultContext);
    expect('hidden' in visible).toBe(false);
    expect('systemShell' in visible).toBe(false);
  });

  it('projects ACP tool steps expanded and sends no collapse state', () => {
    const tab = makeTab('shell', '#fff');
    tab.log = [{ input: 'browser content', output: 'Widgets', acp: true }];

    const view = buildTabView(tab, defaultContext);

    expect(view.bufferLines).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'prompt', text: 'browser content', acp: true }),
      expect.objectContaining({ type: 'output', text: 'Widgets', acp: true }),
    ]));
    expect(view).not.toHaveProperty('toolStepsExpanded');
  });

  it('projects completed background replies with stable IDs and excludes ordinary or unfinished entries', () => {
    const tab = makeTab('shell', '#fff');
    tab.log = [{ input: 'ask ordinary', output: 'ordinary' }, { input: '', output: 'pending', background: 'pending', running: true }, { input: 'ask hello', output: 'suggestion', background: 'finished' }];
    expect(buildTabView(tab, defaultContext).backgroundReplies).toEqual([{ id: 'finished', output: 'suggestion', line: 'ask hello' }]);
  });

  it('projects pending ACP record names separately from completed replies', () => {
    const tab = makeTab('shell', '#fff');
    tab.runtime = {
      busy: false, context: [], queue: [], acpRoles: {
        ask: {
          prompt: {
            replyId: 'reply-1', recordName: 'acp:ask:Renamed shell', prompt: 'hello', role: 'ask',
            roleName: 'ask', commands: [], runningEntries: new Set(), abort: new AbortController(), finish: () => {},
          },
        },
        tell: {
          prompt: {
            replyId: 'reply-2', recordName: 'acp:tell:Renamed shell', prompt: 'hello', role: 'tell',
            roleName: 'configured-name', echo: 'tell ← subagent:research completed',
            commands: [], runningEntries: new Set(), abort: new AbortController(), finish: () => {},
          },
        },
      },
    };

    const view = buildTabView(tab, defaultContext);

    expect(view.pendingAcpReplyNames).toEqual([
      { id: 'reply-1', name: 'acp:ask:Renamed shell' },
      { id: 'reply-2', name: 'acp:tell:Renamed shell', role: 'tell', echo: 'tell ← subagent:research completed' },
    ]);
    expect(view.backgroundReplies).toEqual([]);
  });

  it('leaves monitor and other background inputs without a line', () => {
    const tab = makeTab('shell', '#fff');
    tab.log = [
      { input: 'monitor ask now', output: 'suggestion', background: 'monitor' },
      { input: 'unrelated', output: 'other', background: 'other' },
    ];
    expect(buildTabView(tab, defaultContext).backgroundReplies).toEqual([
      { id: 'monitor', output: 'suggestion' },
      { id: 'other', output: 'other' },
    ]);
  });
  const missingWorkspace = (): string | undefined => {};
  it('projects right-pane membership and keeps left as the absent wire value', () => {
    const tab = makeTab('agent-1', '#fff');
    expect(buildTabView(tab, defaultContext).pane).toBeUndefined();
    tab.pane = 'right';
    expect(buildTabView(tab, defaultContext).pane).toBe('right');
  });

  // Declaration facts ride the plugin tab's view so the client never decides them from a plugin id;
  // each is omitted rather than sent empty, so a plugin claiming nothing costs no bytes.
  describe('plugin declaration fields', () => {
    function pluginTab(): Tab {
      const tab = makeTab('shell', '#fff');
      tab.view = 'plugin';
      tab.plugin = {
        id: 'shell', instanceKey: 'shell-1', schemaVersion: 2, payload: {}, fileRefs: [], sourceLabel: 'janus',
      };
      return tab;
    }
    const viewWith = (tab: Tab, declaration?: { chords?: readonly string[]; hostsCommandBar?: boolean }) =>
      buildTabView(tab, { ...defaultContext, declarationOf: () => declaration });

    it('carries the command bar flag and chord claim from the declaration', () => {
      const view = viewWith(pluginTab(), { chords: ['ctrl+r'], hostsCommandBar: true });

      expect(view.plugin).toMatchObject({ id: 'shell', chords: ['ctrl+r'], hostsCommandBar: true });
    });

    it('omits both when the declaration claims neither', () => {
      const view = viewWith(pluginTab(), { chords: [], hostsCommandBar: false });

      expect(view.plugin && 'hostsCommandBar' in view.plugin).toBe(false);
      expect(view.plugin && 'chords' in view.plugin).toBe(false);
    });

    it('marks the tab busy when its plugin lit the dot, beside the runtime flag', () => {
      const tab = pluginTab();
      expect(viewWith(tab).busy).toBe(false);

      tab.plugin!.busy = true;
      expect(viewWith(tab).busy).toBe(true);
    });
  });

  it('never includes editorDraft in the TabView sent to clients', () => {
    const tab = makeTab('agent-1', '#fff');
    tab.editor = { name: 'notes.txt', path: '/tmp/notes.txt', size: '8 B', url: '/open/1' };
    tab.editorDraft = { content: 'unsaved keystrokes', updatedAt: Date.now() };
    const view = buildTabView(tab, defaultContext);
    expect('editorDraft' in view).toBe(false);
    expect(view.editor).toEqual(tab.editor);
  });

  it('carries the local workspace clone directory only when the tab has one', () => {
    const tab = makeTab('claude', '#fff');
    expect('workspaceDir' in buildTabView(tab, defaultContext)).toBe(false);

    tab.workspaceDir = '/work/.janissary/workspace/salih';
    const view = buildTabView(tab, defaultContext);
    expect(view.workspaceDir).toBe('/work/.janissary/workspace/salih');
  });

  // The two `sessionTerminated` fields hold the same text for different purposes: the tab's copy is the
  // server's own gate on a dead session and has no client reader, while the harness view's copy is
  // what the tab shows in place of `exited`.
  it('keeps the tab-level sessionTerminated off the wire while the harness view carries it', () => {
    const tab = makeTab('claude', '#fff');
    const ended = 'Remote janus on devbox terminated.';
    tab.view = 'harness';
    tab.harness = { name: 'claude', program: 'claude', ptyId: 'pty1', status: 'exited', sessionTerminated: ended };
    tab.sessionTerminated = ended;
    const view = buildTabView(tab, defaultContext);
    expect('sessionTerminated' in view).toBe(false);
    expect(view.harness?.sessionTerminated).toBe(ended);
  });

  it('projects a harness keepAlive field intact, including through the spread branch', () => {
    const tab = makeTab('claude', '#fff');
    const keepAlive = { setting: { minutes: 5, limitMinutes: 20 }, state: 'waiting' as const };
    tab.view = 'harness';
    tab.harness = { name: 'claude', program: 'claude', ptyId: 'pty1', status: 'running', keepAlive };

    expect(buildTabView(tab, defaultContext).harness?.keepAlive).toEqual(keepAlive);
    const spread = buildTabView(tab, { ...defaultContext, memoryOpenable: true });
    expect(spread.harness?.memoryOpenable).toBe(true);
    expect(spread.harness?.keepAlive).toEqual(keepAlive);
  });

  // The metadata row's attach control exists to be offered while a transport is being retried, and
  // the only thing that knows a transport is being retried is the channel. Resolved at view time so
  // there is no copy of it on the tab to outlive the recovery.
  it('carries the channel\'s reconnecting state onto the remote target', () => {
    const tab = makeTab('claude', '#fff');
    tab.remote = { address: 'devbox', host: 'devbox' };
    const view = buildTabView(tab, {
      ...defaultContext,
      workspaceOf: () => '/srv/ws',
      reconnectingOf: () => true,
    });
    expect(view.remote).toEqual({ address: 'devbox', host: 'devbox', reconnecting: true });
  });

  it('leaves the key off a remote target whose channel is healthy', () => {
    const tab = makeTab('claude', '#fff');
    tab.remote = { address: 'devbox', host: 'devbox' };
    const view = buildTabView(tab, {
      ...defaultContext,
      workspaceOf: () => '/srv/ws',
      reconnectingOf: () => false,
    });
    expect(view.remote).toEqual({ address: 'devbox', host: 'devbox' });
  });

  // The provisioning test is the channel's own workspace-absence test — the one detach refuses on —
  // so a busy cwd-less stretch on a live session can never read as still provisioning.
  it('carries the channel\'s provisioning state onto the remote target', () => {
    const tab = makeTab('claude', '#fff');
    tab.remote = { address: 'devbox', host: 'devbox' };
    const view = buildTabView(tab, {
      ...defaultContext,
      workspaceOf: (label: string) => ({ [label]: undefined })[label],
      reconnectingOf: () => false,
    });
    expect(view.remote).toEqual({ address: 'devbox', host: 'devbox', provisioning: true });
  });

  it('drops the provisioning key once the channel\'s workspace has landed', () => {
    const tab = makeTab('claude', '#fff');
    tab.remote = { address: 'devbox', host: 'devbox' };
    const view = buildTabView(tab, {
      ...defaultContext,
      workspaceOf: () => '/srv/proj/.janissary/workspace/claude',
    });
    expect(view.remote).toEqual({ address: 'devbox', host: 'devbox' });
  });

  it('never marks a non-remote tab provisioning, even with a local workspace', () => {
    const tab = makeTab('agent-1', '#fff');
    tab.workspaceDir = '/tmp/clone';
    const view = buildTabView(tab, defaultContext);
    expect(view.remote).toBeUndefined();
    expect('provisioning' in (view.remote ?? {})).toBe(false);
  });

  it('projects only the public plugin envelope onto the wire', () => {
    const tab = makeTab('video', '#fff');
    tab.view = 'plugin';
    tab.plugin = {
      id: 'video', instanceKey: '/tmp/private.mp4', schemaVersion: 1,
      payload: { name: 'clip.mp4', url: '/open/abc' },
      fileRefs: ['abc'], sourceLabel: 'janus',
    };
    const view = buildTabView(tab, defaultContext);
    expect(view.plugin).toEqual({
      id: 'video', schemaVersion: 1, payload: { name: 'clip.mp4', url: '/open/abc' },
    });
    expect(view.plugin).not.toHaveProperty('instanceKey');
    expect(view.plugin).not.toHaveProperty('fileRefs');
    expect(view.plugin).not.toHaveProperty('sourceLabel');
  });

  it('includes \'workspaced\' in flags when the tab has a workspaceDir', () => {
    const tab = makeTab('agent-1', '#fff');
    tab.workspaceDir = '/tmp/clone';
    const view = buildTabView(tab, defaultContext);
    expect(view.flags).toContain('workspaced');
  });

  // A remote tab is workspaced too — its clone just lives on the other host, so it deliberately
  // carries no local `workspaceDir` for the flag to be derived from.
  it('includes \'workspaced\' in flags for a remote tab with no workspaceDir', () => {
    const tab = makeTab('claude', '#fff');
    tab.remote = { address: 'admin@devbox:/srv/proj', host: 'devbox' };
    const view = buildTabView(tab, { ...defaultContext, cwd: '/srv/proj' });
    expect(tab.workspaceDir).toBeUndefined();
    expect(view.flags).toContain('workspaced');
  });

  it('carries the remote destination onto the wire so the client can render the host chip', () => {
    const tab = makeTab('claude', '#fff');
    tab.remote = { address: 'admin@devbox:/srv/proj', host: 'devbox' };
    const view = buildTabView(tab, { ...defaultContext, cwd: '/srv/proj' });
    expect(view.remote).toEqual({ address: 'admin@devbox:/srv/proj', host: 'devbox' });
  });

  it('leaves remote unset on the wire for an ordinary tab', () => {
    const view = buildTabView(makeTab('agent-1', '#fff'), defaultContext);
    expect(view.remote).toBeUndefined();
  });

  it('includes \'autoApprove\' in flags when the tab has autoApprove set', () => {
    const tab = makeTab('agent-1', '#fff');
    tab.autoApprove = true;
    const view = buildTabView(tab, defaultContext);
    expect(view.flags).toContain('autoApprove');
  });

  it('includes \'browser\' in flags for a tab launched with -b', () => {
    const tab = makeTab('claude', '#fff');
    tab.browser = true;
    const view = buildTabView(tab, defaultContext);
    expect(view.flags).toContain('browser');
  });

  // The flag stands for the tab's `-b` launch, so a gone-browser report, which the notification
  // carries, leaves it lit. See the Metadata row in `tabs.md`.
  it('keeps \'browser\' in flags once the harness reports a browser gone', () => {
    const tab = makeTab('claude', '#fff');
    tab.browser = true;
    tab.harness = { name: 'claude', program: 'claude', ptyId: 'pty-1', status: 'running' };
    expect(buildTabView(tab, defaultContext).flags).toContain('browser');
    tab.harness.browserRunning = true;
    expect(buildTabView(tab, defaultContext).flags).toEqual(['browserInUse']);
    delete tab.harness.browserRunning;
    expect(buildTabView(tab, defaultContext).flags).toEqual(['browser']);
  });

  describe('while a browser is in use', () => {
    const flagsOf = (tab: ReturnType<typeof makeTab>) => buildTabView(tab, defaultContext).flags;

    function browserTab() {
      const tab = makeTab('claude', '#fff');
      tab.browser = true;
      tab.harness = { name: 'claude', program: 'claude', ptyId: 'pty-1', status: 'running' };
      return tab;
    }

    it('reports \'browserInUse\' in place of \'browser\' once a browser has started', () => {
      const tab = browserTab();
      tab.harness!.browserRunning = true;
      expect(flagsOf(tab)).toEqual(['browserInUse']);
    });

    it('returns to the plain \'browser\' flag when that browser is reported gone', () => {
      const tab = browserTab();
      tab.harness!.browserRunning = true;
      delete tab.harness!.browserRunning;
      expect(flagsOf(tab)).toEqual(['browser']);
    });

    // The notification keeps the earlier death on record, but a browser is in use again.
    it('reports \'browserInUse\' for a fresh browser a later connect started after a death', () => {
      const tab = browserTab();
      tab.harness!.browserRunning = true;
      expect(flagsOf(tab)).toEqual(['browserInUse']);
    });

    it('keeps its place after the workspaced and auto-permitting flags', () => {
      const tab = browserTab();
      tab.workspaceDir = '/tmp/clone';
      tab.autoApprove = true;
      tab.harness!.browserRunning = true;
      expect(flagsOf(tab)).toEqual(['workspaced', 'autoApprove', 'browserInUse']);
    });

    it('is never reported for a tab not launched with -b', () => {
      const tab = browserTab();
      tab.browser = false;
      tab.harness!.browserRunning = true;
      expect(flagsOf(tab)).toEqual([]);
    });
  });

  describe('MCP flag', () => {
    const flagsOf = (tab: ReturnType<typeof makeTab>) => buildTabView(tab, defaultContext).flags;

    function mcpTab() {
      const tab = makeTab('claude', '#fff');
      tab.mcp = true;
      tab.harness = { name: 'claude', program: 'claude', ptyId: 'pty-1', status: 'running' };
      return tab;
    }

    it('reports \'mcp\' for a harness tab launched with MCP config before any use', () => {
      expect(flagsOf(mcpTab())).toEqual(['mcp']);
    });

    it('reports \'mcpInUse\' in place of \'mcp\' once the harness first asks a question', () => {
      const tab = mcpTab();
      tab.harness!.mcpUsed = true;
      expect(flagsOf(tab)).toEqual(['mcpInUse']);
    });

    it('reports neither flag for a tab not launched with MCP config, even once its harness has asked a question', () => {
      const tab = makeTab('claude', '#fff');
      tab.harness = { name: 'claude', program: 'claude', ptyId: 'pty-1', status: 'running', mcpUsed: true };
      expect(flagsOf(tab)).toEqual([]);
    });
  });

  describe('memory flag', () => {
    const flagsOf = (tab: ReturnType<typeof makeTab>) => buildTabView(tab, defaultContext).flags;

    function memoryTab() {
      const tab = makeTab('claude', '#fff');
      tab.mcp = true;
      tab.memory = true;
      tab.harness = { name: 'claude', program: 'claude', ptyId: 'pty-1', status: 'running' };
      return tab;
    }

    it('lists \'memory\' directly after \'mcp\' for a harness tab launched with memory', () => {
      expect(flagsOf(memoryTab())).toEqual(['mcp', 'memory']);
    });

    it('lists \'memory\' directly after \'mcpInUse\' once the harness has asked a question', () => {
      const tab = memoryTab();
      tab.harness!.mcpUsed = true;
      expect(flagsOf(tab)).toEqual(['mcpInUse', 'memory']);
    });

    it('lists \'memory\' alone before the tab has a harness view', () => {
      const tab = makeTab('claude', '#fff');
      tab.memory = true;
      expect(flagsOf(tab)).toEqual(['memory']);
    });

    it('lists no memory flag for a harness tab with MCP but no memory', () => {
      const tab = memoryTab();
      tab.memory = undefined;
      expect(flagsOf(tab)).toEqual(['mcp']);
    });

    it('lists no memory flag for a plain tab with no harness view', () => {
      expect(flagsOf(makeTab('agent-1', '#fff'))).toEqual([]);
    });

    it('lists memoryAbsent for a local store that is not ready, directly after mcp', () => {
      const tab = memoryTab();
      tab.memoryStoreId = 'store-1';
      expect(flagsOf(tab)).toEqual(['mcp', 'memoryAbsent']);
    });

    it('lists memory for a local store once it is ready, directly after mcpInUse', () => {
      const tab = memoryTab();
      tab.memoryStoreId = 'store-1';
      tab.memoryReady = true;
      tab.harness!.mcpUsed = true;
      expect(flagsOf(tab)).toEqual(['mcpInUse', 'memory']);
    });

    it('lists memory for a harness with no retained local id', () => {
      const tab = memoryTab();
      tab.memoryReady = false;
      expect(flagsOf(tab)).toEqual(['mcp', 'memory']);
      delete tab.memory;
      expect(flagsOf(tab)).toEqual(['mcp']);
    });

    it('projects the three remote memory states from the owning channel', () => {
      const tab = memoryTab();
      tab.remote = { address: 'devbox', host: 'devbox' };
      tab.memoryStoreId = 'store-1';
      tab.memoryReady = true;
      const flags = (connected: boolean) => buildTabView(tab, {
        ...defaultContext, remoteConnectedOf: () => connected,
      }).flags;
      expect(flags(true)).toEqual(['workspaced', 'mcp', 'memory']);
      expect(flags(false)).toEqual(['workspaced', 'mcp', 'memoryDisconnected']);

      tab.memoryReady = false;
      expect(flags(true)).toEqual(['workspaced', 'mcp', 'memoryAbsent']);
    });

    it('never puts the store id or readiness on the wire', () => {
      const tab = memoryTab();
      tab.memoryStoreId = 'store-1';
      tab.memoryReady = true;
      const view = buildTabView(tab, defaultContext);
      expect(view).not.toHaveProperty('memoryStoreId');
      expect(view).not.toHaveProperty('memoryReady');
      expect(JSON.stringify(view)).not.toContain('store-1');
    });
  });

  it('produces an empty flags array when neither workspaceDir nor autoApprove is set', () => {
    const tab = makeTab('agent-1', '#fff');
    const view = buildTabView(tab, defaultContext);
    expect(view.flags).toEqual([]);
  });

  it('includes both identifiers when the tab has workspaceDir and autoApprove', () => {
    const tab = makeTab('agent-1', '#fff');
    tab.workspaceDir = '/tmp/clone';
    tab.autoApprove = true;
    const view = buildTabView(tab, defaultContext);
    expect(view.flags).toEqual(['workspaced', 'autoApprove']);
  });

  it('orders every active identifier workspaced, autoApprove, browser', () => {
    const tab = makeTab('claude', '#fff');
    tab.workspaceDir = '/tmp/clone';
    tab.autoApprove = true;
    tab.browser = true;
    const view = buildTabView(tab, defaultContext);
    expect(view.flags).toEqual(['workspaced', 'autoApprove', 'browser']);
  });

  it('reports \'autoApproved\' in place of \'autoApprove\' once auto-approve has cleared a prompt', () => {
    const tab = makeTab('claude', '#fff');
    tab.autoApprove = true;
    tab.harness = { name: 'claude', program: 'claude', ptyId: 'p1', status: 'running' };
    expect(buildTabView(tab, defaultContext).flags).toEqual(['autoApprove']);
    tab.harness.autoApproved = true;
    expect(buildTabView(tab, defaultContext).flags).toEqual(['autoApproved']);
  });

  it('reports the auto-resume flag, swapping to autoResuming while a resume is waiting', () => {
    const tab = makeTab('codex', '#fff');
    tab.autoResume = true;
    tab.harness = { name: 'codex', program: 'codex', ptyId: 'p1', status: 'running' };
    expect(buildTabView(tab, defaultContext).flags).toEqual(['autoResume']);
    tab.harness.autoResumeState = 'scheduled';
    expect(buildTabView(tab, defaultContext).flags).toEqual(['autoResuming']);
    tab.harness.autoResumeState = 'resumed';
    expect(buildTabView(tab, defaultContext).flags).toEqual(['autoResume']);
  });

  it('reports no auto-resume flag for a tab launched with the setting off', () => {
    const tab = makeTab('codex', '#fff');
    tab.harness = { name: 'codex', program: 'codex', ptyId: 'p1', status: 'running' };
    expect(buildTabView(tab, defaultContext).flags).toEqual([]);
  });

  describe('keep-alive flag', () => {
    const flagsOf = (tab: ReturnType<typeof makeTab>) => buildTabView(tab, defaultContext).flags;

    function keepAliveTab(state: 'waiting' | 'active' | 'paused' | 'ended') {
      const tab = makeTab('claude', '#fff');
      tab.harness = {
        name: 'claude', program: 'claude', ptyId: 'p1', status: 'running',
        keepAlive: { setting: { minutes: 50, limitMinutes: 240 }, state },
      };
      return tab;
    }

    it('reports no keep-alive flag without the setting', () => {
      const tab = makeTab('claude', '#fff');
      tab.harness = { name: 'claude', program: 'claude', ptyId: 'p1', status: 'running' };
      expect(flagsOf(tab)).toEqual([]);
    });

    it('reports \'keepAlive\' while waiting for the first turn', () => {
      expect(flagsOf(keepAliveTab('waiting'))).toEqual(['keepAlive']);
    });

    it('reports \'keepAliveActive\' while active', () => {
      expect(flagsOf(keepAliveTab('active'))).toEqual(['keepAliveActive']);
    });

    it('reports \'keepAlive\' while paused', () => {
      expect(flagsOf(keepAliveTab('paused'))).toEqual(['keepAlive']);
    });

    it('reports \'keepAlive\' after the limit is reached', () => {
      expect(flagsOf(keepAliveTab('ended'))).toEqual(['keepAlive']);
    });

    it('sits directly after the auto-resume flag and before the browser flag', () => {
      const tab = keepAliveTab('active');
      tab.autoResume = true;
      tab.browser = true;
      expect(flagsOf(tab)).toEqual(['autoResume', 'keepAliveActive', 'browser']);
    });
  });

  describe('while the workspace is provisioning', () => {
    const flagsOf = (tab: Tab, workspaceOf?: (label: string) => string | undefined, cloning?: (dir: string) => boolean) =>
      buildTabView(tab, { ...defaultContext, workspaceOf, workspaceProvisioning: cloning }).flags;

    function placeholderHarness(): Tab {
      const tab = makeTab('claude', '#fff');
      tab.view = 'harness';
      tab.workspaceDir = '/tmp/clone';
      tab.harness = { name: 'claude', program: 'claude', ptyId: '', status: 'provisioning' };
      return tab;
    }

    it('reports \'provisioning\' in place of \'workspaced\' for a harness placeholder still waiting on its clone', () => {
      expect(flagsOf(placeholderHarness())).toEqual(['provisioning']);
    });

    it('drops it once the harness is running', () => {
      const tab = placeholderHarness();
      tab.harness!.status = 'running';
      expect(flagsOf(tab)).toEqual(['workspaced']);
    });

    it('drops it once the harness records a provisioning failure', () => {
      const tab = placeholderHarness();
      tab.harness!.provisionError = 'Failed to create workspace: clone failed';
      expect(flagsOf(tab)).toEqual(['workspaced']);
    });

    it('reports it for a remote tab whose channel has no workspace yet, and drops it once one lands', () => {
      const tab = makeTab('bekir', '#fff');
      tab.remote = { address: 'devbox', host: 'devbox' };
      const notYet: Record<string, string | undefined> = {};
      expect(flagsOf(tab, (label) => notYet[label])).toEqual(['provisioning']);
      expect(flagsOf(tab, () => '/srv/.janissary/workspace/bekir')).toEqual(['workspaced']);
    });

    it('reports it for a local workspaced agent whose clone is in flight, and drops it once done', () => {
      const tab = makeTab('agent-1', '#fff');
      tab.workspaceDir = '/tmp/clone';
      expect(flagsOf(tab, undefined, (dir) => dir === '/tmp/clone')).toEqual(['provisioning']);
      expect(flagsOf(tab, undefined, () => false)).toEqual(['workspaced']);
    });
  });

  it('abbreviates cwd using the given shorten callback rather than the raw value', () => {
    const tab = makeTab('agent-1', '#fff');
    const view = buildTabView(tab, {
      ...defaultContext,
      cwd: '/Users/derrick/project',
      shorten: () => '~/project',
    });
    expect(view.cwd).toBe('~/project');
  });

  it('reads the workspace dir itself as $workspace/<name> for a locally workspaced tab', () => {
    const tab = makeTab('agent-1', '#fff');
    tab.workspaceDir = '/tmp/clone';
    const view = buildTabView(tab, { ...defaultContext, cwd: '/tmp/clone' });
    expect(view.cwdDisplay).toBe('$workspace/clone');
    expect(view.cwd).toBe('/tmp/clone');
  });

  it('reads paths inside the workspace dir as $workspace/<name>/<rest>', () => {
    const tab = makeTab('agent-1', '#fff');
    tab.workspaceDir = '/tmp/clone';
    const view = buildTabView(tab, { ...defaultContext, cwd: '/tmp/clone/sub' });
    expect(view.cwdDisplay).toBe('$workspace/clone/sub');
  });

  it('leaves cwdDisplay unset for a tab whose workspace does not cover the cwd', () => {
    const tab = makeTab('agent-1', '#fff');
    tab.workspaceDir = '/tmp/clone';
    const view = buildTabView(tab, defaultContext);
    expect(view.cwdDisplay).toBeUndefined();
  });

  it('reads a remote tab\'s clone prefix as $workspace/<name> via workspaceOf', () => {
    const tab = makeTab('bekir', '#fff');
    tab.remote = { host: 'devbox', address: 'devbox' };
    const view = buildTabView(tab, {
      ...defaultContext,
      cwd: '/srv/.janissary/workspace/bekir/src',
      workspaceOf: (label) => (label === 'bekir' ? '/srv/.janissary/workspace/bekir' : undefined),
    });
    expect(view.cwdDisplay).toBe('$workspace/bekir/src');
  });

  it('reads a projected child\'s run-clone prefix ahead of the entry workspace', () => {
    const tab = makeTab('0123456789ab', '#fff');
    tab.remote = { host: 'devbox', address: 'devbox' };
    const view = buildTabView(tab, {
      ...defaultContext,
      cwd: '/srv/.janissary/workspace/0123456789ab/src',
      workspaceOf: (label) => (label === '0123456789ab' ? '/srv/.janissary/workspace/work' : undefined),
      projectedWorkspaceOf: (label) => (label === '0123456789ab' ? '/srv/.janissary/workspace/0123456789ab' : undefined),
    });
    expect(view.cwdDisplay).toBe('$workspace/0123456789ab/src');
    expect(view.flags).not.toContain('provisioning');
  });

  it('still reads provisioning from the entry workspace when only the projected prefix is known', () => {
    const tab = makeTab('0123456789ab', '#fff');
    tab.remote = { host: 'devbox', address: 'devbox' };
    const view = buildTabView(tab, {
      ...defaultContext,
      cwd: '/srv/.janissary/workspace/0123456789ab',
      workspaceOf: (): string | undefined => {},
      projectedWorkspaceOf: () => '/srv/.janissary/workspace/0123456789ab',
    });
    expect(view.cwdDisplay).toBe('$workspace/0123456789ab');
    expect(view.flags).toContain('provisioning');
  });

  it('falls back to the ordinary abbreviation once the remote workspace is gone', () => {
    const tab = makeTab('bekir', '#fff');
    tab.remote = { host: 'devbox', address: 'devbox' };
    const remoteWorkspaces: Record<string, string | undefined> = {};
    const view = buildTabView(tab, {
      ...defaultContext,
      cwd: '/srv/.janissary/workspace/bekir',
      shorten: () => 'remote path',
      workspaceOf: (label) => remoteWorkspaces[label],
    });
    expect(view.cwdDisplay).toBeUndefined();
  });

  it('carries the unshortened root as absoluteRoot while root itself is shortened', () => {
    const tab = makeTab('agent-1', '#fff');
    tab.files = { root: '/Users/derrick/project', absoluteRoot: '/Users/derrick/project', rows: [] };
    const view = buildTabView(tab, { ...defaultContext, shorten: () => '~/project' });
    expect(view.files?.root).toBe('~/project');
    expect(view.files?.absoluteRoot).toBe('/Users/derrick/project');
    expect(view.files?.remote).toBeUndefined();
  });

  it('carries reconnecting status onto a remote file navigator target', () => {
    const tab = makeTab('files', '#fff');
    tab.files = {
      root: '/srv/workspace/bekir', absoluteRoot: '/srv/workspace/bekir', rows: [],
      remote: { host: 'devbox', address: 'devbox' },
    };
    const view = buildTabView(tab, {
      ...defaultContext,
      workspaceOf: () => '/srv/workspace/bekir',
      reconnectingOf: () => true,
    });

    expect(view.files?.remote).toEqual({
      host: 'devbox', address: 'devbox', reconnecting: true,
    });
  });

  it('marks a remote file navigator target as provisioning until its workspace is ready', () => {
    const tab = makeTab('files', '#fff');
    tab.files = {
      root: '/srv/workspace/bekir', absoluteRoot: '/srv/workspace/bekir', rows: [],
      remote: { host: 'devbox', address: 'devbox' },
    };
    const view = buildTabView(tab, { ...defaultContext, workspaceOf: missingWorkspace });

    expect(view.files?.remote).toEqual({
      host: 'devbox', address: 'devbox', provisioning: true,
    });
  });

  it('shows a remote file navigator workspace root as $workspace/<name> without changing its absolute root', () => {
    const tab = makeTab('files', '#fff');
    tab.files = {
      root: '/srv/.janissary/workspace/bekir', absoluteRoot: '/srv/.janissary/workspace/bekir', rows: [],
      remote: { host: 'devbox', address: 'alice@devbox' },
    };
    const view = buildTabView(tab, {
      ...defaultContext,
      workspaceOf: (label) => label === 'files' ? '/srv/.janissary/workspace/bekir' : undefined,
    });

    expect(view.files?.root).toBe('$workspace/bekir');
    expect(view.files?.absoluteRoot).toBe('/srv/.janissary/workspace/bekir');
  });

  it('shows a nested remote file navigator root under its workspace shortcut', () => {
    const tab = makeTab('files', '#fff');
    tab.files = {
      root: '/srv/.janissary/workspace/bekir/src', absoluteRoot: '/srv/.janissary/workspace/bekir/src', rows: [],
      remote: { host: 'devbox', address: 'alice@devbox' },
    };
    const view = buildTabView(tab, {
      ...defaultContext,
      workspaceOf: (label) => label === 'files' ? '/srv/.janissary/workspace/bekir' : undefined,
    });

    expect(view.files?.root).toBe('$workspace/bekir/src');
    expect(view.files?.absoluteRoot).toBe('/srv/.janissary/workspace/bekir/src');
  });

  it('abbreviates the editor path using the given shorten callback', () => {
    const tab = makeTab('agent-1', '#fff');
    tab.editor = { name: 'notes.txt', path: '/Users/derrick/project/notes.txt', size: '8 B', url: '/open/1' };
    const shorten = (p: string) => (p === tab.editor?.path ? '$root/notes.txt' : p);
    const view = buildTabView(tab, { ...defaultContext, shorten });
    expect(view.editor?.path).toBe('$root/notes.txt');
    expect(view.editor?.name).toBe('notes.txt');
  });

  it('marks a new file unsaved for the reveal button while still shortening its path', () => {
    const tab = makeTab('agent-1', '#fff');
    tab.editor = { name: 'notes.txt', path: '/Users/derrick/project/notes.txt', size: '8 B', url: '/open/1', newFile: true };
    const shorten = (p: string) => (p === tab.editor?.path ? '$root/notes.txt' : p);
    const view = buildTabView(tab, { ...defaultContext, shorten });
    expect(view.editor?.revealBlocked).toBe('unsaved');
    expect(view.editor?.path).toBe('$root/notes.txt');
  });

  it('carries no revealBlocked field at all for an ordinary editor', () => {
    const tab = makeTab('agent-1', '#fff');
    tab.editor = { name: 'notes.txt', path: '/tmp/notes.txt', size: '8 B', url: '/open/1' };
    const view = buildTabView(tab, defaultContext);
    expect(view.editor && 'revealBlocked' in view.editor).toBe(false);
  });

  // The helper must see the absolute path, not the shortened one: a path rewritten by `shorten`
  // would no longer sit under the cache root, so the projection would silently lose its reason.
  it('reports no route for an orphaned remote cache file while shorten still rewrites its path', () => {
    const file = orphanedRemoteFile();
    const tab = makeTab('agent-1', '#fff');
    tab.editor = { name: 'notes.txt', path: file, size: '8 B', url: '/open/1' };
    const shorten = (p: string) => (p === file ? '$remote/notes.txt' : p);
    const view = buildTabView(tab, { ...defaultContext, shorten });
    expect(view.editor?.revealBlocked).toBe('no-route');
    expect(view.editor?.path).toBe('$remote/notes.txt');
  });

  it('exposes the tab pending question', () => {
    const tab = makeTab('agent-1', '#fff');
    const pending = { id: 'question-1', tab: 'agent-1', kind: 'ask' as const, question: 'What port?' };
    const view = buildTabView(tab, { ...defaultContext, pendingQuestion: pending });
    expect(view.pendingQuestion).toEqual(pending);
  });

  it('exposes a single question without batch-only fields', () => {
    const tab = makeTab('agent-1', '#fff');
    const pending = { id: 'question-1', tab: 'agent-1', kind: 'ask' as const, question: 'What port?' };
    const view = buildTabView(tab, { ...defaultContext, pendingQuestion: pending });
    expect(view.pendingQuestion).toStrictEqual(pending);
    expect(view.pendingQuestion).not.toHaveProperty('questions');
    expect(view.pendingQuestion).not.toHaveProperty('header');
  });

  // TabView is a discriminated union: narrowing on `view` must make the matching payload available
  // without a non-null assertion, and a tab that cannot supply that payload must drop the view.
  describe('discriminated view payloads', () => {
    it('returns the harness member, whose payload narrows with the discriminant', () => {
      const tab = makeTab('claude', '#fff');
      tab.view = 'harness';
      tab.harness = { name: 'claude', program: 'claude', ptyId: 'pty1', status: 'running' };

      const view = buildTabView(tab, defaultContext);
      expect(view.view).toBe('harness');
      assert(view.view === 'harness', 'expected a harness view');
      expect(view.harness).toEqual(tab.harness);
    });

    it('drops the view when the tab names one but its payload is absent', () => {
      const tab = makeTab('claude', '#fff');
      tab.view = 'harness';

      const view = buildTabView(tab, defaultContext);
      expect(view.view).toBeUndefined();
      expect(view.harness).toBeUndefined();
    });

    it('returns a plain view with no payload for a normal tab', () => {
      const view = buildTabView(makeTab('agent-1', '#fff'), defaultContext);
      expect(view.view).toBeUndefined();
      expect(view.plugin).toBeUndefined();
      expect(view.editor).toBeUndefined();
    });

    it('emits a view-only member for the notifications tab', () => {
      const tab = makeTab('notifications', '#fff');
      tab.view = 'notifications';

      const view = buildTabView(tab, defaultContext);
      expect(view.view).toBe('notifications');
    });
  });
});

// The wrapper every state event goes through. Its two closures are the only readers of the remote
// channel's per-tab state, and they are read at view time precisely so nothing has to be copied onto
// the tab to outlive a reconnect.
describe('buildTabViews', () => {
  const noAcp = (): undefined => undefined;
  const noQuestion = (): PendingQuestionView | PendingBatchView | undefined => undefined;
  const noWorkspace = (): string | undefined => undefined;

  function remoteManagers(overrides: {
    workspaceOf?: (label: string) => string | undefined;
    reconnectingOf?: (label: string) => boolean;
    pendingFor?: (label: string) => PendingQuestionView | PendingBatchView | undefined;
    provisioning?: (dir: string) => boolean;
  } = {}) {
    return {
      tab: { workingDirOf: () => '/repo' },
      questions: {
        pendingFor: overrides.pendingFor ?? noQuestion,
      },
      workspace: { provisioning: overrides.provisioning ?? (() => false) },
      remote: {
        workspaceOf: overrides.workspaceOf ?? noWorkspace,
        reconnectingOf: overrides.reconnectingOf ?? (() => false),
        projectedChildOf: ((): undefined => { return; }),
      },
      plugins: { declarations: [] },
    } as unknown as Managers;
  }

  function remoteTab(label: string, overrides: Partial<Tab> = {}): Tab {
    const tab = makeTab(label, '#fff');
    tab.view = 'harness';
    tab.harness = { name: 'claude', program: 'claude', ptyId: 'pty1', status: 'running' };
    tab.remote = { host: 'devbox', address: 'devbox:/srv/project' };
    return Object.assign(tab, overrides);
  }

  const sources = {
    connectionsFor: () => [],
    acpLabel: noAcp,
    scheduleView: () => [],
    shorten: (path: string) => path,
  };
  const build = (tabs: Tab[], managers: Managers) => buildTabViews(tabs, { ...sources, managers });

  it('maps every tab in strip order', () => {
    const tabs = [makeTab('janus', '#fff'), makeTab('notes', '#fff')];
    expect(build(tabs, remoteManagers()).map((view) => view.label)).toEqual(['janus', 'notes']);
  });

  it('projects the same editor reveal state in the snapshot and the single-tab update', () => {
    const tab = makeTab('notes', '#fff');
    tab.editor = { name: 'notes.txt', path: '/tmp/notes.txt', size: '8 B', url: '/open/1', newFile: true };
    const managers = remoteManagers();
    const single = buildManagedTabView(tab, { ...sources, managers });
    const snapshot = build([tab], managers)[0]!;

    expect(snapshot.editor).toEqual(single.editor);
    expect(snapshot.editor?.revealBlocked).toBe('unsaved');
  });

  it('carries the same populated tab data in a full snapshot and a single-tab update', () => {
    const tab = makeTab('worker', '#fff');
    tab.hasCommandQueue = true;
    tab.runtime = { busy: true, context: [], queue: ['echo queued'] };

    const pendingQuestion: PendingQuestionView = { id: 'q1', tab: tab.label, kind: 'ask', question: 'Which port?' };
    const connection: ConnectionView = { text: 'Worker shell', kind: 'shell' };
    const schedule: ScheduleView = { id: 'check', spec: 'every 1m', next: 'in 1m', recurring: true };
    const port = {
      tabs: [makeTab('janus', '#fff'), tab],
      managers: remoteManagers({ pendingFor: (label) => label === tab.label ? pendingQuestion : undefined }),
      shorten: (path: string) => path === '/repo' ? '$root' : path,
    };
    const connectionsFor = (label: string) => label === tab.label ? [connection] : [];
    const acpLabel = (label: string) => label === tab.label ? 'provider/model' : undefined;
    const scheduleView = (label: string) => label === tab.label ? [schedule] : [];

    const updated = managerTabView(port, tab.label, connectionsFor, acpLabel, scheduleView);
    const snapshot = managerView(port, connectionsFor, acpLabel, scheduleView);

    expect(updated).toMatchObject({
      label: tab.label,
      busy: true,
      cwd: '$root',
      acp: 'provider/model',
      connections: [connection],
      schedule: [schedule],
      hasCommandQueue: true,
      commandQueue: ['echo queued'],
      pendingQuestion,
    });
    expect(updated).toStrictEqual(snapshot[1]);
  });

  it('reads each tab\'s workspace from the channel rather than the tab', () => {
    const views = build([remoteTab('a'), remoteTab('b')], remoteManagers({
      workspaceOf: (label) => (label === 'a' ? '/remote/a' : '/remote/b'),
    }));

    expect(views.map((view) => view.flags)).toEqual([['workspaced'], ['workspaced']]);
    expect(views.every((view) => !('provisioning' in (view.remote ?? {})))).toBe(true);
  });

  it('marks a remote tab still waiting for its channel to name a workspace as provisioning', () => {
    const views = build([remoteTab('a')], remoteManagers({ workspaceOf: noWorkspace }));

    expect(views[0]!.remote?.provisioning).toBe(true);
  });

  it('reads a local tab\'s in-flight clone from the workspace manager', () => {
    const tab = makeTab('a', '#fff');
    tab.workspaceDir = '/tmp/clone';
    const views = build([tab], remoteManagers({ provisioning: (dir) => dir === '/tmp/clone' }));

    expect(views[0]!.flags).toEqual(['provisioning']);
  });

  it('carries the channel\'s reconnecting state onto the remote target', () => {
    const views = build([remoteTab('a')], remoteManagers({
      workspaceOf: () => '/remote/a',
      reconnectingOf: () => true,
    }));

    expect(views[0]!.remote?.reconnecting).toBe(true);
  });

  it('leaves a healthy remote target with neither key set', () => {
    const views = build([remoteTab('a')], remoteManagers({ workspaceOf: () => '/remote/a' }));

    expect(views[0]!.remote).toEqual({ host: 'devbox', address: 'devbox:/srv/project' });
  });

  // The recording flag is driven entirely by whether this field is present, so its absence has to
  // mean "not yet" rather than "not applicable" — a tab waiting on its workspace still shows a plain
  // flag, and only a plugin tab, which never records at all, is told apart by its view discriminant.
  it('sends no recording for a tab that has produced no output yet', () => {
    const views = build([remoteTab('a'), makeTab('notes', '#fff')], remoteManagers());

    expect(views[0]!.harness?.recording).toBeUndefined();
    expect('recording' in (views[1]!.plugin ?? {})).toBe(false);
  });

  it('mirrors the recording onto a harness tab\'s own payload, where its row reads it', () => {
    const tab = remoteTab('a', { recording: '/project/.janissary/recordings/a-2026.cast' });
    const views = build([tab], remoteManagers());

    expect(views[0]!.harness?.recording).toBe('/project/.janissary/recordings/a-2026.cast');
  });

  it('mirrors it onto a plugin tab\'s envelope too, so a shell tab\'s row reads the same field', () => {
    const tab = makeTab('devbox', '#fff');
    tab.view = 'plugin';
    tab.plugin = { id: 'shell', instanceKey: 'k', schemaVersion: 2, payload: {}, fileRefs: [] };
    tab.recording = '/project/.janissary/recordings/devbox-2026.cast';

    expect(build([tab], remoteManagers())[0]!.plugin?.recording)
      .toBe('/project/.janissary/recordings/devbox-2026.cast');
  });

  it('mirrors recordingOff onto the harness view and the plugin view', () => {
    const harnessTab = remoteTab('a');
    harnessTab.recordingOff = true;
    const pluginTab = makeTab('shell', '#fff');
    pluginTab.view = 'plugin';
    pluginTab.plugin = { id: 'shell', instanceKey: 'k', schemaVersion: 2, payload: {}, fileRefs: [] };
    pluginTab.recordingOff = true;
    const quiet = remoteTab('b');

    const views = build([harnessTab, pluginTab, quiet], remoteManagers());

    expect(views[0]!.harness?.recordingOff).toBe(true);
    expect(views[1]!.plugin?.recordingOff).toBe(true);
    expect(views[2]!.harness).not.toHaveProperty('recordingOff');
  });

  it('carries a plugin tab\'s transcript on its envelope', () => {
    const tab = makeTab('shell', '#fff');
    tab.view = 'plugin';
    tab.plugin = { id: 'shell', instanceKey: 'k', schemaVersion: 2, payload: {}, fileRefs: [] };
    tab.transcript = '/project/.janissary/shell-transcripts/shell-2026.txt';

    expect(build([tab], remoteManagers())[0]!.plugin?.transcript)
      .toBe('/project/.janissary/shell-transcripts/shell-2026.txt');
  });

  it('omits the transcript key from a plugin tab whose transcript has not opened', () => {
    const tab = makeTab('shell', '#fff');
    tab.view = 'plugin';
    tab.plugin = { id: 'shell', instanceKey: 'k', schemaVersion: 2, payload: {}, fileRefs: [] };
    const plugin = build([tab], remoteManagers())[0]!.plugin;

    expect(plugin).toBeDefined();
    expect('transcript' in (plugin ?? {})).toBe(false);
  });

  it('never mirrors a transcript onto a harness tab\'s payload', () => {
    const tab = remoteTab('a', { transcript: '/project/.janissary/shell-transcripts/a-2026.txt' });
    const harness = build([tab], remoteManagers())[0]!.harness;

    expect(harness).toBeDefined();
    expect('transcript' in (harness ?? {})).toBe(false);
  });

  it('leaves an existing harness payload otherwise untouched', () => {
    const tab = remoteTab('a');
    const views = build([tab], remoteManagers());

    expect(views[0]!.harness).toEqual({ name: 'claude', program: 'claude', ptyId: 'pty1', status: 'running' });
  });

  it('reads each tab\'s pending question from the question manager', () => {
    const pending = { id: 'question-1', tab: 'a', kind: 'ask' as const, question: 'What port?' };
    const views = build([makeTab('a', '#fff')], remoteManagers({ pendingFor: () => pending }));

    expect(views[0]!.pendingQuestion).toEqual(pending);
  });

  const draftBatch: PendingBatchView = {
    kind: 'batch',
    id: 'batch-1',
    tab: 'worker',
    questions: [
      { id: 'port', kind: 'ask', question: 'Which port?' },
      { id: 'host', kind: 'ask', question: 'Which host?' },
    ],
    draft: { step: 1, answers: { port: '8080' } },
  };

  it('reads a draft-bearing batch from the question manager into the view', () => {
    const views = build([makeTab('worker', '#fff')], remoteManagers({
      pendingFor: () => draftBatch,
    }));

    expect(views[0]!.pendingQuestion).toEqual(draftBatch);
    expect(views[0]!.pendingQuestion).toMatchObject({ draft: { step: 1, answers: { port: '8080' } } });
  });

  it('leaves the pending field empty for a tab whose manager has no question or batch', () => {
    const views = build([makeTab('worker', '#fff')], remoteManagers());

    expect(views[0]!.pendingQuestion).toBeUndefined();
  });

  it('carries the saved batch step and answers in both a full snapshot and a single-tab update', () => {
    const tab = makeTab('worker', '#fff');
    const port = {
      tabs: [tab],
      managers: remoteManagers({ pendingFor: () => draftBatch }),
      shorten: (path: string) => path,
    };

    const updated = managerTabView(port, tab.label, sources.connectionsFor, sources.acpLabel, sources.scheduleView);
    const snapshot = managerView(port, sources.connectionsFor, sources.acpLabel, sources.scheduleView);

    expect(updated?.pendingQuestion).toEqual(draftBatch);
    expect(updated).toStrictEqual(snapshot[0]);
  });

  it('never marks a local tab from the remote channel\'s answers', () => {
    const views = build([makeTab('a', '#fff')], remoteManagers({
      workspaceOf: () => '/remote/a',
      reconnectingOf: () => true,
    }));

    expect(views[0]!.remote).toBeUndefined();
    expect(views[0]!.flags).toEqual([]);
  });
});
