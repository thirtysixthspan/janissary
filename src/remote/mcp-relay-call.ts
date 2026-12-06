import type { Managers } from '../managers.js';
import { FILE_UNAUTHORIZED } from '../mcp/file-executor.js';
import {
  EDIT_TOOL,
  OPEN_TOOL,
  validateEditArgs,
  validateOpenArgs,
} from '../mcp/file-tools.js';
import { validateQuestionArgs } from '../mcp/question-tool.js';
import { QUESTION_TOOL, unknownToolError, type ToolIdentity } from '../mcp/tools.js';
import type { ServerFrame } from './protocol-frames.js';

type McpCallFrame = Extract<ServerFrame, { type: 'mcp-call' }>;

export type RelayCall =
  | { args: Record<string, unknown>; identity?: ToolIdentity; error?: never }
  | { error: string; args?: never; identity?: never };

function refusal(error: string): RelayCall {
  return { error };
}

function resolveIdentity(managers: Managers, frame: McpCallFrame): ToolIdentity | undefined {
  if (frame.fileTool !== true || frame.sourceId === undefined) return undefined;
  const tab = managers.tab.tabs.find((candidate) => candidate.harness?.ptyId === frame.sourceId);
  return tab === undefined ? undefined : { sourceId: tab.label };
}

export function decodeRelayCall(managers: Managers, frame: McpCallFrame): RelayCall {
  const malformed = refusal(`Malformed MCP arguments: ${frame.args}`);
  let parsed: unknown;
  try {
    parsed = JSON.parse(frame.args);
  } catch {
    return malformed;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return malformed;
  const args = parsed as Record<string, unknown>;
  if (frame.tool === QUESTION_TOOL) {
    const validated = validateQuestionArgs(args);
    return 'error' in validated ? refusal(validated.error) : { args: validated };
  }
  if (frame.tool !== OPEN_TOOL && frame.tool !== EDIT_TOOL) return refusal(unknownToolError(frame.tool));
  const validated = frame.tool === OPEN_TOOL ? validateOpenArgs(args) : validateEditArgs(args);
  if ('error' in validated) return refusal(validated.error);
  const identity = resolveIdentity(managers, frame);
  return identity === undefined ? refusal(FILE_UNAUTHORIZED) : { args: validated, identity };
}
