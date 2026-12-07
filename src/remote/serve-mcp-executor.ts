import { createToolDispatch } from '../mcp/dispatch.js';
import type { ToolExecutor } from '../mcp/tools.js';
import { createWebExecutor } from '../mcp/web-executor.js';
import type { ProjectTokens } from '../project/tokens.js';
import type { PendingQuestions } from './serve-pending-questions.js';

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
  questions?: PendingQuestions,
): ToolExecutor {
  // Both question paths run here, so one mark around the branch covers the relay and the
  // caller-targeted answer: the asking process reports needing input until its call settles.
  const question: ToolExecutor = async (name, args, signal, identity) => {
    const asker = identity?.sourceId;
    if (asker !== undefined) questions?.mark(asker);
    try {
      return callerQuestion !== undefined && args.audience === 'caller'
        ? await callerQuestion(name, args, signal, identity)
        : await relay(name, args, signal, identity);
    } finally {
      if (asker !== undefined) questions?.release(asker);
    }
  };
  return createToolDispatch(question, createWebExecutor(tokens), relay, harness);
}
