import { assert, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Controller } from '../controller.js';
import { createControllerTestProject } from '../controller/test-project.js';
import { seedRootTab, seedTestTab } from '../tab/root-tab-test-fixture.js';
import { tabRuntime } from '../tab/runtime.js';
import { createLocalExecutor } from './executor.js';

const project = createControllerTestProject();
let controller: Controller;

beforeEach(() => {
  controller = project.create();
  seedRootTab(controller.managers.tab);
});

afterEach(async () => {
  await project.dispose();
  vi.restoreAllMocks();
});

describe('closing a caller tab with an open delegated child', () => {
  it('removes the child tab and discards the run instead of resurrecting the child as closing', async () => {
    const tabs = controller.managers.tab;
    const caller = seedTestTab(tabs, 'build');
    tabRuntime(caller).incarnation = 'build-incarnation';
    vi.spyOn(controller.managers.harness, 'openDelegated').mockImplementation((_launch, _invocation, background) => {
      const child = seedTestTab(tabs, 'child');
      background.report({ type: 'tab', label: child.label });
      background.report({ type: 'started', label: child.label, ptyId: 'child-pty' });
    });
    const executor = createLocalExecutor(controller.managers);
    const identity = { sourceId: 'build', incarnation: 'build-incarnation' };
    const signal = new AbortController().signal;

    const launched = await executor(
      'harness',
      { action: 'launch', harness: 'claude', command: 'go' },
      signal,
      identity,
    );
    expect(launched.isError).toBe(false);
    await Promise.resolve();
    expect(tabs.byLabel('child')).toBeDefined();

    await tabs.closeTab(tabs.findIndex('build'));
    await Promise.resolve();

    expect(tabs.byLabel('child')).toBeUndefined();
    const listed = await executor('harness', { action: 'list' }, signal, identity);
    expect(listed.isError).toBe(false);
    expect(listed.structuredContent).toEqual({ runs: [] });
  });

  it('removes a parented delegated child with its caller subtree, released once', async () => {
    const tabs = controller.managers.tab;
    const caller = seedTestTab(tabs, 'build');
    tabRuntime(caller).incarnation = 'build-incarnation';
    vi.spyOn(controller.managers.harness, 'openDelegated').mockImplementation((_launch, _invocation, background) => {
      const child = seedTestTab(tabs, 'child');
      const stored = tabs.byLabel(child.label);
      if (stored) {
        stored.parentIncarnation = 'build-incarnation';
        tabRuntime(stored).incarnation = 'child-incarnation';
      }
      background.report({ type: 'tab', label: child.label });
      background.report({ type: 'started', label: child.label, ptyId: 'child-pty' });
    });
    const shellClose = vi.spyOn(controller.managers.shell, 'closeTab');
    const executor = createLocalExecutor(controller.managers);
    const identity = { sourceId: 'build', incarnation: 'build-incarnation' };
    const signal = new AbortController().signal;

    const launched = await executor(
      'harness',
      { action: 'launch', harness: 'claude', command: 'go' },
      signal,
      identity,
    );
    expect(launched.isError).toBe(false);
    await Promise.resolve();
    expect(tabs.byLabel('child')).toBeDefined();

    await tabs.closeTab(tabs.findIndex('build'));
    await Promise.resolve();
    await Promise.resolve();

    expect(tabs.byLabel('build')).toBeUndefined();
    expect(tabs.byLabel('child')).toBeUndefined();
    expect(shellClose.mock.calls.filter((call) => call[0] === 'child')).toHaveLength(1);
    const listed = await executor('harness', { action: 'list' }, signal, identity);
    expect(listed.isError).toBe(false);
    expect(listed.structuredContent).toEqual({ runs: [] });
  });

  it('releases a provisioning child workspace when its parent closes and creates no tab afterward', async () => {
    const tabs = controller.managers.tab;
    const parent = seedTestTab(tabs, 'parent');
    tabRuntime(parent).incarnation = 'parent-incarnation';
    seedTestTab(tabs, 'provisioning-child');
    const child = tabs.byLabel('provisioning-child');
    assert(child, 'expected the provisioning child tab');
    child.parentIncarnation = 'parent-incarnation';
    tabRuntime(child).incarnation = 'child-incarnation';
    child.workspaceDir = '/tmp/provisioning-child-clone';
    const cancel = vi.fn(() => {});
    child.workspaceCancel = cancel;
    const release = vi.spyOn(controller.managers.workspace, 'release').mockResolvedValue(undefined);
    const cancelByLabel = vi.spyOn(controller.managers.workspace, 'cancel');

    await tabs.closeTab(tabs.findIndex('parent'));
    await Promise.resolve();

    expect(tabs.byLabel('parent')).toBeUndefined();
    expect(tabs.byLabel('provisioning-child')).toBeUndefined();
    expect(tabs.byLabel('janus')).toBeDefined();
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(cancelByLabel).not.toHaveBeenCalledWith('provisioning-child');
    expect(release).toHaveBeenCalledTimes(1);
    expect(release).toHaveBeenCalledWith('/tmp/provisioning-child-clone');
  });
});
