import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { execSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { activate } from './activate.js';
import type { DiffPayload } from './shared.js';

// The host's own rule for a published payload, imported rather than copied: it is what refuses a
// tab whose payload carries a property whose value is `undefined`, which no guard notices.
import { isJsonCompatible } from '../json-compatible.js';

// The plugin under test, run against a real temporary repository: the change set it renders is
// git's answer, and only git gives that. The capabilities are fakes, the way the search plugin's
// activation test fakes them.

function makeCapabilities(overrides: Record<string, unknown> = {}) {
  const openOrFocusTab = vi.fn();
  const updateTab = vi.fn((_key: string, factory: () => { payload: unknown }) => factory());
  const openInEditor = vi.fn();
  const dispatchLineWithOutput = vi.fn(async () => ({ dispatched: true, output: '' }));
  const rejectRequest = vi.fn((reason: string) => { throw new Error(reason); });
  const reportFailure = vi.fn((reason: unknown) => { throw new Error(String(reason)); });
  const originTab = vi.fn(() => shellRecord());
  const readSettings = vi.fn(() => ({}) as Record<string, unknown>);
  const saveSettings = vi.fn(() => true);
  // A remote workspace's tab joins the channel through `launchTab`, which never focuses an existing
  // tab, so a mock that only records the request is enough to see which tab was joined.
  const launchTab = vi.fn(() => ({ label: 'diff-2' }));
  const capabilities = {
    openOrFocusTab, updateTab, openInEditor, dispatchLineWithOutput, rejectRequest, reportFailure, originTab,
    readSettings, saveSettings, launchTab,
    ...overrides,
  };
  return {
    capabilities: capabilities as never, openOrFocusTab, updateTab, openInEditor, dispatchLineWithOutput,
    originTab, readSettings, saveSettings, launchTab,
  };
}

// The record the host answers for a shell tab, which is the kind whose workspace the clause serves.
// Built the way `lineCapabilities` builds it, so the clause's narrowing is exercised rather than
// blended away by a fake that answers a bare workspace.
function shellRecord(overrides: Record<string, unknown> = {}) {
  return { view: 'plugin' as const, plugin: 'shell', ...overrides };
}

const settledTab: DiffPayload = {
  instanceKey: 'diff', root: '$root/', state: 'done', message: '', split: false, source: 'all', files: [],
};

function lastPayload(updateTab: ReturnType<typeof vi.fn>): DiffPayload {
  const factory = updateTab.mock.calls.at(-1)?.[1] as (() => { payload: DiffPayload }) | undefined;
  if (factory === undefined) throw new Error('no tab update was published');
  return factory().payload;
}

const intent = (tab: DiffPayload, name: string, payload: unknown) =>
  ({ tab: 'diff', intent: name, payload, tabPayload: tab });

// A recompute runs real git processes, so a fixed wait races the suite's load. Wait for the publish
// that is newer than the one the test starts from, which is the recompute's result itself — a
// recompute publishes nothing while it runs, so the body never blinks between polls.
const settled = async (updateTab: ReturnType<typeof vi.fn>): Promise<DiffPayload> => {
  const before = updateTab.mock.calls.length;
  await vi.waitFor(() => { expect(updateTab.mock.calls.length).toBeGreaterThan(before); }, { timeout: 10_000, interval: 25 });
  return lastPayload(updateTab);
};

function initRepo(root: string): void {
  execSync('git init -b master', { cwd: root, stdio: 'pipe' });
  execSync('git config user.email test@test.com', { cwd: root, stdio: 'pipe' });
  execSync('git config user.name test', { cwd: root, stdio: 'pipe' });
}

function commitAll(root: string): void {
  execSync('git add -A', { cwd: root, stdio: 'pipe' });
  execSync('git commit -m init', { cwd: root, stdio: 'pipe' });
}

describe('diff plugin activation', () => {
  let root: string;
  let repo: string;

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'diff-activate-'));
    repo = path.join(root, 'repo');
    mkdirSync(repo);
    initRepo(repo);
    writeFileSync(path.join(repo, 'a.txt'), 'one');
    commitAll(repo);
    writeFileSync(path.join(repo, 'a.txt'), 'two');
  });

  afterEach(() => { rmSync(root, { recursive: true, force: true }); });

  it('accepts full-file view intents and publishes expanded Git context', async () => {
    const lines = Array.from({ length: 60 }, (_, index) => `line ${index + 1}`);
    writeFileSync(path.join(repo, 'a.txt'), `${lines.join('\n')}\n`);
    commitAll(repo);
    lines[10] = 'changed above';
    lines[29] = 'changed';
    writeFileSync(path.join(repo, 'a.txt'), `${lines.join('\n')}\n`);
    const { capabilities, updateTab } = makeCapabilities({
      originTab: vi.fn(() => ({ label: 'shell', cwd: repo, root: repo, workspace: undefined })),
    });
    const activation = activate();
    activation.command?.('', capabilities);
    const initial = await settled(updateTab);
    expect(activation.intent(intent(initial, 'context', { path: 'a.txt', fullFile: true }), capabilities)).toBeNull();
    await vi.waitFor(() => { expect(lastPayload(updateTab).files[0].contextLines).toBe(1_000_000); });
    expect(lastPayload(updateTab).files[0].hunks[0].lines.filter((line) => line.kind !== 'removed')).toHaveLength(60);
    activation.intent(intent(initial, 'context', { path: 'a.txt', fullFile: false }), capabilities);
    await vi.waitFor(() => { expect(lastPayload(updateTab).files[0].contextLines).toBeUndefined(); });
    expect(lastPayload(updateTab).files[0].hunks[0].lines.length).toBe(initial.files[0].hunks[0].lines.length);
    activation.intent(intent(initial, 'refresh', {}), capabilities);
    await vi.waitFor(() => { expect(lastPayload(updateTab).files[0].contextLines).toBeUndefined(); });
    expect(isJsonCompatible(lastPayload(updateTab))).toBe(true);
    activation.dispose?.();
  });

  it('validates its own payload', () => {
    const activation = activate();
    expect(activation.isPayload({})).toBe(false);
    expect(activation.isPayload(settledTab)).toBe(true);
    expect(activation.isPayload({ ...settledTab, files: [{ path: 'a.txt' }] })).toBe(false);
  });

  it('refuses a file, having claimed no extensions', () => {
    const activation = activate();
    const { capabilities } = makeCapabilities();
    expect(() => activation.opener?.inline?.('a.txt', capabilities)).toThrow('diff opens no files');
  });

  it('opens the tab on the project root of the tab that ran the command', async () => {
    const { capabilities, openOrFocusTab, updateTab } = makeCapabilities({
      originTab: vi.fn(() => ({ label: 'shell', cwd: repo, root: repo, workspace: undefined })),
    });
    activate().command?.('', capabilities);
    await settled(updateTab);
    expect(openOrFocusTab).toHaveBeenCalledTimes(1);
    expect(lastPayload(updateTab).files.map((file) => file.path)).toEqual(['a.txt']);
  });

  // The host builds a fresh capability object for every call, bound to that call's tab, and the first
  // caller's may since have closed — so each call has to act through its own.
  it('opens the tab through the capabilities of the call that asked, not the first caller\'s', async () => {
    const origin = () => ({ label: 'shell', cwd: repo, root: repo, workspace: undefined });
    const first = makeCapabilities({ originTab: vi.fn(origin) });
    const second = makeCapabilities({ originTab: vi.fn(origin) });
    const activation = activate();
    activation.command?.('', first.capabilities);
    await settled(first.updateTab);
    activation.command?.('', second.capabilities);
    expect(first.openOrFocusTab).toHaveBeenCalledTimes(1);
    expect(second.openOrFocusTab).toHaveBeenCalledTimes(1);
    activation.dispose?.();
  });

  it('opens a file through the capabilities of the intent that asked', async () => {
    const origin = () => ({ label: 'shell', cwd: repo, root: repo, workspace: undefined });
    const first = makeCapabilities({ originTab: vi.fn(origin) });
    const second = makeCapabilities({ originTab: vi.fn(origin) });
    const activation = activate();
    activation.command?.('', first.capabilities);
    await settled(first.updateTab);
    activation.intent(intent(settledTab, 'open', { path: 'a.txt', line: 1 }), second.capabilities);
    activation.intent(intent(settledTab, 'open-media', { path: 'pic.png' }), second.capabilities);
    expect(second.openInEditor).toHaveBeenCalledWith(path.join(repo, 'a.txt'), 1);
    expect(second.dispatchLineWithOutput).toHaveBeenCalledWith(`open ${path.join(repo, 'pic.png')}`);
    expect(first.openInEditor).not.toHaveBeenCalled();
    expect(first.dispatchLineWithOutput).not.toHaveBeenCalled();
    activation.dispose?.();
  });

  it('reads a joined remote workspace through the capabilities its ready callback receives', async () => {
    const remoteWorkspace = '/srv/proj/.janissary/workspace/remote';
    const launching = makeCapabilities({
      originTab: vi.fn(() => ({
        label: 'remote', cwd: '/srv/proj', root: repo, remote: true as const,
        workspace: { dir: remoteWorkspace }, ...shellRecord(),
      })),
      readWorkspaceChangeSet: vi.fn(() => Promise.resolve({ kind: 'files', files: [] })),
    });
    const ready = makeCapabilities({
      readWorkspaceChangeSet: vi.fn(() => Promise.resolve({ kind: 'files', files: [] })),
    });
    const activation = activate();
    activation.command?.('on remote', launching.capabilities);
    const call = launching.launchTab.mock.calls[0] as unknown as [
      string, unknown,
      (resources: never, start: { label: string; cwd: string; workspaceDir: string; host: string }) => unknown,
      (event: unknown, capabilities: never) => void,
    ];
    const factory = call[2];
    const onReady = call[3];
    factory(undefined as never, { label: 'diff-2', cwd: '/srv/proj', workspaceDir: remoteWorkspace, host: 'devbox' });
    onReady({ label: 'diff-2' }, ready.capabilities);
    const readyRead = (ready.capabilities as { readWorkspaceChangeSet: ReturnType<typeof vi.fn> }).readWorkspaceChangeSet;
    const launchingRead = (launching.capabilities as { readWorkspaceChangeSet: ReturnType<typeof vi.fn> }).readWorkspaceChangeSet;
    await vi.waitFor(() => { expect(readyRead).toHaveBeenCalledTimes(1); });
    expect(launchingRead).not.toHaveBeenCalled();
    activation.dispose?.();
  });

  it('roots a remote workspace diff at the origin directory when the join reports the entry workspace', async () => {
    const entryWorkspace = '/srv/proj/.janissary/workspace/entry';
    const childClone = '/srv/proj/.janissary/workspace/run-clone';
    const launching = makeCapabilities({
      originTab: vi.fn(() => ({
        label: 'child', cwd: childClone, root: repo, remote: true as const,
        workspace: { dir: childClone }, ...shellRecord(),
      })),
      readWorkspaceChangeSet: vi.fn(() => Promise.resolve({ kind: 'files', files: [] })),
    });
    const ready = makeCapabilities({
      readWorkspaceChangeSet: vi.fn(() => Promise.resolve({ kind: 'files', files: [] })),
    });
    const activation = activate();
    activation.openSibling?.(launching.capabilities);
    const call = launching.launchTab.mock.calls[0] as unknown as [
      string, unknown,
      (resources: never, start: { label: string; cwd: string; workspaceDir: string; host: string }) => unknown,
      (event: unknown, capabilities: never) => void,
    ];
    call[2](undefined as never, { label: 'diff-2', cwd: childClone, workspaceDir: entryWorkspace, host: 'devbox' });
    call[3]({ label: 'diff-2' }, ready.capabilities);
    const readyRead = (ready.capabilities as { readWorkspaceChangeSet: ReturnType<typeof vi.fn> }).readWorkspaceChangeSet;
    await vi.waitFor(() => { expect(readyRead).toHaveBeenCalledTimes(1); });
    expect(readyRead).toHaveBeenCalledWith([], 'all', childClone);
    activation.dispose?.();
  });

  it('scopes to a path argument and abbreviates the root for the header', async () => {
    mkdirSync(path.join(repo, 'sub'));
    writeFileSync(path.join(repo, 'sub', 'inner.txt'), 'x');
    writeFileSync(path.join(repo, 'outer.txt'), 'y');
    execSync('git add -A', { cwd: repo, stdio: 'pipe' });
    execSync('git commit -m second', { cwd: repo, stdio: 'pipe' });
    writeFileSync(path.join(repo, 'sub', 'inner.txt'), 'changed');
    writeFileSync(path.join(repo, 'outer.txt'), 'changed');
    const { capabilities, updateTab } = makeCapabilities({
      originTab: vi.fn(() => ({ label: 'shell', cwd: repo, root: repo, workspace: undefined })),
    });
    activate().command?.('sub', capabilities);
    const payload = await settled(updateTab);
    expect(payload.files.map((file) => file.path)).toEqual(['inner.txt']);
    expect(payload.root).toBe('$root/sub');
  });

  it('rejects a path argument that escapes the project root', () => {
    const { capabilities, openOrFocusTab } = makeCapabilities({
      originTab: vi.fn(() => ({ label: 'shell', cwd: repo, root: repo, workspace: undefined })),
    });
    expect(() => activate().command?.('../elsewhere', capabilities)).toThrow('outside the project root');
    expect(openOrFocusTab).not.toHaveBeenCalled();
  });

  it('rejects a path argument that is not a directory there, as a typo rather than a non-repository', () => {
    const { capabilities, openOrFocusTab } = makeCapabilities({
      originTab: vi.fn(() => ({ label: 'shell', cwd: repo, root: repo, workspace: undefined })),
    });
    expect(() => activate().command?.('<nosuchdir>', capabilities)).toThrow(
      String.raw`Cannot diff \<\<nosuchdir\>\>: no such directory.`,
    );
    expect(openOrFocusTab).not.toHaveBeenCalled();
  });

  it('rejects a path argument naming a file rather than a directory', () => {
    const { capabilities, openOrFocusTab } = makeCapabilities({
      originTab: vi.fn(() => ({ label: 'shell', cwd: repo, root: repo, workspace: undefined })),
    });
    expect(() => activate().command?.('a.txt', capabilities)).toThrow('no such directory');
    expect(openOrFocusTab).not.toHaveBeenCalled();
  });

  it('re-scopes the open tab rather than opening a second one', async () => {
    const origin = { label: 'shell', cwd: repo, root: repo, workspace: undefined };
    mkdirSync(path.join(repo, 'sub'));
    const { capabilities, openOrFocusTab, updateTab } = makeCapabilities({ originTab: vi.fn(() => origin) });
    const activation = activate();
    activation.command?.('', capabilities);
    await settled(updateTab);
    activation.command?.('sub', capabilities);
    await settled(updateTab);
    expect(openOrFocusTab).toHaveBeenCalledTimes(2);
    expect(openOrFocusTab.mock.calls.every(([key]) => key === 'diff')).toBe(true);
    expect(lastPayload(updateTab).files.map((file) => file.path)).toEqual([]);
  });

  it('recomputes when the command is run again', async () => {
    const { capabilities, updateTab } = makeCapabilities({
      originTab: vi.fn(() => ({ label: 'shell', cwd: repo, root: repo, workspace: undefined })),
    });
    const activation = activate();
    activation.command?.('', capabilities);
    await settled(updateTab);
    const published = updateTab.mock.calls.length;
    writeFileSync(path.join(repo, 'b.txt'), 'new');
    activation.command?.('', capabilities);
    await settled(updateTab);
    expect(updateTab.mock.calls.length).toBeGreaterThan(published);
    expect(lastPayload(updateTab).files.map((file) => file.path)).toEqual(['a.txt', 'b.txt']);
  });

  it('opens on the directory of the tab whose workspace button was pressed', async () => {
    const workspace = path.join(root, '.janissary', 'workspace', 'emrah');
    mkdirSync(workspace, { recursive: true });
    initRepo(workspace);
    writeFileSync(path.join(workspace, 'w.txt'), 'one');
    commitAll(workspace);
    writeFileSync(path.join(workspace, 'w.txt'), 'two');
    const { capabilities, openOrFocusTab, updateTab } = makeCapabilities({
      originTab: vi.fn(() => ({ label: 'shell', cwd: workspace, root: repo, workspace: { dir: workspace } })),
    });
    activate().openSibling?.(capabilities);
    const payload = await settled(updateTab);
    expect(openOrFocusTab).toHaveBeenCalledTimes(1);
    expect(payload.files.map((file) => file.path)).toEqual(['w.txt']);
    expect(payload.root).toBe('$workspace/emrah');
  });

  it('opens nothing for the workspace button on a tab with no workspace', () => {
    const { capabilities, openOrFocusTab } = makeCapabilities({
      originTab: vi.fn(() => ({ label: 'shell', cwd: repo, root: repo, workspace: undefined })),
    });
    activate().openSibling?.(capabilities);
    expect(openOrFocusTab).not.toHaveBeenCalled();
  });

  it('opens nothing for the workspace button on a tab whose workspace is gone', () => {
    const { capabilities, openOrFocusTab, launchTab } = makeCapabilities({
      originTab: vi.fn(() => ({
        label: 'search-1', cwd: repo, root: repo, remote: true,
        workspace: { dir: '', label: 'search-1', display: '', gone: true },
      })),
    });
    activate().openSibling?.(capabilities);
    expect(openOrFocusTab).not.toHaveBeenCalled();
    expect(launchTab).not.toHaveBeenCalled();
  });

  it('opens the workspace the clause names, titled after the tab that names it', async () => {
    const workspace = path.join(root, '.janissary', 'workspace', 'selim');
    mkdirSync(workspace, { recursive: true });
    initRepo(workspace);
    writeFileSync(path.join(workspace, 'w.txt'), 'one');
    commitAll(workspace);
    writeFileSync(path.join(workspace, 'w.txt'), 'two');
    const named = { label: 'selim', cwd: workspace, root: repo, ...shellRecord({ workspace: { dir: workspace } }) };
    const { capabilities, openOrFocusTab, updateTab } = makeCapabilities({
      originTab: vi.fn((name?: string) => (name === 'selim' ? named : shellRecord({ label: 'shell', cwd: repo, root: repo }))),
    });
    const activation = activate();
    activation.command?.('on selim', capabilities);
    const payload = await settled(updateTab);
    expect(openOrFocusTab).toHaveBeenCalledTimes(1);
    expect(openOrFocusTab.mock.calls[0][0]).toBe(`workspace:${workspace}`);
    expect(payload.files.map((file) => file.path)).toEqual(['w.txt']);
    expect(payload.root).toBe('$workspace/selim');
    expect(payload.workspace).toBe(true);
    expect(payload.host).toBeUndefined();
  });

  it('joins the channel of a remote workspace the clause names, and reads through it', () => {
    const { capabilities, launchTab, openOrFocusTab } = makeCapabilities({
      originTab: vi.fn((name?: string) => (name === 'remote'
        ? { label: 'remote', cwd: '/srv/proj', root: repo, remote: true as const, workspace: { dir: '/srv/proj/.janissary/workspace/remote' }, ...shellRecord() }
        : shellRecord({ label: 'shell', cwd: repo, root: repo }))),
    });
    activate().command?.('on remote', capabilities);
    expect(launchTab).toHaveBeenCalledTimes(1);
    const [key, request] = launchTab.mock.calls[0];
    expect(key).toBe('workspace:/srv/proj/.janissary/workspace/remote');
    expect(request).toEqual({ remote: { join: true, label: 'remote' } });
    // The join is the only route to a far-side directory, and it never focuses an existing tab, so
    // nothing else may open one.
    expect(openOrFocusTab).not.toHaveBeenCalled();
  });

  // The host tells the plugin its remote diff tab closed, so the session drops it at once.
  // Refocusing it would open a tab with no channel behind it, which then reports that the remote
  // host did not answer; the next open must join the channel again instead.
  it('rejoins the channel for a remote workspace diff that was closed, rather than refocusing it', () => {
    const remoteWorkspace = '/srv/proj/.janissary/workspace/remote';
    const fake = makeCapabilities({
      originTab: vi.fn((name?: string) => (name === 'remote'
        ? { label: 'remote', cwd: '/srv/proj', root: repo, remote: true as const, workspace: { dir: remoteWorkspace }, ...shellRecord() }
        : shellRecord({ label: 'shell', cwd: repo, root: repo }))),
    });
    const activation = activate();
    activation.command?.('on remote', fake.capabilities);
    const factory = fake.launchTab.mock.calls[0]?.[2] as unknown as (
      resources: never, start: { label: string; cwd: string; workspaceDir: string; host: string },
    ) => unknown;
    factory(undefined as never, { label: 'diff-2', cwd: '/srv/proj', workspaceDir: remoteWorkspace, host: 'devbox' });

    activation.command?.('on remote', fake.capabilities);
    expect(fake.openOrFocusTab).toHaveBeenCalledTimes(1);
    expect(fake.launchTab).toHaveBeenCalledTimes(1);

    activation.tabClosed?.(`workspace:${remoteWorkspace}`);
    activation.command?.('on remote', fake.capabilities);
    expect(fake.launchTab).toHaveBeenCalledTimes(2);
    expect(fake.openOrFocusTab).toHaveBeenCalledTimes(1);
    activation.dispose?.();
  });

  it('titles local and remote workspace diff tabs with the workspace label', () => {
    const localWorkspace = path.join(root, 'local-workspace');
    const remoteWorkspace = '/srv/project/.janissary/workspace/remote-workspace';
    const local = makeCapabilities({
      originTab: vi.fn(() => ({
        label: 'local-workspace', cwd: localWorkspace, root: repo,
        ...shellRecord({ workspace: { dir: localWorkspace } }),
      })),
    });
    const remote = makeCapabilities({
      originTab: vi.fn(() => ({
        label: 'remote-workspace', cwd: '/srv/project', root: repo, remote: true as const,
        workspace: { dir: remoteWorkspace }, ...shellRecord(),
      })),
    });

    activate().command?.('on local-workspace', local.capabilities);
    const localFactory = local.openOrFocusTab.mock.calls[0]?.[1] as ((resources: never) => { title: string }) | undefined;
    expect(localFactory?.(undefined as never).title).toBe('diff: local-workspace');

    activate().command?.('on remote-workspace', remote.capabilities);
    const remoteFactory = remote.launchTab.mock.calls[0]?.[2] as (
      (resources: never, start: { label: string; cwd: string; workspaceDir: string; host: string }) => { title: string }
    ) | undefined;
    expect(remoteFactory?.(undefined as never, {
      label: 'remote-workspace', cwd: '/srv/project', workspaceDir: remoteWorkspace, host: 'devbox',
    }).title).toBe('diff: remote-workspace');
  });

  it('focuses the workspace diff a second route already opened, rather than joining again', async () => {
    const workspace = path.join(root, '.janissary', 'workspace', 'kamil');
    mkdirSync(workspace, { recursive: true });
    initRepo(workspace);
    const named = { label: 'kamil', cwd: workspace, root: repo, ...shellRecord({ workspace: { dir: workspace } }) };
    const { capabilities, openOrFocusTab, updateTab } = makeCapabilities({
      originTab: vi.fn((name?: string) => (name === 'kamil' || name === undefined ? named : shellRecord({ label: 'shell', cwd: repo, root: repo }))),
    });
    const activation = activate();
    activation.command?.('on kamil', capabilities);
    await settled(updateTab);
    activation.openSibling?.(capabilities);
    expect(openOrFocusTab).toHaveBeenCalledTimes(2);
    expect(openOrFocusTab.mock.calls.every(([key]) => key === `workspace:${workspace}`)).toBe(true);
  });

  it('gives each workspace its own tab and keeps the project root its own', async () => {
    const first = path.join(root, '.janissary', 'workspace', 'first');
    const second = path.join(root, '.janissary', 'workspace', 'second');
    for (const workspace of [first, second]) {
      mkdirSync(workspace, { recursive: true });
      initRepo(workspace);
      writeFileSync(path.join(workspace, 'w.txt'), 'one');
      commitAll(workspace);
      writeFileSync(path.join(workspace, 'w.txt'), 'two');
    }
    const { capabilities, openOrFocusTab, updateTab } = makeCapabilities({
      originTab: vi.fn((name?: string) => (name === 'second'
        ? { label: 'second', cwd: second, root: repo, ...shellRecord({ workspace: { dir: second } }) }
        : { label: 'first', cwd: first, root: repo, ...shellRecord({ workspace: { dir: first } }) })),
    });
    const activation = activate();
    activation.command?.('on first', capabilities);
    await settled(updateTab);
    activation.command?.('on second', capabilities);
    await settled(updateTab);
    activation.command?.('', capabilities);
    await settled(updateTab);
    expect(openOrFocusTab.mock.calls.map(([key]) => key)).toEqual([
      `workspace:${first}`, `workspace:${second}`, 'diff',
    ]);
  });

  it('refuses the clause for a tab with no workspace, naming the clause', () => {
    const { capabilities } = makeCapabilities({
      originTab: vi.fn(() => ({ label: 'shell', cwd: repo, root: repo, workspace: undefined })),
    });
    expect(() => activate().command?.('on shell', capabilities)).toThrow(
      String.raw`Cannot diff on \<shell\>: no open shell or harness tab named "shell" has a workspace.`,
    );
  });

  it('refuses the clause for a tab whose workspace is still being prepared, opening nothing', () => {
    const workspace = path.join(root, '.janissary', 'workspace', 'landing');
    const named = { label: 'landing', cwd: workspace, root: repo, ...shellRecord({ workspace: { dir: workspace }, provisioning: true as const }) };
    const { capabilities, openOrFocusTab, launchTab } = makeCapabilities({
      originTab: vi.fn((name?: string) => (name === 'landing' ? named : shellRecord({ label: 'shell', cwd: repo, root: repo }))),
    });
    expect(() => activate().command?.('on landing', capabilities)).toThrow(
      String.raw`Cannot diff on \<landing\>: the workspace of "landing" is still being prepared.`,
    );
    expect(openOrFocusTab).not.toHaveBeenCalled();
    expect(launchTab).not.toHaveBeenCalled();
  });

  // The clause is written for a shell or a harness tab, and a record's workspace directory answers
  // for whichever tab happens to be standing in one. Both of these carry one and neither is one, so
  // the refusal the wording already promises is the answer — which is also how the diff of that
  // clone stays reachable, through the shell or harness tab that opened it.
  it('refuses the clause for a files tab that carries a workspace directory', () => {
    const named = { label: 'files-1', cwd: repo, root: repo, view: 'files' as const, workspace: { dir: repo } };
    const { capabilities, openOrFocusTab, launchTab } = makeCapabilities({
      originTab: vi.fn((name?: string) => (name === 'files-1' ? named : shellRecord({ label: 'shell', cwd: repo, root: repo }))),
    });
    expect(() => activate().command?.('on files-1', capabilities)).toThrow(
      String.raw`Cannot diff on \<files-1\>: no open shell or harness tab named "files-1" has a workspace.`,
    );
    expect(openOrFocusTab).not.toHaveBeenCalled();
    expect(launchTab).not.toHaveBeenCalled();
  });

  it('refuses the clause for an editor tab that carries a workspace directory', () => {
    const named = { label: 'editor-1', cwd: repo, root: repo, view: 'editor' as const, workspace: { dir: repo } };
    const { capabilities, openOrFocusTab, launchTab } = makeCapabilities({
      originTab: vi.fn((name?: string) => (name === 'editor-1' ? named : shellRecord({ label: 'shell', cwd: repo, root: repo }))),
    });
    expect(() => activate().command?.('on editor-1', capabilities)).toThrow(
      String.raw`Cannot diff on \<editor-1\>: no open shell or harness tab named "editor-1" has a workspace.`,
    );
    expect(openOrFocusTab).not.toHaveBeenCalled();
    expect(launchTab).not.toHaveBeenCalled();
  });

  it('refuses the clause for another plugin\'s tab that carries a workspace directory', () => {
    const named = { label: 'search-1', cwd: repo, root: repo, view: 'plugin' as const, plugin: 'search', workspace: { dir: repo } };
    const { capabilities, openOrFocusTab } = makeCapabilities({
      originTab: vi.fn((name?: string) => (name === 'search-1' ? named : shellRecord({ label: 'shell', cwd: repo, root: repo }))),
    });
    expect(() => activate().command?.('on search-1', capabilities)).toThrow(
      String.raw`Cannot diff on \<search-1\>: no open shell or harness tab named "search-1" has a workspace.`,
    );
    expect(openOrFocusTab).not.toHaveBeenCalled();
  });

  it('opens the workspace the clause names on a harness tab, the other kind it is for', async () => {
    const workspace = path.join(root, '.janissary', 'workspace', 'demir');
    mkdirSync(workspace, { recursive: true });
    initRepo(workspace);
    writeFileSync(path.join(workspace, 'w.txt'), 'one');
    commitAll(workspace);
    writeFileSync(path.join(workspace, 'w.txt'), 'two');
    const named = { label: 'demir', cwd: workspace, root: repo, view: 'harness' as const, workspace: { dir: workspace } };
    const { capabilities, openOrFocusTab, updateTab } = makeCapabilities({
      originTab: vi.fn((name?: string) => (name === 'demir' ? named : shellRecord({ label: 'shell', cwd: repo, root: repo }))),
    });
    const activation = activate();
    activation.command?.('on demir', capabilities);
    const payload = await settled(updateTab);
    expect(openOrFocusTab).toHaveBeenCalledTimes(1);
    expect(payload.files.map((file) => file.path)).toEqual(['w.txt']);
  });

  it('refuses the clause for a remote tab whose far-side workspace has not answered yet', () => {
    const named = {
      label: 'remote-1', cwd: '/srv/proj', root: repo, remote: true as const,
      ...shellRecord({ provisioning: true as const }),
    };
    const { capabilities, openOrFocusTab, launchTab } = makeCapabilities({
      originTab: vi.fn((name?: string) => (name === 'remote-1' ? named : shellRecord({ label: 'shell', cwd: repo, root: repo }))),
    });
    expect(() => activate().command?.('on remote-1', capabilities)).toThrow(
      String.raw`Cannot diff on \<remote-1\>: the workspace of "remote-1" is still being prepared.`,
    );
    expect(openOrFocusTab).not.toHaveBeenCalled();
    expect(launchTab).not.toHaveBeenCalled();
  });

  it('opens the tab for the same settled record the flag came off', async () => {
    const workspace = path.join(root, '.janissary', 'workspace', 'landed');
    mkdirSync(workspace, { recursive: true });
    initRepo(workspace);
    writeFileSync(path.join(workspace, 'w.txt'), 'one');
    commitAll(workspace);
    writeFileSync(path.join(workspace, 'w.txt'), 'two');
    const named = { label: 'landed', cwd: workspace, root: repo, ...shellRecord({ workspace: { dir: workspace }, provisioning: false }) };
    const { capabilities, openOrFocusTab, updateTab } = makeCapabilities({
      originTab: vi.fn((name?: string) => (name === 'landed' ? named : shellRecord({ label: 'shell', cwd: repo, root: repo }))),
    });
    const activation = activate();
    activation.command?.('on landed', capabilities);
    const payload = await settled(updateTab);
    expect(openOrFocusTab).toHaveBeenCalledTimes(1);
    expect(payload.workspace).toBe(true);
  });

  it('refuses the clause for a name no open tab holds', () => {
    const shell = shellRecord({ label: 'shell', cwd: repo, root: repo });
    const { capabilities } = makeCapabilities({
      originTab: vi.fn((name?: string) => (name === undefined ? shell : null)),
    });
    expect(() => activate().command?.('on nobody', capabilities)).toThrow(
      String.raw`Cannot diff on \<nobody\>: no open shell or harness tab named "nobody" has a workspace.`,
    );
  });

  it('escapes angle brackets in a supplied missing tab name', () => {
    const shell = shellRecord({ label: 'shell', cwd: repo, root: repo });
    const { capabilities } = makeCapabilities({
      originTab: vi.fn((name?: string) => (name === undefined ? shell : null)),
    });
    expect(() => activate().command?.('on <missing>', capabilities)).toThrow(
      String.raw`Cannot diff on \<\<missing\>\>: no open shell or harness tab named "\<missing\>" has a workspace.`,
    );
  });

  it('refuses a path argument and a clause together, with the usage line', () => {
    const { capabilities, openOrFocusTab } = makeCapabilities({
      originTab: vi.fn(() => shellRecord({ label: 'shell', cwd: repo, root: repo, workspace: { dir: repo } })),
    });
    expect(() => activate().command?.('src on shell', capabilities)).toThrow(String.raw`Usage: diff [path] [on \<tab name\>]`);
    expect(openOrFocusTab).not.toHaveBeenCalled();
  });

  it('answers not-repository for a directory outside a git repository', async () => {
    const bare = path.join(root, 'bare');
    mkdirSync(bare);
    const { capabilities, updateTab } = makeCapabilities({
      originTab: vi.fn(() => ({ label: 'shell', cwd: bare, root: bare, workspace: undefined })),
    });
    activate().command?.('', capabilities);
    const payload = await settled(updateTab);
    expect(payload.state).toBe('not-repository');
    expect(payload.files).toEqual([]);
  });

  it('opens a file at a line the diff produced', async () => {
    const { capabilities, updateTab, openInEditor } = makeCapabilities({
      originTab: vi.fn(() => ({ label: 'shell', cwd: repo, root: repo, workspace: undefined })),
    });
    const activation = activate();
    activation.command?.('', capabilities);
    await settled(updateTab);
    activation.intent(intent(settledTab, 'open', { path: 'a.txt', line: 1 }), capabilities);
    expect(openInEditor).toHaveBeenCalledWith(path.join(repo, 'a.txt'), 1);
  });

  it('opens nothing for a path that escapes the diffed root', async () => {
    const { capabilities, updateTab, openInEditor } = makeCapabilities({
      originTab: vi.fn(() => ({ label: 'shell', cwd: repo, root: repo, workspace: undefined })),
    });
    const activation = activate();
    activation.command?.('', capabilities);
    await settled(updateTab);
    activation.intent(intent(settledTab, 'open', { path: '../../../etc/passwd', line: 1 }), capabilities);
    expect(openInEditor).not.toHaveBeenCalled();
  });

  it('dispatches the open line the application already owns for a binary file', async () => {
    const { capabilities, updateTab, dispatchLineWithOutput } = makeCapabilities({
      originTab: vi.fn(() => ({ label: 'shell', cwd: repo, root: repo, workspace: undefined })),
    });
    const activation = activate();
    activation.command?.('', capabilities);
    await settled(updateTab);
    expect(activation.intent(intent(settledTab, 'open-media', { path: 'pic.png' }), capabilities)).toBeNull();
    expect(dispatchLineWithOutput).toHaveBeenCalledWith(`open ${path.join(repo, 'pic.png')}`);
  });

  it('refreshes with whitespace-only changes included', async () => {
    const { capabilities, updateTab } = makeCapabilities({
      originTab: vi.fn(() => ({ label: 'shell', cwd: repo, root: repo, workspace: undefined })),
    });
    const activation = activate();
    activation.command?.('', capabilities);
    await settled(updateTab);
    writeFileSync(path.join(repo, 'a.txt'), 'one   ');
    activation.intent(intent(settledTab, 'refresh', {}), capabilities);
    await settled(updateTab);
    expect(lastPayload(updateTab).files.map((file) => file.path)).toEqual(['a.txt']);
  });

  it('answers null from a refresh intent rather than nothing at all', async () => {
    // The host validates an intent's result with `isJsonCompatible` and disables the plugin when it
    // fails, and a handler resolving to `undefined` fails it — which a recompute returned from an
    // async handler does. Assert the answer, not just that the recompute ran.
    const { capabilities, updateTab } = makeCapabilities({
      originTab: vi.fn(() => ({ label: 'shell', cwd: repo, root: repo, workspace: undefined })),
    });
    const activation = activate();
    activation.command?.('', capabilities);
    await settled(updateTab);
    expect(activation.intent(intent(settledTab, 'refresh', {}), capabilities)).toBeNull();
  });

  it('publishes a payload the host accepts, untracked file included', async () => {
    // The host validates every published payload with `isJsonCompatible` and refuses the tab when it
    // fails. This is the check that catches an undefined-valued property, which no guard notices and
    // which a unit test with a hand-built payload never meets.
    const { capabilities, updateTab } = makeCapabilities({
      originTab: vi.fn(() => ({ label: 'shell', cwd: repo, root: repo, workspace: undefined })),
    });
    writeFileSync(path.join(repo, 'untracked.md'), 'new');
    activate().command?.('', capabilities);
    await settled(updateTab);
    const factory = updateTab.mock.calls.at(-1)?.[1] as () => { payload: unknown };
    expect(isJsonCompatible(factory().payload)).toBe(true);
  });

  it('stops publishing when a refused update disables the plugin', async () => {
    let disabled = false;
    const refusing = vi.fn(() => { disabled = true; });
    const { capabilities } = makeCapabilities({
      originTab: vi.fn(() => ({ label: 'shell', cwd: repo, root: repo, workspace: undefined })),
      updateTab: refusing,
    });
    const activation = activate();
    activation.command?.('', capabilities);
    await settled(refusing);
    const answered = activation.intent(intent(settledTab, 'refresh', {}), capabilities);
    expect(answered).toBeNull();
    await settled(refusing);
    expect(refusing).toHaveBeenCalledWith('diff', expect.any(Function));
    expect(disabled).toBe(true);
  });

  it('opens the tab in the layout its settings entry saved, and switches on the layout intent', async () => {
    // The requirement: the layout is a standing preference rather than a per-tab one, the way the
    // search tab opens with the view modes it last used. Assert both halves — the payload the tab
    // opens with carries the saved layout, and the intent changes it and saves the new one.
    const { capabilities, updateTab, saveSettings } = makeCapabilities({
      originTab: vi.fn(() => ({ label: 'shell', cwd: repo, root: repo, workspace: undefined })),
      readSettings: vi.fn(() => ({ split: true })),
    });
    const activation = activate();
    activation.command?.('', capabilities);
    await settled(updateTab);
    expect(lastPayload(updateTab).split).toBe(true);
    activation.intent(intent(settledTab, 'layout', { split: false }), capabilities);
    expect(lastPayload(updateTab).split).toBe(false);
    expect(saveSettings).toHaveBeenCalledWith({ split: false });
  });

  it('writes the settings entry once for a layout it already saved', () => {
    const { capabilities, saveSettings } = makeCapabilities({
      originTab: vi.fn(() => ({ label: 'shell', cwd: repo, root: repo, workspace: undefined })),
      readSettings: vi.fn(() => ({ split: true })),
    });
    const activation = activate();
    activation.command?.('', capabilities);
    activation.intent(intent(settledTab, 'layout', { split: true }), capabilities);
    expect(saveSettings).not.toHaveBeenCalled();
  });

  it('switches the tab to the change source the source intent names', async () => {
    // The fixture holds one unstaged edit on top of one commit, so each source answers differently:
    // all changes show the edit, staged shows nothing, and the last commit shows the file it added.
    const { capabilities, updateTab } = makeCapabilities({
      originTab: vi.fn(() => ({ label: 'shell', cwd: repo, root: repo, workspace: undefined })),
    });
    const activation = activate();
    activation.command?.('', capabilities);
    const opened = await settled(updateTab);
    expect(opened).toMatchObject({ source: 'all', files: [{ path: 'a.txt' }] });

    expect(activation.intent(intent(settledTab, 'source', { source: 'staged' }), capabilities)).toBeNull();
    expect(lastPayload(updateTab)).toMatchObject({ source: 'staged', state: 'loading', files: [] });
    expect(await settled(updateTab)).toMatchObject({ source: 'staged', state: 'done', files: [] });

    activation.intent(intent(settledTab, 'source', { source: 'commit' }), capabilities);
    expect(await settled(updateTab)).toMatchObject({
      source: 'commit', state: 'done', files: [{ path: 'a.txt', added: true }],
    });
  });

  it('opens nothing from the staged or last-commit view, and opens again from all changes', async () => {
    const { capabilities, updateTab, openInEditor, dispatchLineWithOutput } = makeCapabilities({
      originTab: vi.fn(() => ({ label: 'shell', cwd: repo, root: repo, workspace: undefined })),
    });
    const activation = activate();
    activation.command?.('', capabilities);
    await settled(updateTab);
    for (const source of ['staged', 'commit']) {
      activation.intent(intent(settledTab, 'source', { source }), capabilities);
      await settled(updateTab);
      expect(activation.intent(intent(settledTab, 'open', { path: 'a.txt', line: 1 }), capabilities)).toBeNull();
      expect(activation.intent(intent(settledTab, 'open-media', { path: 'pic.png' }), capabilities)).toBeNull();
    }
    expect(openInEditor).not.toHaveBeenCalled();
    expect(dispatchLineWithOutput).not.toHaveBeenCalled();

    activation.intent(intent(settledTab, 'source', { source: 'all' }), capabilities);
    await settled(updateTab);
    activation.intent(intent(settledTab, 'open', { path: 'a.txt', line: 1 }), capabilities);
    expect(openInEditor).toHaveBeenCalledWith(path.join(repo, 'a.txt'), 1);
  });

  it('rejects a source intent that names no change source', () => {
    const { capabilities } = makeCapabilities();
    expect(() => activate().intent(intent(settledTab, 'source', { source: 'HEAD~2' }), capabilities))
      .toThrow('invalid source payload');
  });

  it('rejects a layout intent whose payload is malformed', () => {
    const { capabilities } = makeCapabilities();
    expect(() => activate().intent(intent(settledTab, 'layout', {}), capabilities))
      .toThrow('invalid layout payload');
  });

  it('rejects an intent name the table does not declare', () => {
    const { capabilities } = makeCapabilities();
    expect(() => activate().intent(intent(settledTab, 'toString', {}), capabilities))
      .toThrow('unknown diff intent "toString"');
  });

  it('rejects a refresh intent whose payload is malformed', () => {
    const { capabilities } = makeCapabilities();
    expect(() => activate().intent(intent(settledTab, 'refresh', { hideWhitespace: true }), capabilities))
      .toThrow('invalid refresh payload');
  });

  it('publishes nothing while a recompute is in flight, so the body never blinks', async () => {
    // The symptom as reported: the once-a-second refresh published a loading payload first, and the
    // client's No changes message renders only while the state reads done, so the message unmounted
    // and remounted with every redraw. Assert the publish stays away, not just the final state.
    const { capabilities, updateTab } = makeCapabilities({
      originTab: vi.fn(() => ({ label: 'shell', cwd: repo, root: repo, workspace: undefined })),
    });
    const activation = activate();
    activation.command?.('', capabilities);
    const standing = await settled(updateTab);
    activation.intent(intent(settledTab, 'refresh', {}), capabilities);
    expect(lastPayload(updateTab)).toBe(standing);
    expect(lastPayload(updateTab).state).toBe('done');
    await settled(updateTab);
  });

  it('publishes nothing more from a recompute still in flight when disposed', async () => {
    const { capabilities, updateTab } = makeCapabilities({
      originTab: vi.fn(() => ({ label: 'shell', cwd: repo, root: repo, workspace: undefined })),
    });
    const activation = activate();
    activation.command?.('', capabilities);
    const published = updateTab.mock.calls.length;
    activation.dispose?.();
    // A second diff of the same repository, started after the disposed one and run to its result.
    const later = makeCapabilities({
      originTab: vi.fn(() => ({ label: 'shell', cwd: repo, root: repo, workspace: undefined })),
    });
    activate().command?.('', later.capabilities);
    await settled(later.updateTab);
    expect(updateTab.mock.calls.length).toBe(published);
  });
});
