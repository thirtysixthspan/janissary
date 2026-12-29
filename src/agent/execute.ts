import { realpathSync } from 'node:fs';
import path from 'node:path';
import { acpLaunchFor, MARKDOWN_INSTRUCTION } from '../acp/launch.js';
import { createConfinementReporter, openAgentSession } from './session.js';
import type { RemoteChannel } from '../remote/channel/index.js';
import { runToolLoop } from '../acp/drive-loop.js';
import { readWorkspaceCommand } from '../file/read/read.js';
import { selectedModel } from './model.js';
import { guardAcpHandlers, guardAcpSession } from '../acp/guard-handlers.js';
import type { CommandInvocationContext } from '../commands/types.js';
import type { Managers } from '../managers.js';
import { errorText } from '../error-text.js';
import { janissaryRoot } from '../janissary-root.js';
import { containedStrictly } from '../path-containment.js';
import { agentPrimer, runGrantedAgentCommand } from './command/tools.js';
import { awaitReady } from './readiness.js';
import type { AgentRun } from './run.js';
import type { AgentLaunch } from './types.js';

export type AgentResult = Readonly<{
  status: 'completed' | 'failed' | 'terminated';
  response: string;
  cleanupWarnings: readonly string[];
}>;

export type AgentSessionHost = Readonly<{ channel: RemoteChannel; host: string; offline?: boolean }>;

function taskPrompt(task: string, parameters: string): string {
  return [task, parameters].filter(Boolean).join('\n');
}

function selectedInstalledSkillDirs(run: AgentRun): string[] {
  const installedSkillsRoot = realpathSync(path.join(janissaryRoot(), 'skills'));
  return [...new Set(run.snapshot.skills.flatMap((skill) => {
    if (skill.source !== 'janissary') return [];
    const resolvedFile = realpathSync(skill.path);
    const directory = path.dirname(resolvedFile);
    return containedStrictly(installedSkillsRoot, directory) ? [directory] : [];
  }))];
}

export async function executeAgentRun(
  run: AgentRun,
  invocation: CommandInvocationContext,
  { model, effort, parameters }: Pick<AgentLaunch, 'model' | 'effort' | 'parameters'>,
  managers: Managers,
  remote?: AgentSessionHost,
): Promise<AgentResult> {
  if (run.outcome || run.abortController.signal.aborted) return { status: 'terminated', response: 'Agent terminated.', cleanupWarnings: [] };
  const prompt = taskPrompt(agentPrimer(run.snapshot), parameters);
  run.record?.prompt(prompt, MARKDOWN_INSTRUCTION);
  const selected = selectedModel(model, managers.models.modelsFor('opencode'));
  const launch = acpLaunchFor({ harness: 'opencode', model: selected });
  if (!launch) throw new Error('Agent: no ACP adapter for harness "opencode".');
  const signal = run.abortController.signal;
  const response = await new Promise<string>((resolve, reject) => {
    let settled = false;
    let finalAnswer = '';
    const onAbort = () => finish('Agent terminated.');
    const finish = (answer: string) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', onAbort);
      resolve(answer);
    };
    const fail = (error: unknown) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', onAbort);
      reject(error);
    };
    const active = () => !settled && !run.outcome && !signal.aborted;
    const onError = (message: string) => fail(new Error(`Agent: ${message}`));
    const { session } = openAgentSession({
      launch, executionDir: run.executionDir, autonomous: true,
      effort: { level: effort ?? 'medium', model: selected },
      offline: remote?.offline,
      remote: remote && { channel: remote.channel, id: `agent-${run.id}` },
      installedSkillDirs: remote ? undefined : selectedInstalledSkillDirs(run),
      active, onError,
      onActivity: (kind, text) => run.reportActivity(kind, text),
      onTransportLost: () => run.abortController.abort(),
      onConfinement: createConfinementReporter(managers, run),
      adoptSession: ({ dispose }) => run.addResource(`acp:${run.id}`, dispose),
    });
    const tagged = (text: string, workspace: boolean | undefined) =>
      remote !== undefined && workspace === true ? `[${remote.host}] ${text}` : text;
    const loopSession = 'remote' in session ? session : guardAcpSession(session, active);
    const startLoop = () => {
      if (signal.aborted) finish('Agent terminated.');
      if (!active()) return;
      signal.addEventListener('abort', onAbort, { once: true });
      runToolLoop(loopSession, prompt, {
        kind: 'agent', grants: run.snapshot.grants,
        askUser: run.snapshot.skills.some(({ name }) => name === 'ask-user'),
      }, {
        runWorkspace: (command) => {
          if (!active()) throw new Error('Agent terminated.');
          return readWorkspaceCommand(run.executionDir, command.trim().replace(/^\//, ''));
        },
        runCaller: async (command) => {
          if (!active()) throw new Error('Agent terminated.');
          const isQuestion = command.startsWith('question ');
          if (isQuestion) run.setStatus('Waiting for answer');
          try {
            return await runGrantedAgentCommand(command, run.snapshot, managers, invocation);
          } finally {
            if (isQuestion && !signal.aborted) run.setStatus('Running');
          }
        },
      }, guardAcpHandlers({
        startTurn: () => {},
        chunk: () => {},
        endTurn: (answer) => { finalAnswer = answer; run.record?.reply(answer); },
        startCommand: (command, workspace) => { run.record?.activity('tool', tagged(command, workspace), 'command'); },
        ranCommand: (command, result, workspace) => {
          run.record?.activity('tool', tagged(result, workspace), 'reply', tagged(command, workspace));
        },
        finished: () => {
          if (finalAnswer.trim()) finish(finalAnswer);
          else fail(new Error('Agent: task returned an empty response.'));
        },
        error: onError,
      }, active), signal);
    };
    if ('remote' in session) {
      const ready = awaitReady(session.ready, signal, 15_000, 'Agent: remote agent readiness timed out.');
      void ready.then(startLoop).catch(fail);
    } else {
      startLoop();
    }
  });
  return { status: signal.aborted ? 'terminated' : 'completed', response, cleanupWarnings: [] };
}

export function agentFailure(error: unknown): AgentResult {
  const message = errorText(error);
  return { status: 'failed', response: message.startsWith('Agent:') ? message : `Agent: ${message}`, cleanupWarnings: [] };
}
