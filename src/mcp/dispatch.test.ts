import { describe, expect, it, vi } from 'vitest';
import { runMemoryAction } from '../memory/actions.js';
import { createToolDispatch } from './dispatch.js';
import { MEMORY_TOOL, QUESTION_TOOL, unknownToolError, type ToolExecutor } from './tools.js';

vi.mock('../memory/actions.js', () => ({
  runMemoryAction: vi.fn(async () => ({ text: '{"id":1}', isError: false })),
}));

const signal = new AbortController().signal;

describe('createToolDispatch', () => {
  it.each(['missing', 'constructor', 'toString'])('refuses %s as an unknown tool without reaching a handler', async (name) => {
    const question = vi.fn<ToolExecutor>();

    const result = await createToolDispatch(question)(name, {}, signal);

    expect(result).toEqual({ text: unknownToolError(name), isError: true });
    expect(question).not.toHaveBeenCalled();
  });

  it('answers memory with the shared handler without the caller supplying one', async () => {
    const question = vi.fn<ToolExecutor>();
    const args = { memory: 'store', action: 'search', query: 'x' };

    const result = await createToolDispatch(question)(MEMORY_TOOL, args, signal);

    expect(result).toEqual({ text: '{"id":1}', isError: false });
    expect(runMemoryAction).toHaveBeenCalledWith(args);
    expect(question).not.toHaveBeenCalled();
  });

  it('routes question to the supplied handler with the name, args, signal, and identity', async () => {
    const answer = { text: 'ok', isError: false };
    const question = vi.fn<ToolExecutor>(async () => answer);
    const args = { tab: 'build', kind: 'ask', question: 'Which port?' };
    const identity = { sourceId: 'build', incarnation: 'build-incarnation' };

    const result = await createToolDispatch(question)(QUESTION_TOOL, args, signal, identity);

    expect(result).toBe(answer);
    expect(question).toHaveBeenCalledWith(QUESTION_TOOL, args, signal, identity);
  });
});
