import {
  createMcpHandler,
  McpServer,
  type AuthInfo,
  type CallToolResult,
  type McpHttpHandler,
} from '@modelcontextprotocol/server';
import { MCP_INSTRUCTIONS } from './instructions.js';
import { TOOLS, type ToolExecutor, type ToolIdentity } from './tools.js';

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

export function createHandler(executor: ToolExecutor, incarnationOf?: IncarnationResolver): McpHttpHandler {
  return createMcpHandler((ctx) => {
    const identity = identityOf(ctx.authInfo, incarnationOf);
    const server = new McpServer({ name: 'janissary', version: '1.0.0' }, { instructions: MCP_INSTRUCTIONS });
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
    return server;
  });
}
