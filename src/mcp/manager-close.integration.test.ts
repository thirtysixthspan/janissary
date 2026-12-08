import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Controller } from '../controller.js';
import { createControllerTestProject } from '../controller/test-project.js';
import { validateHarnessArgs } from '../harness/delegation/tool.js';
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
      validateHarnessArgs({ action: 'launch', harness: 'claude', command: 'go' }) as unknown as Record<string, unknown>,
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
});
