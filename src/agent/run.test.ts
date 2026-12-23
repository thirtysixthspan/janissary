import { describe, expect, it } from 'vitest';
import { isAgentTerminalStatus, terminalStatusFor } from './outcome.js';
import { AgentRun } from './run.js';

describe('agent run terminal status', () => {
  it.each([
    ['completed', 'Completed'],
    ['failed', 'Failed'],
    ['terminated', 'Terminated'],
    ['partial', 'Partial'],
  ] as const)('maps %s to %s and keeps the status after settlement', async (outcome, status) => {
    const run = new AgentRun({ label: 'caller', incarnation: 'one', cwd: '/work', context: [] }, {
      taskPath: 'task.md', taskText: 'Task', skills: [], grants: [],
    });
    expect(terminalStatusFor(outcome)).toBe(status);
    expect(isAgentTerminalStatus(status)).toBe(true);

    run.setStatus('Cleaning up', 'original response');
    await run.finish(outcome);
    const settled = run.view();
    expect(settled).toMatchObject({ status, response: 'original response' });

    run.setStatus('Running', 'late response');
    expect(run.view()).toEqual(settled);

    run.setStatus(status, 'updated response');
    expect(run.view()).toMatchObject({ status, response: 'updated response' });
  });
});

describe('agent run task name', () => {
  const clone = '/home/me/ai/tasks/proj/.janissary/workspace/agent-1';
  it.each([
    ['a task.md outside the task folder of a workspace beneath another ai/tasks', 'ai/tasks/notes/task.md', 'notes', 'docs/task.md', 'task.md'],
    ['a module of a workspace beneath another ai/tasks', './next.md', 'next.md', 'ai/tasks/demo/task.md', 'demo'],
  ])('names %s from its path in the workspace once resolved', (_task, selector, selectorName, workspaceTaskPath, name) => {
    const unresolved = { taskPath: selector, taskText: '', skills: [], grants: [] };
    const run = new AgentRun({ label: 'caller', incarnation: 'one', cwd: '/work', context: [] }, unresolved);
    expect(run.view().task).toBe(selectorName);

    run.setSnapshot({ ...unresolved, taskPath: `${clone}/${workspaceTaskPath}`, workspaceTaskPath });
    expect(run.view().task).toBe(name);
  });

  it('names a resolved module from its absolute path when no path in the workspace is known', () => {
    const unresolved = { taskPath: '$janissary/ai/tasks/next.md', taskText: '', skills: [], grants: [] };
    const run = new AgentRun({ label: 'caller', incarnation: 'one', cwd: '/work', context: [] }, unresolved);
    expect(run.view().task).toBe('next.md');

    run.setSnapshot({ ...unresolved, taskPath: '/opt/janissary/ai/tasks/demo/task.md' });
    expect(run.view().task).toBe('demo');
  });
});

describe('agent run default command', () => {
  it('names a task module by its directory when constructed without metadata', () => {
    const run = new AgentRun({ label: 'caller', incarnation: 'one', cwd: '/work', context: [] }, {
      taskPath: 'ai/tasks/demo/task.md', taskText: 'Task', skills: [], grants: [],
    });
    expect(run.view().command).toBe('agent execute demo');
  });
});
