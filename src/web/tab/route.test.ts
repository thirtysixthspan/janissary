import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Managers } from '../../managers.js';
import type { ProviderTabDeps, ProviderTabRoute } from './route.js';
import { routeProviderCommandInTab } from './route.js';

const mocks = vi.hoisted(() => ({
  localReadRoot: vi.fn(),
  withRemoteTabPort: vi.fn(),
  getProjectTokens: vi.fn(),
  notify: vi.fn(),
  local: vi.fn(),
  remote: vi.fn(),
  remoteRefusal: vi.fn(),
}));

vi.mock('../../file/read/tab-read.js', () => ({ localReadRoot: mocks.localReadRoot }));
vi.mock('../../file/read/remote-tab-port.js', () => ({ withRemoteTabPort: mocks.withRemoteTabPort }));
vi.mock('../../project/tokens.js', () => ({ getProjectTokens: mocks.getProjectTokens }));
vi.mock('../../notifications/index.js', () => ({ notify: mocks.notify }));

const TOKENS = { elevenlabs: 'eleven-key' };
const managers = {} as Managers;

type Parsed = { text: string };

const PARSED: Parsed = { text: 'hi' };

function makeRoute(): ProviderTabRoute<Parsed> {
  return {
    subject: 'Test',
    remoteOperation: 'test-op',
    remoteRefusal: mocks.remoteRefusal,
    remote: mocks.remote,
    local: mocks.local,
  };
}

function openPort(): void {
  mocks.withRemoteTabPort.mockImplementation(
    (_managers: Managers, _label: string, _prefix: string, run: (port: unknown, workspace: string) => Promise<string>) =>
      run({}, '/remote/ws'),
  );
}

describe('routeProviderCommandInTab', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getProjectTokens.mockReturnValue(TOKENS);
    mocks.local.mockResolvedValue('local result');
    mocks.remote.mockResolvedValue('remote result');
  });

  it('runs the local callback with the root, deps, and a reporter that posts the route subject', async () => {
    mocks.localReadRoot.mockReturnValue('/workspace');
    const controller = new AbortController();
    await expect(routeProviderCommandInTab(managers, 'janus', PARSED, controller.signal, makeRoute())).resolves.toBe('local result');
    const [root, parsed, deps] = mocks.local.mock.calls[0] as [string, Parsed, ProviderTabDeps];
    expect(root).toBe('/workspace');
    expect(parsed).toBe(PARSED);
    expect(deps.tokens).toBe(TOKENS);
    expect(deps.fetch).toBe(globalThis.fetch);
    expect(deps.signal).toBe(controller.signal);
    deps.reportDisabled?.('demo', 'boom');
    expect(mocks.notify).toHaveBeenCalledWith(managers, 'plugin-failure', 'janus', 'Test provider "demo" disabled: boom.');
    expect(mocks.remoteRefusal).not.toHaveBeenCalled();
    expect(mocks.withRemoteTabPort).not.toHaveBeenCalled();
  });

  it('returns a remote refusal without opening a port or running locally', async () => {
    mocks.localReadRoot.mockReturnValue(undefined);
    mocks.remoteRefusal.mockReturnValue('Test: refused remotely.');
    await expect(routeProviderCommandInTab(managers, 'far', PARSED, undefined, makeRoute())).resolves.toBe('Test: refused remotely.');
    expect(mocks.remoteRefusal).toHaveBeenCalledWith(PARSED);
    expect(mocks.withRemoteTabPort).not.toHaveBeenCalled();
    expect(mocks.local).not.toHaveBeenCalled();
  });

  it('runs the remote callback through the route operation when the refusal passes', async () => {
    mocks.localReadRoot.mockReturnValue(undefined);
    mocks.remoteRefusal.mockReturnValue(undefined);
    openPort();
    await expect(routeProviderCommandInTab(managers, 'far', PARSED, undefined, makeRoute())).resolves.toBe('remote result');
    expect(mocks.withRemoteTabPort).toHaveBeenCalledWith(managers, 'far', 'test-op', expect.any(Function));
    expect(mocks.remote).toHaveBeenCalledWith({}, PARSED);
    expect(mocks.local).not.toHaveBeenCalled();
  });
});
