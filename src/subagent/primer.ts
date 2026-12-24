import { commandExample } from '../acp/command-example.js';
import type { AgentSnapshot } from '../agent/types.js';

export const SUBAGENT_PRIMER = [
  'You can hand a task to another agent with the subagent command.',
  String.raw`Write it as one line of JSON with a "role" (the role name), an optional "task" (an existing task file's name, or a task module's directory name), and a "context" (the assignment or extra directions). Omit "task" when "context" carries the whole assignment. Encode newlines inside strings as \n so the whole command stays on one line.`,
  'The command returns no output immediately and does not block you. Its results arrive later as new prompts, each holding one JSON object on a single line.',
  'A started message has "status":"started" and the fields "role" (the canonical role name), "sessionId", and "callerId". It means the subagent is running in the background.',
  'A completion message has "status", "sessionId", "callerId", and "output". The sessionId is the provider session id and may be null on a failed completion when no session started. The started message may be skipped when its completion overtakes it.',
  'Completion statuses: "completed" means it finished successfully; "partial" means it was stopped at the tool-loop limit; "failed" means the output is the source error; "terminated" means it was stopped.',
  'The subagent finishes with a self-contained final result, delivered as the completion output. No role list is supplied here; the role is named by the task or by you.',
  'Example:',
  commandExample('subagent {"role":"scout","context":"Investigate the parser"}'),
].join('\n');

export function isSubagentCommandLine(line: string): boolean {
  const text = line.trimStart();
  const end = text.search(/\s/);
  const first = end === -1 ? text : text.slice(0, end);
  return first.toLowerCase() === 'subagent';
}

const ABSOLUTE_TASK_PATH_REASON = 'The task path below is absolute, and your file commands accept only paths relative to your workspace, so you may not be able to open the other files that belong with this task. A project file that only shares a name with one of them is not a substitute.';
const WHITESPACE_TASK_PATH_REASON = 'The task path below contains whitespace, and your commands for reading, listing, and searching files do not accept a path that contains whitespace, even quoted or escaped, so you may not be able to open the other files that belong with this task.';
const REPORT_UNOPENED_FILES = 'If the task tells you to follow an instruction file you cannot open, name that file in your final result, and do not report the work as complete without saying so.';

function unopenedFilesNote(task: Pick<AgentSnapshot, 'workspaceTaskPath' | 'inlineTask'>): string | undefined {
  if (task.inlineTask === true) return undefined;
  if (task.workspaceTaskPath === undefined) return `${ABSOLUTE_TASK_PATH_REASON} ${REPORT_UNOPENED_FILES}`;
  return /\s/.test(task.workspaceTaskPath) ? `${WHITESPACE_TASK_PATH_REASON} ${REPORT_UNOPENED_FILES}` : REPORT_UNOPENED_FILES;
}

export function taskSection(taskPath: string, taskText: string): string {
  return `Task (${taskPath}):\n${taskText}`;
}

export function subagentTaskPrompt(task: Pick<AgentSnapshot, 'taskPath' | 'workspaceTaskPath' | 'inlineTask' | 'taskText'>, context?: string): string {
  const note = unopenedFilesNote(task);
  return [
    'You are a subagent. Complete the task below and finish with a self-contained final result for the agent that launched you.',
    'Write only that final result between <final_result> and </final_result> tags. Keep reasoning, thoughts, and tool calls outside the tags, and write nothing after the closing tag. The tags and everything outside them are discarded; only the contents reach the caller.',
    ...(note === undefined ? [] : [note]),
    task.inlineTask === true ? task.taskText : taskSection(task.workspaceTaskPath ?? task.taskPath, task.taskText),
    ...(context === undefined ? [] : [context]),
  ].join('\n\n');
}
