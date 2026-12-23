import { describe, expect, it } from 'vitest';
import { isSubagentCommandLine, subagentTaskPrompt, SUBAGENT_PRIMER } from './primer.js';

describe('isSubagentCommandLine', () => {
  it('accepts a bare or suffixed case-insensitive subagent token', () => {
    expect(isSubagentCommandLine('subagent')).toBe(true);
    expect(isSubagentCommandLine('SUBAGENT --role r --task t.md')).toBe(true);
    expect(isSubagentCommandLine('  subagent   --task t.md')).toBe(true);
    expect(isSubagentCommandLine('subagent {malformed json')).toBe(true);
    expect(isSubagentCommandLine('subagent\t{"role":"r"}')).toBe(true);
  });

  it('rejects lookalikes and other first tokens', () => {
    for (const line of ['subagents', 'subagent-foo', 'agent --role r', 'tell subagent', '', ' '.repeat(3)]) {
      expect(isSubagentCommandLine(line)).toBe(false);
    }
  });
});

describe('SUBAGENT_PRIMER', () => {
  const primer = SUBAGENT_PRIMER.toLowerCase();

  it('teaches the one-line JSON grammar with escaped newlines', () => {
    expect(primer).toContain('one line of json');
    for (const field of ['"role"', '"task"', '"context"']) {
      expect(primer).toContain(field);
    }
    expect(primer).toContain('newlines');
    expect(SUBAGENT_PRIMER).toContain(String.raw`\n`);
  });

  it('teaches that the task is optional when the context carries the assignment', () => {
    expect(primer).toContain('optional "task"');
    expect(primer).toContain('omit "task"');
    expect(primer).toContain('carries the whole assignment');
  });

  it('teaches empty immediate output and later JSON prompts', () => {
    expect(primer).toContain('no output immediately');
    expect(primer).toContain('does not block you');
    expect(primer).toContain('arrive later');
    expect(primer).toContain('one json object on a single line');
  });

  it('documents the started message fields and meaning', () => {
    expect(primer).toContain('"status":"started"');
    for (const field of ['"role"', '"sessionid"', '"callerid"']) {
      expect(primer).toContain(field);
    }
    expect(primer).toContain('canonical role name');
    expect(primer).toContain('running in the background');
  });

  it('documents completion fields, ids and timing rules', () => {
    for (const field of ['"status"', '"sessionid"', '"callerid"', '"output"']) {
      expect(primer).toContain(field);
    }
    expect(primer).toContain('provider session id');
    expect(primer).toContain('may be null');
    expect(primer).toContain('may be skipped');
    expect(primer).toContain('overtakes');
  });

  it('explains every completion status', () => {
    for (const status of ['"completed"', '"partial"', '"failed"', '"terminated"']) {
      expect(primer).toContain(status);
    }
    expect(primer).toContain('finished successfully');
    expect(primer).toContain('tool-loop limit');
    expect(primer).toContain('source error');
    expect(primer).toContain('it was stopped');
  });

  it('lists no roles and reads no role descriptions', () => {
    for (const name of ['research', 'code review', 'implementation', 'documentation']) {
      expect(primer).not.toContain(name);
    }
    expect(primer).toContain('no role list');
  });

  it('shows a fenced example of the JSON form', () => {
    expect(primer.split('\n').slice(-3)).toEqual([
      '```janissary',
      'subagent {"role":"scout","context":"investigate the parser"}',
      '```',
    ]);
  });
});

describe('subagentTaskPrompt', () => {
  const TASK = { taskPath: '/clone/ai/tasks/review/task.md', taskText: 'TASK BODY' };
  const LEAD_IN = 'You are a subagent. Complete the task below and finish with a self-contained final result for the agent that launched you.\n\n'
    + 'Write only that final result between <final_result> and </final_result> tags. Keep reasoning, thoughts, and tool calls outside the tags, and write nothing after the closing tag. The tags and everything outside them are discarded; only the contents reach the caller.\n\n';
  const REPORT_REQUEST = 'If the task tells you to follow an instruction file you cannot open, name that file in your final result, and do not report the work as complete without saying so.\n\n';

  it('orders the lead-in, reporting request, task text and context verbatim', () => {
    const task = { ...TASK, workspaceTaskPath: 'ai/tasks/review/task.md', taskText: '\n    TASK\n\n\n  BODY  \n' };
    expect(subagentTaskPrompt(task, ' \n  EXTRA\n\n\n    CONTEXT  \n')).toBe(
      LEAD_IN
      + REPORT_REQUEST
      + 'Task (ai/tasks/review/task.md):\n\n    TASK\n\n\n  BODY  \n'
      + '\n\n \n  EXTRA\n\n\n    CONTEXT  \n',
    );
  });

  it('teaches the final result delimiter contract', () => {
    const prompt = subagentTaskPrompt(TASK);
    expect(prompt).toContain('<final_result>');
    expect(prompt).toContain('</final_result>');
    expect(prompt).toContain('Keep reasoning, thoughts, and tool calls outside the tags');
    expect(prompt).toContain('The tags and everything outside them are discarded');
    expect(prompt.indexOf('Write only that final result')).toBeLessThan(prompt.indexOf('TASK BODY'));
  });

  it('says the files beside a task named by its absolute path may not open, then names the path directly above the text', () => {
    expect(subagentTaskPrompt(TASK)).toBe(
      LEAD_IN
      + 'The task path below is absolute, and your file commands accept only paths relative to your workspace, so you may not be able to open the other files that belong with this task. A project file that only shares a name with one of them is not a substitute. If the task tells you to follow an instruction file you cannot open, name that file in your final result, and do not report the work as complete without saying so.\n\n'
      + 'Task (/clone/ai/tasks/review/task.md):\nTASK BODY',
    );
  });

  it('names a task inside the workspace by its workspace-relative path, after the reporting request alone', () => {
    expect(subagentTaskPrompt({ ...TASK, workspaceTaskPath: 'ai/tasks/review/task.md' })).toBe(
      `${LEAD_IN}${REPORT_REQUEST}Task (ai/tasks/review/task.md):\nTASK BODY`,
    );
  });

  it.each([
    ['a space', 'ai/tasks/code review/task.md'],
    ['a no-break space', 'ai/tasks/code\u{A0}review/task.md'],
  ])('says the files beside a workspace task may not open when its relative path contains %s', (_whitespace, workspaceTaskPath) => {
    expect(subagentTaskPrompt({ ...TASK, workspaceTaskPath })).toBe(
      LEAD_IN
      + 'The task path below contains whitespace, and your commands for reading, listing, and searching files do not accept a path that contains whitespace, even quoted or escaped, so you may not be able to open the other files that belong with this task. If the task tells you to follow an instruction file you cannot open, name that file in your final result, and do not report the work as complete without saying so.\n\n'
      + `Task (${workspaceTaskPath}):\nTASK BODY`,
    );
  });

  it('gives no reason files may not open when only the location of the workspace contains whitespace', () => {
    const task = { ...TASK, taskPath: '/my clones/one/ai/tasks/review/task.md', workspaceTaskPath: 'ai/tasks/review/task.md' };
    expect(subagentTaskPrompt(task)).toBe(`${LEAD_IN}${REPORT_REQUEST}Task (ai/tasks/review/task.md):\nTASK BODY`);
  });

  it('gives a task outside the workspace only the absolute-path note when its path contains whitespace', () => {
    expect(subagentTaskPrompt({ ...TASK, taskPath: '/opt/janissary/ai/tasks/code review/task.md' })).toBe(
      LEAD_IN
      + 'The task path below is absolute, and your file commands accept only paths relative to your workspace, so you may not be able to open the other files that belong with this task. A project file that only shares a name with one of them is not a substitute. If the task tells you to follow an instruction file you cannot open, name that file in your final result, and do not report the work as complete without saying so.\n\n'
      + 'Task (/opt/janissary/ai/tasks/code review/task.md):\nTASK BODY',
    );
  });

  it('places an inline assignment verbatim and only once, with no task path', () => {
    expect(subagentTaskPrompt({ inlineTask: true, taskPath: 'any title', taskText: '\n    Investigate\n\n\n  the parser  \n' })).toBe(
      LEAD_IN + '\n    Investigate\n\n\n  the parser  \n',
    );
  });

  it('names a task file whose path reads like the inline title', () => {
    expect(subagentTaskPrompt({ taskPath: 'inline', taskText: 'TASK BODY' })).toMatch(/\n\nTask \(inline\):\nTASK BODY$/);
  });

  it('does not repeat the command primer', () => {
    expect(subagentTaskPrompt(TASK, 'EXTRA')).not.toContain('How commands work');
  });
});
