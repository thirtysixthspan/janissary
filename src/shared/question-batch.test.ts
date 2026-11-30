import { describe, expect, it } from 'vitest';
import type { BatchQuestion } from './question-batch.js';
import {
  toPendingBatchView,
  validateBatchAnswer,
  validateBatchDraft,
  validateBatchShape,
} from './question-batch.js';

function item(id: string, header: string, overrides: Partial<BatchQuestion> = {}): BatchQuestion {
  return { id, header, kind: 'ask', question: `${id}?`, ...overrides };
}

// Builds the answer record the way the client assembly does: a null-prototype object filled by assignment.
function nullPrototypeRecord(entries: [string, string][]): Record<string, string | string[]> {
  const record = Object.create(null) as Record<string, string | string[]>;
  for (const [id, answer] of entries) record[id] = answer;
  return record;
}

// The server receives the record as parsed JSON, an ordinary object with its own keys.
function overTheWire(record: Record<string, string | string[]>): Record<string, string | string[]> {
  // eslint-disable-next-line unicorn/prefer-structured-clone -- the wire is JSON; structuredClone would skip the serialized form
  return JSON.parse(JSON.stringify(record)) as Record<string, string | string[]>;
}

const mixedBatch: BatchQuestion[] = [
  item('a', 'Ask', { defaultOption: 'Prefill' }),
  item('b', 'Approve', { kind: 'approve', options: ['Yes', 'No'], defaultOption: 'Yes' }),
  item('c', 'Choose', { kind: 'choose', choices: [{ label: 'One' }, { label: 'Two' }] }),
  item('d', 'Pick', {
    kind: 'pick',
    choices: [{ label: 'One' }, { label: 'Two' }],
    defaultOptions: ['One'],
    max: 1,
  }),
];

describe('validateBatchShape', () => {
  it('accepts a mixed four-kind batch and returns the same list', () => {
    expect(validateBatchShape(mixedBatch)).toBe(mixedBatch);
  });

  it('accepts a batch with one item', () => {
    const items = [item('only', 'Solo')];
    expect(validateBatchShape(items)).toBe(items);
  });

  it('accepts a header of exactly twelve code points', () => {
    const items = [item('a', 'x'.repeat(12))];
    expect(validateBatchShape(items)).toBe(items);
  });

  it('accepts twelve code points when one is supplementary', () => {
    const items = [item('a', `😀${'x'.repeat(11)}`)];
    expect(validateBatchShape(items)).toBe(items);
  });

  it('accepts a batch of fifty items without imposing a maximum', () => {
    const items = Array.from({ length: 50 }, (_, index) => item(`q${index}`, `Header ${index}`));
    expect(validateBatchShape(items)).toBe(items);
  });

  it('refuses an empty batch', () => {
    expect(validateBatchShape([])).toBeUndefined();
  });

  it('refuses a blank id', () => {
    expect(validateBatchShape([item(' '.repeat(3), 'Header')])).toBeUndefined();
  });

  it('refuses a duplicate id, comparing case and whitespace exactly', () => {
    expect(validateBatchShape([item('a', 'First'), item('a', 'Second')])).toBeUndefined();
    expect(validateBatchShape([item('a', 'First'), item(' A ', 'Second')])).toBeDefined();
  });

  it('refuses a blank header', () => {
    expect(validateBatchShape([item('a', ' '.repeat(3))])).toBeUndefined();
  });

  it('refuses a header of thirteen code points', () => {
    expect(validateBatchShape([item('a', 'x'.repeat(13))])).toBeUndefined();
    expect(validateBatchShape([item('a', `😀${'x'.repeat(12)}`)])).toBeUndefined();
  });
});

describe('validateBatchAnswer', () => {
  const complete = { a: '', b: 'Yes', c: 'Custom', d: ['One'] };

  it('accepts a complete record including a blank ask value', () => {
    expect(validateBatchAnswer(mixedBatch, complete)).toBe(true);
  });

  it('accepts a prototype-shaped id held as an own key after a JSON round trip', () => {
    const items = [item('__proto__', 'Proto'), item('note', 'Note')];
    const answers = overTheWire(nullPrototypeRecord([['__proto__', 'typed'], ['note', 'memo']]));
    expect(Object.entries(answers)).toEqual([['__proto__', 'typed'], ['note', 'memo']]);
    expect(validateBatchAnswer(items, answers)).toBe(true);
  });

  it('refuses a round tripped record missing its prototype-shaped id', () => {
    const items = [item('__proto__', 'Proto'), item('note', 'Note')];
    expect(validateBatchAnswer(items, overTheWire(nullPrototypeRecord([['note', 'memo']])))).toBe(false);
  });

  it('accepts constructor and toString ids as own keys and refuses either when only inherited', () => {
    const items = [item('__proto__', 'Proto'), item('constructor', 'Ctor'), item('toString', 'Str'), item('note', 'Note')];
    const complete = nullPrototypeRecord([['__proto__', 'a'], ['constructor', 'b'], ['toString', 'c'], ['note', 'd']]);
    expect(validateBatchAnswer(items, overTheWire(complete))).toBe(true);
    const missingToString = nullPrototypeRecord([['__proto__', 'a'], ['constructor', 'b'], ['note', 'd'], ['extra', 'e']]);
    expect(validateBatchAnswer(items, overTheWire(missingToString))).toBe(false);
    const missingConstructor = nullPrototypeRecord([['__proto__', 'a'], ['toString', 'c'], ['note', 'd'], ['extra', 'e']]);
    expect(validateBatchAnswer(items, overTheWire(missingConstructor))).toBe(false);
  });

  it('refuses a record missing an id', () => {
    expect(validateBatchAnswer(mixedBatch, { b: 'Yes', c: 'Custom', d: ['One'] })).toBe(false);
  });

  it('refuses a record with an unknown id', () => {
    expect(validateBatchAnswer(mixedBatch, {
      b: 'Yes', c: 'Custom', d: ['One'], extra: 'value',
    })).toBe(false);
  });

  it('refuses an approve label absent from options', () => {
    expect(validateBatchAnswer(mixedBatch, { ...complete, b: 'Maybe' })).toBe(false);
  });

  it('refuses a whitespace-only choose value', () => {
    expect(validateBatchAnswer(mixedBatch, { ...complete, c: ' '.repeat(3) })).toBe(false);
  });

  it('refuses a pick list over the cap', () => {
    expect(validateBatchAnswer(mixedBatch, { ...complete, d: ['One', 'Two'] })).toBe(false);
  });
});

describe('validateBatchDraft', () => {
  it('accepts a partial record of known ids at a valid step', () => {
    expect(validateBatchDraft(mixedBatch, 1, { a: 'saved', c: 'Partly typed' })).toBe(true);
    expect(validateBatchDraft(mixedBatch, 2, {})).toBe(true);
  });

  it('refuses a step outside the batch or not a safe integer', () => {
    expect(validateBatchDraft(mixedBatch, 4, {})).toBe(false);
    expect(validateBatchDraft(mixedBatch, -1, {})).toBe(false);
    expect(validateBatchDraft(mixedBatch, 1.5, {})).toBe(false);
  });

  it('refuses a record with an unknown id', () => {
    expect(validateBatchDraft(mixedBatch, 0, { unknown: 'value' })).toBe(false);
  });

  it('refuses a known id whose value fails its kind check', () => {
    expect(validateBatchDraft(mixedBatch, 0, { b: 'Maybe', d: ['One', 'Two'] })).toBe(false);
  });
});

describe('toPendingBatchView', () => {
  const draft = { step: 1, answers: { a: 'saved' } };

  it('carries the batch id, tab, per-question caller ids, headers and kinds', () => {
    const view = toPendingBatchView({ id: 'batch-1', tab: 'shell', questions: mixedBatch });
    expect(view.kind).toBe('batch');
    expect(view.id).toBe('batch-1');
    expect(view.tab).toBe('shell');
    expect(view.questions.map(({ id, header, kind }) => ({ id, header, kind }))).toEqual([
      { id: 'a', header: 'Ask', kind: 'ask' },
      { id: 'b', header: 'Approve', kind: 'approve' },
      { id: 'c', header: 'Choose', kind: 'choose' },
      { id: 'd', header: 'Pick', kind: 'pick' },
    ]);
    expect(view.draft).toBeUndefined();
  });

  it('carries a supplied draft and the remaining kind fields', () => {
    const view = toPendingBatchView({ id: 'batch-1', tab: 'shell', questions: mixedBatch, draft });
    expect(view.draft).toEqual(draft);
    expect(view.questions[1].options).toEqual(['Yes', 'No']);
    expect(view.questions[3].max).toBe(1);
  });
});
