import { describe, it, expect, vi, beforeEach } from 'vitest';
import { harnessSpawnEnv } from './scratch-dir.js';

// The environment merge in isolation. The browser server itself is stubbed — starting a real one
// would launch Chromium, which no test in this suite does (see `e2e-server-lazy.test.ts` for the
// lifecycle, and `temp/`-run manual checks for a real browser).

const { startE2EBrowserServer, startLazyE2EBrowserServer } = vi.hoisted(() => ({
  startE2EBrowserServer: vi.fn(),
  startLazyE2EBrowserServer: vi.fn(),
}));
vi.mock('../browser/e2e-server.js', () => ({ startE2EBrowserServer, startLazyE2EBrowserServer }));

vi.mock('node:fs', () => ({ mkdirSync: vi.fn() }));

const BROWSER_ENV = {
  JANISSARY_BROWSER_WS_ENDPOINT: 'ws://127.0.0.1:50123/published-token',
  JANISSARY_PLAYWRIGHT: '/app/node_modules/playwright/index.js',
};

beforeEach(() => {
  vi.clearAllMocks();
  startLazyE2EBrowserServer.mockReturnValue({ env: BROWSER_ENV, handle: { close: vi.fn() } });
});

function spawnEnv(name: string, browser: boolean) {
  return harnessSpawnEnv({ name, cwd: '/ws/proj', label: 'bot', browser, onBrowserGone: vi.fn(), onBrowserStarted: vi.fn() });
}

describe('harnessSpawnEnv without a browser', () => {
  // The non-`-b` path carries only the harness's own overrides and its identity: every harness but
  // claude has no environment overrides of its own, so it gets its harness name alone.
  it('returns claude\'s own overrides and no handle', () => {
    expect(spawnEnv('claude', false)).toEqual({
      env: { CLAUDE_CODE_TMPDIR: '/ws/proj/.janissary/temp', DISABLE_AUTOUPDATER: '1', JANISSARY_HARNESS: 'claude' },
    });
  });

  it.each(['opencode', 'codex'])('returns only the harness name for %s', (name) => {
    expect(spawnEnv(name, false)).toEqual({ env: { JANISSARY_HARNESS: name } });
  });

  it('never starts a browser', () => {
    spawnEnv('claude', false);
    spawnEnv('opencode', false);
    expect(startLazyE2EBrowserServer).not.toHaveBeenCalled();
  });
});

describe('harnessSpawnEnv with a browser', () => {
  it('merges both variables alongside claude\'s CLAUDE_CODE_TMPDIR', () => {
    expect(spawnEnv('claude', true).env).toEqual({
      CLAUDE_CODE_TMPDIR: '/ws/proj/.janissary/temp',
      DISABLE_AUTOUPDATER: '1',
      JANISSARY_HARNESS: 'claude',
      ...BROWSER_ENV,
    });
  });

  // Nothing here is harness-specific: a harness with no overrides of its own still gets the browser.
  it.each(['opencode', 'codex'])('returns the two variables alone for %s', (name) => {
    expect(spawnEnv(name, true).env).toEqual({ ...BROWSER_ENV, JANISSARY_HARNESS: name });
  });

  it('hands back the handle so the caller can own its disposal', () => {
    const handle = { close: vi.fn() };
    startLazyE2EBrowserServer.mockReturnValue({ env: BROWSER_ENV, handle });
    expect(spawnEnv('claude', true).handle).toBe(handle);
  });

  // The browser's own port is not spawn metadata any more: the Seatbelt profile denies the whole
  // reserved band statically, so nothing has to be threaded through to the spawn to deny one port.
  it('carries the guarded endpoint and no private port at all', () => {
    const result = spawnEnv('claude', true);
    expect(result).not.toHaveProperty('browserPort');
    expect(result.env?.JANISSARY_BROWSER_WS_ENDPOINT).toBe(BROWSER_ENV.JANISSARY_BROWSER_WS_ENDPOINT);
  });

  it('starts the browser under the tab\'s label, so its workspace is named for the tab', () => {
    spawnEnv('claude', true);
    expect(startLazyE2EBrowserServer).toHaveBeenCalledWith(expect.objectContaining({ label: 'bot' }));
  });

  // The eager entry point is the same sequence plus a kick, and the whole point of the connect-
  // triggered browser is that nothing kicks. This is the one place that knows which of the two a
  // harness reaches for, so it is where that is worth saying.
  it('reaches for the connect-triggered builder, never the one that starts a browser now', () => {
    spawnEnv('claude', true);
    expect(startLazyE2EBrowserServer).toHaveBeenCalledTimes(1);
    expect(startE2EBrowserServer).not.toHaveBeenCalled();
  });

  it('passes the caller\'s onGone through untouched', () => {
    const onBrowserGone = vi.fn();
    harnessSpawnEnv({ name: 'claude', cwd: '/ws/proj', label: 'bot', browser: true, onBrowserGone, onBrowserStarted: vi.fn() });
    const passed = startLazyE2EBrowserServer.mock.calls[0][0] as { onGone: (m: string) => void };
    passed.onGone('e2e browser exited');
    expect(onBrowserGone).toHaveBeenCalledWith('e2e browser exited');
  });

  it('passes the caller\'s onBrowserStarted through as onStarted', () => {
    const onBrowserStarted = vi.fn();
    harnessSpawnEnv({ name: 'claude', cwd: '/ws/proj', label: 'bot', browser: true, onBrowserGone: vi.fn(), onBrowserStarted });
    const passed = startLazyE2EBrowserServer.mock.calls[0][0] as { onStarted: () => void };
    passed.onStarted();
    expect(onBrowserStarted).toHaveBeenCalledTimes(1);
  });
});

const MCP = { url: 'http://127.0.0.1:51234/mcp', token: 'tok-123' };

function mcpSpawnEnv(name: string, browser: boolean) {
  return harnessSpawnEnv({
    name, cwd: '/ws/proj', label: 'asker', browser, mcp: MCP,
    onBrowserGone: vi.fn(), onBrowserStarted: vi.fn(),
  });
}

describe('harnessSpawnEnv with MCP', () => {
  // The tab label names the tab the harness is running in, and the URL and token come from the
  // local manager. Claude's existing overrides sit alongside them, not instead of them.
  it('adds the three variables and claude\'s two timeout overrides', () => {
    expect(mcpSpawnEnv('claude', false).env).toEqual({
      CLAUDE_CODE_TMPDIR: '/ws/proj/.janissary/temp',
      DISABLE_AUTOUPDATER: '1',
      JANISSARY_HARNESS: 'claude',
      JANISSARY_TAB: 'asker',
      JANISSARY_MCP_URL: MCP.url,
      JANISSARY_MCP_TOKEN: MCP.token,
      CLAUDE_CODE_MCP_AUTO_BACKGROUND_MS: '0',
      CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT: '0',
    });
  });

  it('adds JANISSARY_MEMORY beside the three variables when the launch carries a store id', () => {
    const memory = '0b9a6c1e-5d3f-4c7a-9e21-8f4d6a2b7c10';
    const { env } = harnessSpawnEnv({
      name: 'claude', cwd: '/ws/proj', label: 'asker', browser: false, mcp: { ...MCP, memory },
      onBrowserGone: vi.fn(), onBrowserStarted: vi.fn(),
    });
    expect(env).toMatchObject({
      JANISSARY_TAB: 'asker', JANISSARY_MCP_URL: MCP.url, JANISSARY_MCP_TOKEN: MCP.token, JANISSARY_MEMORY: memory,
    });
    expect(mcpSpawnEnv('claude', false).env).not.toHaveProperty('JANISSARY_MEMORY');
  });

  it.each(['opencode', 'codex'])('adds only the three MCP variables beside the harness name for %s', (name) => {
    expect(mcpSpawnEnv(name, false).env).toEqual({
      JANISSARY_HARNESS: name,
      JANISSARY_TAB: 'asker',
      JANISSARY_MCP_URL: MCP.url,
      JANISSARY_MCP_TOKEN: MCP.token,
    });
  });

  it('keeps claude\'s overrides and the browser variables when both are requested', () => {
    expect(mcpSpawnEnv('claude', true).env).toEqual({
      CLAUDE_CODE_TMPDIR: '/ws/proj/.janissary/temp',
      DISABLE_AUTOUPDATER: '1',
      JANISSARY_HARNESS: 'claude',
      ...BROWSER_ENV,
      JANISSARY_TAB: 'asker',
      JANISSARY_MCP_URL: MCP.url,
      JANISSARY_MCP_TOKEN: MCP.token,
      CLAUDE_CODE_MCP_AUTO_BACKGROUND_MS: '0',
      CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT: '0',
    });
  });

  it('adds no MCP variables or claude timeout overrides without the option', () => {
    const env = spawnEnv('claude', false).env;
    expect(env).not.toHaveProperty('JANISSARY_TAB');
    expect(env).not.toHaveProperty('JANISSARY_MCP_URL');
    expect(env).not.toHaveProperty('JANISSARY_MCP_TOKEN');
    expect(env).not.toHaveProperty('JANISSARY_MEMORY');
    expect(env).not.toHaveProperty('CLAUDE_CODE_MCP_AUTO_BACKGROUND_MS');
    expect(env).not.toHaveProperty('CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT');
  });

  it('adds no MCP variables to a browser-only launch', () => {
    const env = spawnEnv('claude', true).env;
    expect(env).toEqual({
      CLAUDE_CODE_TMPDIR: '/ws/proj/.janissary/temp',
      DISABLE_AUTOUPDATER: '1',
      JANISSARY_HARNESS: 'claude',
      ...BROWSER_ENV,
    });
  });
});

describe('harnessSpawnEnv harness identity', () => {
  function identity(env: NodeJS.ProcessEnv | undefined) {
    return {
      harness: env?.JANISSARY_HARNESS, model: env?.JANISSARY_MODEL, effort: env?.JANISSARY_EFFORT,
    };
  }

  it.each(['claude', 'codex', 'opencode'])('names %s with and without MCP or a browser', (name) => {
    for (const browser of [false, true]) {
      expect(spawnEnv(name, browser).env?.JANISSARY_HARNESS).toBe(name);
      expect(mcpSpawnEnv(name, browser).env?.JANISSARY_HARNESS).toBe(name);
    }
  });

  it('carries the launch model and effort when given', () => {
    const { env } = harnessSpawnEnv({
      name: 'claude', cwd: '/ws/proj', label: 'bot', browser: false, model: 'claude-opus-5-5', effort: 'high',
      onBrowserGone: vi.fn(), onBrowserStarted: vi.fn(),
    });
    expect(identity(env)).toEqual({ harness: 'claude', model: 'claude-opus-5-5', effort: 'high' });
  });

  it('carries the model and effort beside MCP and a browser', () => {
    const { env } = harnessSpawnEnv({
      name: 'codex', cwd: '/ws/proj', label: 'bot', browser: true, mcp: MCP, model: 'gpt-5', effort: 'low',
      onBrowserGone: vi.fn(), onBrowserStarted: vi.fn(),
    });
    expect(identity(env)).toEqual({ harness: 'codex', model: 'gpt-5', effort: 'low' });
    expect(env).toMatchObject({ JANISSARY_TAB: 'bot', ...BROWSER_ENV });
  });

  it('omits the model and effort when the launch names neither', () => {
    const env = mcpSpawnEnv('claude', false).env;
    expect(env).not.toHaveProperty('JANISSARY_MODEL');
    expect(env).not.toHaveProperty('JANISSARY_EFFORT');
  });

  it('omits only the one the launch leaves out', () => {
    const { env } = harnessSpawnEnv({
      name: 'opencode', cwd: '/ws/proj', label: 'bot', browser: false, model: 'anthropic/claude-opus-5-5',
      onBrowserGone: vi.fn(), onBrowserStarted: vi.fn(),
    });
    expect(env).toEqual({ JANISSARY_HARNESS: 'opencode', JANISSARY_MODEL: 'anthropic/claude-opus-5-5' });
  });
});
