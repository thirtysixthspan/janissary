import { runMemoryAction } from '../memory/actions.js';
import { validateMemoryArgs } from '../memory/validate.js';
import { EDIT_TOOL, OPEN_TOOL, validateEditArgs, validateOpenArgs, type EditArgs } from './file-tools.js';
import { HARNESS_TOOL, validateHarnessArgs, type HarnessRequest } from '../harness/delegation/tool.js';
import { validateQuestionArgs, type QuestionArgs } from './question-tool.js';
import type { TtsCommand } from '../tts/command.js';
import { MEMORY_TOOL, QUESTION_TOOL, unknownToolError, type ToolExecutor, type TypedToolExecutor } from './tools.js';
import { TTS_TOOL, validateTtsArgs } from './tts-tool.js';
import { WEB_TOOL, validateWebArgs, type WebRequest } from './web-tool.js';

function validated<A extends object>(
  validate: (args: Record<string, unknown>) => A | { error: string },
  run: TypedToolExecutor<A>,
): ToolExecutor {
  return async (name, args, signal, identity) => {
    const checked = validate(args);
    if ('error' in checked) return { text: checked.error, isError: true };
    return run(name, checked, signal, identity);
  };
}

// Both endpoints answer `memory`, `web`, and `tts` on the host that received the call and differ only in
// how they answer `question`, so the handler table, the lookup, and the unknown-tool fallback are defined once here.
export function createToolDispatch(
  question: TypedToolExecutor<QuestionArgs>,
  web?: TypedToolExecutor<WebRequest>,
  files?: TypedToolExecutor<EditArgs>,
  harness?: TypedToolExecutor<HarnessRequest>,
  tts?: TypedToolExecutor<TtsCommand>,
): ToolExecutor {
  const handlers = new Map<string, ToolExecutor>([
    [QUESTION_TOOL, validated(validateQuestionArgs, question)],
    [MEMORY_TOOL, validated(validateMemoryArgs, async (_name, request) => runMemoryAction(request))],
  ]);
  const identityTools = new Set([OPEN_TOOL, EDIT_TOOL, HARNESS_TOOL, QUESTION_TOOL, TTS_TOOL]);
  if (web) handlers.set(WEB_TOOL, validated(validateWebArgs, web));
  if (files) {
    handlers.set(OPEN_TOOL, validated(validateOpenArgs, files));
    handlers.set(EDIT_TOOL, validated(validateEditArgs, files));
  }
  if (harness) handlers.set(HARNESS_TOOL, validated(validateHarnessArgs, harness));
  if (tts) handlers.set(TTS_TOOL, validated(validateTtsArgs, tts));
  return async (name, args, signal, identity) => {
    const handler = handlers.get(name);
    if (!handler) return { text: unknownToolError(name), isError: true };
    return identityTools.has(name)
      ? handler(name, args, signal, identity)
      : handler(name, args, signal);
  };
}
