import { runMemoryAction } from '../memory/actions.js';
import type { MemoryRequest } from '../memory/validate.js';
import { MEMORY_TOOL, QUESTION_TOOL, unknownToolError, type ToolExecutor } from '../mcp/tools.js';

// The far side answers `memory` on its own host and relays only `question` over the session link, so
// a memory call reaches no relay and works while the link is down. The handler has already checked
// each call with its own definition's validate, so the memory entry only narrows the record.
export function createFarSideExecutor(relay: ToolExecutor): ToolExecutor {
  const handlers = new Map<string, ToolExecutor>([
    [QUESTION_TOOL, relay],
    [MEMORY_TOOL, async (_name, args) => runMemoryAction(args as MemoryRequest)],
  ]);
  return async (name, args, signal) => {
    const handler = handlers.get(name);
    if (!handler) return { text: unknownToolError(name), isError: true };
    return handler(name, args, signal);
  };
}
