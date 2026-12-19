import type { Terminal } from '@xterm/xterm';
import { describe, expect, it } from 'vitest';
import { scanReportedPort } from './scan-port';

type Row = { text: string; wrapped?: boolean };

// A terminal buffer of the given rows, with the cursor on row `cursor`.
function terminal(rows: Row[], cursor: number): Pick<Terminal, 'buffer'> {
  const active = {
    baseY: 0,
    cursorY: cursor,
    getLine: (row: number) => {
      const line = rows[row];
      return line && { isWrapped: line.wrapped === true, translateToString: () => line.text };
    },
  };
  return { buffer: { active } } as unknown as Pick<Terminal, 'buffer'>;
}

const HEAD: Row = { text: 'Serving HTTP on :: port 5' };
const TAIL: Row = { text: '1234 (http://[::]:51234/) ...', wrapped: true };

describe('scanReportedPort', () => {
  it('reads a startup line wrapped across two finished rows whole', () => {
    expect(scanReportedPort(terminal([HEAD, TAIL, { text: '' }], 2))).toBe(51_234);
  });

  it('reads nothing while the line continues onto the row the cursor sits on', () => {
    expect(scanReportedPort(terminal([HEAD, TAIL], 1))).toBeUndefined();
  });

  it('reads the full port once a row after the wrapped line is finished', () => {
    const rows = [HEAD, TAIL, { text: '127.0.0.1 - - "GET / HTTP/1.1" 200 -' }, { text: '' }];
    expect(scanReportedPort(terminal(rows, 3))).toBe(51_234);
  });

  it('reads an unwrapped finished startup line', () => {
    const rows = [{ text: 'Serving HTTP on :: port 51234 (http://[::]:51234/) ...' }, { text: '' }];
    expect(scanReportedPort(terminal(rows, 1))).toBe(51_234);
  });
});
