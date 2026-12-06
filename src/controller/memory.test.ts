import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { messageBus } from '../bus.js';
import { memoryOpenTarget } from '../memory/open.js';
import { refuseDisabledCommand } from '../native-commands/dispatch-policy.js';
import { notify } from '../notifications/index.js';
import type { Managers } from '../managers.js';
import type { Tab } from '../tab/types.js';
import { openMemoryFor } from './memory.js';

vi.mock('../memory/open.js', () => ({ memoryOpenTarget: vi.fn() }));
vi.mock('../native-commands/dispatch-policy.js', () => ({ refuseDisabledCommand: vi.fn() }));
vi.mock('../notifications/index.js', () => ({ notify: vi.fn() }));

const PATH = '/project/.janissary/memory/store-1.sqlite';

function fixture() {
  const first = { label: 'claude-1', memoryStoreId: 'store-1', memoryReady: false } as unknown as Tab;
  const second = { label: 'claude-2', memoryStoreId: 'store-2', memoryReady: false } as unknown as Tab;
  const plain = { label: 'claude-3' } as unknown as Tab;
  const sibling = { label: 'claude-4', memoryStoreId: 'store-1', memoryReady: false } as unknown as Tab;
  const tabs = [first, second, plain, sibling];
  const executeCommand = vi.fn(async () => {});
  const managers = {
    tab: {
      tabs,
      byLabel: (label: string) => tabs.find((tab) => tab.label === label),
      findIndex: (label: string) => tabs.findIndex((tab) => tab.label === label),
    },
    command: { executeCommand },
  } as unknown as Managers;
  return { managers, first, second, sibling, executeCommand };
}

beforeEach(() => {
  vi.mocked(refuseDisabledCommand).mockReturnValue(undefined);
  vi.mocked(memoryOpenTarget).mockReturnValue({ path: PATH });
});

afterEach(() => {
  messageBus.clear();
  vi.clearAllMocks();
});

describe('openMemoryFor on a remote harness', () => {
  it('opens the live store through the guarded sql sibling with its session and process', () => {
    const remote = {
      label: 'claude-r', memory: true, memoryStoreId: 'store-r', memoryReady: true,
      remote: { address: 'devbox', host: 'devbox' },
      harness: { name: 'claude', program: 'claude', ptyId: 'r1', status: 'running' },
    } as unknown as Tab;
    const openSibling = vi.fn();
    const executeCommand = vi.fn();
    const managers = {
      tab: { tabs: [remote], byLabel: (label: string) => (label === remote.label ? remote : undefined) },
      plugins: { openSibling },
      remote: { entryOf: () => ({ channel: { sessionId: 'session-1' } }) },
      command: { executeCommand },
    } as unknown as Managers;

    openMemoryFor(managers, 'claude-r');

    expect(openSibling).toHaveBeenCalledWith('sql', {
      label: 'claude-r', command: 'sql',
      memory: { session: 'session-1', process: 'r1', store: 'store-r' },
    });
    expect(executeCommand).not.toHaveBeenCalled();
  });
});

describe('openMemoryFor', () => {
  it('resolves the requesting tab\'s own store and opens it through the sql command', () => {
    const { managers, executeCommand } = fixture();

    openMemoryFor(managers, 'claude-1');

    expect(refuseDisabledCommand).toHaveBeenCalledWith(managers, 'sql', 'sql file', 'claude-1');
    expect(memoryOpenTarget).toHaveBeenCalledWith('store-1');
    expect(executeCommand).toHaveBeenCalledWith('sql', `sql file ${PATH}`, 'claude-1', 0);
    expect(notify).not.toHaveBeenCalled();
  });

  it('hands an unquoted path with a space to the existing opener', () => {
    const { managers, executeCommand } = fixture();
    const spaced = '/project/.janissary/memory/my store.sqlite';
    vi.mocked(memoryOpenTarget).mockReturnValue({ path: spaced });

    openMemoryFor(managers, 'claude-1');

    expect(executeCommand).toHaveBeenCalledWith('sql', `sql file ${spaced}`, 'claude-1', 0);
  });

  it('notifies a missing store, clears readiness, and opens no sql tab', () => {
    const { managers, first, executeCommand } = fixture();
    first.memoryReady = true;
    vi.mocked(memoryOpenTarget).mockReturnValue({ error: 'No memory store "store-1".' });
    const dirty = vi.fn();
    messageBus.on('state', 'dirty', dirty);

    openMemoryFor(managers, 'claude-1');

    expect(first.memoryReady).toBe(false);
    expect(dirty).toHaveBeenCalledWith({ type: 'dirty' });
    expect(notify).toHaveBeenCalledWith(managers, 'manual', 'claude-1', 'No memory store "store-1".');
    expect(executeCommand).not.toHaveBeenCalled();
  });

  it('clears readiness on every tab sharing the refused store id', () => {
    const { managers, first, second, sibling, executeCommand } = fixture();
    first.memoryReady = true;
    sibling.memoryReady = true;
    second.memoryReady = true;
    vi.mocked(memoryOpenTarget).mockReturnValue({ error: 'No memory store "store-1".' });
    const dirty = vi.fn();
    messageBus.on('state', 'dirty', dirty);

    openMemoryFor(managers, 'claude-1');

    expect(first.memoryReady).toBe(false);
    expect(sibling.memoryReady).toBe(false);
    expect(second.memoryReady).toBe(true);
    expect(dirty).toHaveBeenCalledOnce();
    expect(dirty).toHaveBeenCalledWith({ type: 'dirty' });
    expect(notify).toHaveBeenCalledWith(managers, 'manual', 'claude-1', 'No memory store "store-1".');
    expect(executeCommand).not.toHaveBeenCalled();
  });

  it('leaves a tab with a different store id ready when an open is refused', () => {
    const { managers, second } = fixture();
    second.memoryReady = true;
    vi.mocked(memoryOpenTarget).mockReturnValue({ error: 'No memory store "store-1".' });

    openMemoryFor(managers, 'claude-1');

    expect(second.memoryReady).toBe(true);
  });

  it('leaves the sql command\'s own refusal win over resolving the store', () => {
    const { managers, executeCommand } = fixture();
    vi.mocked(refuseDisabledCommand).mockReturnValue('Command is disabled: SQL.');

    openMemoryFor(managers, 'claude-1');

    expect(refuseDisabledCommand).toHaveBeenCalledWith(managers, 'sql', 'sql file', 'claude-1');
    expect(memoryOpenTarget).not.toHaveBeenCalled();
    expect(executeCommand).not.toHaveBeenCalled();
  });

  it('no-ops for a label that names no harness or no harness with a local store', () => {
    const { managers, executeCommand } = fixture();

    openMemoryFor(managers, 'missing');
    openMemoryFor(managers, 'claude-3');

    expect(memoryOpenTarget).not.toHaveBeenCalled();
    expect(refuseDisabledCommand).not.toHaveBeenCalled();
    expect(executeCommand).not.toHaveBeenCalled();
  });

  it('opens each harness\'s own store at its own tab index', () => {
    const { managers, executeCommand } = fixture();
    const secondPath = '/project/.janissary/memory/store-2.sqlite';
    vi.mocked(memoryOpenTarget).mockImplementation((id) => ({ path: id === 'store-2' ? secondPath : PATH }));

    openMemoryFor(managers, 'claude-2');
    openMemoryFor(managers, 'claude-1');

    expect(memoryOpenTarget).toHaveBeenNthCalledWith(1, 'store-2');
    expect(memoryOpenTarget).toHaveBeenNthCalledWith(2, 'store-1');
    expect(executeCommand).toHaveBeenNthCalledWith(1, 'sql', `sql file ${secondPath}`, 'claude-2', 1);
    expect(executeCommand).toHaveBeenNthCalledWith(2, 'sql', `sql file ${PATH}`, 'claude-1', 0);
  });
});
