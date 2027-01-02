import { describe, expect, it, vi } from 'vitest';
import { createToolDispatch } from './dispatch.js';
import { createHandler } from './handler.js';
import { rpc } from './http.test.fixture.js';
import { MCP_INSTRUCTIONS, TTS_STARTUP_SENTENCE, WEB_STARTUP_SENTENCE } from './instructions.js';
import { QUESTION_ERROR, type QuestionArgs } from './question-tool.js';
import type { ToolExecutor, TypedToolExecutor } from './tools.js';
import type { WebRequest } from './web-tool.js';
import { WEB_FETCH_USAGE } from '../web/fetch/command.js';
import { WEB_SEARCH_USAGE } from '../web/search/command.js';

const ITEM = { id: 'release', kind: 'ask', question: 'Which channel?' };

type CallResult = { content: { type: string; text: string }[]; isError: boolean };
type ToolMetadata = {
  name: string;
  description: string;
  inputSchema: { properties: Record<string, { description?: string }> };
};

async function callTool(
  executor: ToolExecutor,
  name: string,
  args: Record<string, unknown>,
): Promise<{ text: string; isError: boolean }> {
  const result = (await rpc(createHandler(executor), 'tools/call', { name, arguments: args })) as CallResult;
  return { text: result.content[0]?.text ?? '', isError: result.isError };
}

const callQuestionTool = (executor: ToolExecutor, args: Record<string, unknown>) => callTool(executor, 'question', args);
const callMemoryTool = (executor: ToolExecutor, args: Record<string, unknown>) => callTool(executor, 'memory', args);
const callWebTool = (executor: ToolExecutor, args: Record<string, unknown>) => callTool(executor, 'web', args);
const SEARCH_EXAMPLE = 'search example: {"action":"search","query":"IANA example domains","results":3}';
const FETCH_EXAMPLE = 'fetch example: {"action":"fetch","url":"https://example.com/","provider":"local"}';
const STORE = '0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47';
const DELEGATED_STORE = 'Use the store ID supplied by a trusted calling task for a delegated run.';
const STANDALONE_STORE = 'For standalone calls, use JANISSARY_MEMORY.';

async function listQuestionTool(): Promise<ToolMetadata | undefined> {
  const result = await rpc(createHandler(vi.fn<ToolExecutor>()), 'tools/list') as { tools: ToolMetadata[] };
  return result.tools.find(({ name }) => name === 'question');
}

async function listWebTool(): Promise<ToolMetadata | undefined> {
  const result = await rpc(createHandler(vi.fn<ToolExecutor>()), 'tools/list') as { tools: ToolMetadata[] };
  return result.tools.find(({ name }) => name === 'web');
}

describe('memory tool through the real MCP input schema', () => {
  it('advertises the delegated and standalone store sources in tools/list', async () => {
    const result = await rpc(createHandler(vi.fn<ToolExecutor>()), 'tools/list') as { tools: ToolMetadata[] };
    const tool = result.tools.find(({ name }) => name === 'memory');
    const field = tool?.inputSchema.properties.memory?.description;

    expect(tool?.description).toContain(DELEGATED_STORE);
    expect(tool?.description).toContain(STANDALONE_STORE);
    expect(field).toContain(DELEGATED_STORE);
    expect(field).toContain(STANDALONE_STORE);
  });

  it.each([
    { label: 'a non-string memory', args: { memory: 5, action: 'search' } },
    { label: 'a string id', args: { memory: STORE, action: 'get', id: '3' } },
    { label: 'a null id', args: { memory: STORE, action: 'get', id: null } },
    { label: 'a non-string title', args: { memory: STORE, action: 'record', title: 5, content: 'c' } },
    { label: 'a refs list holding a number', args: { memory: STORE, action: 'record', content: 'c', refs: [1] } },
    { label: 'a non-string query on export', args: { memory: STORE, action: 'export', query: 5 } },
    { label: 'no memory', args: { action: 'search' } },
  ])('refuses $label with the SDK input-validation text without calling the executor', async ({ args }) => {
    const executor = vi.fn<ToolExecutor>(async () => ({ text: 'unexpected', isError: false }));

    const result = await callMemoryTool(executor, args);

    expect(result.isError).toBe(true);
    expect(result.text).toMatch(/^Input validation error: Invalid arguments for tool memory:/);
    expect(executor).not.toHaveBeenCalled();
  });

  it.each([
    { label: 'a fractional id', args: { memory: STORE, action: 'get', id: 1.5 }, text: 'id must be a whole number.' },
    { label: 'a missing id', args: { memory: STORE, action: 'remove' }, text: 'id must be a whole number.' },
    { label: 'a non-string action', args: { memory: STORE, action: 3 }, text: 'action must be "record", "search", "get", "update", "remove", or "export".' },
    { label: 'a non-number limit', args: { memory: STORE, action: 'search', limit: 'x' }, text: 'limit must be a whole number from 1 to 50.' },
  ])('passes $label to the validator and refuses it with its own text', async ({ args, text }) => {
    const question = vi.fn<TypedToolExecutor<QuestionArgs>>();
    const executor = createToolDispatch(question);

    expect(await callMemoryTool(executor, args)).toEqual({ text, isError: true });
    expect(question).not.toHaveBeenCalled();
  });

  it('forwards a valid call to the executor under the memory name', async () => {
    const executor = vi.fn<ToolExecutor>(async () => ({ text: '[]', isError: false }));

    expect(await callMemoryTool(executor, { memory: STORE, action: 'search', query: 'handler' })).toEqual({
      text: '[]',
      isError: false,
    });
    expect(executor.mock.calls[0]?.[0]).toBe('memory');
    expect(executor.mock.calls[0]?.[1]).toEqual({ memory: STORE, action: 'search', query: 'handler' });
  });

  it.each([
    { label: 'an omitted query', args: { memory: STORE, action: 'export' } },
    { label: 'a supplied query', args: { memory: STORE, action: 'export', query: 'build-memory' } },
  ])('forwards a checked export call with $label to the executor', async ({ args }) => {
    const executor = vi.fn<ToolExecutor>(async () => ({ text: '[{"id":1}]', isError: false }));

    expect(await callMemoryTool(executor, args)).toEqual({ text: '[{"id":1}]', isError: false });
    expect(executor.mock.calls[0]?.[0]).toBe('memory');
    expect(executor.mock.calls[0]?.[1]).toEqual(args);
  });

  it('answers one export call with a single compact JSON array', async () => {
    const records = [{
      id: 1,
      title: 'build-memory',
      content: 'full note body',
      refs: ['src/mcp/tools.ts'],
      created: '2026-12-04T00:00:00.000Z',
      updated: '2026-12-04T00:00:00.000Z',
    }];
    const executor = vi.fn<ToolExecutor>(async () => ({ text: JSON.stringify(records), isError: false }));

    const result = await callMemoryTool(executor, { memory: STORE, action: 'export', query: 'build-memory' });

    expect(result.text).toBe(JSON.stringify(records));
    expect(JSON.parse(result.text)).toEqual(records);
    expect(result.isError).toBe(false);
  });
});

describe('MCP server instructions', () => {
  it('carries the approved instructions in the initialize result', async () => {
    const executor = vi.fn<ToolExecutor>();

    const result = await rpc(createHandler(executor), 'initialize', {
      protocolVersion: '2025-11-25',
      capabilities: {},
      clientInfo: { name: 'test', version: '1.0.0' },
    });

    expect((result as { instructions?: string }).instructions).toBe(MCP_INSTRUCTIONS);
    expect(MCP_INSTRUCTIONS).toContain(DELEGATED_STORE);
    expect(MCP_INSTRUCTIONS).toContain(STANDALONE_STORE);
    expect(MCP_INSTRUCTIONS).toContain('Call memory only when you have a store ID from the applicable source.');
  });

  it('describes the memory store actions without rules for using or trusting memories', () => {
    expect(MCP_INSTRUCTIONS).toContain('Use `memory` to keep notes in a store the agents in one run share: `record` adds a note, `search` finds matching notes, `export` returns every whole note or only those matching a query, `get` reads one, `update` changes one, and `remove` deletes one.');
    expect(MCP_INSTRUCTIONS).toContain("A note's `refs` list the files or symbols it is about.");
    expect(MCP_INSTRUCTIONS).not.toMatch(/before exploring|lookup order|rely(ing)? on|reuse|what you learn/i);
  });

  it('pins the open and edit file-tool guidance before the web sentence', () => {
    const openSentence = 'Use `open` to show a file from your harness in a local editor tab; images, video and audio open in their own tabs and video and audio start playing; pass `path` as a literal file path, with wildcard characters kept as part of the name.';
    const editSentence = 'Use `edit` the same way with a literal `path` and an optional 1-based `line`; the editor saves back to your harness.';

    expect(MCP_INSTRUCTIONS).toContain(openSentence);
    expect(MCP_INSTRUCTIONS).toContain(editSentence);
    expect(MCP_INSTRUCTIONS).toContain('`path` as a literal file path');
    expect(MCP_INSTRUCTIONS).toContain('wildcard characters kept as part of the name');
    expect(MCP_INSTRUCTIONS).toContain('an optional 1-based `line`');
    expect(MCP_INSTRUCTIONS).toContain('saves back to your harness');
    expect(MCP_INSTRUCTIONS.indexOf(openSentence)).toBeLessThan(MCP_INSTRUCTIONS.indexOf(WEB_STARTUP_SENTENCE));
    expect(MCP_INSTRUCTIONS.indexOf(editSentence)).toBeLessThan(MCP_INSTRUCTIONS.indexOf(WEB_STARTUP_SENTENCE));
  });

  it('introduces the tts tool as the last startup sentence, after the web sentence', () => {
    expect(MCP_INSTRUCTIONS.endsWith(TTS_STARTUP_SENTENCE)).toBe(true);
    expect(MCP_INSTRUCTIONS).toContain(WEB_STARTUP_SENTENCE);
    expect(MCP_INSTRUCTIONS.indexOf(WEB_STARTUP_SENTENCE)).toBeLessThan(MCP_INSTRUCTIONS.indexOf(TTS_STARTUP_SENTENCE));
  });

  it('names the catalog resource before the web sentence', async () => {
    const childSentence = 'A delegated child asks its caller with `question` and `audience` `caller`; the caller answers with the `harness` action `answer`, naming the pending `questionId`.';
    const catalogSentence = 'Read `models://catalog`, or `models://catalog/<harness>` for one harness, to choose a `model` for `harness` `launch`; a record marked `disabled` is refused.';
    const rolesSentence = 'Pass `role` to `harness` `launch` for a role launch instead of reading `roles://catalog` to choose the `harness`, `model`, and `effort`.';
    const executor = vi.fn<ToolExecutor>();

    const result = await rpc(createHandler(executor), 'initialize', {
      protocolVersion: '2025-11-25',
      capabilities: {},
      clientInfo: { name: 'test', version: '1.0.0' },
    });
    const instructions = (result as { instructions?: string }).instructions;

    expect(instructions?.split(catalogSentence)).toHaveLength(2);
    expect(instructions?.endsWith(`${childSentence} ${catalogSentence} ${rolesSentence} ${WEB_STARTUP_SENTENCE} ${TTS_STARTUP_SENTENCE}`)).toBe(true);
  });

  it('names the roles resources after the catalog sentence', async () => {
    const catalogSentence = 'Read `models://catalog`, or `models://catalog/<harness>` for one harness, to choose a `model` for `harness` `launch`; a record marked `disabled` is refused.';
    const rolesSentence = 'Pass `role` to `harness` `launch` for a role launch instead of reading `roles://catalog` to choose the `harness`, `model`, and `effort`.';
    const executor = vi.fn<ToolExecutor>();

    const result = await rpc(createHandler(executor), 'initialize', {
      protocolVersion: '2025-11-25',
      capabilities: {},
      clientInfo: { name: 'test', version: '1.0.0' },
    });
    const instructions = (result as { instructions?: string }).instructions;

    expect(instructions?.split(rolesSentence)).toHaveLength(2);
    expect(instructions?.endsWith(`${catalogSentence} ${rolesSentence} ${WEB_STARTUP_SENTENCE} ${TTS_STARTUP_SENTENCE}`)).toBe(true);
    expect(instructions?.indexOf(catalogSentence)).toBeLessThan(instructions?.indexOf(rolesSentence) ?? -1);
    expect(instructions?.indexOf(rolesSentence)).toBeLessThan(instructions?.indexOf(WEB_STARTUP_SENTENCE) ?? -1);
  });
});
describe('question tool through the real MCP input schema', () => {
  it.each(['question', 'questions'])('advises against panel directions in the advertised %s field', async (field) => {
    const tool = await listQuestionTool();

    const description = tool?.inputSchema.properties[field]?.description;
    expect(description).toContain('context needed to answer it');
    expect(description).toContain('Omit directions for using panel controls.');
  });

  it('tells MCP callers to leave typed-answer control directions out of question text', async () => {
    const tool = await listQuestionTool();

    expect(tool?.description).toContain('For a single question or each item in a batch');
    expect(tool?.description).toContain('Omit directions to select "Type your own answer" from the question text.');
  });

  it.each([
    { label: 'kind set to batch', extra: { kind: 'batch', questions: [ITEM] } },
    { label: 'questions given as a string', extra: { questions: 'release' } },
    { label: 'a non-string kind', extra: { kind: 7, questions: [ITEM] } },
    { label: 'a non-string question', extra: { question: 7, questions: [ITEM] } },
  ])('refuses a malformed batch with $label with exactly Invalid question batch.', async ({ extra }) => {
    const question = vi.fn<TypedToolExecutor<QuestionArgs>>(async () => ({ text: 'unexpected', isError: false }));

    expect(await callQuestionTool(createToolDispatch(question), { tab: 'build', ...extra })).toEqual({
      text: QUESTION_ERROR.invalidBatch,
      isError: true,
    });
    expect(question).not.toHaveBeenCalled();
  });

  it('forwards a valid batch to the executor with its answer text', async () => {
    const question = vi.fn<TypedToolExecutor<QuestionArgs>>(async () => ({ text: '{"release":"Stable"}', isError: false }));

    expect(await callQuestionTool(createToolDispatch(question), { tab: 'build', questions: [ITEM] })).toEqual({
      text: '{"release":"Stable"}',
      isError: false,
    });
    expect(question.mock.calls[0]?.[1]).toEqual({ tab: 'build', kind: 'batch', questions: [ITEM] });
  });

  it('refuses a single call with an unknown kind with the exact kind text', async () => {
    const question = vi.fn<TypedToolExecutor<QuestionArgs>>(async () => ({ text: 'unexpected', isError: false }));

    expect(await callQuestionTool(createToolDispatch(question), { tab: 'build', kind: 'batch', question: 'Deploy?' })).toEqual({
      text: QUESTION_ERROR.invalidKind,
      isError: true,
    });
    expect(question).not.toHaveBeenCalled();
  });
});

describe('web tool through the real MCP input schema', () => {
  it.each([
    { label: 'an unknown field', args: { action: 'search', query: 'IANA example domains', bogus: 1 } },
    { label: 'a search carrying url', args: { action: 'search', query: 'IANA example domains', url: 'https://example.com/' } },
    { label: 'a fractional results', args: { action: 'search', query: 'IANA example domains', results: 1.5 } },
  ])('refuses $label with the SDK validation text without calling the executor', async ({ args }) => {
    const executor = vi.fn<ToolExecutor>(async () => ({ text: 'unexpected', isError: false }));

    const result = await callWebTool(executor, args);

    expect(result.isError).toBe(true);
    expect(result.text).toMatch(/^Input validation error: Invalid arguments for tool web:/);
    expect(executor).not.toHaveBeenCalled();
  });

  it.each([
    { label: 'a blank query', args: { action: 'search', query: ' '.repeat(3) }, text: WEB_SEARCH_USAGE },
    { label: 'a fetch without a url', args: { action: 'fetch' }, text: WEB_FETCH_USAGE },
  ])('refuses $label with its exact usage text without calling the executor', async ({ args, text }) => {
    const web = vi.fn<TypedToolExecutor<WebRequest>>(async () => ({ text: 'unexpected', isError: false }));
    const executor = createToolDispatch(vi.fn<TypedToolExecutor<QuestionArgs>>(), web);

    expect(await callWebTool(executor, args)).toEqual({ text, isError: true });
    expect(web).not.toHaveBeenCalled();
  });

  it('forwards a valid call to the executor under the web name', async () => {
    const executor = vi.fn<ToolExecutor>(async () => ({ text: 'results', isError: false }));

    expect(await callWebTool(executor, { action: 'search', query: 'IANA example domains' })).toEqual({
      text: 'results',
      isError: false,
    });
    expect(executor.mock.calls[0]?.[0]).toBe('web');
    expect(executor.mock.calls[0]?.[1]).toMatchObject({ action: 'search', query: 'IANA example domains' });
  });
});

describe('tts tool through the real MCP input schema', () => {
  it.each([
    { label: 'a play field', args: { action: 'text', text: 'Hello', play: true } },
    { label: 'an unknown field', args: { action: 'text', text: 'Hello', bogus: 1 } },
  ])('refuses $label with the SDK validation text without calling the executor', async ({ args }) => {
    const executor = vi.fn<ToolExecutor>(async () => ({ text: 'unexpected', isError: false }));

    const result = await callTool(executor, 'tts', args);

    expect(result.isError).toBe(true);
    expect(result.text).toMatch(/^Input validation error: Invalid arguments for tool tts:/);
    expect(executor).not.toHaveBeenCalled();
  });
});

describe('web tool description through tools/list', () => {
  it('starts with the startup sentence and carries one worked example per action', async () => {
    const tool = await listWebTool();
    const lines = tool?.description.split('\n');

    expect(lines?.[0]).toBe(WEB_STARTUP_SENTENCE);
    expect(lines).toHaveLength(3);
    expect(lines?.filter((line) => line === SEARCH_EXAMPLE)).toEqual([SEARCH_EXAMPLE]);
    expect(lines?.filter((line) => line === FETCH_EXAMPLE)).toEqual([FETCH_EXAMPLE]);
  });
});
