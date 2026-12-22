import { describe, expect, it, vi } from 'vitest';
import { runMemoryAction } from '../memory/actions.js';
import { HARNESS_TOOL, type HarnessRequest } from '../harness/delegation/tool.js';
import { createToolDispatch } from './dispatch.js';
import { EDIT_TOOL, type EditArgs } from './file-tools.js';
import { QUESTION_ERROR, type QuestionArgs } from './question-tool.js';
import { MEMORY_TOOL, QUESTION_TOOL, unknownToolError, type TypedToolExecutor } from './tools.js';
import { TTS_TEXT_REQUIRED, TTS_TOOL } from './tts-tool.js';
import type { TtsCommand } from '../tts/command.js';
import { WEB_TOOL, type WebRequest } from './web-tool.js';
import { WEB_SEARCH_USAGE } from '../web/search/command.js';

vi.mock('../memory/actions.js', () => ({
  runMemoryAction: vi.fn(async () => ({ text: '{"id":1}', isError: false })),
}));

const signal = new AbortController().signal;
const STORE = '0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47';
const identity = { sourceId: 'build', incarnation: 'build-incarnation' };

describe('createToolDispatch', () => {
  it.each(['missing', 'constructor', 'toString'])('refuses %s as an unknown tool without reaching a handler', async (name) => {
    const question = vi.fn<TypedToolExecutor<QuestionArgs>>();

    const result = await createToolDispatch(question)(name, {}, signal);

    expect(result).toEqual({ text: unknownToolError(name), isError: true });
    expect(question).not.toHaveBeenCalled();
  });

  it('answers memory with the shared handler without the caller supplying one', async () => {
    vi.mocked(runMemoryAction).mockClear();
    const question = vi.fn<TypedToolExecutor<QuestionArgs>>();
    const args = { memory: STORE, action: 'search', query: 'x' };

    const result = await createToolDispatch(question)(MEMORY_TOOL, args, signal);

    expect(result).toEqual({ text: '{"id":1}', isError: false });
    expect(runMemoryAction).toHaveBeenCalledWith(args);
    expect(question).not.toHaveBeenCalled();
  });

  it('routes question to the supplied handler with the name, args, signal, and identity', async () => {
    const answer = { text: 'ok', isError: false };
    const question = vi.fn<TypedToolExecutor<QuestionArgs>>(async () => answer);
    const args = { tab: 'build', kind: 'ask', question: 'Which port?' };

    const result = await createToolDispatch(question)(QUESTION_TOOL, args, signal, identity);

    expect(result).toBe(answer);
    expect(question).toHaveBeenCalledWith(QUESTION_TOOL, args, signal, identity);
  });

  it('passes a choose question to the handler in its validated shape', async () => {
    const question = vi.fn<TypedToolExecutor<QuestionArgs>>(async () => ({ text: 'Stable', isError: false }));

    await createToolDispatch(question)(QUESTION_TOOL, {
      tab: 'build', kind: 'choose', question: 'Release?',
      options: [{ label: 'Stable', description: 'Stable release' }, { label: 'Beta' }],
      defaultOption: 'Stable',
    }, signal, identity);

    expect(question.mock.calls[0]?.[1]).toMatchObject({
      tab: 'build', kind: 'choose',
      choices: [{ label: 'Stable', description: 'Stable release' }, { label: 'Beta' }],
      defaultOption: 'Stable',
    });
  });

  it.each([
    { label: 'invalid kind', args: { kind: 'maybe', question: 'Deploy?' }, message: QUESTION_ERROR.invalidKind },
    { label: 'empty question', args: { kind: 'ask', question: ' '.repeat(3) }, message: QUESTION_ERROR.emptyQuestion },
    { label: 'approve without options', args: { kind: 'approve', question: 'Deploy?', options: [] }, message: QUESTION_ERROR.missingOptions },
    { label: 'invalid choice options', args: { kind: 'choose', question: 'Release?', options: ['Stable'] }, message: QUESTION_ERROR.invalidChoice },
    { label: 'invalid pick options', args: { kind: 'pick', question: 'Which sections?', options: [{ label: 'Introduction' }], max: 0 }, message: QUESTION_ERROR.invalidPick },
  ])('refuses a malformed question ($label) without reaching the handler', async ({ args, message }) => {
    const question = vi.fn<TypedToolExecutor<QuestionArgs>>(async () => ({ text: 'unexpected', isError: false }));

    const result = await createToolDispatch(question)(QUESTION_TOOL, { tab: 'build', ...args }, signal, identity);

    expect(result).toEqual({ text: message, isError: true });
    expect(question).not.toHaveBeenCalled();
  });

  it.each([
    { label: 'an invalid store id', args: { memory: 'store', action: 'search' }, message: 'Invalid memory store id "store".' },
    { label: 'a non-number limit', args: { memory: STORE, action: 'search', limit: 'x' }, message: 'limit must be a whole number from 1 to 50.' },
  ])('refuses a malformed memory call ($label) without running the memory action', async ({ args, message }) => {
    vi.mocked(runMemoryAction).mockClear();

    const result = await createToolDispatch(vi.fn<TypedToolExecutor<QuestionArgs>>())(MEMORY_TOOL, args, signal);

    expect(result).toEqual({ text: message, isError: true });
    expect(runMemoryAction).not.toHaveBeenCalled();
  });

  it('refuses a malformed harness launch without reaching the harness handler', async () => {
    const harness = vi.fn<TypedToolExecutor<HarnessRequest>>();

    const result = await createToolDispatch(
      vi.fn<TypedToolExecutor<QuestionArgs>>(), undefined, undefined, harness,
    )(HARNESS_TOOL, { action: 'launch' }, signal, identity);

    expect(result).toEqual({
      text: 'Invalid harness request. launch requires a harness name, a nonblank command, and typed optional fields.',
      isError: true,
    });
    expect(harness).not.toHaveBeenCalled();
  });

  it('passes a raw harness launch to the handler in its validated shape', async () => {
    const harness = vi.fn<TypedToolExecutor<HarnessRequest>>(
      async () => ({ text: '{"runId":"run-1"}', isError: false }),
    );

    const result = await createToolDispatch(
      vi.fn<TypedToolExecutor<QuestionArgs>>(), undefined, undefined, harness,
    )(HARNESS_TOOL, { action: 'launch', harness: 'claude', command: 'go', events: false }, signal, identity);

    expect(result).toEqual({ text: '{"runId":"run-1"}', isError: false });
    expect(harness).toHaveBeenCalledWith(
      HARNESS_TOOL,
      { action: 'launch', launch: { harness: 'claude', command: 'go', events: false } },
      signal,
      identity,
    );
  });

  it('refuses a blank web search without reaching the web handler', async () => {
    const web = vi.fn<TypedToolExecutor<WebRequest>>(async () => ({ text: 'unexpected', isError: false }));

    const result = await createToolDispatch(
      vi.fn<TypedToolExecutor<QuestionArgs>>(), web,
    )(WEB_TOOL, { action: 'search', query: ' '.repeat(3) }, signal);

    expect(result).toEqual({ text: WEB_SEARCH_USAGE, isError: true });
    expect(web).not.toHaveBeenCalled();
  });

  it('passes a raw web search to the handler with its defaults filled in', async () => {
    const web = vi.fn<TypedToolExecutor<WebRequest>>(async () => ({ text: 'results', isError: false }));

    await createToolDispatch(vi.fn<TypedToolExecutor<QuestionArgs>>(), web)(
      WEB_TOOL, { action: 'search', query: 'IANA example domains' }, signal,
    );

    expect(web).toHaveBeenCalledWith(WEB_TOOL, {
      action: 'search', query: 'IANA example domains', numResults: 10, maxChars: 10_000, depth: 'basic', provider: 'auto',
    }, signal, undefined);
  });

  it('passes a raw tts call to the fifth handler in its validated shape with the caller identity', async () => {
    const tts = vi.fn<TypedToolExecutor<TtsCommand>>(async () => ({ text: 'Wrote clip.wav (0.72 s).', isError: false }));

    const result = await createToolDispatch(
      vi.fn<TypedToolExecutor<QuestionArgs>>(), undefined, undefined, undefined, tts,
    )(TTS_TOOL, { action: 'text', text: 'Hello' }, signal, identity);

    expect(result).toEqual({ text: 'Wrote clip.wav (0.72 s).', isError: false });
    expect(tts).toHaveBeenCalledWith(TTS_TOOL, { kind: 'text', text: 'Hello', provider: 'auto', play: false }, signal, identity);
  });

  it('refuses a blank tts text without reaching the tts handler', async () => {
    const tts = vi.fn<TypedToolExecutor<TtsCommand>>(async () => ({ text: 'unexpected', isError: false }));

    const result = await createToolDispatch(
      vi.fn<TypedToolExecutor<QuestionArgs>>(), undefined, undefined, undefined, tts,
    )(TTS_TOOL, { action: 'text', text: ' '.repeat(3) }, signal, identity);

    expect(result).toEqual({ text: TTS_TEXT_REQUIRED, isError: true });
    expect(tts).not.toHaveBeenCalled();
  });

  it('refuses an invalid edit line without reaching the file handler', async () => {
    const files = vi.fn<TypedToolExecutor<EditArgs>>(async () => ({ text: 'unexpected', isError: false }));

    const result = await createToolDispatch(
      vi.fn<TypedToolExecutor<QuestionArgs>>(), undefined, files,
    )(EDIT_TOOL, { path: 'notes.md', line: 0 }, signal, identity);

    expect(result).toEqual({ text: 'line must be a positive whole number.', isError: true });
    expect(files).not.toHaveBeenCalled();
  });
});
