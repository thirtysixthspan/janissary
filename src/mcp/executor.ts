import { randomUUID } from 'node:crypto';
import { messageBus } from '../bus.js';
import { LocalLaunch } from '../harness/delegation/local-launch.js';
import type { RunCaller } from '../harness/delegation/run-record.js';
import { RunService } from '../harness/delegation/run-service.js';
import { createHarnessExecutor, type HarnessCallerResolver } from '../harness/delegation/tool.js';
import type { Managers } from '../managers.js';
import { notify } from '../notifications/index.js';
import { getProjectTokens } from '../project/tokens.js';
import { createFileExecutor } from './file-executor.js';
import { QUESTION_ERROR, type QuestionArgs } from './question-tool.js';
import { byLabel, byLabelOrAlias } from '../tab/lookup.js';
import type { HarnessView, Tab } from '../tab/types.js';
import { formatQuestionAnswer } from '../shared/question-choice.js';
import { createToolDispatch } from './dispatch.js';
import type { ToolExecutor, ToolIdentity } from './tools.js';
import { createWebExecutor } from './web-executor.js';

export const MCP_CHANNEL_CLOSED = Symbol('MCP channel closed');

export type RestoredMcpTab = { originalLabel: string; label: string; harness: HarnessView | undefined };

// One run service per Managers instance, so the listener and every relay in the same app share the
// same records instead of each answering from its own empty map.
const delegationServices = new WeakMap<Managers, RunService>();

function delegationService(managers: Managers): RunService {
  const existing = delegationServices.get(managers);
  if (existing !== undefined) return existing;
  const service = new RunService({
    capabilities: {
      isKnownModel: (harness, model) => managers.models.isKnownModel(harness, model),
      variantsFor: () => {},
    },
    startRun: (record, launch, retireChild) => {
      new LocalLaunch(managers, retireChild).start(record, launch);
    },
  });
  delegationServices.set(managers, service);
  return service;
}

function callerFor(managers: Managers, identity?: ToolIdentity): RunCaller | undefined {
  if (identity === undefined) return undefined;
  const runtime = managers.tab.byLabel(identity.sourceId)?.runtime;
  if (runtime === undefined) return undefined;
  runtime.incarnation ??= randomUUID();
  return { label: identity.sourceId, incarnation: runtime.incarnation };
}

function resolveQuestionTab(tabs: Tab[], name: string, restoredTab?: RestoredMcpTab): Tab | undefined {
  if (name.toLowerCase() !== restoredTab?.originalLabel.toLowerCase()) return byLabelOrAlias(tabs, name);
  const tab = byLabel(tabs, restoredTab.label);
  return restoredTab.harness !== undefined && tab?.harness === restoredTab.harness ? tab : undefined;
}

export function createLocalExecutor(managers: Managers, restoredTab?: RestoredMcpTab): ToolExecutor {
  const caller: HarnessCallerResolver = (identity) => callerFor(managers, identity);
  const harness = createHarnessExecutor(delegationService(managers), caller);
  return createToolDispatch(async (_name, args, signal) => {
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
  }, createWebExecutor(getProjectTokens()), createFileExecutor(managers), harness);
}
