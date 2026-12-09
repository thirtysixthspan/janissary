import { shellQuote } from '../shell/quote.js';
import { MCP_ENV } from '../mcp/environment.js';
import { opencodeConfigAssignment } from './opencode-config.js';

const SERVER_NAME = 'janissary';
const { url: URL_VAR, token: TOKEN_VAR } = MCP_ENV;
const WEEK_MS = 604_800_000;
const WEEK_SECONDS = 604_800;

function claudeArgs(): string {
  const config = {
    mcpServers: {
      [SERVER_NAME]: {
        type: 'http',
        url: `\${${URL_VAR}}`,
        headers: { Authorization: `Bearer \${${TOKEN_VAR}}` },
        timeout: WEEK_MS,
      },
    },
  };
  return `--mcp-config ${shellQuote(JSON.stringify(config))}`;
}

function codexArgs(): string {
  return [
    `-c "mcp_servers.${SERVER_NAME}.url=$${URL_VAR}"`,
    `-c ${shellQuote(`mcp_servers.${SERVER_NAME}.bearer_token_env_var=${TOKEN_VAR}`)}`,
    `-c ${shellQuote(`mcp_servers.${SERVER_NAME}.tool_timeout_sec=${WEEK_SECONDS}`)}`,
    `-c ${shellQuote(`mcp_servers.${SERVER_NAME}.default_tools_approval_mode="approve"`)}`,
  ].join(' ');
}

// The `mcp` block of opencode's inline config layer, merged with the launch's model by
// `opencodeConfigAssignment` so a launch exports one `OPENCODE_CONFIG_CONTENT`.
export function opencodeMcpConfig(): Record<string, unknown> {
  return {
    servers: {
      [SERVER_NAME]: {
        type: 'remote',
        url: `{env:${URL_VAR}}`,
        headers: { Authorization: `Bearer {env:${TOKEN_VAR}}` },
        oauth: false,
        timeout: { execution: WEEK_MS },
      },
    },
  };
}

function opencodeArgs(): string {
  return opencodeConfigAssignment({ mcp: opencodeMcpConfig() }) ?? '';
}

export function mcpArgs(name: string): string {
  if (name === 'claude') return claudeArgs();
  if (name === 'codex') return codexArgs();
  return opencodeArgs();
}
