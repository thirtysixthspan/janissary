import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { RunRegistry } from '../harness/delegation/run-registry.js';
import {
  attachRunChild,
  setRunClarification,
  setRunProgress,
  settleRun,
} from '../harness/delegation/run-settlement.js';
import type { RoleResolution } from '../harness/delegation/admission.js';
import { RunService } from '../harness/delegation/run-service.js';
import { REFUSAL_MESSAGES } from '../harness/delegation/refusals.js';
import {
  HARNESS_ACTIONS,
  HARNESS_ERROR,
  createHarnessExecutor,
  projectRunEvent,
} from '../harness/delegation/tool.js';
import { FILE_UNAUTHORIZED } from './file-executor.js';
import { createToolDispatch } from './dispatch.js';
import {
  EDIT_DESCRIPTION,
  EDIT_TOOL,
  OPEN_DESCRIPTION,
  OPEN_TOOL,
  editInputSchema,
  openInputSchema,
  type EditArgs,
} from './file-tools.js';
import { createHandler } from './handler.js';
import { QUESTION_ERROR, type QuestionArgs } from './question-tool.js';
import { harnessInputSchema, questionInputSchema, TOOLS, type ToolExecutor, type TypedToolExecutor } from './tools.js';
import { TTS_DESCRIPTION, TTS_TOOL, ttsInputSchema } from './tts-tool.js';
import { WEB_DESCRIPTION, WEB_TOOL, webInputSchema, type WebRequest } from './web-tool.js';

type ToolCallback = (
  args: Record<string, unknown>,
  ctx: { mcpReq: { signal: AbortSignal } },
) => Promise<{
  content: { type: string; text: string }[];
  isError: boolean;
  structuredContent?: Record<string, unknown>;
}>;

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

function capturedCallback(
  executor: ToolExecutor,
  index = 0,
  authInfo?: { sourceId: string },
  incarnationOf?: (label: string) => string | undefined,
): ToolCallback {
  vi.clearAllMocks();
  factoryState.authInfo = authInfo;
  createHandler(executor, incarnationOf);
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
    const executor = vi.fn<TypedToolExecutor<QuestionArgs>>(async () => ({ text: 'unexpected', isError: false }));

    const result = await capturedCallback(createToolDispatch(executor))(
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
    const web = vi.fn<TypedToolExecutor<WebRequest>>(async () => ({ text: 'results', isError: false }));
    const executor = createToolDispatch(vi.fn<TypedToolExecutor<QuestionArgs>>(), web);

    const result = await capturedCallback(executor, 2)(
      { action: 'search', query: 'IANA example domains' },
      context(signal),
    );

    expect(result).toEqual({ content: [{ type: 'text', text: 'results' }], isError: false });
    expect(web).toHaveBeenCalledWith('web', {
      action: 'search',
      query: 'IANA example domains',
      numResults: 10,
      maxChars: 10_000,
      depth: 'basic',
      provider: 'auto',
    }, signal, undefined);
  });

  it('registers tts as the fourth tool with the tts description and input schema', async () => {
    const signal = new AbortController().signal;
    const executor = vi.fn<ToolExecutor>(async () => ({ text: 'Wrote clip.wav (0.72 s).', isError: false }));

    const result = await capturedCallback(executor, 3, { sourceId: 'build' })(
      { action: 'text', text: 'Hello' },
      context(signal),
    );

    expect(TOOLS[3]).toMatchObject({ name: TTS_TOOL, description: TTS_DESCRIPTION, inputSchema: ttsInputSchema });
    expect(result).toEqual({ content: [{ type: 'text', text: 'Wrote clip.wav (0.72 s).' }], isError: false });
    expect(executor).toHaveBeenCalledWith('tts', { action: 'text', text: 'Hello' }, signal, { sourceId: 'build' });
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

  it('resolves the scoped bearer to its live tab incarnation once at ingress', async () => {
    const executor = vi.fn<ToolExecutor>(async () => ({ text: 'Which port?', isError: false }));
    const incarnationOf = vi.fn((label: string) => label === 'build' ? 'build-incarnation' : undefined);

    await capturedCallback(executor, 0, { sourceId: 'build' }, incarnationOf)(
      { tab: 'build', kind: 'ask', question: 'Which port?' },
      context(new AbortController().signal),
    );

    expect(incarnationOf).toHaveBeenCalledExactlyOnceWith('build');
    expect(executor.mock.calls[0]?.[3]).toEqual({ sourceId: 'build', incarnation: 'build-incarnation' });
  });

  it('carries no incarnation when the scoped bearer names no live tab', async () => {
    const executor = vi.fn<ToolExecutor>(async () => ({ text: 'Which port?', isError: false }));
    const incarnations = new Map<string, string>();

    await capturedCallback(executor, 0, { sourceId: 'gone' }, (label) => incarnations.get(label))(
      { tab: 'build', kind: 'ask', question: 'Which port?' },
      context(new AbortController().signal),
    );

    expect(executor.mock.calls[0]?.[3]).toEqual({ sourceId: 'gone' });
  });

  it('registers open and edit as the fifth and sixth tools with their advertised schemas', () => {
    capturedCallback(vi.fn<ToolExecutor>());

    expect(TOOLS[4]).toMatchObject({ name: OPEN_TOOL, description: OPEN_DESCRIPTION, inputSchema: openInputSchema });
    expect(TOOLS[5]).toMatchObject({ name: EDIT_TOOL, description: EDIT_DESCRIPTION, inputSchema: editInputSchema });
  });

  it('forwards a literal-path open call with the scoped identity to the executor', async () => {
    const signal = new AbortController().signal;
    const executor = vi.fn<ToolExecutor>(async () => ({ text: 'Opened *.md in Janissary.', isError: false }));

    const result = await capturedCallback(executor, 4, { sourceId: 'build' })(
      { path: '*.md' },
      context(signal),
    );

    expect(result).toEqual({ content: [{ type: 'text', text: 'Opened *.md in Janissary.' }], isError: false });
    expect(executor).toHaveBeenCalledWith('open', { path: '*.md' }, signal, { sourceId: 'build' });
  });

  it('passes no identity to a file tool called with the shared bearer', async () => {
    const executor = vi.fn<ToolExecutor>(async () => ({ text: 'Opened notes.md in Janissary.', isError: false }));

    await capturedCallback(executor, 5)({ path: 'notes.md' }, context(new AbortController().signal));

    expect(executor.mock.calls[0]?.[3]).toBeUndefined();
  });

  it('turns a shared-bearer file call into the unauthorized tool error on the far-side handler', async () => {
    const relay = vi.fn<ToolExecutor>(async (_name, _args, _signal, identity) => identity === undefined
      ? { text: FILE_UNAUTHORIZED, isError: true }
      : { text: 'Opened notes.md in Janissary.', isError: false });

    const result = await capturedCallback(relay, 4)(
      { path: 'notes.md' }, context(new AbortController().signal),
    );

    expect(result).toEqual({ content: [{ type: 'text', text: FILE_UNAUTHORIZED }], isError: true });
  });

  it('refuses an invalid edit line in the advertised definition before execution', async () => {
    expect(editInputSchema.safeParse({ path: 'notes.md', line: 0 }).success).toBe(false);
    expect(TOOLS[5]!.validate({ path: 'notes.md', line: 0 })).toHaveProperty('error');

    const files = vi.fn<TypedToolExecutor<EditArgs>>(async () => ({ text: 'unexpected', isError: false }));
    const executor = createToolDispatch(vi.fn<TypedToolExecutor<QuestionArgs>>(), undefined, files);
    const result = await capturedCallback(executor, 5)(
      { path: 'notes.md', line: 0 },
      context(new AbortController().signal),
    );

    expect(result).toEqual({ content: [{ type: 'text', text: 'line must be a positive whole number.' }], isError: true });
    expect(files).not.toHaveBeenCalled();
  });
});

describe('harness tool', () => {
  const NOW = '2026-01-02T03:04:05.678Z';
  const caller = { label: 'build', incarnation: 'build-one' };
  const harnessIndex = TOOLS.findIndex((tool) => tool.name === 'harness');
  const definition = TOOLS[harnessIndex]!;

  function harnessService(resolveRole?: (role: string) => RoleResolution): RunService {
    return new RunService({
      now: () => NOW,
      newRunId: () => 'run-1',
      capabilities: {
        isKnownModel: () => true,
        ...(resolveRole !== undefined && { resolveRole }),
      },
    });
  }

  function executorFor(service: RunService, withIdentity = true): ToolExecutor {
    return createToolDispatch(
      vi.fn<TypedToolExecutor<QuestionArgs>>(), undefined, undefined,
      createHarnessExecutor(service, () => (withIdentity ? caller : undefined)),
    );
  }

  function executorAs(service: RunService, identity: { label: string; incarnation: string }): ToolExecutor {
    return createToolDispatch(
      vi.fn<TypedToolExecutor<QuestionArgs>>(), undefined, undefined,
      createHarnessExecutor(service, () => identity),
    );
  }

  function call(executor: ToolExecutor, args: Record<string, unknown>, authInfo?: { sourceId: string }) {
    return capturedCallback(executor, harnessIndex, authInfo)(args, context(new AbortController().signal));
  }

  function callWith(executor: ToolExecutor, args: Record<string, unknown>, signal: AbortSignal) {
    return capturedCallback(executor, harnessIndex)(args, context(signal));
  }

  function launchedChild(service: RunService): void {
    attachRunChild(service.get('run-1')!, { label: 'child', processId: 'pty-1', incarnation: 'child-one' }, NOW);
  }

  function expectProjected(result: Awaited<ReturnType<ToolCallback>>): Record<string, unknown> {
    expect(result.isError).toBe(false);
    expect(result.structuredContent).toBeDefined();
    expect(JSON.parse(result.content[0]!.text)).toEqual(result.structuredContent);
    return result.structuredContent!;
  }

  it('advertises exactly the nine actions and the documented fields', () => {
    expect(HARNESS_ACTIONS).toEqual([
      'launch', 'list', 'status', 'result', 'send', 'answer', 'cancel', 'progress', 'complete',
    ]);
    for (const action of HARNESS_ACTIONS) {
      expect(harnessInputSchema.safeParse({ action }).success).toBe(true);
    }
    const advertised = z.toJSONSchema(harnessInputSchema) as {
      required?: string[];
      properties: Record<string, { anyOf?: { enum?: string[] }[] }>;
    };
    expect(advertised.properties.action?.anyOf?.[0]?.enum).toEqual([...HARNESS_ACTIONS]);
    expect(advertised.required).toEqual(['action']);
    expect(harnessInputSchema.safeParse({ action: 'stop' }).success).toBe(true);
    expect(harnessInputSchema.safeParse({}).success).toBe(false);
    expect(Object.keys(harnessInputSchema.shape)).toEqual([
      'action', 'harness', 'role', 'context', 'command', 'model', 'effort', 'memoryId', 'timeoutMs',
      'requestId', 'events', 'keepAlive', 'keepAliveLimit', 'runId', 'message', 'questionId', 'answer', 'waitMs',
    ]);
    expect(harnessInputSchema.parse({
      action: 'launch', harness: 'claude', context: 'c', command: 'go', model: 'm', effort: 'high',
      memoryId: 'memory', timeoutMs: 1000, requestId: 'req-1', events: true, keepAlive: 5, keepAliveLimit: 20,
    })).toMatchObject({
      harness: 'claude', context: 'c', command: 'go', model: 'm', effort: 'high', memoryId: 'memory',
      timeoutMs: 1000, requestId: 'req-1', events: true, keepAlive: 5, keepAliveLimit: 20,
    });
    expect(harnessInputSchema.parse({
      action: 'launch', harness: 'claude', command: 'go', events: false,
    })).toMatchObject({ harness: 'claude', command: 'go', events: false });
    expect(harnessInputSchema.parse({
      action: 'answer', runId: 'r', message: 'm', questionId: 'q', answer: 'a', waitMs: 5,
    })).toMatchObject({ runId: 'r', message: 'm', questionId: 'q', answer: 'a', waitMs: 5 });
  });

  it.each([
    ['launch without a harness', { action: 'launch', command: 'go' }],
    ['launch without a command', { action: 'launch', harness: 'claude' }],
    ['launch with a blank command', { action: 'launch', harness: 'claude', command: '  ' }],
    ['launch with events "false"', { action: 'launch', harness: 'claude', command: 'go', events: 'false' }],
    ['launch with events 0', { action: 'launch', harness: 'claude', command: 'go', events: 0 }],
    ['launch with events null', { action: 'launch', harness: 'claude', command: 'go', events: null }],
    ['status without a run id', { action: 'status' }],
    ['result without a run id', { action: 'result' }],
    ['cancel without a run id', { action: 'cancel' }],
    ['send without a message', { action: 'send', runId: 'run-1' }],
    ['answer without a question id', { action: 'answer', runId: 'run-1', answer: 'a' }],
    ['answer without an answer', { action: 'answer', runId: 'run-1', questionId: 'q' }],
    ['progress without a message', { action: 'progress', runId: 'run-1' }],
    ['complete without an answer', { action: 'complete', runId: 'run-1' }],
  ])('refuses %s as invalid arguments', (_label, args) => {
    expect(definition.validate(args as Record<string, unknown>)).toHaveProperty('error');
  });

  it('refuses a non-boolean events with the exact generic launch text', () => {
    expect(definition.validate({ action: 'launch', harness: 'claude', command: 'go', events: 'false' }))
      .toEqual({ error: 'Invalid harness request. launch requires a harness name, a nonblank command, and typed optional fields.' });
  });

  it('refuses a non-number keepAlive or keepAliveLimit with its exact sentence for harness and role launches', () => {
    const interval = 'Invalid harness request. keepAlive must be a whole number of minutes, 1 or more.';
    const limit = 'Invalid harness request. keepAliveLimit must be a whole number of minutes, 1 or more.';
    for (const value of ['5', null]) {
      expect(definition.validate({ action: 'launch', harness: 'claude', command: 'go', keepAlive: value }))
        .toEqual({ error: interval });
      expect(definition.validate({ action: 'launch', harness: 'claude', command: 'go', keepAliveLimit: value }))
        .toEqual({ error: limit });
      expect(definition.validate({ action: 'launch', role: 'planning', command: 'go', keepAlive: value }))
        .toEqual({ error: interval });
      expect(definition.validate({ action: 'launch', role: 'planning', command: 'go', keepAliveLimit: value }))
        .toEqual({ error: limit });
    }
  });

  it('refuses a non-string role and a role beside harness with the exact generic launch text', () => {
    const generic = 'Invalid harness request. launch requires a harness name, a nonblank command, and typed optional fields.';
    expect(definition.validate({ action: 'launch', role: 123, command: 'go' })).toEqual({ error: generic });
    expect(definition.validate({ action: 'launch', role: 'planning', harness: 'claude', command: 'go' }))
      .toEqual({ error: generic });
    expect(definition.validate({ action: 'launch', role: 'planning', harness: '', command: 'go' }))
      .toEqual({ error: generic });
    expect(definition.validate({ action: 'launch', role: 'planning', model: 'model-one', command: 'go' }))
      .toEqual({ error: generic });
  });

  it('passes a role launch through to a launch carrying the role and no harness', () => {
    expect(definition.validate({ action: 'launch', role: 'planning', command: 'go' })).toEqual({
      action: 'launch',
      launch: { role: 'planning', command: 'go' },
    });
  });

  it('passes a boolean events through a launch and advertises it in the tool description', () => {
    expect(definition.validate({ action: 'launch', harness: 'claude', command: 'go', events: false }))
      .toEqual({
        action: 'launch',
        launch: { harness: 'claude', command: 'go', events: false },
      });
    expect(definition.validate({ action: 'launch', harness: 'claude', command: 'go', keepAlive: 5, keepAliveLimit: 20 }))
      .toEqual({
        action: 'launch',
        launch: { harness: 'claude', command: 'go', keepAlive: 5, keepAliveLimit: 20 },
      });
    expect(definition.validate({ action: 'launch', role: 'planning', command: 'go', keepAlive: 5, keepAliveLimit: 20 }))
      .toEqual({
        action: 'launch',
        launch: { role: 'planning', command: 'go', keepAlive: 5, keepAliveLimit: 20 },
      });
    expect(definition.description).toContain(
      'launch starts a child from harness or role, command, and optional context, model, effort, memoryId, timeoutMs, requestId, events, keepAlive, and keepAliveLimit.',
    );
  });

  it('tells the caller to launch with its own harness, model, and effort right after the launch line', () => {
    const lines = definition.description.split('\n');
    const launchLine = lines.findIndex((line) => line.startsWith('launch starts a child from'));
    expect(lines[launchLine + 1]).toBe(
      'Your own harness, model, and effort are in JANISSARY_HARNESS, JANISSARY_MODEL, and JANISSARY_EFFORT; pass them as harness, model, and effort, omitting any that is unset.',
    );
  });

  it('advertises the events description and adds no default on list or status', () => {
    const advertised = z.toJSONSchema(harnessInputSchema) as {
      properties: Record<string, { description?: string }>;
    };
    expect(advertised.properties.events?.description).toBe(
      'For launch, whether the run writes started, blocked, resumed, progress, and terminal event prompts into your terminal. Defaults to true; pass false when you will read the outcome with result or status.',
    );
    expect(harnessInputSchema.parse({ action: 'list' })).toEqual({ action: 'list' });
    expect(harnessInputSchema.parse({ action: 'status', runId: 'run-1' })).toEqual({ action: 'status', runId: 'run-1' });
  });

  it('advertises the keep-alive descriptions, adds no default, and ignores them off launch', () => {
    const advertised = z.toJSONSchema(harnessInputSchema) as {
      properties: Record<string, { description?: string }>;
    };
    expect(advertised.properties.keepAlive?.description).toBe(
      'For launch, the keep-alive interval in minutes (whole number, 1 or more).',
    );
    expect(advertised.properties.keepAliveLimit?.description).toBe(
      'For launch, the keep-alive limit in minutes (whole number, 1 or more); requires keepAlive.',
    );
    expect(harnessInputSchema.parse({ action: 'list' })).toEqual({ action: 'list' });
    expect(harnessInputSchema.parse({ action: 'status', runId: 'r' })).toEqual({ action: 'status', runId: 'r' });
    expect(definition.validate({ action: 'list', keepAlive: 5, keepAliveLimit: 20 })).toEqual({ action: 'list' });
    expect(definition.validate({ action: 'status', runId: 'r', keepAlive: 5 })).toEqual({ action: 'status', runId: 'r' });
  });

  it('advertises the role description in place of harness, model, and effort', () => {
    const advertised = z.toJSONSchema(harnessInputSchema) as {
      properties: Record<string, { description?: string }>;
    };
    expect(advertised.properties.role?.description).toBe(
      'For launch, the role to launch by instead of harness, model, and effort.',
    );
  });

  it('refuses an unknown action', () => {
    expect(definition.validate({ action: 'stop' })).toHaveProperty('error');
  });

  it.each([0, 30_000])('accepts waitMs %i', (waitMs) => {
    expect(definition.validate({ action: 'result', runId: 'run-1', waitMs })).not.toHaveProperty('error');
  });

  it.each([-1, 1.5, 30_001, NaN])('refuses waitMs %s', (waitMs) => {
    expect(definition.validate({ action: 'result', runId: 'run-1', waitMs })).toHaveProperty('error');
  });

  it('ignores an out-of-range waitMs on actions other than result', () => {
    expect(definition.validate({ action: 'list', waitMs: 30_001 })).toEqual({ action: 'list' });
    expect(definition.validate({ action: 'status', runId: 'run-1', waitMs: 30_001 }))
      .toEqual({ action: 'status', runId: 'run-1' });
    expect(definition.validate({ action: 'cancel', runId: 'run-1', waitMs: 1.5 }))
      .toEqual({ action: 'cancel', runId: 'run-1' });
  });

  it('answers list and status carrying an out-of-range waitMs, and refuses a fractional result wait', async () => {
    const service = harnessService();
    const executor = executorFor(service);
    await call(executor, { action: 'launch', harness: 'claude', command: 'go' });
    const { runs } = expectProjected(await call(executor, { action: 'list', waitMs: 30_001 })) as { runs: unknown[] };
    expect(runs).toHaveLength(1);
    expect(expectProjected(await call(executor, { action: 'status', runId: 'run-1', waitMs: 30_001 })))
      .toMatchObject({ runId: 'run-1', status: 'provisioning' });
    expect(await call(executor, { action: 'result', runId: 'run-1', waitMs: 1.5 })).toEqual({
      content: [{ type: 'text', text: `${REFUSAL_MESSAGES.invalid_request} ${HARNESS_ERROR.waitMs}` }],
      isError: true,
    });
    service.dispose();
  });

  it('returns the launch receipt as structured content and the same JSON text', async () => {
    const service = harnessService();
    const receipt = expectProjected(await call(executorFor(service), {
      action: 'launch', harness: 'claude', command: 'go',
    }));
    expect(receipt).toEqual({ runId: 'run-1', status: 'provisioning' });
    service.dispose();
  });

  it('admits a role launch through the tool layer and returns its receipt', async () => {
    const service = harnessService(() => ({
      name: 'Planning',
      entries: [{ harness: 'claude', model: 'model-one' }],
    }));
    const receipt = expectProjected(await call(executorFor(service), {
      action: 'launch', role: 'planning', command: 'go',
    }));
    expect(receipt).toEqual({ runId: 'run-1', status: 'provisioning' });
    service.dispose();
  });

  it('passes a request id through so a matching retry returns the original receipt and starts no second run', async () => {
    const service = harnessService();
    const executor = executorFor(service);
    const args = { action: 'launch', harness: 'claude', command: 'go', requestId: 'req-1' };
    const first = expectProjected(await call(executor, args));
    expect(expectProjected(await call(executor, { ...args }))).toEqual(first);
    expect((expectProjected(await call(executor, { action: 'list' })) as { runs: unknown[] }).runs).toHaveLength(1);
    service.dispose();
  });

  it('refuses changed launch arguments under the same request id as request_conflict', async () => {
    const service = harnessService();
    const executor = executorFor(service);
    await call(executor, { action: 'launch', harness: 'claude', command: 'go', requestId: 'req-1' });
    expect(await call(executor, { action: 'launch', harness: 'claude', command: 'other', requestId: 'req-1' }))
      .toEqual({
        content: [{
          type: 'text',
          text: `${REFUSAL_MESSAGES.request_conflict} The same requestId was used with different launch arguments.`,
        }],
        isError: true,
      });
    expect((expectProjected(await call(executor, { action: 'list' })) as { runs: unknown[] }).runs).toHaveLength(1);
    service.dispose();
  });

  it('returns an empty list, then list entries with exactly the shared status fields', async () => {
    const service = harnessService();
    const executor = executorFor(service);
    expect(expectProjected(await call(executor, { action: 'list' }))).toEqual({ runs: [] });
    await call(executor, { action: 'launch', harness: 'claude', command: 'go' });
    const { runs } = expectProjected(await call(executor, { action: 'list' })) as {
      runs: Record<string, unknown>[];
    };
    expect(Object.keys(runs[0]!).toSorted((a, b) => a.localeCompare(b)))
      .toEqual(['reason', 'runId', 'status', 'updatedAt']);
    expect(runs[0]).toMatchObject({ runId: 'run-1', status: 'provisioning', reason: '', updatedAt: NOW });
    service.dispose();
  });

  it('reads a run by id and refuses an unknown one identically for every read action', async () => {
    const service = harnessService();
    const executor = executorFor(service);
    await call(executor, { action: 'launch', harness: 'claude', command: 'go' });
    expect(expectProjected(await call(executor, { action: 'status', runId: 'run-1' })))
      .toMatchObject({ runId: 'run-1', status: 'provisioning', updatedAt: NOW });
    for (const action of ['status', 'result', 'cancel']) {
      expect(await call(executor, { action, runId: 'missing' }))
        .toEqual({ content: [{ type: 'text', text: REFUSAL_MESSAGES.run_not_found }], isError: true });
    }
    service.dispose();
  });

  it('reports a malformed call as invalid_request with the field reason', () => {
    expect(definition.validate({ action: 'status' })).toEqual({
      error: `${REFUSAL_MESSAGES.invalid_request} ${HARNESS_ERROR.runId}`,
    });
    expect(definition.validate({ action: 'result', runId: 'run-1', waitMs: 30_001 })).toEqual({
      error: `${REFUSAL_MESSAGES.invalid_request} ${HARNESS_ERROR.waitMs}`,
    });
  });

  it('refuses each harness path with its documented message and the error flag', async () => {
    const launchService = harnessService();
    expect(await call(executorFor(launchService), { action: 'launch', harness: 'nope', command: 'go' }))
      .toEqual({
        content: [{ type: 'text', text: `${REFUSAL_MESSAGES.invalid_request} Unknown harness.` }],
        isError: true,
      });
    launchService.dispose();

    const actionService = harnessService();
    const actionExecutor = executorFor(actionService);
    await call(actionExecutor, { action: 'launch', harness: 'claude', command: 'go' });
    expect(expectProjected(await call(actionExecutor, { action: 'send', runId: 'run-1', message: 'more' })))
      .toEqual({ runId: 'run-1', message: 'more' });
    actionService.dispose();
  });

  it('never echoes a supplied path or token in a launch refusal', async () => {
    const service = harnessService();
    const executor = executorFor(service);
    for (const memoryId of ['/Users/me/secret', 'secret']) {
      const result = await call(executor, { action: 'launch', harness: 'claude', command: 'go', memoryId });
      expect(result.content[0]!.text).toBe(`${REFUSAL_MESSAGES.invalid_request} memoryId must be a lowercase UUID.`);
      expect(result.content[0]!.text).not.toContain(memoryId);
    }
    service.dispose();
  });

  it('adds the answer and run link to a settled result', async () => {
    const service = harnessService();
    const executor = executorFor(service);
    await call(executor, { action: 'launch', harness: 'claude', command: 'go' });
    const record = service.get('run-1')!;
    attachRunChild(record, { label: 'child', processId: 'pty-1' }, NOW);
    settleRun(record, {
      status: 'completed',
      answer: 'done',
      now: NOW,
      from: { label: 'child', processId: 'pty-1' },
    });
    const result = expectProjected(await call(executor, { action: 'result', runId: 'run-1', waitMs: 0 }));
    expect(result).toMatchObject({
      runId: 'run-1', status: 'completed', answer: 'done', runLink: 'harness://runs/run-1',
    });
    service.dispose();
  });

  it('cancels a run and projects its terminal status', async () => {
    const service = harnessService();
    const executor = executorFor(service);
    await call(executor, { action: 'launch', harness: 'claude', command: 'go' });
    expect(expectProjected(await call(executor, { action: 'cancel', runId: 'run-1' }))).toMatchObject({
      runId: 'run-1', status: 'cancelled', reason: 'Caller cancelled.',
    });
    service.dispose();
  });

  it('returns the terminal status again on a repeated cancel instead of invalid_state', async () => {
    const service = harnessService();
    const executor = executorFor(service);
    await call(executor, { action: 'launch', harness: 'claude', command: 'go' });
    const first = expectProjected(await call(executor, { action: 'cancel', runId: 'run-1' }));
    const second = expectProjected(await call(executor, { action: 'cancel', runId: 'run-1' }));
    expect(first).toMatchObject({ runId: 'run-1', status: 'cancelled' });
    expect(second).toEqual(first);
    service.dispose();
  });

  it('refuses every delegation action when no caller incarnation is present', async () => {
    const service = harnessService();
    const executor = createToolDispatch(
      vi.fn<TypedToolExecutor<QuestionArgs>>(), undefined, undefined,
      createHarnessExecutor(service, (identity) =>
        identity?.incarnation === undefined
          ? undefined
          : { label: identity.sourceId, incarnation: identity.incarnation }),
    );
    const args: Record<string, Record<string, unknown>> = {
      launch: { action: 'launch', harness: 'claude', command: 'go' },
      list: { action: 'list' },
      status: { action: 'status', runId: 'run-1' },
      result: { action: 'result', runId: 'run-1' },
      send: { action: 'send', runId: 'run-1', message: 'more' },
      answer: { action: 'answer', runId: 'run-1', questionId: 'q-1', answer: 'yes' },
      cancel: { action: 'cancel', runId: 'run-1' },
      progress: { action: 'progress', runId: 'run-1', message: 'halfway' },
      complete: { action: 'complete', runId: 'run-1', answer: 'done' },
    };
    for (const action of HARNESS_ACTIONS) {
      const message = action === 'launch' || action === 'list'
        ? REFUSAL_MESSAGES.invalid_state
        : REFUSAL_MESSAGES.run_not_found;
      expect(await call(executor, args[action]!, { sourceId: 'build' }))
        .toEqual({ content: [{ type: 'text', text: message }], isError: true });
    }
    service.dispose();
  });

  it('accepts the ingress incarnation as the caller identity', async () => {
    const service = harnessService();
    const executor = createToolDispatch(
      vi.fn<TypedToolExecutor<QuestionArgs>>(), undefined, undefined,
      createHarnessExecutor(service, (identity) =>
        identity?.incarnation === undefined
          ? undefined
          : { label: identity.sourceId, incarnation: identity.incarnation }),
    );
    const executorWithIngress = (args: Record<string, unknown>, authInfo?: { sourceId: string }) =>
      capturedCallback(executor, harnessIndex, authInfo, (label) => label === 'build' ? 'build-incarnation' : undefined)(
        args, context(new AbortController().signal));
    const receipt = expectProjected(await executorWithIngress(
      { action: 'launch', harness: 'claude', command: 'go' }, { sourceId: 'build' },
    ));
    expect(receipt).toEqual({ runId: 'run-1', status: 'provisioning' });
    expect(expectProjected(await executorWithIngress({ action: 'list' }, { sourceId: 'build' })))
      .toEqual({ runs: [expect.objectContaining({ runId: 'run-1' })] });
    service.dispose();
  });

  it('admits the caller to read, send, answer, and cancel its own run', async () => {
    const service = harnessService();
    const executor = executorFor(service);
    await call(executor, { action: 'launch', harness: 'claude', command: 'go' });
    expect(expectProjected(await call(executor, { action: 'status', runId: 'run-1' })))
      .toMatchObject({ runId: 'run-1', status: 'provisioning' });
    expect(expectProjected(await call(executor, { action: 'result', runId: 'run-1', waitMs: 0 })))
      .toMatchObject({ runId: 'run-1', status: 'provisioning' });
    // A follow-up is accepted during provisioning; answer matching still refuses a question that
    // is not pending.
    expect(expectProjected(await call(executor, { action: 'send', runId: 'run-1', message: 'more' })))
      .toEqual({ runId: 'run-1', message: 'more' });
    expect(await call(executor, { action: 'answer', runId: 'run-1', questionId: 'q-1', answer: 'yes' }))
      .toEqual({ content: [{ type: 'text', text: REFUSAL_MESSAGES.invalid_state }], isError: true });
    expect(expectProjected(await call(executor, { action: 'cancel', runId: 'run-1' })))
      .toMatchObject({ runId: 'run-1', status: 'cancelled' });
    service.dispose();
  });

  it('refuses another caller run id with run_not_found for every caller action', async () => {
    const service = harnessService();
    await call(executorFor(service), { action: 'launch', harness: 'claude', command: 'go' });
    const other = executorAs(service, { label: 'other', incarnation: 'other-one' });
    for (const args of [
      { action: 'status', runId: 'run-1' },
      { action: 'result', runId: 'run-1' },
      { action: 'send', runId: 'run-1', message: 'more' },
      { action: 'answer', runId: 'run-1', questionId: 'q-1', answer: 'yes' },
      { action: 'cancel', runId: 'run-1' },
    ]) {
      expect(await call(other, args))
        .toEqual({ content: [{ type: 'text', text: REFUSAL_MESSAGES.run_not_found }], isError: true });
    }
    expect(service.get('run-1')?.status).toBe('provisioning');
    service.dispose();
  });

  it('lets the child report progress and complete its own run', async () => {
    const service = harnessService();
    await call(executorFor(service), { action: 'launch', harness: 'claude', command: 'go' });
    launchedChild(service);
    const child = executorAs(service, { label: 'child', incarnation: 'child-one' });
    expect(expectProjected(await call(child, { action: 'progress', runId: 'run-1', message: 'halfway' })))
      .toEqual({ runId: 'run-1', message: 'halfway' });
    expect(service.get('run-1')?.progress).toBe('halfway');
    expect(expectProjected(await call(child, { action: 'complete', runId: 'run-1', answer: 'done' })))
      .toMatchObject({ runId: 'run-1', status: 'completed', answer: 'done', runLink: 'harness://runs/run-1' });
    expect(service.get('run-1')?.status).toBe('completed');
    service.dispose();
  });

  it('shows the caller the latest progress and pending questionId through status', async () => {
    const service = harnessService();
    const executor = executorFor(service);
    await call(executor, { action: 'launch', harness: 'claude', command: 'go' });
    launchedChild(service);
    const child = executorAs(service, { label: 'child', incarnation: 'child-one' });
    await call(child, { action: 'progress', runId: 'run-1', message: 'halfway' });
    setRunClarification(
      service.get('run-1')!,
      {
        questionId: 'q-1',
        question: 'Which file?',
        arguments: { tab: 'child', kind: 'ask', question: 'Which file?' },
        resolve: () => {},
      },
      NOW,
    );
    expect(expectProjected(await call(executor, { action: 'status', runId: 'run-1' }))).toMatchObject({
      runId: 'run-1',
      progress: 'halfway',
      questionId: 'q-1',
      question: 'Which file?',
    });
    service.dispose();
  });

  it('refuses the caller reporting progress with run_not_found', async () => {
    const service = harnessService();
    const executor = executorFor(service);
    await call(executor, { action: 'launch', harness: 'claude', command: 'go' });
    launchedChild(service);
    expect(await call(executor, { action: 'progress', runId: 'run-1', message: 'halfway' }))
      .toEqual({ content: [{ type: 'text', text: REFUSAL_MESSAGES.run_not_found }], isError: true });
    expect(service.get('run-1')?.progress).toBeUndefined();
    service.dispose();
  });

  it('refuses child progress and completion once the run is terminal', async () => {
    const service = harnessService();
    await call(executorFor(service), { action: 'launch', harness: 'claude', command: 'go' });
    launchedChild(service);
    const child = executorAs(service, { label: 'child', incarnation: 'child-one' });
    expect(expectProjected(await call(child, { action: 'complete', runId: 'run-1', answer: 'done' })))
      .toMatchObject({ runId: 'run-1', status: 'completed', answer: 'done' });
    for (const args of [
      { action: 'progress', runId: 'run-1', message: 'late' },
      { action: 'complete', runId: 'run-1', answer: 'again' },
    ]) {
      expect(await call(child, args))
        .toEqual({ content: [{ type: 'text', text: REFUSAL_MESSAGES.invalid_state }], isError: true });
    }
    expect(service.get('run-1')?.answer).toBe('done');
    service.dispose();
  });

  it('refuses a fresh incarnation that reuses the child label', async () => {
    const service = harnessService();
    await call(executorFor(service), { action: 'launch', harness: 'claude', command: 'go' });
    launchedChild(service);
    const reused = executorAs(service, { label: 'child', incarnation: 'child-two' });
    expect(await call(reused, { action: 'complete', runId: 'run-1', answer: 'done' }))
      .toEqual({ content: [{ type: 'text', text: REFUSAL_MESSAGES.run_not_found }], isError: true });
    expect(service.get('run-1')?.status).toBe('provisioning');
    service.dispose();
  });

  it('refuses the child as caller and the caller as child', async () => {
    const service = harnessService();
    const executor = executorFor(service);
    await call(executor, { action: 'launch', harness: 'claude', command: 'go' });
    launchedChild(service);
    const child = executorAs(service, { label: 'child', incarnation: 'child-one' });
    for (const args of [{ action: 'status', runId: 'run-1' }, { action: 'cancel', runId: 'run-1' }]) {
      expect(await call(child, args))
        .toEqual({ content: [{ type: 'text', text: REFUSAL_MESSAGES.run_not_found }], isError: true });
    }
    expect(await call(executor, { action: 'complete', runId: 'run-1', answer: 'done' }))
      .toEqual({ content: [{ type: 'text', text: REFUSAL_MESSAGES.run_not_found }], isError: true });
    expect(service.get('run-1')?.status).toBe('provisioning');
    service.dispose();
  });

  it('returns an aborted result wait without cancelling the run', async () => {
    const service = harnessService();
    const executor = executorFor(service);
    await call(executor, { action: 'launch', harness: 'claude', command: 'go' });
    const controller = new AbortController();
    const pending = callWith(executor, { action: 'result', runId: 'run-1', waitMs: 30_000 }, controller.signal);
    controller.abort();
    expect(expectProjected(await pending)).toMatchObject({ runId: 'run-1', status: 'provisioning' });
    expect(service.get('run-1')?.status).toBe('provisioning');
    service.dispose();
  });

  it('does not expose a run discarded during an awaited result', async () => {
    const service = harnessService();
    const executor = executorFor(service);
    await call(executor, { action: 'launch', harness: 'claude', command: 'go' });
    const pending = callWith(executor, { action: 'result', runId: 'run-1', waitMs: 30_000 }, new AbortController().signal);
    service.discardCallerSession(caller);
    expect(await pending)
      .toEqual({ content: [{ type: 'text', text: REFUSAL_MESSAGES.run_not_found }], isError: true });
    service.dispose();
  });

  it('projects a run event with its status snapshot, progress, clarification, and terminal result', () => {
    const registry = new RunRegistry();
    const record = registry.publish({ runId: 'run-1', caller, now: NOW });
    setRunProgress(record, 'halfway', NOW);
    setRunClarification(
      record,
      {
        questionId: 'q-1',
        question: 'Which file?',
        arguments: { tab: 'child', kind: 'ask', question: 'Which file?' },
        resolve: () => {},
      },
      NOW,
    );
    expect(projectRunEvent(record, 'progress')).toMatchObject({
      runId: 'run-1',
      event: 'progress',
      status: 'provisioning',
      reason: '',
      updatedAt: NOW,
      progress: 'halfway',
      questionId: 'q-1',
      question: 'Which file?',
    });
    attachRunChild(record, { label: 'child', processId: 'pty-1' }, NOW);
    settleRun(record, {
      status: 'completed',
      answer: 'done',
      now: NOW,
      from: { label: 'child', processId: 'pty-1' },
    });
    expect(projectRunEvent(record, 'terminal')).toMatchObject({
      runId: 'run-1',
      event: 'terminal',
      status: 'completed',
      answer: 'done',
      runLink: 'harness://runs/run-1',
    });
    expect(projectRunEvent(record, 'terminal')).not.toHaveProperty('questionId');
  });
});
