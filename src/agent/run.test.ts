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

describe('agent run default command', () => {
  it('names a task module by its directory when constructed without metadata', () => {
    const run = new AgentRun({ label: 'caller', incarnation: 'one', cwd: '/work', context: [] }, {
      taskPath: 'ai/tasks/demo/task.md', taskText: 'Task', skills: [], grants: [],
    });
    expect(run.view().command).toBe('agent execute demo');
  });
});
