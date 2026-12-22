import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Managers } from '../managers.js';
import type { TtsCommand } from '../tts/command.js';
import type { TtsRunDeps } from '../tts/run.js';
import type { ToolIdentity } from './tools.js';
import { createFarSideTtsExecutor, createTtsExecutor, TTS_CANCELLED } from './tts-executor.js';

const mocks = vi.hoisted(() => ({
  runTts: vi.fn(),
  withRemoteTabPort: vi.fn(),
  notify: vi.fn(),
  getProjectTokens: vi.fn(),
}));

vi.mock('../tts/run.js', () => ({ runTts: mocks.runTts }));
vi.mock('../file-read/remote-tab-port.js', () => ({
  REMOTE_UNAVAILABLE: 'Remote connection unavailable.',
  withRemoteTabPort: mocks.withRemoteTabPort,
}));
vi.mock('../notifications/index.js', () => ({ notify: mocks.notify }));
vi.mock('../project/tokens.js', () => ({ getProjectTokens: mocks.getProjectTokens }));

const TOKENS = { elevenlabs: 'eleven-key' };

const COMMAND: TtsCommand = { kind: 'text', text: 'Hello', provider: 'auto', play: false };

const WROTE = 'Wrote /home/me/clone/.janissary/tts/tts-20261221-143005.wav (0.72 s).';

const OK = { kind: 'ok', text: WROTE, path: '/home/me/clone/.janissary/tts/tts-20261221-143005.wav' };

const CALLER: ToolIdentity = { sourceId: 'claude' };

type FakeTab = { label: string; workspaceDir?: string; remote?: unknown };

function managersWith(tab: FakeTab | undefined): { managers: Managers; lookups: string[] } {
  const lookups: string[] = [];
  const managers = {
    tab: {
      launchDir: '/launch',
      byLabel: (label: string) => {
        lookups.push(label);
        return tab;
      },
    },
  } as unknown as Managers;
  return { managers, lookups };
}

const REMOTE_TAB: FakeTab = { label: 'claude', remote: { host: 'box' } };

function remotePort(speak: ReturnType<typeof vi.fn>): void {
  const port = { pathFree: () => ({ speak }) };
  mocks.withRemoteTabPort.mockImplementation(
    (_managers: Managers, _label: string, _prefix: string, run: (port: unknown, workspace: string) => Promise<string>) =>
      run(port, '/remote/ws'),
  );
}

function runCall(call: number): [string, TtsCommand, TtsRunDeps] {
  return mocks.runTts.mock.calls[call] as [string, TtsCommand, TtsRunDeps];
}

const live = () => new AbortController().signal;

describe('createTtsExecutor', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getProjectTokens.mockReturnValue(TOKENS);
    mocks.runTts.mockResolvedValue(OK);
  });

  it.each([['a live', live()], ['an aborted', AbortSignal.abort()]])(
    'refuses a call without an identity with %s signal before anything runs',
    async (_kind, signal) => {
      const { managers, lookups } = managersWith({ label: 'claude', workspaceDir: '/home/me/clone' });
      await expect(createTtsExecutor(managers)('tts', COMMAND, signal)).resolves.toEqual({
        text: 'Unauthorized', isError: true,
      });
      expect(lookups).toEqual([]);
      expect(mocks.runTts).not.toHaveBeenCalled();
      expect(mocks.withRemoteTabPort).not.toHaveBeenCalled();
    },
  );

  it('runs locally against the caller tab workspace with tokens, fetch, and the request signal', async () => {
    const { managers, lookups } = managersWith({ label: 'claude', workspaceDir: '/home/me/clone' });
    const signal = live();
    await expect(createTtsExecutor(managers)('tts', COMMAND, signal, CALLER)).resolves.toEqual({
      text: WROTE, isError: false,
    });
    expect(lookups).toEqual(['claude']);
    const [root, command, deps] = runCall(0);
    expect(root).toBe('/home/me/clone');
    expect(command).toBe(COMMAND);
    expect(deps.tokens).toBe(TOKENS);
    expect(deps.fetch).toBe(globalThis.fetch);
    expect(deps.signal).toBe(signal);
    expect(mocks.withRemoteTabPort).not.toHaveBeenCalled();
  });

  it.each([
    ['a caller tab without a workspace', { label: 'claude' }],
    ['an identity naming no open tab', undefined],
  ])('uses the launch directory for %s', async (_kind, tab) => {
    const { managers } = managersWith(tab);
    await createTtsExecutor(managers)('tts', COMMAND, live(), CALLER);
    expect(runCall(0)[0]).toBe('/launch');
  });

  it('returns a failure outcome as an error with its text', async () => {
    mocks.runTts.mockResolvedValue({ kind: 'failure', text: 'TTS: no provider is configured.' });
    const { managers } = managersWith({ label: 'claude', workspaceDir: '/home/me/clone' });
    await expect(createTtsExecutor(managers)('tts', COMMAND, live(), CALLER)).resolves.toEqual({
      text: 'TTS: no provider is configured.', isError: true,
    });
  });

  it.each([true, false])('forwards a remote caller through speak and maps ok %j', async (ok) => {
    const speak = vi.fn().mockResolvedValue({ text: `remote says ${String(ok)}`, ok });
    remotePort(speak);
    const { managers } = managersWith(REMOTE_TAB);
    await expect(createTtsExecutor(managers)('tts', COMMAND, live(), CALLER)).resolves.toEqual({
      text: `remote says ${String(ok)}`, isError: !ok,
    });
    expect(mocks.withRemoteTabPort).toHaveBeenCalledWith(managers, 'claude', 'tts', expect.any(Function));
    expect(speak.mock.calls).toEqual([[COMMAND]]);
    expect(mocks.runTts).not.toHaveBeenCalled();
  });

  it('forwards a remote tab whose entry is gone rather than running locally', async () => {
    mocks.withRemoteTabPort.mockResolvedValue('Remote connection unavailable.');
    const { managers } = managersWith(REMOTE_TAB);
    await expect(createTtsExecutor(managers)('tts', COMMAND, live(), CALLER)).resolves.toEqual({
      text: 'Remote connection unavailable.', isError: true,
    });
    expect(mocks.withRemoteTabPort).toHaveBeenCalledWith(managers, 'claude', 'tts', expect.any(Function));
    expect(mocks.runTts).not.toHaveBeenCalled();
  });

  it.each(['The remote connection ended.', 'The remote machine did not answer in time.'])(
    'returns a rejected speak %j as an error',
    async (message) => {
      remotePort(vi.fn().mockRejectedValue(new Error(message)));
      const { managers } = managersWith(REMOTE_TAB);
      await expect(createTtsExecutor(managers)('tts', COMMAND, live(), CALLER)).resolves.toEqual({
        text: message, isError: true,
      });
    },
  );

  it.each([
    ['local', { label: 'claude', workspaceDir: '/home/me/clone' }],
    ['remote', REMOTE_TAB],
  ])('cancels a %s call whose signal aborted before the attempt', async (_kind, tab) => {
    const speak = vi.fn();
    remotePort(speak);
    const { managers } = managersWith(tab);
    await expect(createTtsExecutor(managers)('tts', COMMAND, AbortSignal.abort(), CALLER)).resolves.toEqual({
      text: TTS_CANCELLED, isError: true,
    });
    expect(mocks.runTts).not.toHaveBeenCalled();
    expect(speak).not.toHaveBeenCalled();
    expect(mocks.withRemoteTabPort).not.toHaveBeenCalled();
  });

  it('cancels a local call whose run rejects after the signal aborts', async () => {
    const controller = new AbortController();
    mocks.runTts.mockImplementation(() => {
      controller.abort();
      return Promise.reject(new Error('aborted'));
    });
    const { managers } = managersWith({ label: 'claude', workspaceDir: '/home/me/clone' });
    await expect(createTtsExecutor(managers)('tts', COMMAND, controller.signal, CALLER)).resolves.toEqual({
      text: TTS_CANCELLED, isError: true,
    });
    expect(mocks.runTts).toHaveBeenCalledOnce();
  });

  it('rethrows a local run rejection while the signal is live', async () => {
    const failure = new Error('boom');
    mocks.runTts.mockRejectedValue(failure);
    const { managers } = managersWith({ label: 'claude', workspaceDir: '/home/me/clone' });
    await expect(createTtsExecutor(managers)('tts', COMMAND, live(), CALLER)).rejects.toBe(failure);
  });

  it('posts a disabled provider to the calling harness tab', async () => {
    const { managers } = managersWith({ label: 'claude', workspaceDir: '/home/me/clone' });
    await createTtsExecutor(managers)('tts', COMMAND, live(), { sourceId: 'claude' });
    runCall(0)[2].reportDisabled?.('elevenlabs', 'boom');
    expect(mocks.notify).toHaveBeenCalledOnce();
    expect(mocks.notify).toHaveBeenCalledWith(
      managers, 'plugin-failure', 'claude', 'TTS provider "elevenlabs" disabled: boom.',
    );
  });
});

describe('createFarSideTtsExecutor', () => {
  const WORKSPACE = '/remote/workspace';

  beforeEach(() => {
    vi.resetAllMocks();
    mocks.runTts.mockResolvedValue(OK);
  });

  it('runs at the session workspace with the endpoint tokens, fetch, and the request signal', async () => {
    const signal = live();

    const result = await createFarSideTtsExecutor(WORKSPACE, TOKENS)('tts', COMMAND, signal, CALLER);

    expect(result).toEqual({ text: WROTE, isError: false });
    expect(mocks.runTts).toHaveBeenCalledOnce();
    const [root, command, deps] = runCall(0);
    expect(root).toBe(WORKSPACE);
    expect(command).toBe(COMMAND);
    expect(deps).toEqual({ tokens: TOKENS, fetch: globalThis.fetch, signal });
    expect(deps).not.toHaveProperty('reportDisabled');
    expect(mocks.getProjectTokens).not.toHaveBeenCalled();
    expect(mocks.withRemoteTabPort).not.toHaveBeenCalled();
  });

  it('returns a failure outcome as an error with its text', async () => {
    mocks.runTts.mockResolvedValue({ kind: 'failure', text: 'TTS failed: elevenlabs: HTTP 401.' });

    await expect(createFarSideTtsExecutor(WORKSPACE, TOKENS)('tts', COMMAND, live(), CALLER)).resolves.toEqual({
      text: 'TTS failed: elevenlabs: HTTP 401.', isError: true,
    });
  });

  it('answers a call without an identity exactly as one with an identity', async () => {
    const execute = createFarSideTtsExecutor(WORKSPACE, TOKENS);

    const anonymous = await execute('tts', COMMAND, live());
    const scoped = await execute('tts', COMMAND, live(), CALLER);

    expect(anonymous).toEqual(scoped);
    expect(runCall(0)[0]).toBe(WORKSPACE);
    expect(runCall(1)[0]).toBe(WORKSPACE);
  });

  it('cancels an already-aborted call without running', async () => {
    await expect(createFarSideTtsExecutor(WORKSPACE, TOKENS)('tts', COMMAND, AbortSignal.abort(), CALLER)).resolves.toEqual({
      text: TTS_CANCELLED, isError: true,
    });
    expect(mocks.runTts).not.toHaveBeenCalled();
  });

  it('cancels a call whose run rejects after the signal aborts', async () => {
    const controller = new AbortController();
    mocks.runTts.mockImplementation(async () => {
      controller.abort();
      throw new Error('aborted');
    });

    await expect(createFarSideTtsExecutor(WORKSPACE, TOKENS)('tts', COMMAND, controller.signal, CALLER)).resolves.toEqual({
      text: TTS_CANCELLED, isError: true,
    });
    expect(mocks.runTts).toHaveBeenCalledOnce();
  });

  it('rethrows a run rejection while the signal is live', async () => {
    const failure = new Error('boom');
    mocks.runTts.mockRejectedValue(failure);

    await expect(createFarSideTtsExecutor(WORKSPACE, TOKENS)('tts', COMMAND, live(), CALLER)).rejects.toBe(failure);
  });

  it('posts no notification when a provider is disabled', async () => {
    await createFarSideTtsExecutor(WORKSPACE, TOKENS)('tts', COMMAND, live(), CALLER);

    expect(runCall(0)[2].reportDisabled).toBeUndefined();
    expect(mocks.notify).not.toHaveBeenCalled();
  });
});
