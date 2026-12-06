import { describe, expect, it, vi } from 'vitest';
import { FILE_UNAUTHORIZED } from './file-executor.js';
import {
  EDIT_DESCRIPTION,
  EDIT_TOOL,
  OPEN_DESCRIPTION,
  OPEN_TOOL,
  editInputSchema,
  openInputSchema,
} from './file-tools.js';
import { createHandler } from './handler.js';
import { QUESTION_ERROR } from './question-tool.js';
import { questionInputSchema, TOOLS, type ToolExecutor } from './tools.js';
import { WEB_DESCRIPTION, WEB_TOOL, webInputSchema } from './web-tool.js';

type ToolCallback = (
  args: Record<string, unknown>,
  ctx: { mcpReq: { signal: AbortSignal } },
) => Promise<{ content: { type: string; text: string }[]; isError: boolean }>;

const { registerToolSpy, factoryState } = vi.hoisted(() => ({
  registerToolSpy: vi.fn(),
  factoryState: { authInfo: undefined as { sourceId: string } | undefined },
}));

vi.mock('@modelcontextprotocol/server', () => ({
  createMcpHandler: (factory: (ctx: unknown) => unknown) => {
    factory(factoryState);
    return 'handler';
  },
  McpServer: class {
    registerTool = registerToolSpy;
  },
}));

function capturedCallback(executor: ToolExecutor, index = 0, authInfo?: { sourceId: string }): ToolCallback {
  vi.clearAllMocks();
  factoryState.authInfo = authInfo;
  createHandler(executor);
  expect(registerToolSpy).toHaveBeenCalledTimes(TOOLS.length);
  const call = registerToolSpy.mock.calls[index];
  expect(call?.[0]).toBe(TOOLS[index]?.name);
  expect(call?.[1]).toEqual({ description: TOOLS[index]?.description, inputSchema: TOOLS[index]?.inputSchema });
  return call?.[2] as ToolCallback;
}

function context(signal: AbortSignal): { mcpReq: { signal: AbortSignal } } {
  return { mcpReq: { signal } };
}

describe('createHandler', () => {
  it('registers the question tool and returns a non-error text result for a valid question', async () => {
    const executor = vi.fn<ToolExecutor>(async () => ({ text: 'Which port?', isError: false }));

    const result = await capturedCallback(executor)(
      { tab: 'build', kind: 'ask', question: 'Which port?' },
      context(new AbortController().signal),
    );

    expect(result).toEqual({ content: [{ type: 'text', text: 'Which port?' }], isError: false });
    expect(executor.mock.calls[0]?.[0]).toBe('question');
    expect(executor.mock.calls[0]?.[1]).toEqual({ tab: 'build', kind: 'ask', question: 'Which port?' });
  });

  it('validates a call with the validate of the definition it registered', async () => {
    const executor = vi.fn<ToolExecutor>(async () => ({ text: 'unexpected', isError: false }));
    const validate = vi.spyOn(TOOLS[0]!, 'validate').mockReturnValue({ error: 'Stubbed refusal.' });

    try {
      const result = await capturedCallback(executor)(
        { tab: 'build', kind: 'ask', question: 'Which port?' },
        context(new AbortController().signal),
      );

      expect(result).toEqual({ content: [{ type: 'text', text: 'Stubbed refusal.' }], isError: true });
      expect(executor).not.toHaveBeenCalled();
      expect(validate).toHaveBeenCalledOnce();
    } finally {
      validate.mockRestore();
    }
  });

  it('does not run the memory validator for a question call carrying memory fields', async () => {
    const executor = vi.fn<ToolExecutor>(async () => ({ text: 'Which port?', isError: false }));
    const validate = vi.spyOn(TOOLS[1]!, 'validate');

    try {
      const result = await capturedCallback(executor)(
        { tab: 'build', kind: 'ask', question: 'Which port?', memory: 'x', action: 'record', content: 'c' },
        context(new AbortController().signal),
      );

      expect(result.isError).toBe(false);
      expect(validate).not.toHaveBeenCalled();
    } finally {
      validate.mockRestore();
    }
  });

  it('validates a memory call with the validate of the memory definition when it arrives', async () => {
    const executor = vi.fn<ToolExecutor>(async () => ({ text: 'unexpected', isError: false }));
    const validate = vi.spyOn(TOOLS[1]!, 'validate').mockReturnValue({ error: 'Stubbed refusal.' });

    try {
      const result = await capturedCallback(executor, 1)(
        { memory: 'x', action: 'search' },
        context(new AbortController().signal),
      );

      expect(result).toEqual({ content: [{ type: 'text', text: 'Stubbed refusal.' }], isError: true });
      expect(executor).not.toHaveBeenCalled();
      expect(validate).toHaveBeenCalledOnce();
    } finally {
      validate.mockRestore();
    }
  });

  it('maps an executor-reported error to an error tool result', async () => {
    const executor = vi.fn<ToolExecutor>(async () => ({ text: 'Denied', isError: true }));

    const result = await capturedCallback(executor)(
      { tab: 'build', kind: 'ask', question: 'Proceed?' },
      context(new AbortController().signal),
    );

    expect(result).toEqual({ content: [{ type: 'text', text: 'Denied' }], isError: true });
    expect(executor).toHaveBeenCalledOnce();
    expect(executor.mock.calls[0]?.[0]).toBe('question');
  });

  it.each([
    { label: 'invalid kind', args: { kind: 'maybe', question: 'Deploy?' }, message: QUESTION_ERROR.invalidKind },
    { label: 'empty question', args: { kind: 'ask', question: ' '.repeat(3) }, message: QUESTION_ERROR.emptyQuestion },
    { label: 'approve without options', args: { kind: 'approve', question: 'Deploy?', options: [] }, message: QUESTION_ERROR.missingOptions },
    { label: 'invalid choice options', args: { kind: 'choose', question: 'Release?', options: ['Stable'] }, message: QUESTION_ERROR.invalidChoice },
    { label: 'invalid pick options', args: { kind: 'pick', question: 'Which sections?', options: [{ label: 'Introduction' }], max: 0 }, message: QUESTION_ERROR.invalidPick },
  ])('maps $label to an exact error tool result without calling the executor', async ({ args, message }) => {
    const executor = vi.fn<ToolExecutor>(async () => ({ text: 'unexpected', isError: false }));

    const result = await capturedCallback(executor)(
      { tab: 'build', ...args },
      context(new AbortController().signal),
    );

    expect(result).toEqual({ content: [{ type: 'text', text: message }], isError: true });
    expect(executor).not.toHaveBeenCalled();
  });

  it('accepts an object options list and defaultOption through the zod schema', () => {
    const parsed = questionInputSchema.parse({
      tab: 'build',
      kind: 'choose',
      question: 'Release?',
      options: [{ label: 'Stable', description: 'Stable release' }],
      defaultOption: 'Stable',
    });

    expect(parsed).toEqual({
      tab: 'build',
      kind: 'choose',
      question: 'Release?',
      options: [{ label: 'Stable', description: 'Stable release' }],
      defaultOption: 'Stable',
    });
  });

  it('accepts defaultOptions and max through the zod schema', () => {
    const parsed = questionInputSchema.parse({
      tab: 'build',
      kind: 'pick',
      question: 'Which sections?',
      options: [{ label: 'Introduction' }, { label: 'Conclusion' }],
      defaultOptions: ['Introduction'],
      max: 2,
    });

    expect(parsed).toEqual({
      tab: 'build',
      kind: 'pick',
      question: 'Which sections?',
      options: [{ label: 'Introduction' }, { label: 'Conclusion' }],
      defaultOptions: ['Introduction'],
      max: 2,
    });
  });

  it('rejects a non-string tab through the zod schema', () => {
    expect(() => questionInputSchema.parse({
      tab: 7,
      kind: 'choose',
      question: 'Release?',
    })).toThrow();
  });

  it.each(['kind', 'question'])('passes a non-string %s through the zod schema to the validator', (field) => {
    expect(questionInputSchema.parse({
      tab: 'build',
      kind: 'choose',
      question: 'Release?',
      [field]: 7,
    })).toEqual({
      tab: 'build',
      kind: field === 'kind' ? 7 : 'choose',
      question: field === 'question' ? 7 : 'Release?',
    });
  });

  it('forwards the request abort signal to the executor', async () => {
    const signal = new AbortController().signal;
    const executor = vi.fn<ToolExecutor>(async () => ({ text: 'ok', isError: false }));

    await capturedCallback(executor)(
      { tab: 'build', kind: 'ask', question: 'Proceed?' },
      context(signal),
    );

    expect(executor.mock.calls[0]?.[2]).toBe(signal);
  });

  it('registers web as the third tool with the web description and input schema', () => {
    capturedCallback(vi.fn<ToolExecutor>());

    expect(TOOLS[2]).toMatchObject({
      name: WEB_TOOL,
      description: WEB_DESCRIPTION,
      inputSchema: webInputSchema,
    });
  });

  it('forwards a valid web search to the executor with the validated record and request signal', async () => {
    const signal = new AbortController().signal;
    const executor = vi.fn<ToolExecutor>(async () => ({ text: 'results', isError: false }));

    const result = await capturedCallback(executor, 2)(
      { action: 'search', query: 'IANA example domains' },
      context(signal),
    );

    expect(result).toEqual({ content: [{ type: 'text', text: 'results' }], isError: false });
    expect(executor).toHaveBeenCalledWith('web', {
      action: 'search',
      query: 'IANA example domains',
      numResults: 10,
      maxChars: 10_000,
      depth: 'basic',
      provider: 'auto',
    }, signal, undefined);
  });

  it('passes the scoped launch identity into tool execution', async () => {
    const executor = vi.fn<ToolExecutor>(async () => ({ text: 'Which port?', isError: false }));

    await capturedCallback(executor, 0, { sourceId: 'build' })(
      { tab: 'build', kind: 'ask', question: 'Which port?' },
      context(new AbortController().signal),
    );

    expect(executor.mock.calls[0]?.[3]).toEqual({ sourceId: 'build' });
  });

  it('passes no identity into tool execution for a shared bearer', async () => {
    const executor = vi.fn<ToolExecutor>(async () => ({ text: 'Which port?', isError: false }));

    await capturedCallback(executor)(
      { tab: 'build', kind: 'ask', question: 'Which port?' },
      context(new AbortController().signal),
    );

    expect(executor.mock.calls[0]?.[3]).toBeUndefined();
  });

  it('maps a web validator refusal to an error result without calling the executor', async () => {
    const executor = vi.fn<ToolExecutor>(async () => ({ text: 'unexpected', isError: false }));
    const validate = vi.spyOn(TOOLS[2]!, 'validate').mockReturnValue({ error: 'Stubbed refusal.' });

    try {
      const result = await capturedCallback(executor, 2)(
        { action: 'search', query: 'IANA example domains' },
        context(new AbortController().signal),
      );

      expect(result).toEqual({ content: [{ type: 'text', text: 'Stubbed refusal.' }], isError: true });
      expect(executor).not.toHaveBeenCalled();
      expect(validate).toHaveBeenCalledOnce();
    } finally {
      validate.mockRestore();
    }
  });

  it('registers open and edit as the fourth and fifth tools with their advertised schemas', () => {
    capturedCallback(vi.fn<ToolExecutor>());

    expect(TOOLS[3]).toMatchObject({ name: OPEN_TOOL, description: OPEN_DESCRIPTION, inputSchema: openInputSchema });
    expect(TOOLS[4]).toMatchObject({ name: EDIT_TOOL, description: EDIT_DESCRIPTION, inputSchema: editInputSchema });
  });

  it('forwards a literal-path open call with the scoped identity to the executor', async () => {
    const signal = new AbortController().signal;
    const executor = vi.fn<ToolExecutor>(async () => ({ text: 'Opened *.md in Janissary.', isError: false }));

    const result = await capturedCallback(executor, 3, { sourceId: 'build' })(
      { path: '*.md' },
      context(signal),
    );

    expect(result).toEqual({ content: [{ type: 'text', text: 'Opened *.md in Janissary.' }], isError: false });
    expect(executor).toHaveBeenCalledWith('open', { path: '*.md' }, signal, { sourceId: 'build' });
  });

  it('passes no identity to a file tool called with the shared bearer', async () => {
    const executor = vi.fn<ToolExecutor>(async () => ({ text: 'Opened notes.md in Janissary.', isError: false }));

    await capturedCallback(executor, 4)({ path: 'notes.md' }, context(new AbortController().signal));

    expect(executor.mock.calls[0]?.[3]).toBeUndefined();
  });

  it('turns a shared-bearer file call into the unauthorized tool error on the far-side handler', async () => {
    const relay = vi.fn<ToolExecutor>(async (_name, _args, _signal, identity) => identity === undefined
      ? { text: FILE_UNAUTHORIZED, isError: true }
      : { text: 'Opened notes.md in Janissary.', isError: false });

    const result = await capturedCallback(relay, 3)(
      { path: 'notes.md' }, context(new AbortController().signal),
    );

    expect(result).toEqual({ content: [{ type: 'text', text: FILE_UNAUTHORIZED }], isError: true });
  });

  it('refuses an invalid edit line in the advertised definition before execution', async () => {
    expect(editInputSchema.safeParse({ path: 'notes.md', line: 0 }).success).toBe(false);
    expect(TOOLS[4]!.validate({ path: 'notes.md', line: 0 })).toHaveProperty('error');

    const executor = vi.fn<ToolExecutor>(async () => ({ text: 'unexpected', isError: false }));
    const result = await capturedCallback(executor, 4)(
      { path: 'notes.md', line: 0 },
      context(new AbortController().signal),
    );

    expect(result).toEqual({ content: [{ type: 'text', text: 'line must be a positive whole number.' }], isError: true });
    expect(executor).not.toHaveBeenCalled();
  });
});
