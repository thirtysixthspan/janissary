import { messageBus } from '../bus.js';
import { runMemoryAction } from '../memory/actions.js';
import type { MemoryRequest } from '../memory/validate.js';
import type { Managers } from '../managers.js';
import { notify } from '../notifications/index.js';
import { QUESTION_ERROR, type QuestionArgs } from './question-tool.js';
import { byLabel, byLabelOrAlias } from '../tab/lookup.js';
import type { HarnessView, Tab } from '../tab/types.js';
import { formatQuestionAnswer } from '../shared/question-choice.js';
import { MEMORY_TOOL, QUESTION_TOOL, unknownToolError, type ToolExecutor } from './tools.js';

export const MCP_CHANNEL_CLOSED = Symbol('MCP channel closed');

export type RestoredMcpTab = { originalLabel: string; label: string; harness: HarnessView | undefined };

function resolveQuestionTab(tabs: Tab[], name: string, restoredTab?: RestoredMcpTab): Tab | undefined {
  if (name.toLowerCase() !== restoredTab?.originalLabel.toLowerCase()) return byLabelOrAlias(tabs, name);
  const tab = byLabel(tabs, restoredTab.label);
  return restoredTab.harness !== undefined && tab?.harness === restoredTab.harness ? tab : undefined;
}

export function createLocalExecutor(managers: Managers, restoredTab?: RestoredMcpTab): ToolExecutor {
  const handlers = new Map<string, ToolExecutor>([
    [QUESTION_TOOL, async (_name, args, signal) => {
      const request = args as QuestionArgs;
      const tab = resolveQuestionTab(managers.tab.tabs, request.tab, restoredTab);
      if (!tab) return { text: QUESTION_ERROR.noTab(request.tab), isError: true };
      const label = tab.label;
      if (tab.harness) tab.harness.mcpUsed = true;
      messageBus.emit('state', { type: 'dirty' });
      const answer = await managers.questions.register(
        { ...request, tab: label },
        signal,
        () => {
          if (signal.reason !== MCP_CHANNEL_CLOSED) notify(managers, 'question-withdrawn', label);
        },
      );
      return { text: formatQuestionAnswer(answer), isError: false };
    }],
    [MEMORY_TOOL, async (_name, args) => runMemoryAction(args as MemoryRequest)],
  ]);
  return async (name, args, signal) => {
    const handler = handlers.get(name);
    if (!handler) return { text: unknownToolError(name), isError: true };
    return handler(name, args, signal);
  };
}
