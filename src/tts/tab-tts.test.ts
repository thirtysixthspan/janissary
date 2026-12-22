import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Managers } from '../managers.js';
import type { TtsCommand } from './command.js';
import { TTS_USAGE } from './command.js';
import type { TtsRunDeps } from './run.js';
import { runTtsInTab } from './tab-tts.js';
import type { TtsTabOptions } from './tab-tts.js';

const mocks = vi.hoisted(() => ({
  runTts: vi.fn(),
  runPlay: vi.fn(),
  withRemoteTabPort: vi.fn(),
  notify: vi.fn(),
  getProjectTokens: vi.fn(),
}));

vi.mock('./run.js', () => ({ runTts: mocks.runTts }));
vi.mock('../play/run.js', () => ({ runPlay: mocks.runPlay }));
vi.mock('../file-read/remote-tab-port.js', () => ({
  REMOTE_UNAVAILABLE: 'Remote connection unavailable.',
  withRemoteTabPort: mocks.withRemoteTabPort,
}));
vi.mock('../notifications/index.js', () => ({ notify: mocks.notify }));
vi.mock('../project/tokens.js', () => ({ getProjectTokens: mocks.getProjectTokens }));

const TOKENS = { elevenlabs: 'eleven-key' };

const USER: TtsTabOptions = { caller: 'user' };

const AGENT: TtsTabOptions = { caller: 'agent' };

const PARSED: TtsCommand = { kind: 'text', text: 'Hi', provider: 'auto', play: false };

const WROTE = 'Wrote /workspace/.janissary/tts/tts-20261221-143005.wav (1.00 s).';

const OK = { kind: 'ok', text: WROTE, path: '/workspace/.janissary/tts/tts-20261221-143005.wav' };

type FakeTab = { label: string; workspaceDir?: string; remote?: unknown };

function managersWith(tab: FakeTab | undefined, lookups: string[]): Managers {
  return {
    tab: {
      launchDir: '/launch',
      byLabel: (label: string) => {
        lookups.push(label);
        return tab;
      },
    },
  } as unknown as Managers;
}

function localManagers(tab?: FakeTab) {
  const lookups: string[] = [];
  return { managers: managersWith(tab ?? { label: 'janus', workspaceDir: '/workspace' }, lookups), lookups };
}

function remoteManagers(): Managers {
  const lookups: string[] = [];
  return managersWith({ label: 'far', workspaceDir: '/workspace', remote: { host: 'box' } }, lookups);
}

function runCall(call: number): [string, TtsCommand, TtsRunDeps] {
  return mocks.runTts.mock.calls[call] as [string, TtsCommand, TtsRunDeps];
}

function remotePort(speak: ReturnType<typeof vi.fn>): void {
  const port = { pathFree: () => ({ speak }) };
  mocks.withRemoteTabPort.mockImplementation(
    (_managers: Managers, _label: string, _prefix: string, run: (port: unknown, workspace: string) => Promise<string>) =>
      run(port, '/remote/ws'),
  );
}

describe('runTtsInTab', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getProjectTokens.mockReturnValue(TOKENS);
    mocks.runTts.mockResolvedValue(OK);
  });

  it.each(['tts', 'tts speak', 'tts text', 'tts text Hi --format ogg'])(
    'returns the usage text for %j without touching the tab, a port, or the core',
    async (line) => {
      const { managers, lookups } = localManagers();
      const result = await runTtsInTab(managers, 'janus', line, USER);
      expect(result.startsWith('Usage: tts ')).toBe(true);
      expect(lookups).toEqual([]);
      expect(mocks.withRemoteTabPort).not.toHaveBeenCalled();
      expect(mocks.runTts).not.toHaveBeenCalled();
    },
  );

  it('returns the full usage text unchanged for a malformed subcommand', async () => {
    const { managers } = localManagers();
    await expect(runTtsInTab(managers, 'janus', 'tts speak', USER)).resolves.toBe(TTS_USAGE);
  });

  it.each([
    ['a workspace', { label: 'janus', workspaceDir: '/workspace' }, '/workspace'],
    ['no workspace', { label: 'janus' }, '/launch'],
  ] as const)('runs locally for a local tab with %s', async (_case, tab, root) => {
    const { managers } = localManagers(tab);
    await expect(runTtsInTab(managers, 'janus', 'tts text Hi', USER)).resolves.toBe(WROTE);
    expect(mocks.runTts).toHaveBeenCalledOnce();
    const [calledRoot, command, deps] = runCall(0);
    expect(calledRoot).toBe(root);
    expect(command).toEqual(PARSED);
    expect(deps.tokens).toBe(TOKENS);
    expect(deps.fetch).toBe(globalThis.fetch);
    expect(deps.signal).toBeUndefined();
    expect(mocks.withRemoteTabPort).not.toHaveBeenCalled();
  });

  it('passes the given signal to the local run', async () => {
    const { managers } = localManagers();
    const controller = new AbortController();
    await runTtsInTab(managers, 'janus', 'tts text Hi', { caller: 'user', signal: controller.signal });
    expect(runCall(0)[2].signal).toBe(controller.signal);
  });

  it('propagates a local run rejection unchanged', async () => {
    const { managers } = localManagers();
    const abort = new Error('The operation was aborted.');
    mocks.runTts.mockRejectedValueOnce(abort);
    await expect(runTtsInTab(managers, 'janus', 'tts text Hi --play', { caller: 'user', signal: AbortSignal.abort() })).rejects.toBe(abort);
    expect(mocks.runPlay).not.toHaveBeenCalled();
  });

  it('posts one TTS notification when a local run disables a provider', async () => {
    const { managers } = localManagers();
    await runTtsInTab(managers, 'janus', 'tts text Hi', USER);
    runCall(0)[2].reportDisabled?.('elevenlabs', 'boom');
    expect(mocks.notify).toHaveBeenCalledOnce();
    expect(mocks.notify).toHaveBeenCalledWith(managers, 'plugin-failure', 'janus', 'TTS provider "elevenlabs" disabled: boom.');
  });

  it.each([true, false])('prints the remote text unchanged when speak resolves with ok %j', async (ok) => {
    const speak = vi.fn().mockResolvedValue({ text: `remote says ${String(ok)}`, ok });
    remotePort(speak);
    const managers = remoteManagers();
    await expect(runTtsInTab(managers, 'far', 'tts text Hi', { caller: 'user', signal: new AbortController().signal })).resolves.toBe(
      `remote says ${String(ok)}`,
    );
    expect(mocks.withRemoteTabPort).toHaveBeenCalledWith(managers, 'far', 'tts', expect.any(Function));
    expect(speak).toHaveBeenCalledOnce();
    expect(speak.mock.calls[0]).toEqual([PARSED]);
    expect(mocks.runTts).not.toHaveBeenCalled();
  });

  it('returns the unavailable line without a local fallback', async () => {
    mocks.withRemoteTabPort.mockResolvedValue('Remote connection unavailable.');
    await expect(runTtsInTab(remoteManagers(), 'far', 'tts text Hi', USER)).resolves.toBe('Remote connection unavailable.');
    expect(mocks.runTts).not.toHaveBeenCalled();
  });

  it.each(['The remote connection ended.', 'The remote machine did not answer in time.'])(
    'returns a remote rejection %j unchanged',
    async (message) => {
      remotePort(vi.fn().mockRejectedValue(new Error(message)));
      await expect(runTtsInTab(remoteManagers(), 'far', 'tts text Hi', USER)).resolves.toBe(message);
      expect(mocks.runTts).not.toHaveBeenCalled();
    },
  );

  it('queues the written clip unquoted with --play and returns only the Wrote line', async () => {
    const { managers } = localManagers();
    mocks.runTts.mockResolvedValue({ kind: 'ok', text: 'Wrote /ws/a b/x.wav (1.00 s).', path: '/ws/a b/x.wav' });
    await expect(runTtsInTab(managers, 'janus', 'tts text Hi --play', USER)).resolves.toBe('Wrote /ws/a b/x.wav (1.00 s).');
    expect(mocks.runPlay).toHaveBeenCalledOnce();
    expect(mocks.runPlay).toHaveBeenCalledWith(managers, 'play /ws/a b/x.wav', 'janus');
  });

  it('appends a playback refusal on the next line', async () => {
    const { managers } = localManagers();
    mocks.runTts.mockResolvedValue({ kind: 'ok', text: 'Wrote /ws/a b/x.wav (1.00 s).', path: '/ws/a b/x.wav' });
    mocks.runPlay.mockReturnValue('play: /ws/a b/x.wav: no such file');
    await expect(runTtsInTab(managers, 'janus', 'tts text Hi --play', USER)).resolves.toBe(
      'Wrote /ws/a b/x.wav (1.00 s).\nplay: /ws/a b/x.wav: no such file',
    );
  });

  it('plays nothing after a local success without --play', async () => {
    const { managers } = localManagers();
    await expect(runTtsInTab(managers, 'janus', 'tts text Hi', USER)).resolves.toBe(WROTE);
    expect(mocks.runPlay).not.toHaveBeenCalled();
  });

  it('prints only the failure line and plays nothing after a failed run with --play', async () => {
    const { managers } = localManagers();
    mocks.runTts.mockResolvedValue({ kind: 'failure', text: 'TTS: no provider is configured.' });
    await expect(runTtsInTab(managers, 'janus', 'tts text Hi --play', USER)).resolves.toBe('TTS: no provider is configured.');
    expect(mocks.runPlay).not.toHaveBeenCalled();
  });

  it('refuses --play in a remote tab without opening a port or running locally', async () => {
    await expect(runTtsInTab(remoteManagers(), 'far', 'tts text Hi --play', USER)).resolves.toBe(
      'TTS: --play is not available in a remote tab.',
    );
    expect(mocks.withRemoteTabPort).not.toHaveBeenCalled();
    expect(mocks.runTts).not.toHaveBeenCalled();
  });

  it.each([
    ['a local', 'janus', () => localManagers().managers],
    ['a remote', 'far', remoteManagers],
  ] as const)('refuses an agent --play in %s tab without sending anything', async (_case, label, managersFor) => {
    await expect(runTtsInTab(managersFor(), label, 'tts text Hi --play', AGENT)).resolves.toBe(
      'TTS: --play is not available to agents.',
    );
    expect(mocks.withRemoteTabPort).not.toHaveBeenCalled();
    expect(mocks.runTts).not.toHaveBeenCalled();
    expect(mocks.runPlay).not.toHaveBeenCalled();
  });

  it('runs an agent line without --play locally as usual', async () => {
    const { managers } = localManagers();
    await expect(runTtsInTab(managers, 'janus', 'tts text Hi', AGENT)).resolves.toBe(WROTE);
    expect(mocks.runTts).toHaveBeenCalledOnce();
  });

  it.each([
    ['no caller kind', {}],
    ['an unknown caller kind', { caller: 'plugin' }],
  ])('refuses --play when the options carry %s at run time', async (_case, options) => {
    const { managers } = localManagers();
    await expect(runTtsInTab(managers, 'janus', 'tts text Hi --play', options as TtsTabOptions)).resolves.toBe(
      'TTS: --play is not available to agents.',
    );
    expect(mocks.withRemoteTabPort).not.toHaveBeenCalled();
    expect(mocks.runTts).not.toHaveBeenCalled();
    expect(mocks.runPlay).not.toHaveBeenCalled();
  });

  it('returns the usage text, not the agent refusal, for a malformed agent --play line', async () => {
    const { managers, lookups } = localManagers();
    await expect(runTtsInTab(managers, 'janus', 'tts speak --play', AGENT)).resolves.toBe(TTS_USAGE);
    expect(lookups).toEqual([]);
    expect(mocks.runTts).not.toHaveBeenCalled();
  });
});
