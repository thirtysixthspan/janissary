import { describe, expect, it, vi } from 'vitest';
import { createHandler } from './handler.js';
import { QUESTION_ERROR } from './question-tool.js';
import type { ToolExecutor } from './tools.js';

const DATA_PREFIX = 'data: ';
const ITEM = { id: 'release', header: 'Release', kind: 'ask', question: 'Which channel?' };

type CallResult = { content: { type: string; text: string }[]; isError: boolean };

async function callQuestionTool(executor: ToolExecutor, args: Record<string, unknown>): Promise<{ text: string; isError: boolean }> {
  const response = await createHandler(executor).fetch(new Request('http://localhost/mcp', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      'mcp-protocol-version': '2025-11-25',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'question', arguments: args } }),
  }));
  const body = await response.text();
  const line = body.split('\n').find((row) => row.startsWith(DATA_PREFIX)) ?? '{}';
  const { result } = JSON.parse(line.slice(DATA_PREFIX.length)) as { result: CallResult };
  return { text: result.content[0]?.text ?? '', isError: result.isError };
}

describe('question tool through the real MCP input schema', () => {
  it.each([
    { label: 'kind set to batch', extra: { kind: 'batch', questions: [ITEM] } },
    { label: 'questions given as a string', extra: { questions: 'release' } },
    { label: 'a non-string kind', extra: { kind: 7, questions: [ITEM] } },
    { label: 'a non-string question', extra: { question: 7, questions: [ITEM] } },
  ])('refuses a malformed batch with $label with exactly Invalid question batch.', async ({ extra }) => {
    const executor = vi.fn<ToolExecutor>(async () => ({ text: 'unexpected', isError: false }));

    expect(await callQuestionTool(executor, { tab: 'build', ...extra })).toEqual({
      text: QUESTION_ERROR.invalidBatch,
      isError: true,
    });
    expect(executor).not.toHaveBeenCalled();
  });

  it('forwards a valid batch to the executor with its answer text', async () => {
    const executor = vi.fn<ToolExecutor>(async () => ({ text: '{"release":"Stable"}', isError: false }));

    expect(await callQuestionTool(executor, { tab: 'build', questions: [ITEM] })).toEqual({
      text: '{"release":"Stable"}',
      isError: false,
    });
    expect(executor.mock.calls[0]?.[1]).toEqual({ tab: 'build', kind: 'batch', questions: [ITEM] });
  });

  it('refuses a single call with an unknown kind with the exact kind text', async () => {
    const executor = vi.fn<ToolExecutor>(async () => ({ text: 'unexpected', isError: false }));

    expect(await callQuestionTool(executor, { tab: 'build', kind: 'batch', question: 'Deploy?' })).toEqual({
      text: QUESTION_ERROR.invalidKind,
      isError: true,
    });
    expect(executor).not.toHaveBeenCalled();
  });
});
