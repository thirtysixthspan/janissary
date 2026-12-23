import { describe, expect, it } from 'vitest';
import { validateMemoryArgs } from './validate.js';

const STORE = '0f8fad5b-d9cb-469f-a165-70867728950e';
const ACTION_TEXT = 'action must be "record", "search", "get", "update", "remove", or "export".';
const CONTENT_TEXT = 'content must not be empty.';
const UPDATE_TEXT = 'update needs title, content, or refs.';
const LIMIT_TEXT = 'limit must be a whole number from 1 to 50.';
const ID_TEXT = 'id must be a whole number.';

function call(args: Record<string, unknown>): unknown {
  return validateMemoryArgs({ memory: STORE, ...args });
}

function refused(result: unknown, text: string): void {
  expect(result).toEqual({ error: text });
  expect(Object.keys(result as object)).toEqual(['error']);
}

describe('validateMemoryArgs store id', () => {
  it.each([
    [{}, 'Invalid memory store id "".'],
    [{ memory: 7 }, 'Invalid memory store id "".'],
    [{ memory: 'ABC' }, 'Invalid memory store id "ABC".'],
    [{ memory: STORE.toUpperCase() }, `Invalid memory store id "${STORE.toUpperCase()}".`],
  ])('refuses the store id in %j', (args, text) => {
    refused(validateMemoryArgs({ action: 'search', ...args }), text);
  });

  it('checks the store id before the action', () => {
    refused(
      validateMemoryArgs({ memory: 'ABC', action: 'bogus' }),
      'Invalid memory store id "ABC".',
    );
  });

  it('checks the content before the update fields', () => {
    refused(call({ action: 'update', id: 1, content: '' }), CONTENT_TEXT);
  });

  it('checks the limit before the record number', () => {
    refused(call({ action: 'search', limit: 0, id: 'x' }), LIMIT_TEXT);
  });
});

describe('validateMemoryArgs action', () => {
  it.each([[{ action: 'list' }], [{ action: 'open' }], [{}], [{ action: 3 }]])(
    'refuses the action in %j',
    (args) => {
      refused(call(args), ACTION_TEXT);
    },
  );
});

describe('validateMemoryArgs content', () => {
  it.each([[{ content: '' }], [{ content: '  \n' }], [{}], [{ content: 4 }]])(
    'refuses a record with %j',
    (args) => {
      refused(call({ action: 'record', ...args }), CONTENT_TEXT);
    },
  );

  it('refuses an update with blank content', () => {
    refused(call({ action: 'update', id: 1, content: '  ' }), CONTENT_TEXT);
  });
});

describe('validateMemoryArgs update fields', () => {
  it.each([[{ title: 'T' }], [{ refs: [] }], [{ title: '' }]])(
    'accepts an update with only %j',
    (fields) => {
      expect(call({ action: 'update', id: 2, ...fields })).toEqual({
        memory: STORE,
        action: 'update',
        id: 2,
        ...fields,
      });
    },
  );

  it.each([[{}], [{ title: 5 }], [{ refs: ['a', 1] }], [{ refs: 'a' }]])(
    'refuses an update with %j',
    (fields) => {
      refused(call({ action: 'update', id: 2, ...fields }), UPDATE_TEXT);
    },
  );
});

describe('validateMemoryArgs limit', () => {
  it.each([[0], [51], [2.5], ['5'], [null], [NaN]])('refuses a search limit of %j', (limit) => {
    refused(call({ action: 'search', limit }), LIMIT_TEXT);
  });

  it.each([[1], [50]])('accepts a search limit of %j', (limit) => {
    expect(call({ action: 'search', limit })).toEqual({ memory: STORE, action: 'search', limit });
  });

  it('accepts an absent limit', () => {
    expect(call({ action: 'search' })).toEqual({ memory: STORE, action: 'search' });
  });

  it('ignores a limit on another action', () => {
    expect(call({ action: 'record', content: 'c', limit: 'x' })).toEqual({
      memory: STORE,
      action: 'record',
      content: 'c',
    });
  });
});

describe('validateMemoryArgs record number', () => {
  it.each([['get'], ['update'], ['remove']])('refuses a bad id on %s', (action) => {
    const extra = action === 'update' ? { title: 'T' } : {};
    for (const id of [undefined, -1, 1.5, '3', NaN]) {
      refused(call({ action, id, ...extra }), ID_TEXT);
    }
  });

  it.each([[0], [1e20]])('accepts id %j', (id) => {
    expect(call({ action: 'get', id })).toEqual({ memory: STORE, action: 'get', id });
  });
});

describe('validateMemoryArgs checked requests', () => {
  it('carries the record fields', () => {
    expect(call({ action: 'record', content: 'c' })).toEqual({
      memory: STORE,
      action: 'record',
      content: 'c',
    });
    expect(
      call({ action: 'record', content: 'c', title: 'T', refs: ['r'], id: 4, query: 'q' }),
    ).toEqual({
      memory: STORE,
      action: 'record',
      content: 'c',
      title: 'T',
      refs: ['r'],
    });
  });

  it('carries the search fields', () => {
    expect(call({ action: 'search', query: 'q', limit: 5, content: 'c' })).toEqual({
      memory: STORE,
      action: 'search',
      query: 'q',
      limit: 5,
    });
  });

  it('carries an optional export query and no id', () => {
    expect(call({ action: 'export' })).toEqual({ memory: STORE, action: 'export' });
    expect('query' in (call({ action: 'export' }) as object)).toBe(false);
    expect(call({ action: 'export', query: 'q', id: 3, limit: 5, content: 'c' })).toEqual({
      memory: STORE,
      action: 'export',
      query: 'q',
    });
    expect(call({ action: 'export', query: ' '.repeat(3) })).toEqual({ memory: STORE, action: 'export', query: ' '.repeat(3) });
  });

  it('carries only the id for get and remove', () => {
    expect(call({ action: 'get', id: 3, title: 'T' })).toEqual({
      memory: STORE,
      action: 'get',
      id: 3,
    });
    expect(call({ action: 'remove', id: 3, content: 'c' })).toEqual({
      memory: STORE,
      action: 'remove',
      id: 3,
    });
  });

  it('carries only the given update fields', () => {
    expect(call({ action: 'update', id: 3, content: 'c', refs: ['r'], query: 'q' })).toEqual({
      memory: STORE,
      action: 'update',
      id: 3,
      content: 'c',
      refs: ['r'],
    });
  });

  it('leaves the query out of a search without one and keeps a whitespace query', () => {
    expect('query' in (call({ action: 'search' }) as object)).toBe(false);
    expect(call({ action: 'search', query: ' '.repeat(3) })).toEqual({
      memory: STORE,
      action: 'search',
      query: ' '.repeat(3),
    });
  });

  it('accepts a well-formed store id with no store file', () => {
    expect(call({ action: 'get', id: 1 })).toEqual({ memory: STORE, action: 'get', id: 1 });
  });
});
