import type { Command } from './types.js';
import type { McpStatus } from '../mcp/manager.js';
import { appendCommandOutput } from '../command/append.js';
import { RUN_RESOURCE_TEMPLATE } from '../harness/delegation/run-status.js';
import { CATALOG_RESOURCE_URI, HARNESS_CATALOG_TEMPLATE } from '../mcp/catalog-resource.js';
import { ROLES_RESOURCE_URI, ROLE_RESOURCE_TEMPLATE } from '../mcp/roles-resource.js';
import { TOOLS } from '../mcp/tools.js';

const RESOURCES = [CATALOG_RESOURCE_URI, HARNESS_CATALOG_TEMPLATE, RUN_RESOURCE_TEMPLATE, ROLES_RESOURCE_URI, ROLE_RESOURCE_TEMPLATE];

function render(status: McpStatus): string {
  if (status.status === 'running') {
    return [
      'status: running',
      `url: ${status.url}`,
      `port: ${status.port}`,
      `tools: ${TOOLS.map((tool) => tool.name).join(', ')}`,
      `resources: ${RESOURCES.join(', ')}`,
    ].join('\n');
  }
  return `status: not running\nreason: ${status.reason}`;
}

export const command: Command = {
  name: 'mcp',
  match: (command_) => command_.toLowerCase() === 'mcp',
  samples: ['mcp'],
  run: (command_, tab, managers, invocation) => {
    appendCommandOutput(managers, tab.label, { input: command_, output: render(managers.mcp.status()) }, invocation);
  },
};
