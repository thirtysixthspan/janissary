import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chmodSync, fchmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import type * as Fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from 'node:http';
import { messageBus } from '../bus.js';
import { getConfig } from '../config.js';
import { loopbackReachable } from '../http-test-fixture.js';
import type { Managers } from '../managers.js';
import { deliverNotification } from '../notifications/deliver.js';
import { BROWSER_PORT_BAND_FIRST, BROWSER_PORT_BAND_LAST, isBrowserBandPort } from '../sandbox/browser/ports.js';
import type { Tab } from '../tab/types.js';
import { McpManager } from './manager.js';

vi.mock('../notifications/deliver.js', () => ({ deliverNotification: vi.fn() }));
vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof Fs>();
  return { ...actual, fchmodSync: vi.fn(actual.fchmodSync) };
});

const canReachLoopback = await loopbackReachable();

function fixtureManagers(): Managers {
  const tabs = [{ label: 'build', dotColor: '#fff', log: [] }] as unknown as Tab[];
  return {
    tab: {
      tabs,
      cur: () => tabs[0],
      byLabel: (label: string) => tabs.find((tab) => tab.label === label),
    },
    questions: { register: vi.fn(async () => 'answer') },
    models: { snapshot: () => ({}) },
  } as unknown as Managers;
}

async function freePort(): Promise<number> {
  const probe = createServer();
  await new Promise<void>((resolve) => { probe.listen(0, '127.0.0.1', resolve); });
  const address = probe.address();
  if (address === null || typeof address === 'string') throw new Error('no probe address');
  const { port } = address;
  await new Promise<void>((resolve) => { probe.close(() => resolve()); });
  return port;
}

async function freeBandPort(): Promise<number> {
  for (let port = BROWSER_PORT_BAND_FIRST; port <= BROWSER_PORT_BAND_LAST; port++) {
    const probe = createServer();
    const bound = await new Promise<boolean>((resolve) => {
      probe.once('error', () => resolve(false));
      probe.listen(port, '127.0.0.1', () => resolve(true));
    });
    if (bound) await new Promise<void>((resolve) => { probe.close(() => resolve()); });
    if (bound) return port;
  }
  throw new Error('no free port in the denied band');
}

let root: string;
let originalPort: number | undefined;

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'janus-mcp-'));
  originalPort = getConfig().mcpPort;
  delete getConfig().mcpPort;
  vi.mocked(deliverNotification).mockClear();
});

afterEach(() => {
  if (originalPort === undefined) delete getConfig().mcpPort;
  else getConfig().mcpPort = originalPort;
  rmSync(root, { recursive: true, force: true });
});

describe('McpManager state file failures', () => {
  const remedy = 'delete it and restart Janissary to replace it';

  async function startFailed(managers = fixtureManagers()): Promise<string> {
    const manager = new McpManager(managers, root);
    try {
      await manager.ready;
      expect(manager.localLaunch()).toBeUndefined();
      const status = manager.status();
      if (status.status !== 'not running') throw new Error('expected a stopped server');
      expect(deliverNotification).toHaveBeenCalledTimes(1);
      expect(vi.mocked(deliverNotification).mock.calls[0]?.[1]).toMatchObject({
        event: 'mcp-failed',
        tabLabel: 'janus',
        message: `MCP server failed to start: ${status.reason}`,
      });
      return status.reason;
    } finally {
      manager.dispose();
    }
  }

  it('names the state file and the remedy when it is not valid JSON', async () => {
    const file = path.join(root, '.janissary', 'mcp.json');
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, '{"port":');
    chmodSync(file, 0o644);

    const reason = await startFailed();
    expect(reason).toBe(`invalid MCP state file ${file}; ${remedy}`);
    expect(readFileSync(file, 'utf8')).toBe('{"port":');
    expect(statSync(file).mode & 0o777).toBe(0o644);
  });

  it('names the state file and the remedy when it cannot be read', async () => {
    const file = path.join(root, '.janissary', 'mcp.json');
    mkdirSync(file, { recursive: true });

    const reason = await startFailed();
    expect(reason.startsWith(`unreadable MCP state file ${file} (`)).toBe(true);
    expect(reason).toContain('EISDIR');
    expect(reason.endsWith(`); ${remedy}`)).toBe(true);
    expect(statSync(file).isDirectory()).toBe(true);
  });

  it('leaves valid saved state intact when private permissions cannot be applied', async () => {
    const file = path.join(root, '.janissary', 'mcp.json');
    const savedText = JSON.stringify({ token: 'saved-token' });
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, savedText);
    chmodSync(file, 0o644);
    vi.mocked(fchmodSync).mockImplementationOnce(() => { throw new Error('permission denied'); });

    const reason = await startFailed();

    expect(reason).toBe(`could not secure MCP state file ${file} (permission denied); ${remedy}`);
    expect(readFileSync(file, 'utf8')).toBe(savedText);
    expect(statSync(file).mode & 0o777).toBe(0o644);
  });

  // The launch shell opens the first tab only after every manager exists, so a synchronous failure
  // in the constructor meets a tab manager holding no tabs, whose `cur()` answers `undefined`.
  it('records the failure through the real managers while no tab is open yet', async () => {
    const file = path.join(root, '.janissary', 'mcp.json');
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, '{"port":');
    const managers = {
      tab: { tabs: [], cur: () => {}, byLabel: () => {} },
    } as unknown as Managers;

    const reason = await startFailed(managers);
    expect(reason).toBe(`invalid MCP state file ${file}; ${remedy}`);
    expect(vi.mocked(deliverNotification).mock.calls[0]?.[0]).toBe(managers);
  });
});

describe.skipIf(!canReachLoopback)('McpManager', () => {
  it('persists the chosen port and token with mode 0600 and reuses them on the next start', async () => {
    const managers = fixtureManagers();
    const first = new McpManager(managers, root);
    await first.ready;
    const status = first.status();
    expect(status.status).toBe('running');
    if (status.status !== 'running') throw new Error('expected a running server');

    const file = path.join(root, '.janissary', 'mcp.json');
    const savedText = readFileSync(file, 'utf8');
    const saved = JSON.parse(savedText) as { port: number; token: string };
    expect(saved.port).toBe(status.port);
    expect(statSync(file).mode & 0o777).toBe(0o600);
    const launch = { url: `http://127.0.0.1:${status.port}/mcp`, token: saved.token };
    expect(first.localLaunch()).toEqual(launch);

    await first.dispose();
    chmodSync(file, 0o644);
    const second = new McpManager(managers, root);
    try {
      expect(statSync(file).mode & 0o777).toBe(0o600);
      await second.ready;
      expect(second.localLaunch()).toEqual(launch);
      expect(readFileSync(file, 'utf8')).toBe(savedText);
    } finally {
      second.dispose();
      await second.ready;
    }
  });

  it('uses mcpPort instead of the saved port without writing it back', async () => {
    const managers = fixtureManagers();
    const initial = new McpManager(managers, root);
    await initial.ready;
    const file = path.join(root, '.janissary', 'mcp.json');
    const savedText = readFileSync(file, 'utf8');
    const saved = JSON.parse(savedText) as { port: number; token: string };
    await initial.dispose();

    let override = await freePort();
    while (override === saved.port) override = await freePort();
    getConfig().mcpPort = override;
    const manager = new McpManager(managers, root);
    await manager.ready;

    const status = manager.status();
    expect(status.status).toBe('running');
    if (status.status !== 'running') throw new Error('expected a running server');
    expect(status.port).toBe(override);
    expect(status.url).toBe(`http://127.0.0.1:${override}/mcp`);
    expect(manager.localLaunch()?.token).toBe(saved.token);
    expect(readFileSync(file, 'utf8')).toBe(savedText);
    await manager.dispose();
  });

  it('saves only the token when a first start binds mcpPort, and draws a reachable port once it is removed', async () => {
    const managers = fixtureManagers();
    const override = await freeBandPort();
    getConfig().mcpPort = override;
    const first = new McpManager(managers, root);
    await first.ready;
    const firstStatus = first.status();
    expect(firstStatus.status).toBe('running');
    if (firstStatus.status !== 'running') throw new Error('expected a running server');
    expect(firstStatus.port).toBe(override);
    const token = first.localLaunch()?.token;
    const file = path.join(root, '.janissary', 'mcp.json');
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ token });
    first.dispose();

    delete getConfig().mcpPort;
    chmodSync(file, 0o644);
    const second = new McpManager(managers, root);
    await second.ready;
    try {
      const status = second.status();
      expect(status.status).toBe('running');
      if (status.status !== 'running') throw new Error('expected a running server');
      expect(status.port).not.toBe(override);
      expect(isBrowserBandPort(status.port)).toBe(false);
      expect(second.localLaunch()?.token).toBe(token);
      expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ port: status.port, token });
      expect(statSync(file).mode & 0o777).toBe(0o600);
    } finally {
      second.dispose();
    }
  });

  it('binds mcpPort over a token-only state file without changing it', async () => {
    const managers = fixtureManagers();
    const file = path.join(root, '.janissary', 'mcp.json');
    mkdirSync(path.dirname(file), { recursive: true });
    const savedText = JSON.stringify({ token: 'saved-token' });
    writeFileSync(file, savedText);
    const override = await freePort();
    getConfig().mcpPort = override;

    const manager = new McpManager(managers, root);
    await manager.ready;
    try {
      const status = manager.status();
      expect(status.status).toBe('running');
      if (status.status !== 'running') throw new Error('expected a running server');
      expect(status.port).toBe(override);
      expect(manager.localLaunch()?.token).toBe('saved-token');
      expect(readFileSync(file, 'utf8')).toBe(savedText);
    } finally {
      manager.dispose();
    }
  });

  it('stops forwarding catalog changes after dispose', async () => {
    const snapshot = vi.fn(() => ({ claude: [{ id: 'one' }] }));
    const managers = fixtureManagers();
    managers.models = { snapshot } as unknown as Managers['models'];
    const manager = new McpManager(managers, root);
    try {
      await manager.ready;
      expect(snapshot).toHaveBeenCalledTimes(1);

      messageBus.emit('models', { type: 'changed' });
      expect(snapshot).toHaveBeenCalledTimes(2);

      manager.dispose();
      snapshot.mockClear();
      messageBus.emit('models', { type: 'changed' });
      expect(snapshot).not.toHaveBeenCalled();
    } finally {
      manager.dispose();
    }
  });

  it('records one failure notification and stays down when the port is taken', async () => {
    const managers = fixtureManagers();
    const blocker = createServer();
    await new Promise<void>((resolve) => { blocker.listen(0, '127.0.0.1', resolve); });
    const address = blocker.address();
    if (address === null || typeof address === 'string') throw new Error('no blocker address');
    mkdirSync(path.join(root, '.janissary'), { recursive: true });
    writeFileSync(path.join(root, '.janissary', 'mcp.json'), JSON.stringify({
      port: address.port, token: 'saved-token',
    }));

    const manager = new McpManager(managers, root);
    try {
      await manager.ready;
      expect(manager.localLaunch()).toBeUndefined();
      const status = manager.status();
      expect(status.status).toBe('not running');
      if (status.status !== 'not running') throw new Error('expected a stopped server');
      expect(status.reason).toContain('EADDRINUSE');
      expect(deliverNotification).toHaveBeenCalledTimes(1);
      expect(vi.mocked(deliverNotification).mock.calls[0]?.[1]).toMatchObject({
        event: 'mcp-failed',
        tabLabel: 'janus',
        message: `MCP server failed to start: ${status.reason}`,
      });
    } finally {
      manager.dispose();
      await new Promise<void>((resolve) => { blocker.close(() => resolve()); });
    }
  });

  it('serves a tools/list call that returns question, memory, web, tts, open, edit and harness', async () => {
    const managers = fixtureManagers();
    const manager = new McpManager(managers, root);
    await manager.ready;
    const launch = manager.localLaunch();
    if (!launch) throw new Error('expected a running server');
    try {
      const response = await fetch(launch.url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${launch.token}`,
          accept: 'application/json, text/event-stream',
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
      });
      expect(response.status).toBe(200);
      const body = await response.text();
      const data = body.split('\n').find((line) => line.startsWith('data: '));
      if (!data) throw new Error('expected a JSON-RPC response');
      const payload = JSON.parse(data.slice('data: '.length)) as { result: { tools: { name: string }[] } };
      expect(payload.result.tools.map((tool) => tool.name)).toEqual(['question', 'memory', 'web', 'tts', 'open', 'edit', 'harness']);
    } finally {
      manager.dispose();
    }
  });
});

describe.skipIf(!canReachLoopback)('McpManager scoped bearer lifecycle', () => {
  async function toolsStatus(url: string, token: string): Promise<number> {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`,
        accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
    });
    return response.status;
  }

  it('revokes only the closed harness bearer and leaves other harnesses valid', async () => {
    const manager = new McpManager(fixtureManagers(), root);
    await manager.ready;
    const launch = manager.localLaunch();
    if (!launch) throw new Error('expected a running server');
    try {
      manager.registerScope('build', 'build-scoped');
      manager.registerScope('review', 'review-scoped');
      expect(await toolsStatus(launch.url, 'build-scoped')).toBe(200);
      expect(await toolsStatus(launch.url, 'review-scoped')).toBe(200);

      manager.closeTab('build');

      expect(await toolsStatus(launch.url, 'build-scoped')).toBe(401);
      expect(await toolsStatus(launch.url, 'review-scoped')).toBe(200);
    } finally {
      manager.dispose();
    }
  });

  it('leaves other bearers untouched when a label never had a scope', async () => {
    const manager = new McpManager(fixtureManagers(), root);
    await manager.ready;
    const launch = manager.localLaunch();
    if (!launch) throw new Error('expected a running server');
    try {
      manager.registerScope('review', 'review-scoped');
      manager.closeTab('unknown');

      expect(await toolsStatus(launch.url, 'review-scoped')).toBe(200);
      expect(await toolsStatus(launch.url, 'unregistered')).toBe(401);
    } finally {
      manager.dispose();
    }
  });
});
