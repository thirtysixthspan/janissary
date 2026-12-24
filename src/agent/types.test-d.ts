import type { AgentSnapshot } from './types.js';

const common = { taskPath: 'inline', taskText: 'Investigate the parser', skills: [], grants: [] };
const workspaceTaskPath = 'ai/tasks/review/task.md';

// Each side of the union alone must stay valid, so the errors below can only come from the combination.
const taskFile: AgentSnapshot = { ...common, workspaceTaskPath };
void taskFile;
const inline: AgentSnapshot = { ...common, inlineTask: true };
void inline;

// @ts-expect-error A run with no task file has no path in the workspace.
const contradiction: AgentSnapshot = { ...common, inlineTask: true, workspaceTaskPath };
void contradiction;
