import type { AcpActivityKind } from '../acp/activity.js';
import type { AgentTerminalStatus } from './outcome.js';

export type AgentLaunch = Readonly<{
  host?: string;
  inTab: boolean;
  group?: string;
  workspace?: string;
  skills: readonly string[];
  model?: string;
  effort?: string;
  task: string;
  parameters: string;
}>;

export type AgentSnapshot = Readonly<{
  taskPath: string;
  taskText: string;
  skills: readonly Readonly<{ source: 'project' | 'janissary'; name: string; path: string; instructions: string }>[];
  grants: readonly string[];
}> & (
  // workspaceTaskPath is the task file relative to the workspace it was resolved in; absent when it lies outside it.
  | Readonly<{ workspaceTaskPath?: string; inlineTask?: never }>
  // The run has no task file: taskText is the caller's assignment and taskPath is only a title.
  | Readonly<{ inlineTask: true; workspaceTaskPath?: never }>
);

export type AgentRunView = Readonly<{
  id: string;
  revision: number;
  task: string;
  command: string;
  model: string;
  effort: string;
  host: string;
  workspace: string;
  status: 'Provisioning' | 'Running' | 'Waiting for answer' | 'Cleaning up' | AgentTerminalStatus;
  activity: readonly Readonly<{ id: number; kind: AcpActivityKind; text: string }>[];
  response?: string;
}>;

export type AgentResolutionOptions = Readonly<{
  workspaceDir: string;
  installationDir: string;
}>;
