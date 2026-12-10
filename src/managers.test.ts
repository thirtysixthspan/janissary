import { afterEach, describe, expect, it, vi } from 'vitest';
import { createControllerTestProject } from './controller/test-project.js';
import {
  MANAGER_DISPOSE_ORDER,
  MANAGER_DISPOSE_ORDER_IS_COMPLETE,
  MANAGER_TAB_RELEASE,
  MANAGER_TAB_RELEASE_IS_COMPLETE,
  MANAGER_TAB_RELEASE_IS_TYPED,
} from './managers.js';

const positionOf = (name: string) => MANAGER_DISPOSE_ORDER.indexOf(name as never);
const project = createControllerTestProject();
afterEach(async () => { await project.dispose(); });

describe('MANAGER_DISPOSE_ORDER', () => {
  it('is declared complete, which the compiler checks by naming any missing manager', () => {
    expect(MANAGER_DISPOSE_ORDER_IS_COMPLETE).toBe(true);
  });

  // The `satisfies` clause rejects a name that is not a manager and the type assertion beside it
  // rejects a manager with no position, but neither can see a key written twice.
  it('lists every registered manager exactly once', () => {
    const controller = project.create();
    const registered = Object.keys(controller.managers);
    controller.shutdown();

    const byName = (a: string, b: string) => a.localeCompare(b);
    expect(new Set(MANAGER_DISPOSE_ORDER).size).toBe(MANAGER_DISPOSE_ORDER.length);
    expect([...MANAGER_DISPOSE_ORDER].toSorted(byName)).toEqual(registered.toSorted(byName));
  });

  // Each of these sends over a remote channel while tearing down — a PTY's `kill`, an ACP session's
  // `acp-close`, a navigator port's session close — and `RemoteChannel.send` drops a frame once the
  // channel is detached. Closing the channels first meant the far host was never told to stop.
  it.each([['pty'], ['acp'], ['fileNavigator']])('disposes %s before the remote transport it sends over', (name) => {
    expect(positionOf(name)).toBeLessThan(positionOf('remote'));
  });

  // The transcripts flush their final rows at shutdown, which needs the shells they mirror alive.
  it('disposes the shell transcripts before the shells and their PTYs', () => {
    expect(positionOf('shellTranscript')).toBeLessThan(positionOf('pty'));
    expect(positionOf('shellTranscript')).toBeLessThan(positionOf('shell'));
  });

  it('disposes terminal runtimes before their PTYs and the shell transcripts', () => {
    expect(positionOf('terminalRuntime')).toBeLessThan(positionOf('shellTranscript'));
    expect(positionOf('terminalRuntime')).toBeLessThan(positionOf('pty'));
  });

  it('disposes the system shell before its plugin and PTY dependencies', () => {
    expect(positionOf('systemShell')).toBeLessThan(positionOf('plugins'));
    expect(positionOf('systemShell')).toBeLessThan(positionOf('pty'));
  });

  it('disposes the state the others read while tearing down last', () => {
    expect(MANAGER_DISPOSE_ORDER.slice(-3)).toEqual(['questions', 'tab', 'database']);
  });

  it('flushes retained records after every producer and immediately before remote teardown', () => {
    expect(MANAGER_DISPOSE_ORDER.filter((name) => name === 'acpRecords')).toHaveLength(1);
    expect(positionOf('acpRecords')).toBe(positionOf('sessions') + 1);
    expect(positionOf('remote')).toBe(positionOf('acpRecords') + 1);
    for (const producer of ['agent', 'acp', 'plugins', 'conversations', 'sessions']) {
      expect(positionOf(producer)).toBeLessThan(positionOf('acpRecords'));
    }
    expect(positionOf('acpRecords')).toBeLessThan(positionOf('tab'));
    expect(MANAGER_TAB_RELEASE).not.toContain('acpRecords');
  });

  it('awaits agent cleanup before its dependencies and shares concurrent shutdown', async () => {
    const controller = project.create();
    const gate = Promise.withResolvers<void>();
    const calls: string[] = [];
    for (const name of MANAGER_DISPOSE_ORDER) {
      Object.assign(controller.managers[name], {
        dispose: vi.fn(async () => {
          calls.push(name);
          if (name === 'agent') await gate.promise;
        }),
      });
    }

    const firstShutdown = controller.shutdown();
    const secondShutdown = controller.shutdown();
    expect(secondShutdown).toBe(firstShutdown);
    await Promise.resolve();
    expect(calls).toEqual(['agent']);

    gate.resolve();
    await firstShutdown;
    expect(calls).toEqual(MANAGER_DISPOSE_ORDER);
  });
});

describe('MANAGER_TAB_RELEASE', () => {
  it('is declared typed, which the compiler checks by naming any manager without closeTab(label)', () => {
    expect(MANAGER_TAB_RELEASE_IS_TYPED).toBe(true);
  });

  it('is declared complete, which the compiler checks by naming any omitted closeTab manager', () => {
    expect(MANAGER_TAB_RELEASE_IS_COMPLETE).toBe(true);
  });

  // The `satisfies` clause rejects a name that is not a manager and the type assertion beside it
  // rejects a manager without the method, but neither can see a key written twice.
  it('names each participating manager exactly once', () => {
    expect(new Set(MANAGER_TAB_RELEASE).size).toBe(MANAGER_TAB_RELEASE.length);
  });

  it('releases terminal runtimes after their PTYs', () => {
    expect(MANAGER_TAB_RELEASE.indexOf('terminalRuntime')).toBeGreaterThan(MANAGER_TAB_RELEASE.indexOf('pty'));
  });

  it('releases plugin filesystems before the remote transport', () => {
    expect(MANAGER_TAB_RELEASE.indexOf('plugins')).toBeLessThan(MANAGER_TAB_RELEASE.indexOf('remote'));
  });

  it('includes mcp so a closing harness tab revokes its scoped bearer', () => {
    expect(MANAGER_TAB_RELEASE).toContain('mcp');
  });
});
