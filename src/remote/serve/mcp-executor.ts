import type { HarnessRequest } from '../../harness/delegation/tool.js';
import { createToolDispatch } from '../../mcp/dispatch.js';
import type { EditArgs } from '../../mcp/file/tools.js';
import { questionArguments, type QuestionArgs } from '../../mcp/question-tool.js';
import type { ToolExecutor, TypedToolExecutor } from '../../mcp/tools.js';
import { createFarSideTtsExecutor } from '../../mcp/tts-executor.js';
import { createWebExecutor } from '../../mcp/web-executor.js';
import type { ProjectTokens } from '../../project/tokens.js';
import type { PendingQuestions } from './pending-questions.js';

// The far side answers `memory`, `web`, and `tts` on its own host and relays `question` and the two file
// tools over the session link, so those calls keep working while the link is down only when they
// stay local. A caller-targeted question is answered on the host that owns the run state when that
// handler is supplied; every ordinary question still takes the relay. The dispatch checks each
// call with its tool's validator before this wrapper sees it, so `args` here is already the
// validated shape of its tool.
export function createFarSideExecutor(
  relay: ToolExecutor,
  tokens: ProjectTokens,
  workspaceDir: string,
  harness?: TypedToolExecutor<HarnessRequest>,
  callerQuestion?: TypedToolExecutor<QuestionArgs>,
  questions?: PendingQuestions,
): ToolExecutor {
  const question: TypedToolExecutor<QuestionArgs> = async (name, args, signal, identity) => {
    const asker = identity?.sourceId;
    if (asker !== undefined) questions?.mark(asker);
    try {
      return callerQuestion !== undefined && args.audience === 'caller'
        ? await callerQuestion(name, args, signal, identity)
        : await relay(name, questionArguments(args), signal, identity);
    } finally {
      if (asker !== undefined) questions?.release(asker);
    }
  };
  const files: TypedToolExecutor<EditArgs> = (name, args, signal, identity) => relay(name, args, signal, identity);
  return createToolDispatch(question, createWebExecutor(tokens), files, harness, createFarSideTtsExecutor(workspaceDir, tokens));
}
