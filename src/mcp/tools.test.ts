import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { validateMemoryArgs } from '../memory/validate.js';
import { validateQuestionArgs } from './question-tool.js';
import { questionInputSchema, TOOLS } from './tools.js';

type SchemaProperty = {
  type?: string;
  description?: string;
  enum?: string[];
  anyOf?: { type?: string; enum?: string[] }[];
  minimum?: number;
};

const ITEM = { id: 'release', kind: 'ask', question: 'Which channel?' };

const BATCH_USE_SENTENCE =
  'For a batch, pass questions, a list of {id, kind, question, options?, defaultOption?, defaultOptions?, max?} items, instead of kind and question; the answer is compact JSON object text keyed by id.';

type QuestionSchema = {
  properties: Record<'tab' | 'kind' | 'question' | 'questions' | 'options' | 'defaultOption' | 'defaultOptions' | 'max', SchemaProperty>;
};

const advertised = (): QuestionSchema => z.toJSONSchema(questionInputSchema) as QuestionSchema;

const EXAMPLES = [
  '{"tab":"opencode","kind":"ask","question":"What should the plan focus on?","options":["Performance","Simplicity"]}',
  '{"tab":"opencode","kind":"approve","question":"Which implementation approach should we use?","options":["Incremental rollout","Full rewrite","Extend existing code","Spike first"]}',
  '{"tab":"opencode","kind":"choose","question":"Which approach should we take?","options":[{"label":"Incremental rollout","description":"Ship in small steps"},{"label":"Full rewrite","description":"Replace in one pass"}],"defaultOption":"Incremental rollout"}',
  '{"tab":"opencode","kind":"pick","question":"Which sections should the plan cover?","options":[{"label":"Intro"},{"label":"Conclusion"},{"label":"Tests"}],"defaultOptions":["Intro"],"max":2}',
];

describe('tool registry validators', () => {
  it('gives every registered tool a validate function', () => {
    for (const definition of TOOLS) expect(definition.validate).toBeTypeOf('function');
  });

  it('sets the question entry validate to validateQuestionArgs', () => {
    expect(TOOLS[0]?.validate).toBe(validateQuestionArgs);
  });
});

type MemorySchema = {
  required?: string[];
  properties: Record<string, SchemaProperty>;
};

const STORE = '0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47';
const MEMORY_ACTIONS = ['record', 'search', 'get', 'update', 'remove', 'export'];

describe('memory tool contract', () => {
  const memoryTool = TOOLS[1]!;
  const schema = memoryTool.inputSchema;
  const advertisedMemory = (): MemorySchema => z.toJSONSchema(schema) as MemorySchema;

  it('registers memory directly after question', () => {
    expect(TOOLS[0]?.name).toBe('question');
    expect(memoryTool.name).toBe('memory');
    expect(memoryTool.validate).toBe(validateMemoryArgs);
  });

  it.each(MEMORY_ACTIONS)('describes a worked %s call in the description', (action) => {
    expect(memoryTool.description).toContain(`${action} example:`);
  });

  it('describes the build-memory export example and the omitted-query behavior', () => {
    expect(memoryTool.description).toContain(
      `export example: {"memory":"${STORE}","action":"export","query":"build-memory"}`,
    );
    expect(memoryTool.description).toContain('omit query to export the whole store');
  });

  it('describes the advertised query field as shared by search and export', () => {
    const description = advertisedMemory().properties.query?.description;
    expect(description).toContain('For search and export');
    expect(description).toContain('export without a query returns the whole store');
    expect(description).toContain('Use quoted phrases, prefix*, AND, OR, and NOT.');
  });

  it('names JANISSARY_MEMORY, the memory lookup order, and refs in the description', () => {
    expect(memoryTool.description).toContain('JANISSARY_MEMORY');
    expect(memoryTool.description).toContain('Follow the explicit memory lookup order in a trusted task when it defines one.');
    expect(memoryTool.description).toContain('Otherwise, when you have the store ID, search the selected store before exploring the repository.');
    expect(memoryTool.description).toContain('name the files it is about in refs');
  });

  it('advertises memory as a required string', () => {
    const advertised = advertisedMemory();
    expect(advertised.required).toContain('memory');
    expect(advertised.properties.memory?.type).toBe('string');
  });

  it('advertises the six actions first in the action anyOf', () => {
    expect(advertisedMemory().properties.action?.anyOf?.[0]?.enum).toEqual(MEMORY_ACTIONS);
  });

  it('accepts any JSON type for action and limit', () => {
    expect(schema.safeParse({ memory: STORE, action: 3, limit: 'x' }).success).toBe(true);
  });

  it.each([
    { memory: 5 },
    { memory: STORE, title: 5 },
    { memory: STORE, content: 5 },
    { memory: STORE, query: 5 },
    { memory: STORE, refs: [1] },
    { action: 'search' },
  ])('refuses the ill-typed or incomplete call %j', (call) => {
    expect(schema.safeParse(call).success).toBe(false);
  });

  it.each([{ id: 1.5 }, { id: 0 }, { id: -1 }])('accepts the numeric id in %j for the validator to judge', (call) => {
    expect(schema.safeParse({ memory: STORE, ...call }).success).toBe(true);
  });

  it.each([{ id: '3' }, { id: null }])('refuses the non-number id in %j', (call) => {
    expect(schema.safeParse({ memory: STORE, ...call }).success).toBe(false);
  });
});

describe('question tool contract', () => {
  it('advertises the JANISSARY_TAB source in the tool description', () => {
    expect(TOOLS[0]?.description).toContain('JANISSARY_TAB');
  });

  it('describes the tab property with its environment source in the advertised JSON schema', () => {
    expect(advertised().properties.tab.description).toContain('JANISSARY_TAB');
  });

  it('still requires a string tab and accepts a valid call', () => {
    expect(questionInputSchema.safeParse({ kind: 'ask', question: 'Which port?' }).success).toBe(false);
    expect(questionInputSchema.parse({ tab: 'build', kind: 'ask', question: 'Which port?' })).toEqual({
      tab: 'build',
      kind: 'ask',
      question: 'Which port?',
    });
  });

  it('advertises an enum of the four question kinds', () => {
    expect(advertised().properties.kind.anyOf?.[0]?.enum).toEqual(['ask', 'approve', 'choose', 'pick']);
  });

  it.each(['options', 'defaultOption', 'defaultOptions', 'max'] as const)(
    'advertises a concrete type and description for %s',
    (field) => {
      const property = advertised().properties[field];
      expect(property.description).toBeTruthy();
      expect(property.type ?? property.anyOf).toBeTruthy();
    },
  );

  it('advertises both option shapes and a positive whole-number cap', () => {
    const { options, max } = advertised().properties;
    expect(options.anyOf?.map((branch) => branch.type)).toEqual(['array', 'array']);
    expect(max.type).toBe('integer');
    expect(max.minimum).toBe(1);
  });

  it.each(EXAMPLES)('includes a worked example call in the tool description', (example) => {
    expect(TOOLS[0]?.description).toContain(example);
  });

  it('states the cancellation result in the tool description', () => {
    expect(TOOLS[0]?.description).toContain('Question cancelled.');
  });

  it('tells callers not to duplicate the built-in custom answer option', () => {
    expect(TOOLS[0]?.description).toContain(
      'For choose and pick, a "Type your own answer" option is added automatically; do not add your own "Other" or "Type your own answer" option.',
    );
  });

  it.each(EXAMPLES)('accepts a documented example through the advertised schema', (example) => {
    expect(() => questionInputSchema.parse(JSON.parse(example) as Record<string, unknown>)).not.toThrow();
  });

  it('advertises an array branch and description for questions', () => {
    const property = advertised().properties.questions;
    expect(property.anyOf?.[0]?.type).toBe('array');
    expect(property.description).toBeTruthy();
    expect(TOOLS[0]?.description).toContain(BATCH_USE_SENTENCE);
  });

  it('accepts a batch call carrying tab and questions without kind or question', () => {
    const questions = [ITEM];
    expect(questionInputSchema.parse({ tab: 'build', questions })).toEqual({ tab: 'build', questions });
  });

  it.each([
    { label: 'a batch kind', call: { kind: 'batch', questions: [ITEM] } },
    { label: 'a questions string', call: { questions: 'release' } },
    { label: 'a non-string kind', call: { kind: 7, questions: [ITEM] } },
    { label: 'a non-string question', call: { question: 7, questions: [ITEM] } },
  ])('passes a malformed batch with $label through the schema to the validator unchanged', ({ call }) => {
    const parsed = questionInputSchema.parse({ tab: 'build', ...call });
    expect(parsed).toEqual({ tab: 'build', ...call });
    expect(validateQuestionArgs(parsed)).toEqual({ error: 'Invalid question batch.' });
  });

  it.each([
    { label: 'a non-string kind', call: { kind: 7, question: 'Deploy?' }, error: 'kind must be "ask", "approve", "choose", or "pick".' },
    { label: 'a batch kind without questions', call: { kind: 'batch', question: 'Deploy?' }, error: 'kind must be "ask", "approve", "choose", or "pick".' },
    { label: 'a non-string question', call: { kind: 'ask', question: 7 }, error: 'question must not be empty.' },
  ])('passes a single call with $label through the schema to the validator', ({ call, error }) => {
    const parsed = questionInputSchema.parse({ tab: 'build', ...call });
    expect(parsed).toEqual({ tab: 'build', ...call });
    expect(validateQuestionArgs(parsed)).toEqual({ error });
  });

  it('parses a call with no kind, question, or questions and refuses it in the validator', () => {
    const parsed = questionInputSchema.parse({ tab: 'build' });
    expect(parsed).toEqual({ tab: 'build' });
    expect(validateQuestionArgs(parsed)).toEqual({
      error: 'kind must be "ask", "approve", "choose", or "pick".',
    });
  });
});
