import { afterEach, describe, expect, it, vi } from 'vitest';
import { commands } from '../../commands/index.js';
import type { Managers } from '../../managers.js';
import type { CommandInvocationContext } from '../../commands/types.js';
import type { AgentSnapshot } from '../types.js';
import { agentPrimer, runGrantedAgentCommand } from './tools.js';

const snapshot: AgentSnapshot = Object.freeze({
  taskPath: '/task.md', taskText: 'task', skills: [{ name: 'ask-user', path: '/skill.md', instructions: 'ask' }], grants: Object.freeze(['question']),
});

function invocation(id: string): CommandInvocationContext {
  return {
    runId: id,
    invocationId: `invocation-${id}`,
    caller: { label: 'janus', cwd: '/project', context: [] },
    signal: new AbortController().signal,
  };
}

describe('agentPrimer', () => {
  it('names the task by its absolute path directly above its text, even when a workspace-relative path is known', () => {
    expect(agentPrimer({
      ...snapshot, taskPath: '/clone/ai/tasks/review/task.md', workspaceTaskPath: 'ai/tasks/review/task.md', taskText: 'TASK BODY',
    })).toBe(
      'Complete the task below in the current project. Use native workspace tools for files and shell.\n\n'
      + 'Use only the selected skill instructions. To invoke a Janissary application command, put it inside a final fenced block whose info string is exactly `janissary`. Write the command in the block without a `janissary` prefix; arguments can span several lines, and prose may follow the block. A command on a bare line outside the block is just your answer, not a command.\n\n'
      + 'Only commands granted by the selected skills are permitted. A question requires the ask-user skill and the question grant.\n\n'
      + 'Task (/clone/ai/tasks/review/task.md):\nTASK BODY\n\n'
      + 'Selected skills:\n## ask-user\nask',
    );
  });
});

describe('agent command tools', () => {
  it('denies ungranted commands before invoking the canonical dispatcher', async () => {
    const dispatch = vi.fn();
    const managers = { command: { dispatchLineInInvocation: dispatch } } as unknown as Managers;

    await expect(runGrantedAgentCommand('browser goto https://example.com', snapshot, managers, invocation('one')))
      .resolves.toBe('Agent: command not permitted: browser goto https://example.com.');
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('refuses file write and edit forms even with the file grant, before dispatch', async () => {
    const dispatch = vi.fn(async () => ({ dispatched: true, output: 'read' }));
    const managers = { command: { dispatchLineInInvocation: dispatch } } as unknown as Managers;
    const fileSnapshot: AgentSnapshot = { ...snapshot, grants: ['file'] };

    for (const command of ['file write {"path":"a.md"}', 'file edit {"path":"a.md"}', '/file write {"path":"a.md"}', 'file edit {']) {
      await expect(runGrantedAgentCommand(command, fileSnapshot, managers, invocation('w')))
        .resolves.toBe(`Agent: command not permitted: ${command}.`);
    }
    expect(dispatch).not.toHaveBeenCalled();
    await expect(runGrantedAgentCommand('file read a.md', fileSnapshot, managers, invocation('r'))).resolves.toBe('read');
    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['granted', ['file']],
    ['ungranted', []],
  ])('refuses file patch forms with or without the file grant when %s', async (_label, grants) => {
    const dispatch = vi.fn();
    const managers = { command: { dispatchLineInInvocation: dispatch } } as unknown as Managers;

    for (const command of ['file patch {"patchText":"x"}', 'file patch', 'FILE PATCH {', '/file patch {}']) {
      await expect(runGrantedAgentCommand(command, { ...snapshot, grants }, managers, invocation('patch')))
        .resolves.toBe(`Agent: command not permitted: ${command}.`);
    }
    expect(dispatch).not.toHaveBeenCalled();
  });

  it.each([
    'file list docs', 'file ls .', 'file stat a.md', 'file exists a.md', 'file head a.md', '  /FILE TAIL a.md  ',
  ])('refuses a caller request for %s before dispatch with or without a file grant', async (command) => {
    const dispatch = vi.fn();
    const managers = { command: { dispatchLineInInvocation: dispatch } } as unknown as Managers;

    for (const grants of [['file'], []]) {
      await expect(runGrantedAgentCommand(command, { ...snapshot, grants }, managers, invocation('file')))
        .resolves.toBe(`Agent: command not permitted: ${command}.`);
    }
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('refuses file glob lines with or without the file grant, before dispatch', async () => {
    const dispatch = vi.fn(async () => ({ dispatched: true, output: 'read' }));
    const managers = { command: { dispatchLineInInvocation: dispatch } } as unknown as Managers;

    for (const grants of [['file'], []]) {
      for (const command of ['file glob **/*', 'file glob', '/file glob x']) {
        await expect(runGrantedAgentCommand(command, { ...snapshot, grants }, managers, invocation('g')))
          .resolves.toBe(`Agent: command not permitted: ${command}.`);
      }
    }
    expect(dispatch).not.toHaveBeenCalled();
    await expect(runGrantedAgentCommand('file read a.md', { ...snapshot, grants: ['file'] }, managers, invocation('r')))
      .resolves.toBe('read');
    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  const GREP_FORMS = [
    'file grep TODO',
    'file grep',
    'file grep --limit',
    'file grep [unclosed',
    'FILE GREP TODO',
    '  file\tgrep TODO  ',
    '/file grep TODO',
    '  /FiLe   GrEp   TODO  ',
  ];

  it.each([
    ['granted', ['file']],
    ['ungranted', []],
  ])('refuses file grep lines with or without the file grant when %s', async (_label, grants) => {
    const dispatch = vi.fn();
    const managers = { command: { dispatchLineInInvocation: dispatch } } as unknown as Managers;

    for (const command of GREP_FORMS) {
      await expect(runGrantedAgentCommand(command, { ...snapshot, grants }, managers, invocation('grep')))
        .resolves.toBe(`Agent: command not permitted: ${command}.`);
    }
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('refuses web lines with or without the web grant, before dispatch', async () => {
    const dispatch = vi.fn(async () => ({ dispatched: true, output: 'read' }));
    const managers = { command: { dispatchLineInInvocation: dispatch } } as unknown as Managers;

    for (const grants of [['web'], []]) {
      for (const command of ['web search x', 'web', '/web search x', 'web fetch https://x', '/web fetch https://x']) {
        await expect(runGrantedAgentCommand(command, { ...snapshot, grants }, managers, invocation('w')))
          .resolves.toBe(`Agent: command not permitted: ${command}.`);
      }
    }
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('refuses tts lines with or without the tts grant, before dispatch', async () => {
    const dispatch = vi.fn(async () => ({ dispatched: true, output: 'spoke' }));
    const managers = { command: { dispatchLineInInvocation: dispatch } } as unknown as Managers;

    for (const grants of [['tts'], []]) {
      for (const command of ['tts text hi', 'tts file a.txt', 'tts', '/tts text hi', 'TTS text hi']) {
        await expect(runGrantedAgentCommand(command, { ...snapshot, grants }, managers, invocation('w')))
          .resolves.toBe(`Agent: command not permitted: ${command}.`);
      }
    }
    expect(dispatch).not.toHaveBeenCalled();
  });

  it.each([
    ['granted', ['file'], [['janus', 'file greps x'], ['janus', 'file grep-x x']]],
    ['ungranted', [], []],
  ])('leaves file greps and file grep-x to the ordinary grant check when %s', async (_label, grants, dispatched) => {
    const dispatch = vi.fn(async (_label: string, input: string) => ({ dispatched: true, output: `ran ${input}` }));
    const managers = { command: { dispatchLineInInvocation: dispatch } } as unknown as Managers;

    for (const command of ['file greps x', 'file grep-x x']) {
      const result = await runGrantedAgentCommand(command, { ...snapshot, grants }, managers, invocation('neighbor'));
      expect(result).toBe(grants.length > 0 ? `ran ${command}` : `Agent: command not permitted: ${command}.`);
    }
    expect(dispatch.mock.calls.map((call) => call.slice(0, 2))).toEqual(dispatched);
  });

  it.each([
    ['granted', ['file'], 'read', [
      ['janus', 'FILE READ a.md', expect.objectContaining({ runId: 'read', awaitResult: true })],
    ]],
    ['ungranted', [], 'Agent: command not permitted: /FILE READ a.md.', []],
  ])('keeps a caller file read to dispatch and its grant check when %s', async (_label, grants, expected, dispatched) => {
    const dispatch = vi.fn(async (_label: string, _input: string, _context: CommandInvocationContext) => ({
      dispatched: true,
      output: 'read',
    }));
    const managers = { command: { dispatchLineInInvocation: dispatch } } as unknown as Managers;

    await expect(runGrantedAgentCommand('/FILE READ a.md', { ...snapshot, grants }, managers, invocation('read')))
      .resolves.toBe(expected);
    expect(dispatch.mock.calls).toEqual(dispatched);
  });

  it('does not treat file globs as a glob line, leaving it to the grant check', async () => {
    const dispatch = vi.fn(async () => ({ dispatched: true, output: 'not a glob' }));
    const managers = { command: { dispatchLineInInvocation: dispatch } } as unknown as Managers;

    await expect(runGrantedAgentCommand('file globs x', { ...snapshot, grants: ['file'] }, managers, invocation('s')))
      .resolves.toBe('not a glob');
    expect(dispatch).toHaveBeenCalledWith('janus', 'file globs x', expect.anything());
  });

  it('dispatches granted commands through the caller context and isolates overlapping replies', async () => {
    const dispatch = vi.fn(async (_label: string, input: string, context: CommandInvocationContext) => ({
      dispatched: true,
      output: `${context.runId}:${input}`,
    }));
    const managers = { command: { dispatchLineInInvocation: dispatch } } as unknown as Managers;
    const answers = await Promise.all([
      runGrantedAgentCommand('question ask "first"', snapshot, managers, invocation('first')),
      runGrantedAgentCommand('question ask "second"', snapshot, managers, invocation('second')),
    ]);

    expect(answers).toEqual(['first:question ask "first"', 'second:question ask "second"']);
    expect(dispatch.mock.calls.map((call) => call[2].runId)).toEqual(['first', 'second']);
    expect(dispatch.mock.calls.every((call) => call[2].awaitResult === true)).toBe(true);
  });

  it('returns only the output of a core-response command, never the JSON of its result', async () => {
    const receipt = { replyId: 'reply-1', role: 'ask', name: 'acp:ask:janus' };
    const dispatch = vi.fn(async () => ({ dispatched: true, output: '', coreResponse: true, result: receipt }));
    const managers = { command: { dispatchLineInInvocation: dispatch } } as unknown as Managers;

    await expect(runGrantedAgentCommand('ask hello', { ...snapshot, grants: ['ask'] }, managers, invocation('core')))
      .resolves.toBe('');
    expect(dispatch).toHaveBeenCalledOnce();
  });

  it('keeps returning a string result as is and an object result as JSON for a non-core reply', async () => {
    const dispatch = vi.fn()
      .mockResolvedValueOnce({ dispatched: true, output: 'ignored', result: 'plain text' })
      .mockResolvedValueOnce({ dispatched: true, output: 'ignored', result: { id: 'one', count: 2 } });
    const managers = { command: { dispatchLineInInvocation: dispatch } } as unknown as Managers;

    await expect(runGrantedAgentCommand('question ask "first"', snapshot, managers, invocation('string')))
      .resolves.toBe('plain text');
    await expect(runGrantedAgentCommand('question ask "second"', snapshot, managers, invocation('object')))
      .resolves.toBe('{"id":"one","count":2}');
  });

  it('requires the selected ask-user skill as well as the question grant', async () => {
    const dispatch = vi.fn();
    const noSkill = { ...snapshot, skills: [] };
    const managers = { command: { dispatchLineInInvocation: dispatch } } as unknown as Managers;

    await expect(runGrantedAgentCommand('question ask "need help"', noSkill, managers, invocation('one')))
      .resolves.toContain('command not permitted');
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('returns the dispatch refusal for a granted command disabled by settings', async () => {
    const dispatch = vi.fn(async () => ({ dispatched: true, output: 'Command is disabled: question.' }));
    const managers = { command: { dispatchLineInInvocation: dispatch } } as unknown as Managers;

    await expect(runGrantedAgentCommand('question ask "first"', snapshot, managers, invocation('disabled')))
      .resolves.toBe('Command is disabled: question.');
    expect(dispatch).toHaveBeenCalledOnce();
  });
});

describe('agent command tools — subagent whole-command refusal', () => {
  const granting: AgentSnapshot = Object.freeze({
    taskPath: '/task.md', taskText: 'task',
    skills: [{ name: 'subagent-skill', path: '/skill.md', instructions: 'subagent' }],
    grants: Object.freeze(['subagent']),
  });
  const none: AgentSnapshot = Object.freeze({ ...snapshot, skills: [], grants: [] });

  afterEach(() => { vi.restoreAllMocks(); });

  it.each([
    ['with a granting skill', granting],
    ['without skills or grants', none],
  ])('refuses every subagent form before the registry or dispatch when %s', async (_label, selected) => {
    const find = vi.spyOn(commands, 'find');
    const dispatch = vi.fn();
    const managers = { command: { dispatchLineInInvocation: dispatch } } as unknown as Managers;
    const forms = [
      'subagent',
      'subagent --role research --task task.md',
      'subagent {"role":"research","task":"task.md"}',
      'subagent {"role":',
      'SUBAGENT --ROLE research --task task.md',
      '  /SuBaGeNt   --role research  ',
    ];
    for (const command of forms) {
      const inv = invocation('sub');
      inv.line = '  /a different echoed line  ';
      await expect(runGrantedAgentCommand(command, selected, managers, inv))
        .resolves.toBe(`Agent: command not permitted: ${command}.`);
    }
    expect(find).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('leaves a lookalike first token on the ordinary grant path', async () => {
    const find = vi.spyOn(commands, 'find');
    const dispatch = vi.fn(async () => ({ dispatched: true, output: 'ran' }));
    const managers = { command: { dispatchLineInInvocation: dispatch } } as unknown as Managers;
    const command = 'subagents --role research';

    await expect(runGrantedAgentCommand(command, granting, managers, invocation('look')))
      .resolves.toBe(`Agent: command not permitted: ${command}.`);
    expect(find).toHaveBeenCalledOnce();
    expect(dispatch).not.toHaveBeenCalled();
  });
});
