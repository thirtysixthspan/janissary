import { harnessSpawnEnv, type HarnessSpawnEnv } from '../../harness/scratch-dir.js';
import { withoutHarnessIdentity } from '../../harness/identity-env.js';
import { withoutMcpEnvironment } from '../../mcp/environment.js';
import type { McpLaunch } from '../../mcp/manager.js';
import type { SpawnFrame } from './processes/types.js';

export type FarHarnessEnv = {
  spawnEnv: HarnessSpawnEnv;
  incomingEnv: Record<string, string> | NodeJS.ProcessEnv | undefined;
};

// The remote builds its own copy of the harness environment, browser and MCP endpoint included:
// both name ports and mints tokens on this host, so neither could have been computed on the other
// side and shipped over. What this host publishes also wins over overrides shipped in the frame: a
// local value naming a port or a token on this machine would point the harness somewhere it must
// not reach, so the frame's own copies are stripped from `incomingEnv`.
export function farHarnessEnv(options: {
  frame: SpawnFrame; workspaceDir: string; label: string; mcp: McpLaunch | undefined;
  onBrowserGone: (message: string) => void;
  onBrowserStarted: () => void;
}): FarHarnessEnv {
  const { frame } = options;
  const spawnEnv = frame.harness === undefined
    ? { env: undefined, handle: undefined }
    : harnessSpawnEnv({
      name: frame.harness, cwd: options.workspaceDir, label: options.label, browser: frame.browser ?? false,
      model: frame.model, effort: frame.effort, mcp: options.mcp,
      onBrowserGone: options.onBrowserGone,
      onBrowserStarted: options.onBrowserStarted,
    });
  const incomingEnv = frame.env === undefined || frame.harness === undefined
    ? frame.env : withoutHarnessIdentity(withoutMcpEnvironment(frame.env));
  return { spawnEnv, incomingEnv };
}
