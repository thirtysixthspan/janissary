import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { startLazyE2EBrowserServer, type E2EBrowserHandle } from '../browser/e2e-server.js';
import { MCP_ENV } from '../mcp/environment.js';

// Experimental: the claude CLI's own scratch/cwd-tracking files default to /tmp. Pointing
// CLAUDE_CODE_TMPDIR at a project-local directory instead means a sandboxed harness tab doesn't
// need the /tmp carve-ins those files would otherwise require (see sandbox/profile.ts).
export function claudeTmpDir(cwd: string): string {
  const dir = path.join(cwd, '.janissary', 'temp');
  mkdirSync(dir, { recursive: true });
  return dir;
}

// The environment overrides a harness binary is spawned with, on the machine it runs on. It names
// paths that exist only there, so a remote launch builds its own copy of this on the far side
// rather than being handed one over the wire (see `src/remote/serve-processes.ts`).
export function harnessEnv(name: string, cwd: string): NodeJS.ProcessEnv | undefined {
  if (name !== 'claude') return undefined;
  return { CLAUDE_CODE_TMPDIR: claudeTmpDir(cwd), DISABLE_AUTOUPDATER: '1' };
}

export type HarnessSpawnEnv = {
  env: NodeJS.ProcessEnv | undefined;
  // Set only for a `-b` launch. The caller hands it to the tab's `HarnessRuntime`, which closes it
  // on the same disposal path the reader and recorder go through.
  handle?: E2EBrowserHandle;
};

/**
 * Everything a harness binary's spawn environment gains on the machine it runs on: `harnessEnv`
 * above, plus — for a `-b` launch — the e2e browser's two variables and the handle that owns it.
 * Both local and remote spawns call this, which is what makes the "a remote launch builds its own
 * copy on the far side" rule hold for the browser variables too.
 *
 * The browser behind the endpoint is not started here. `-b` publishes the endpoint and the guard
 * that serves it; the Chromium comes up when the harness first connects to it, which is why a `-b`
 * tab that never drives a browser never pays for one.
 *
 * With no browser or MCP requested the result is exactly `harnessEnv`'s, `undefined` and all, so
 * those paths are byte-for-byte what they were before this existed.
 */
export function harnessSpawnEnv(
  options: {
    name: string; cwd: string; label: string; browser: boolean;
    mcp?: { url: string; token: string; memory?: string; scope?: string };
    onBrowserGone: (message: string, log?: string) => void;
    onBrowserStarted: () => void;
  },
): HarnessSpawnEnv {
  const base = harnessEnv(options.name, options.cwd);
  const mcp = options.mcp === undefined ? undefined : {
    [MCP_ENV.tab]: options.label,
    [MCP_ENV.url]: options.mcp.url,
    [MCP_ENV.token]: options.mcp.scope ?? options.mcp.token,
    ...(options.mcp.memory !== undefined && { [MCP_ENV.memory]: options.mcp.memory }),
    ...(options.name === 'claude' && {
      CLAUDE_CODE_MCP_AUTO_BACKGROUND_MS: '0',
      CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT: '0',
    }),
  };
  if (!options.browser) return mcp === undefined ? { env: base } : { env: { ...base, ...mcp } };
  const browser = startLazyE2EBrowserServer({
    label: options.label, onGone: options.onBrowserGone, onStarted: options.onBrowserStarted,
  });
  return { env: { ...base, ...browser.env, ...mcp }, handle: browser.handle };
}
