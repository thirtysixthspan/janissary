import { describe, expect, it } from 'vitest';
import { reportedPort } from '../plugins/serve/shared.js';
import { errorMessage, escapeControl, logDate, logLine, requestMessage, startupLine } from './log.js';

const DATE = new Date(2026, 11, 20, 14, 3, 7);

describe('log lines', () => {
  it('formats a request line in python\'s shape with a local date and English month', () => {
    expect(logLine('127.0.0.1', requestMessage('GET /index.html HTTP/1.1', 200), DATE))
      .toBe('127.0.0.1 - - [20/Dec/2026 14:03:07] "GET /index.html HTTP/1.1" 200 -\n');
  });

  it('formats the error line', () => {
    expect(logLine('127.0.0.1', errorMessage(404, 'File not found'), DATE))
      .toBe('127.0.0.1 - - [20/Dec/2026 14:03:07] code 404, message File not found\n');
  });

  it('pads the date', () => {
    expect(logDate(new Date(2026, 0, 2, 3, 4, 5))).toBe('02/Jan/2026 03:04:05');
  });

  it('escapes control characters and backslashes from client text', () => {
    expect(escapeControl('GET /\u{1B}]0;x\u{7}\\ HTTP/1.1')).toBe(String.raw`GET /\x1b]0;x\x07\\ HTTP/1.1`);
    expect(escapeControl('a\u{7F}\u{85}\u{A0}b')).toBe(String.raw`a\x7f\x85` + '\u{A0}b');
    expect(logLine('1.2.3.4', requestMessage('GET /\nServing HTTP on 0.0.0.0 port 1', 200), DATE))
      .not.toContain('\nServing');
  });
});

describe('the startup line', () => {
  it('is read by reportedPort as the bound port', () => {
    const line = startupLine(51_234);
    expect(line).toBe('Serving HTTP on 0.0.0.0 port 51234 (http://0.0.0.0:51234/) ...\n');
    expect(reportedPort(line.trimEnd())).toBe(51_234);
  });
});
