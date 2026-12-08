import { runMemoryAction } from '../memory/actions.js';
import type { MemoryRequest } from '../memory/validate.js';
import { EDIT_TOOL, OPEN_TOOL } from './file-tools.js';
import { HARNESS_TOOL } from '../harness/delegation/tool.js';
import { MEMORY_TOOL, QUESTION_TOOL, unknownToolError, type ToolExecutor } from './tools.js';
import { WEB_TOOL } from './web-tool.js';

// Both endpoints answer `memory` on the host that received the call and differ only in how they answer
// `question`, so the handler table, the lookup, and the unknown-tool fallback are defined once here.
export function createToolDispatch(
  question: ToolExecutor,
  web?: ToolExecutor,
  files?: ToolExecutor,
  harness?: ToolExecutor,
): ToolExecutor {
  const handlers = new Map<string, ToolExecutor>([
    [QUESTION_TOOL, question],
    [MEMORY_TOOL, async (_name, args) => runMemoryAction(args as MemoryRequest)],
  ]);
  const identityTools = new Set([OPEN_TOOL, EDIT_TOOL, HARNESS_TOOL, QUESTION_TOOL]);
  if (web) handlers.set(WEB_TOOL, web);
  if (files) {
    handlers.set(OPEN_TOOL, files);
    handlers.set(EDIT_TOOL, files);
  }
  if (harness) handlers.set(HARNESS_TOOL, harness);
  return async (name, args, signal, identity) => {
    const handler = handlers.get(name);
    if (!handler) return { text: unknownToolError(name), isError: true };
    return identityTools.has(name)
      ? handler(name, args, signal, identity)
      : handler(name, args, signal);
  };
}
