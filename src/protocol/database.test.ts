import { describe, expect, it } from 'vitest';
import type { DatabaseResultView } from './database.js';
import { withholdRemotePaths } from './database.js';

const grid = {
  sql: 'SELECT 1', parameters: [], columns: ['n'], rows: [],
  total: 0, unfilteredTotal: 0, offset: 0, limit: 100, order: [],
};

describe('withholdRemotePaths', () => {
  it('blanks a peer export path and keeps the rest of the answer', () => {
    const result: DatabaseResultView = {
      kind: 'export', requestId: 'q1', database: 'memory',
      path: '/srv/ws/orders.csv', name: 'orders.csv', size: '12 B', rows: 2, error: 'earlier failure',
    };

    expect(withholdRemotePaths(result)).toEqual({ ...result, path: '' });
  });

  it('keeps the console text and marks a withheld report file', () => {
    const result: DatabaseResultView = {
      kind: 'query', requestId: 'q2', database: 'memory', grid,
      report: { text: 'Query returned 0 rows.', file: '/srv/ws/result.txt' },
    };

    const withheld = withholdRemotePaths(result);
    expect(withheld).toEqual({ ...result, report: { text: 'Query returned 0 rows.', file: '' } });
    expect(JSON.stringify(withheld)).not.toContain('/srv/ws/result.txt');
  });

  it('returns a query without a report unchanged', () => {
    const result: DatabaseResultView = { kind: 'query', requestId: 'q3', database: 'memory', grid };

    expect(withholdRemotePaths(result)).toBe(result);
  });

  it('keeps a console report that has no file', () => {
    const result: DatabaseResultView = {
      kind: 'query', requestId: 'q4', database: 'memory', grid,
      report: { text: 'Query returned 0 rows.' },
    };

    expect(withholdRemotePaths(result)).toStrictEqual({ ...result, report: { text: 'Query returned 0 rows.' } });
  });

  it('returns a schema answer unchanged', () => {
    const result: DatabaseResultView = {
      kind: 'schema', requestId: 'q5', database: 'memory', objects: [],
    };

    expect(withholdRemotePaths(result)).toBe(result);
  });
});
