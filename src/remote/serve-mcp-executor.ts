import { createToolDispatch } from '../mcp/dispatch.js';
import type { ToolExecutor } from '../mcp/tools.js';
import { createWebExecutor } from '../mcp/web-executor.js';
import type { ProjectTokens } from '../project/tokens.js';

// The far side answers `memory` and `web` on its own host and relays `question` and the two file
// tools over the session link, so those calls keep working while the link is down only when they
// stay local. A caller-targeted question is answered on the host that owns the run state when that
// handler is supplied; every ordinary question still takes the relay. The handler has already
// checked each call with its own definition's validate.
export function createFarSideExecutor(
  relay: ToolExecutor,
  tokens: ProjectTokens,
  harness?: ToolExecutor,
  callerQuestion?: ToolExecutor,
): ToolExecutor {
  const question: ToolExecutor = (name, args, signal, identity) =>
    callerQuestion !== undefined && args.audience === 'caller'
      ? callerQuestion(name, args, signal, identity)
      : relay(name, args, signal, identity);
  return createToolDispatch(question, createWebExecutor(tokens), relay, harness);
}
