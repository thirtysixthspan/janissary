import { createToolDispatch } from '../mcp/dispatch.js';
import type { ToolExecutor } from '../mcp/tools.js';

// The far side answers `memory` on its own host and relays only `question` over the session link, so
// a memory call reaches no relay and works while the link is down. The handler has already checked
// each call with its own definition's validate, so the memory entry only narrows the record.
export function createFarSideExecutor(relay: ToolExecutor): ToolExecutor {
  return createToolDispatch(relay);
}
