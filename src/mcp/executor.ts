import { messageBus } from '../bus.js';
import { askCaller } from '../harness/delegation/caller-question.js';
import { CallerWrites } from '../harness/delegation/caller-writes.js';
import { LocalLaunch } from '../harness/delegation/local-launch.js';
import { runResourceResult } from '../harness/delegation/run-action.js';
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
import type { RunResourceReader } from './handler.js';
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
  const callerWrites = new CallerWrites();
  const service = new RunService({
    callerWrites,
    capabilities: {
      isKnownModel: (harness, model) => managers.models.isKnownModel(harness, model),
      variantsFor: () => {},
    },
    startRun: (record, launch, retireChild) => {
      new LocalLaunch(managers, retireChild, callerWrites).start(record, launch);
    },
  });
  delegationServices.set(managers, service);
  return service;
}

// The caller is the scoped bearer's own tab incarnation, already resolved once at authenticated
// ingress. A shared token carries no identity, and a scoped bearer whose tab is gone carries none
// either, so neither can reach a run through a label or a run ID alone.
function callerFor(identity?: ToolIdentity): RunCaller | undefined {
  if (identity?.incarnation === undefined) return undefined;
  return { label: identity.sourceId, incarnation: identity.incarnation };
}

// Ending a tab's session drops the runs and retry entries it owns. The MCP manager captures the
// closing tab's incarnation during its per-tab release and passes it in; the discard itself runs
// in a microtask, after the tab is removed.
export function discardDelegationCaller(managers: Managers, caller: RunCaller): void {
  delegationServices.get(managers)?.discardCallerSession(caller);
}

function resolveQuestionTab(tabs: Tab[], name: string, restoredTab?: RestoredMcpTab): Tab | undefined {
  if (name.toLowerCase() !== restoredTab?.originalLabel.toLowerCase()) return byLabelOrAlias(tabs, name);
  const tab = byLabel(tabs, restoredTab.label);
  return restoredTab.harness !== undefined && tab?.harness === restoredTab.harness ? tab : undefined;
}

// The run resource answers from the same per-Managers RunService and the same caller identity the
// harness tool uses, so a resource read can never reach a run the tool would refuse.
export function createRunResourceReader(managers: Managers): RunResourceReader {
  const service = delegationService(managers);
  return (runId, identity) => runResourceResult(service, callerFor(identity), runId);
}

export function createLocalExecutor(managers: Managers, restoredTab?: RestoredMcpTab): ToolExecutor {
  const caller: HarnessCallerResolver = callerFor;
  const harness = createHarnessExecutor(delegationService(managers), caller);
  return createToolDispatch(async (_name, args, signal, identity) => {
    const request = args as QuestionArgs;
    const tab = resolveQuestionTab(managers.tab.tabs, request.tab, restoredTab);
    if (!tab) return { text: QUESTION_ERROR.noTab(request.tab), isError: true };
    const label = tab.label;
    if (tab.harness) tab.harness.mcpUsed = true;
    messageBus.emit('state', { type: 'dirty' });
    if (request.audience === 'caller') {
      const asker = callerFor(identity);
      if (asker === undefined) return { text: QUESTION_ERROR.noCaller, isError: true };
      const outcome = await askCaller(managers, delegationService(managers), asker, request, signal);
      if ('error' in outcome) return { text: outcome.error, isError: true };
      return { text: formatQuestionAnswer(outcome.answer), isError: false };
    }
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
