import { runMemoryAction } from '../memory/actions.js';
import type { MemoryRequest } from '../memory/validate.js';
import { MEMORY_TOOL, QUESTION_TOOL, unknownToolError, type ToolExecutor } from './tools.js';
import { WEB_TOOL } from './web-tool.js';

// Both endpoints answer `memory` on the host that received the call and differ only in how they answer
// `question`, so the handler table, the lookup, and the unknown-tool fallback are defined once here.
export function createToolDispatch(question: ToolExecutor, web?: ToolExecutor): ToolExecutor {
  const handlers = new Map<string, ToolExecutor>([
    [QUESTION_TOOL, question],
    [MEMORY_TOOL, async (_name, args) => runMemoryAction(args as MemoryRequest)],
  ]);
  if (web) handlers.set(WEB_TOOL, web);
  return async (name, args, signal) => {
    const handler = handlers.get(name);
    if (!handler) return { text: unknownToolError(name), isError: true };
    return handler(name, args, signal);
  };
}
