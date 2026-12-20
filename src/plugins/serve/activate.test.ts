import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  TabPluginRejection, type TabPluginLaunchRequest, type TabPluginOriginTab, type TabPluginPayload,
  type TabPluginServerCapabilities,
} from '../api.js';
import { activate } from './activate.js';
import { SERVE_USAGE } from './parse-argument.js';
import { isServePayload, type ServePayload } from './shared.js';

type Spawn = { cwd: string; shell?: string; args?: string[]; workspace?: { dir: string; offline?: boolean } };
type Start = { label: string; cwd: string; workspaceDir?: string; host?: string };
type DispatchResult = Awaited<ReturnType<TabPluginServerCapabilities['dispatchLineWithOutput']>>;

let root: string;
let clone: string;

function probeCaseInsensitive(): boolean {
  const probe = realpathSync(mkdtempSync(path.join(tmpdir(), 'serve-case-')));
  try {
    return existsSync(path.join(path.dirname(probe), path.basename(probe).toUpperCase()));
  } finally {
    rmSync(probe, { recursive: true, force: true });
  }
}

const caseInsensitiveTemp = probeCaseInsensitive();

function shellOrigin(overrides: Partial<NonNullable<TabPluginOriginTab>> = {}): NonNullable<TabPluginOriginTab> {
  return {
    label: 'alpha', cwd: clone, root, plugin: 'shell',
    workspace: { dir: clone, label: 'alpha', display: '$workspace/alpha' },
    ...overrides,
  };
}

function fakeCapabilities(origin: TabPluginOriginTab, options: { running?: boolean; start?: Partial<Start> } = {}) {
  const spawns: Spawn[] = [];
  const launches: { key: string; request: TabPluginLaunchRequest; value: TabPluginPayload }[] = [];
  const updates: { key: string; payload: unknown }[] = [];
  const resources = {
    registerFile: () => '',
    spawnTerminal: (spawn: Spawn) => {
      spawns.push(spawn);
      return { ptyId: `pty${spawns.length}`, cols: 80, rows: 24, running: true };
    },
  };
  let labels = 0;
  const capabilities = {
    originTab: () => origin,
    launchTab: vi.fn((key: string, request: TabPluginLaunchRequest, factory: (given: typeof resources, start: Start) => TabPluginPayload) => {
      labels += 1;
      const label = labels === 1 ? 'serve' : `serve-${labels}`;
      const value = factory(resources, { label, cwd: origin?.cwd ?? root, ...options.start });
      launches.push({ key, request, value });
      return { label };
    }),
    updateTab: vi.fn((key: string, factory: () => { payload: unknown }) => { updates.push({ key, payload: factory().payload }); }),
    notifyUser: vi.fn(),
    note: vi.fn(),
    terminalRunning: vi.fn(() => options.running ?? true),
    dispatchLineWithOutput: vi.fn(async (_line: string): Promise<DispatchResult> => ({ dispatched: true, output: '' })),
    rejectRequest: (reason: string): never => { throw new TabPluginRejection(reason); },
    reportFailure: (reason: unknown): never => { throw new Error(String(reason)); },
  };
  return {
    capabilities: capabilities as unknown as TabPluginServerCapabilities,
    fake: capabilities, spawns, launches, updates,
  };
}

async function run(argument: string, origin: TabPluginOriginTab, options?: Parameters<typeof fakeCapabilities>[1]) {
  const fixture = fakeCapabilities(origin, options);
  const activation = activate();
  let error: unknown;
  try {
    await activation.command?.(argument, fixture.capabilities);
  } catch (error_) {
    error = error_;
  }
  return { ...fixture, activation, error: error instanceof Error ? error.message : undefined };
}

beforeEach(() => {
  root = realpathSync(mkdtempSync(path.join(tmpdir(), 'serve-')));
  clone = path.join(root, '.janissary', 'workspace', 'alpha');
  mkdirSync(path.join(clone, 'site'), { recursive: true });
  writeFileSync(path.join(clone, 'notes.txt'), 'hi');
  mkdirSync(path.join(root, 'outside'));
  mkdirSync(path.join(root, 'docs'));
  symlinkSync(path.join(root, 'outside'), path.join(clone, 'escape'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('serve web refusals', () => {
  it('answers the usage line for a malformed command and opens no tab', async () => {
    const { error, launches } = await run('web a b', shellOrigin());
    expect(error).toBe(SERVE_USAGE);
    expect(launches).toEqual([]);
  });

  it('refuses an origin that is not a shell tab', async () => {
    const { error, launches } = await run('web', shellOrigin({ plugin: 'diff' }));
    expect(error).toBe('serve web can only be run from a shell tab.');
    expect(launches).toEqual([]);
    const unknownOrigin = await run('web', null);
    expect(unknownOrigin.error).toBe('serve web can only be run from a shell tab.');
  });

  it.each([
    ['nope'],
    ['notes.txt'],
    ['../..'],
    ['escape'],
  ])('refuses %s with the one path refusal, naming the workspace', async (typed) => {
    const { error, launches } = await run(`web ${typed}`, shellOrigin());
    expect(error).toBe(`Cannot serve ${typed}: not a directory inside $workspace/alpha.`);
    expect(launches).toEqual([]);
  });

  it('refuses a path outside the project root for an origin with no workspace clone', async () => {
    const origin = shellOrigin({ cwd: root, workspace: undefined });
    const { error, launches } = await run('web ..', origin);
    expect(error).toBe(`Cannot serve ..: not a directory inside ${root}.`);
    expect(launches).toEqual([]);
  });

  it.each([
    ['web', '.'],
    ['web .janissary', '.janissary'],
    ['web .janissary/workspace/alpha', '.janissary/workspace/alpha'],
    ['web docs/root-link', 'docs/root-link'],
    ['web docs/state-link', 'docs/state-link'],
  ])('refuses %s, the project root or its state directory, for an origin with no workspace clone', async (line, typed) => {
    symlinkSync(root, path.join(root, 'docs', 'root-link'));
    symlinkSync(path.join(root, '.janissary'), path.join(root, 'docs', 'state-link'));
    const { error, launches } = await run(line, shellOrigin({ cwd: root, workspace: undefined }));
    expect(error).toBe(`Cannot serve ${typed}: not a directory inside ${root}.`);
    expect(launches).toEqual([]);
  });

  it.runIf(caseInsensitiveTemp)
    .each([
      ['web .JANISSARY', '.JANISSARY'],
      ['web .Janissary/workspace/alpha', '.Janissary/workspace/alpha'],
    ])('refuses %s, the state directory typed in another case, for an origin with no workspace clone', async (line, typed) => {
      expect(existsSync(path.join(root, typed))).toBe(true);
      const { error, launches } = await run(line, shellOrigin({ cwd: root, workspace: undefined }));
      expect(error).toBe(`Cannot serve ${typed}: not a directory inside ${root}.`);
      expect(launches).toEqual([]);
    });

  it('refuses a remote path that escapes the workspace by where it is written', async () => {
    const origin = shellOrigin({
      cwd: '/far/work', remote: true, workspace: { dir: '/far/work', label: 'alpha', display: '$workspace/alpha', host: 'devbox' },
    });
    const { error } = await run('web ../..', origin);
    expect(error).toBe('Cannot serve ../..: not a directory inside $workspace/alpha.');
  });
});

describe('serve web launches', () => {
  it('starts python3 in isolated mode on port 0, confined to the origin\'s clone, and prints nothing', async () => {
    const { error, spawns, launches, fake } = await run('web site', shellOrigin());
    const site = path.join(clone, 'site');
    expect(error).toBeUndefined();
    expect(fake.note).not.toHaveBeenCalled();
    expect(launches[0]?.request).toEqual({});
    expect(spawns).toEqual([{
      cwd: site, shell: 'python3',
      args: ['-I', '-m', 'http.server', '--bind', '0.0.0.0', '--directory', site, '0'],
      workspace: { dir: clone, offline: false },
    }]);
    expect(launches[0]?.value.payload).toEqual({
      instanceKey: expect.stringMatching(/^serve-\d+$/), ptyId: 'pty1', cols: 80, rows: 24,
      directory: site, displayDirectory: '$workspace/alpha/site', workspace: true, urlHost: 'localhost',
    } satisfies ServePayload);
  });

  it('serves the origin\'s cwd for a bare serve web, and passes --port through as the known port', async () => {
    const { spawns, launches } = await run('web --port 8080', shellOrigin());
    expect(spawns[0]?.args?.slice(-2)).toEqual([clone, '8080']);
    expect(launches[0]?.value.payload).toMatchObject({ displayDirectory: '$workspace/alpha', port: 8080 });
  });

  it('passes a --port too large to be a safe integer to python unchanged and stores no port', async () => {
    const { spawns, launches, error } = await run('web --port 99999999999999999999', shellOrigin());
    expect(error).toBeUndefined();
    expect(spawns[0]?.args?.at(-1)).toBe('99999999999999999999');
    expect(launches[0]?.value.payload).not.toHaveProperty('port');
    expect(isServePayload(launches[0]?.value.payload)).toBe(true);
  });

  it('stores no port for a --port outside 1 to 65535', async () => {
    const { spawns, launches } = await run('web --port 70000', shellOrigin());
    expect(spawns[0]?.args?.at(-1)).toBe('70000');
    expect(launches[0]?.value.payload).not.toHaveProperty('port');
  });

  it('launches an offline origin with the clone\'s offline flag rather than refusing it', async () => {
    const origin = shellOrigin({ workspace: { dir: clone, label: 'alpha', display: '$workspace/alpha', offline: true } });
    const { spawns, error } = await run('web', origin);
    expect(error).toBeUndefined();
    expect(spawns[0]?.workspace).toEqual({ dir: clone, offline: true });
  });

  it('starts unconfined inside the project root for an origin with no workspace clone', async () => {
    const { spawns, launches } = await run('web docs', shellOrigin({ cwd: root, workspace: undefined }));
    expect(spawns[0]?.workspace).toBeUndefined();
    expect(launches[0]?.value.payload).toMatchObject({ displayDirectory: '$root/docs', workspace: false });
  });

  it('serves a clone under the state directory from the clone\'s own shell', async () => {
    const { error, launches } = await run('web', shellOrigin());
    expect(error).toBeUndefined();
    expect(launches[0]?.value.payload).toMatchObject({ directory: clone, displayDirectory: '$workspace/alpha' });
  });

  it('joins a remote origin\'s channel and names its host in the URL, with no far-side check', async () => {
    const origin = shellOrigin({
      cwd: '/far/work', remote: true, workspace: { dir: '/far/work', label: 'alpha', display: '$workspace/alpha', host: 'devbox' },
    });
    const { spawns, launches, error } = await run('web "not there"', origin, { start: { workspaceDir: '/far/work', host: 'devbox' } });
    expect(error).toBeUndefined();
    expect(launches[0]?.request).toEqual({ remote: { join: true } });
    expect(spawns[0]).toMatchObject({ cwd: '/far/work/not there', workspace: { dir: '/far/work', offline: false } });
    expect(launches[0]?.value.payload).toMatchObject({ urlHost: 'devbox', displayDirectory: '$workspace/alpha/not there' });
  });

  it('opens a second tab for a directory another server tab already serves', async () => {
    const fixture = fakeCapabilities(shellOrigin());
    const activation = activate();
    await activation.command?.('web site', fixture.capabilities);
    await activation.command?.('web site', fixture.capabilities);
    expect(fixture.launches).toHaveLength(2);
    expect(fixture.launches[0]?.key).not.toBe(fixture.launches[1]?.key);
  });
});

describe('serving a directory from the navigator', () => {
  it('opens a server on an automatic port for a literal directory path', async () => {
    const site = path.join(root, 'docs', `"My Site's"`);
    mkdirSync(site);
    const { capabilities, spawns, launches } = fakeCapabilities({ label: 'files', view: 'files', cwd: root, root });

    await activate().opener.inline(site, capabilities);

    expect(spawns[0]?.args?.slice(-2)).toEqual([site, '0']);
    expect(launches[0]?.value.payload).toMatchObject({ directory: site, urlHost: 'localhost' });
  });

  it('reports a protected project directory without opening a tab', async () => {
    const { capabilities, launches, fake } = fakeCapabilities({ label: 'files', view: 'files', cwd: root, root });
    const target = path.join(root, '.janissary');

    await activate().opener.inline(target, capabilities);

    expect(launches).toEqual([]);
    expect(fake.notifyUser).toHaveBeenCalledExactlyOnceWith(`Cannot serve ${target}: not a directory inside ${root}.`);
  });
});

describe('serve intents', () => {
  const PAYLOAD: ServePayload = {
    instanceKey: 'serve-1', ptyId: 'pty1', cols: 80, rows: 24, directory: '/repo/site',
    displayDirectory: '$root/site', workspace: false, urlHost: 'localhost',
  };

  function intent(name: string, payload: unknown, tabPayload: ServePayload, running = true) {
    const fixture = fakeCapabilities({ label: 'serve', cwd: '/repo', root: '/repo', plugin: 'serve' }, { running });
    const result = activate().intent({ tab: 'serve', intent: name, payload, tabPayload }, fixture.capabilities);
    return { ...fixture, result };
  }

  it('runs the open command for the page tab and the system browser', async () => {
    const page = intent('page', null, { ...PAYLOAD, port: 8080 });
    expect(await page.result).toEqual({ opened: true });
    expect(page.fake.dispatchLineWithOutput).toHaveBeenCalledWith('open page http://localhost:8080');
    const external = intent('external', null, { ...PAYLOAD, port: 8080 });
    await external.result;
    expect(external.fake.dispatchLineWithOutput).toHaveBeenCalledWith('open external http://localhost:8080');
  });

  it('opens nothing before the port is known', async () => {
    const page = intent('page', null, PAYLOAD);
    expect(await page.result).toEqual({ opened: false });
    expect(page.fake.dispatchLineWithOutput).not.toHaveBeenCalled();
  });

  function open(name: 'page' | 'external', dispatch: DispatchResult) {
    const fixture = fakeCapabilities({ label: 'serve', cwd: '/repo', root: '/repo', plugin: 'serve' });
    fixture.fake.dispatchLineWithOutput.mockResolvedValueOnce(dispatch);
    const tabPayload = { ...PAYLOAD, port: 8080 };
    const result = activate().intent({ tab: 'serve', intent: name, payload: null, tabPayload }, fixture.capabilities);
    return { ...fixture, result };
  }

  it('posts the open command\'s note to the notifications feed, linked to the server tab', async () => {
    const note = 'No browser available. The address is http://localhost:8080';
    const external = open('external', { dispatched: true, output: note });
    expect(await external.result).toEqual({ opened: true });
    expect(external.fake.notifyUser).toHaveBeenCalledExactlyOnceWith(note, { tab: 'serve-1' });
  });

  it('posts a string result in place of the output', async () => {
    const page = open('page', { dispatched: true, output: 'ignored', result: 'open: invalid URL "http://:8080"' });
    await page.result;
    expect(page.fake.notifyUser).toHaveBeenCalledExactlyOnceWith('open: invalid URL "http://:8080"', { tab: 'serve-1' });
  });

  it('posts a could-not-open line when the open command was not dispatched', async () => {
    const page = open('page', { dispatched: false, output: '' });
    expect(await page.result).toEqual({ opened: false });
    expect(page.fake.notifyUser).toHaveBeenCalledExactlyOnceWith('Could not open http://localhost:8080.', { tab: 'serve-1' });
  });

  it('posts nothing for an open command that succeeded silently', async () => {
    const page = open('page', { dispatched: true, output: '' });
    expect(await page.result).toEqual({ opened: true });
    expect(page.fake.notifyUser).not.toHaveBeenCalled();
  });

  it('stores a reported port once and refuses a second report and an out-of-range value', () => {
    const first = intent('port', { port: 51_234 }, PAYLOAD);
    expect(first.result).toEqual({ stored: true });
    expect(first.updates).toEqual([{ key: 'serve-1', payload: { ...PAYLOAD, port: 51_234 } }]);
    const second = intent('port', { port: 9000 }, { ...PAYLOAD, port: 51_234 });
    expect(second.result).toEqual({ stored: false });
    expect(second.updates).toEqual([]);
    expect(() => intent('port', { port: 70_000 }, PAYLOAD)).toThrow(TabPluginRejection);
  });

  it('posts the stop notice once the server is no longer running, and only once', () => {
    const stopped = intent('stopped', null, PAYLOAD, false);
    expect(stopped.result).toEqual({ reported: true });
    expect(stopped.fake.notifyUser).toHaveBeenCalledExactlyOnceWith('Web server "serve" stopped.', { tab: 'serve-1' });
    expect(stopped.updates).toEqual([{ key: 'serve-1', payload: { ...PAYLOAD, stopped: true } }]);
    const again = intent('stopped', null, { ...PAYLOAD, stopped: true }, false);
    expect(again.result).toEqual({ reported: false });
    expect(again.fake.notifyUser).not.toHaveBeenCalled();
  });

  it('posts nothing for a stop report while the terminal still runs', () => {
    const running = intent('stopped', null, PAYLOAD, true);
    expect(running.result).toEqual({ reported: false });
    expect(running.fake.notifyUser).not.toHaveBeenCalled();
  });

  it('answers terminal-status and reports a server found dead on mount once', () => {
    const dead = intent('terminal-status', { ptyId: 'pty1' }, PAYLOAD, false);
    expect(dead.result).toEqual({ ptyId: 'pty1', running: false });
    expect(dead.fake.notifyUser).toHaveBeenCalledOnce();
    const reported = intent('terminal-status', { ptyId: 'pty1' }, { ...PAYLOAD, stopped: true }, false);
    expect(reported.fake.notifyUser).not.toHaveBeenCalled();
    const live = intent('terminal-status', { ptyId: 'pty1' }, PAYLOAD, true);
    expect(live.result).toEqual({ ptyId: 'pty1', running: true });
    expect(live.fake.notifyUser).not.toHaveBeenCalled();
  });

  it('rejects an unknown intent', () => {
    expect(() => intent('restart', null, PAYLOAD)).toThrow(TabPluginRejection);
  });
});
