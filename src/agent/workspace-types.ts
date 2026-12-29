import type { AgentAcpCaller, AgentCaller, AgentRun } from './run.js';

export type AgentWorkspace = Readonly<{
  dir: string;
  ready: Promise<void>;
  cancel(): void;
  release(): Promise<void>;
}>;

export type LocalAgentLaunch = Readonly<{
  caller: AgentCaller;
  command: string;
  task: string;
  model?: string;
  effort?: string;
  workspaceName?: string;
  subagentRole?: string;
  inlineTask?: true;
  acpCaller?: AgentAcpCaller;
}>;

export type LocalAgentRunStart = Readonly<{
  run: AgentRun;
  workspace: AgentWorkspace;
}>;
