import { describe, expect, it } from 'vitest';
import {
  isServePayload, isServePortReport, isServeTerminalStatusRequest, reportedPort, serveUrl, type ServePayload,
} from './shared.js';

const STARTING: ServePayload = {
  instanceKey: 'serve-1', ptyId: 'pty1', cols: 80, rows: 24, directory: '/repo/site',
  displayDirectory: '$root/site', workspace: false, urlHost: 'localhost',
};

describe('isServePayload', () => {
  it('accepts a starting payload with no port, and one with a port and a reported stop', () => {
    expect(isServePayload(STARTING)).toBe(true);
    expect(isServePayload({ ...STARTING, port: 8080, stopped: true })).toBe(true);
  });

  it('rejects arrays, null, and payloads missing or mistyping a field', () => {
    expect(isServePayload([])).toBe(false);
    expect(isServePayload(null)).toBe(false);
    for (const key of Object.keys(STARTING)) {
      const rest: Record<string, unknown> = { ...STARTING };
      delete rest[key];
      expect(isServePayload(rest)).toBe(false);
    }
    expect(isServePayload({ ...STARTING, port: '8080' })).toBe(false);
    expect(isServePayload({ ...STARTING, port: 0 })).toBe(false);
    expect(isServePayload({ ...STARTING, port: 65_536 })).toBe(false);
    expect(isServePayload({ ...STARTING, port: 80.5 })).toBe(false);
    expect(isServePayload({ ...STARTING, stopped: false })).toBe(false);
  });
});

describe('intent guards', () => {
  it('accepts a port report only for a port from 1 to 65535', () => {
    expect(isServePortReport({ port: 8080 })).toBe(true);
    expect(isServePortReport({ port: 0 })).toBe(false);
    expect(isServePortReport({ port: 65_536 })).toBe(false);
    expect(isServePortReport({ port: 80.5 })).toBe(false);
    expect(isServePortReport(null)).toBe(false);
  });

  it('accepts a status request naming a terminal', () => {
    expect(isServeTerminalStatusRequest({ ptyId: 'pty1' })).toBe(true);
    expect(isServeTerminalStatusRequest({})).toBe(false);
  });
});

describe('reportedPort and serveUrl', () => {
  it('reads the port from CPython\'s startup line', () => {
    expect(reportedPort('Serving HTTP on 0.0.0.0 port 51234 (http://0.0.0.0:51234/) ...')).toBe(51_234);
    expect(reportedPort('127.0.0.1 - - "GET / HTTP/1.1" 200 -')).toBeUndefined();
    expect(reportedPort('port 0')).toBeUndefined();
    expect(reportedPort('Serving HTTP on 0.0.0.0 port 0 (http://0.0.0.0:0/) ...')).toBeUndefined();
  });

  it('reads no port from a line a network client writes', () => {
    expect(reportedPort('code 400, message Bad request syntax (\'GET /x port 4444 HTTP/1.1\')')).toBeUndefined();
    expect(reportedPort('127.0.0.1 - - [01/Jan/2026 00:00:00] "GET /port 4444 HTTP/1.1" 400 -')).toBeUndefined();
  });

  it('names the URL once the port is known', () => {
    expect(serveUrl(STARTING)).toBeUndefined();
    expect(serveUrl({ urlHost: 'devbox', port: 8080 })).toBe('http://devbox:8080');
  });
});
