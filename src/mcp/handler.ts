import {
  createMcpHandler,
  McpServer,
  ResourceTemplate,
  type AuthInfo,
  type CallToolResult,
  type McpHttpHandler,
} from '@modelcontextprotocol/server';
import { RUN_RESOURCE_TEMPLATE } from '../harness/delegation/run-status.js';
import { registerCatalogResources, type CatalogReader } from './catalog-resource.js';
import { MCP_INSTRUCTIONS } from './instructions.js';
import { registerRolesResources, type RolesSource } from './roles-resource.js';
import { TOOLS, type ToolExecutor, type ToolIdentity, type ToolResult } from './tools.js';

function toolResult(text: string, isError: boolean, structuredContent?: Record<string, unknown>): CallToolResult {
  return {
    content: [{ type: 'text', text }],
    isError,
    ...(structuredContent !== undefined && { structuredContent }),
  };
}

export type IncarnationResolver = (label: string) => string | undefined;

function identityOf(authInfo: AuthInfo | undefined, incarnationOf?: IncarnationResolver): ToolIdentity | undefined {
  if (authInfo === undefined) return undefined;
  const sourceId = (authInfo as AuthInfo & { sourceId?: string }).sourceId;
  if (typeof sourceId !== 'string') return undefined;
  const incarnation = incarnationOf?.(sourceId);
  return { sourceId, ...(incarnation !== undefined && { incarnation }) };
}

export type RunResourceReader = (runId: string, identity?: ToolIdentity) => ToolResult;

// The run resource is read-only and shares the tool surface's ownership: the reader returns the
// same projection the result action does, or the same run_not_found refusal.
function registerRunResource(server: McpServer, readRun: RunResourceReader, identity: ToolIdentity | undefined): void {
  server.registerResource(
    'run',
    new ResourceTemplate(RUN_RESOURCE_TEMPLATE, { list: undefined }),
    {
      title: 'Delegated harness run',
      description: 'The snapshot of one delegated harness run: the same JSON the harness result action returns. '
        + 'It sends no change notifications, so wait for a run with the harness status or result action.',
      mimeType: 'application/json',
    },
    (uri, variables) => {
      const runId = typeof variables.runId === 'string' ? variables.runId : '';
      const result = readRun(runId, identity);
      return {
        contents: [{
          uri: uri.href,
          text: result.text,
          mimeType: result.isError ? 'text/plain' : 'application/json',
        }],
      };
    },
  );
}

export function createHandler(
  executor: ToolExecutor,
  incarnationOf?: IncarnationResolver,
  readRun?: RunResourceReader,
  readCatalog?: CatalogReader,
  roles?: RolesSource,
): McpHttpHandler {
  return createMcpHandler((ctx) => {
    const identity = identityOf(ctx.authInfo, incarnationOf);
    const subscribable = ctx.era === 'modern' && readCatalog !== undefined;
    const server = new McpServer(
      { name: 'janissary', version: '1.0.0' },
      {
        instructions: MCP_INSTRUCTIONS,
        ...(subscribable && { capabilities: { resources: { subscribe: true } } }),
      },
    );
    for (const definition of TOOLS) {
      server.registerTool(
        definition.name,
        { description: definition.description, inputSchema: definition.inputSchema },
        async (args, callCtx) => {
          const validated = definition.validate(args as Record<string, unknown>);
          if (validated.error !== undefined) return toolResult(validated.error, true);
          const result = await executor(definition.name, validated, callCtx.mcpReq.signal, identity);
          return toolResult(result.text, result.isError, result.structuredContent);
        },
      );
    }
    if (readRun !== undefined) registerRunResource(server, readRun, identity);
    if (readCatalog !== undefined) registerCatalogResources(server, readCatalog);
    if (roles !== undefined) registerRolesResources(server, roles);
    return server;
  });
}
