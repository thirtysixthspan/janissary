import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  REMOTE_PROTOCOL_VERSION, HANDSHAKE_SENTINEL, encodeFrame, decodeFrame, encodeHandshake,
  parseHandshake, heldBackLength,
} from './protocol.js';
import { BINARY_FIELDS } from './base64-fields.js';
import type { ClientFrame, RemoteFrame } from './protocol-frames.js';
import { CLIENT_FRAME_TYPES, SERVER_FRAME_TYPES } from './frame/type-tables.js';
import { SQL_ARTIFACT_CHUNK_BYTES, SQL_ARTIFACT_MAX_BYTES } from './sql-frames.js';
import { KEEP_ALIVE_STATES } from '../harness/keep/alive/setting.js';

function roundTrip(frame: RemoteFrame): RemoteFrame | { error: string } {
  return decodeFrame(encodeFrame(frame));
}

describe('acp-run codec', () => {
  const row = { name: 'file read', effectiveEnabled: false, effectiveAgentAccess: false };
  const core = { kind: 'core', role: 'ask', roleName: 'reader', grants: ['file read'], rows: [row], withoutTools: false } as const;
  const agent = { kind: 'agent', grants: ['file'], askUser: false } as const;

  it.each([core, agent])('round-trips a $kind snapshot with control bytes', (snapshot) => {
    const frame: ClientFrame = { type: 'acp-run', id: 'run1', text: 'first\nsecond\u{1}', snapshot };
    const encoded = encodeFrame(frame);
    expect(JSON.parse(encoded)).toMatchObject({ text: Buffer.from(frame.text).toString('base64') });
    expect(decodeFrame(encoded)).toEqual(frame);
  });

  it('accepts empty text, grants, and rows', () => {
    const frame: ClientFrame = {
      type: 'acp-run', id: 'run1', text: '', snapshot: { ...core, grants: [], rows: [] },
    };
    expect(roundTrip(frame)).toEqual(frame);
  });

  it.each([
    ['missing id', { text: '', snapshot: agent }],
    ['empty id', { id: '', text: '', snapshot: agent }],
    ['non-string id', { id: 1, text: '', snapshot: agent }],
    ['non-string text', { id: 'run1', text: 1, snapshot: agent }],
  ])('refuses an acp-run frame with %s', (_label, fields) => {
    expect(decodeFrame(JSON.stringify({ type: 'acp-run', ...fields }))).toEqual({ error: 'Malformed remote frame "acp-run".' });
  });

  it.each([
    ['missing snapshot', undefined],
    ['unknown kind', { ...core, kind: 'other' }],
    ['bad role', { ...core, role: 'other' }],
    ['empty role name', { ...core, roleName: '' }],
    ['non-string role name', { ...core, roleName: 1 }],
    ['non-array core grants', { ...core, grants: 'file' }],
    ['non-string core grant', { ...core, grants: [1] }],
    ['non-array agent grants', { ...agent, grants: 'file' }],
    ['non-string agent grant', { ...agent, grants: [1] }],
    ['bad rows', { ...core, rows: {} }],
    ['bad row', { ...core, rows: [null] }],
    ['bad row name', { ...core, rows: [{ ...row, name: 1 }] }],
    ['bad row enabled', { ...core, rows: [{ ...row, effectiveEnabled: 1 }] }],
    ['missing row access', { ...core, rows: [{ name: 'file read', effectiveEnabled: true }] }],
    ['bad row access', { ...core, rows: [{ ...row, effectiveAgentAccess: 1 }] }],
    ['bad withoutTools', { ...core, withoutTools: 1 }],
    ['missing askUser', { kind: 'agent', grants: [] }],
    ['bad askUser', { ...agent, askUser: 1 }],
  ])('refuses a snapshot with %s', (_label, snapshot) => {
    const raw = { type: 'acp-run', id: 'run1', text: '', snapshot };
    expect(decodeFrame(JSON.stringify(raw))).toEqual({ error: 'Malformed remote frame "acp-run".' });
  });

  it('drops undeclared frame, snapshot, and row fields', () => {
    const raw = {
      type: 'acp-run', id: 'run1', text: '', extra: 'drop',
      snapshot: { ...core, extra: 'drop', rows: [{ ...row, extra: 'drop' }] },
    };
    expect(decodeFrame(JSON.stringify(raw))).toEqual({ type: 'acp-run', id: 'run1', text: '', snapshot: core });
  });
});

describe('acp-tool-result codec', () => {
  it('round-trips an output holding a newline and a control byte, base64 on the wire', () => {
    const output = 'first\nsecond\u{1}';
    const frame: ClientFrame = { type: 'acp-tool-result', id: 'run1', request: 0, output };
    const encoded = encodeFrame(frame);
    expect(JSON.parse(encoded)).toMatchObject({ output: Buffer.from(output).toString('base64') });
    expect(decodeFrame(encoded)).toEqual(frame);
  });

  it('round-trips an error with its message plain on the wire', () => {
    const frame: ClientFrame = { type: 'acp-tool-result', id: 'run1', request: 3, error: 'tool exited 1' };
    const encoded = encodeFrame(frame);
    expect(JSON.parse(encoded)).toMatchObject({ error: 'tool exited 1' });
    expect(decodeFrame(encoded)).toEqual(frame);
  });

  it('round-trips an empty output', () => {
    const frame: ClientFrame = { type: 'acp-tool-result', id: 'run1', request: 0, output: '' };
    expect(roundTrip(frame)).toEqual(frame);
  });

  it.each([
    ['both fields', { output: 'out', error: 'err' }],
    ['both fields with an empty output', { output: '', error: 'err' }],
    ['neither field', {}],
    ['missing id', { request: 0, output: '' }],
    ['empty id', { id: '', request: 0, output: '' }],
    ['non-string output', { id: 'run1', request: 0, output: 1 }],
    ['empty error', { id: 'run1', request: 0, error: '' }],
    ['negative request', { id: 'run1', request: -1, output: '' }],
    ['fractional request', { id: 'run1', request: 1.5, output: '' }],
    ['non-numeric request', { id: 'run1', request: '0', output: '' }],
  ])('refuses an acp-tool-result frame with %s', (_label, fields) => {
    expect(decodeFrame(JSON.stringify({ type: 'acp-tool-result', ...fields })))
      .toEqual({ error: 'Malformed remote frame "acp-tool-result".' });
  });

  it('drops undeclared fields', () => {
    const raw = {
      type: 'acp-tool-result', id: 'run1', request: 2,
      output: Buffer.from('done').toString('base64'), extra: 'drop',
    };
    expect(decodeFrame(JSON.stringify(raw))).toEqual({ type: 'acp-tool-result', id: 'run1', request: 2, output: 'done' });
  });
});

describe('mcp call and result codec', () => {
  const call = 'call-1';
  const args = '{"path":"notes.txt","limit":10}';
  const text = 'first\nsecond\u{1}';

  it('round-trips a call with its base64 args intact', () => {
    const frame: RemoteFrame = { type: 'mcp-call', call, tool: 'file read', args };
    const encoded = encodeFrame(frame);
    expect(JSON.parse(encoded)).toMatchObject({ args: Buffer.from(args).toString('base64') });
    expect(encoded).not.toContain('\n');
    expect(decodeFrame(encoded)).toEqual(frame);
  });

  it('round-trips a relayed file call carrying its verified launch identity', () => {
    const frame: RemoteFrame = {
      type: 'mcp-call', call, tool: 'open', args, sourceId: 'rpty1', fileTool: true,
    };
    const encoded = encodeFrame(frame);
    expect(JSON.parse(encoded)).toMatchObject({ sourceId: 'rpty1', fileTool: true });
    expect(decodeFrame(encoded)).toEqual(frame);
  });

  it.each([
    ['an empty launch identity', { sourceId: '' }],
    ['a non-string launch identity', { sourceId: 7 }],
    ['a false file-tool kind', { fileTool: false }],
    ['a string file-tool kind', { fileTool: 'yes' }],
  ])('refuses a call carrying %s', (_label, fields) => {
    expect(decodeFrame(JSON.stringify({ type: 'mcp-call', call, tool: 'open', args, ...fields })))
      .toEqual({ error: 'Malformed remote frame "mcp-call".' });
  });

  it.each([true, false])('round-trips a result with isError %s and its base64 text intact', (isError) => {
    const frame: RemoteFrame = { type: 'mcp-result', call, text, isError };
    const encoded = encodeFrame(frame);
    expect(JSON.parse(encoded)).toMatchObject({ text: Buffer.from(text).toString('base64'), isError });
    expect(encoded).not.toContain('\n');
    expect(decodeFrame(encoded)).toEqual(frame);
  });

  it('round-trips an empty result text', () => {
    const frame: RemoteFrame = { type: 'mcp-result', call, text: '', isError: false };
    expect(roundTrip(frame)).toEqual(frame);
  });

  it('round-trips a cancel with its call id plain on the wire', () => {
    const frame: RemoteFrame = { type: 'mcp-cancel', call };
    const encoded = encodeFrame(frame);
    expect(JSON.parse(encoded)).toEqual({ type: 'mcp-cancel', call });
    expect(decodeFrame(encoded)).toEqual(frame);
  });

  it('round-trips a received-result acknowledgement on the existing cancellation frame', () => {
    const frame: RemoteFrame = { type: 'mcp-cancel', call, received: true };
    expect(JSON.parse(encodeFrame(frame))).toEqual(frame);
    expect(roundTrip(frame)).toEqual(frame);
  });

  it('round-trips an empty attach snapshot distinctly from one without metadata', () => {
    expect(roundTrip({ type: 'attach-result', accepted: true, mcpPending: [] }))
      .toEqual({ type: 'attach-result', accepted: true, mcpPending: [] });
    expect(roundTrip({ type: 'attach-result', accepted: true }))
      .toEqual({ type: 'attach-result', accepted: true });
  });

  it.each([{ mcpPending: 'call-1' }, { mcpPending: [''] }, { mcpPending: [5] }])(
    'refuses malformed attach pending metadata $mcpPending', ({ mcpPending }) => {
      expect(decodeFrame(JSON.stringify({ type: 'attach-result', accepted: true, mcpPending })))
        .toEqual({ error: 'Malformed remote frame "attach-result".' });
    },
  );

  it.each([
    ['a call without a correlation id', { type: 'mcp-call', tool: 'file read', args }],
    ['a call without a tool name', { type: 'mcp-call', call, args }],
    ['a call without args', { type: 'mcp-call', call, tool: 'file read' }],
    ['a result without a correlation id', { type: 'mcp-result', text, isError: false }],
    ['a result without text', { type: 'mcp-result', call, isError: false }],
    ['a result without an error flag', { type: 'mcp-result', call, text }],
    ['a result with a non-boolean error flag', { type: 'mcp-result', call, text, isError: 'yes' }],
    ['a cancel without a correlation id', { type: 'mcp-cancel' }],
    ['a cancel with an empty correlation id', { type: 'mcp-cancel', call: '' }],
    ['a cancel with a malformed received flag', { type: 'mcp-cancel', call, received: false }],
  ])('refuses %s as a malformed frame', (_label, record) => {
    expect(decodeFrame(JSON.stringify(record))).toEqual({
      error: expect.stringContaining(`Malformed remote frame "${String(record.type)}"`),
    });
  });
});

describe('acp-turn codec', () => {
  it.each([true, false])('round-trips a start with first: %s and no display on the wire', (first) => {
    const frame: RemoteFrame = { type: 'acp-turn', id: 'run1', phase: 'start', first };
    const encoded = encodeFrame(frame);
    expect(JSON.parse(encoded)).toEqual(frame);
    expect(decodeFrame(encoded)).toEqual(frame);
  });

  it('round-trips an end holding a newline and a control byte, base64 on the wire', () => {
    const display = 'first\nsecond\u{1}';
    const frame: RemoteFrame = { type: 'acp-turn', id: 'run1', phase: 'end', display };
    const encoded = encodeFrame(frame);
    expect(JSON.parse(encoded)).toEqual({ ...frame, display: Buffer.from(display).toString('base64') });
    expect(decodeFrame(encoded)).toEqual(frame);
  });

  it('round-trips an empty display with no first on the wire', () => {
    const frame: RemoteFrame = { type: 'acp-turn', id: 'run1', phase: 'end', display: '' };
    const encoded = encodeFrame(frame);
    expect(JSON.parse(encoded)).toEqual(frame);
    expect(decodeFrame(encoded)).toEqual(frame);
  });

  it.each([
    ['unknown phase', { type: 'acp-turn', id: 'run1', phase: 'middle' }],
    ['missing phase', { type: 'acp-turn', id: 'run1' }],
    ['start without first', { type: 'acp-turn', id: 'run1', phase: 'start' }],
    ['start with a non-boolean first', { type: 'acp-turn', id: 'run1', phase: 'start', first: 'yes' }],
    ['end without display', { type: 'acp-turn', id: 'run1', phase: 'end' }],
    ['end with a non-string display', { type: 'acp-turn', id: 'run1', phase: 'end', display: 1 }],
    ['missing id', { type: 'acp-turn', phase: 'start', first: true }],
    ['empty id', { type: 'acp-turn', id: '', phase: 'start', first: true }],
  ])('refuses a malformed acp-turn frame: %s', (_label, record) => {
    expect(decodeFrame(JSON.stringify(record))).toEqual({ error: 'Malformed remote frame "acp-turn".' });
  });

  it('drops undeclared phase fields', () => {
    const start = { type: 'acp-turn', id: 'run1', phase: 'start', first: false, display: 'drop' };
    expect(decodeFrame(JSON.stringify(start)))
      .toEqual({ type: 'acp-turn', id: 'run1', phase: 'start', first: false });
    const end = {
      type: 'acp-turn', id: 'run1', phase: 'end', display: Buffer.from('done').toString('base64'), first: true,
    };
    expect(decodeFrame(JSON.stringify(end)))
      .toEqual({ type: 'acp-turn', id: 'run1', phase: 'end', display: 'done' });
  });
});

describe('acp-run-end codec', () => {
  it.each(['answered', 'capped', 'cancelled'] as const)('round-trips the end reason %s', (reason) => {
    const frame: RemoteFrame = { type: 'acp-run-end', id: 'run1', reason };
    expect(roundTrip(frame)).toEqual(frame);
  });

  it.each([
    ['unknown reason', { type: 'acp-run-end', id: 'run1', reason: 'ended' }],
    ['missing reason', { type: 'acp-run-end', id: 'run1' }],
    ['non-string reason', { type: 'acp-run-end', id: 'run1', reason: 1 }],
    ['missing id', { type: 'acp-run-end', reason: 'answered' }],
    ['empty id', { type: 'acp-run-end', id: '', reason: 'answered' }],
  ])('refuses an acp-run-end frame with %s', (_label, record) => {
    expect(decodeFrame(JSON.stringify(record))).toEqual({ error: 'Malformed remote frame "acp-run-end".' });
  });
});

describe('acp-tool-request codec', () => {
  it('round-trips request 0 and a command holding a newline and a control byte, base64 on the wire', () => {
    const command = 'file read\nnotes.txt\u{1}';
    const frame: RemoteFrame = { type: 'acp-tool-request', id: 'racp1', request: 0, command };
    const encoded = encodeFrame(frame);
    expect(JSON.parse(encoded)).toMatchObject({ command: Buffer.from(command).toString('base64') });
    expect(decodeFrame(encoded)).toEqual(frame);
  });

  it.each([
    ['missing id', { request: 0, command: 'ls' }],
    ['empty id', { id: '', request: 0, command: 'ls' }],
    ['missing request', { id: 'racp1', command: 'ls' }],
    ['negative request', { id: 'racp1', request: -1, command: 'ls' }],
    ['fractional request', { id: 'racp1', request: 1.5, command: 'ls' }],
    ['non-numeric request', { id: 'racp1', request: '0', command: 'ls' }],
    ['missing command', { id: 'racp1', request: 0 }],
    ['empty command', { id: 'racp1', request: 0, command: '' }],
    ['non-string command', { id: 'racp1', request: 0, command: 1 }],
  ])('refuses an acp-tool-request frame with %s', (_label, fields) => {
    expect(decodeFrame(JSON.stringify({ type: 'acp-tool-request', ...fields })))
      .toEqual({ error: 'Malformed remote frame "acp-tool-request".' });
  });

  it('drops undeclared fields', () => {
    const raw = {
      type: 'acp-tool-request', id: 'racp1', request: 2,
      command: Buffer.from('ls').toString('base64'), workspace: true, extra: 'drop',
    };
    expect(decodeFrame(JSON.stringify(raw))).toEqual({ type: 'acp-tool-request', id: 'racp1', request: 2, command: 'ls' });
  });
});

describe('acp-tool-step codec', () => {
  it('round-trips a workspace run with a multi-line result, both fields base64 on the wire', () => {
    const command = 'file read\nnotes.txt';
    const result = 'first\nsecond';
    const frame: RemoteFrame = { type: 'acp-tool-step', id: 'racp1', command, result, workspace: true };
    const encoded = encodeFrame(frame);
    expect(JSON.parse(encoded)).toMatchObject({
      command: Buffer.from(command).toString('base64'),
      result: Buffer.from(result).toString('base64'),
    });
    expect(decodeFrame(encoded)).toEqual(frame);
  });

  it('round-trips an empty result with workspace: true', () => {
    const frame: RemoteFrame = { type: 'acp-tool-step', id: 'racp1', command: 'file read', result: '', workspace: true };
    expect(roundTrip(frame)).toEqual(frame);
  });

  it('round-trips a refusal with workspace: false and no refused flag', () => {
    const frame: RemoteFrame = {
      type: 'acp-tool-step', id: 'racp1', command: 'db query', result: 'command not granted', workspace: false,
    };
    expect(roundTrip(frame)).toEqual(frame);
  });

  it('round-trips a disabled refusal and keeps the flag on the wire', () => {
    const frame: RemoteFrame = {
      type: 'acp-tool-step', id: 'racp1', command: 'db query', result: 'tools are off', workspace: false, refused: 'disabled',
    };
    const encoded = encodeFrame(frame);
    expect(JSON.parse(encoded)).toMatchObject({ refused: 'disabled' });
    expect(decodeFrame(encoded)).toEqual(frame);
  });

  it.each([
    ['missing id', { command: 'ls', result: '', workspace: true }],
    ['empty id', { id: '', command: 'ls', result: '', workspace: true }],
    ['missing command', { id: 'racp1', result: '', workspace: true }],
    ['empty command', { id: 'racp1', command: '', result: '', workspace: true }],
    ['non-string command', { id: 'racp1', command: 1, result: '', workspace: true }],
    ['missing result', { id: 'racp1', command: 'ls', workspace: true }],
    ['non-string result', { id: 'racp1', command: 'ls', result: 1, workspace: true }],
    ['missing workspace', { id: 'racp1', command: 'ls', result: '' }],
    ['non-boolean workspace', { id: 'racp1', command: 'ls', result: '', workspace: 'yes' }],
    ['unknown refused flag', { id: 'racp1', command: 'ls', result: '', workspace: false, refused: 'blocked' }],
    ['refused alongside a workspace run', { id: 'racp1', command: 'ls', result: '', workspace: true, refused: 'disabled' }],
  ])('refuses an acp-tool-step frame with %s', (_label, fields) => {
    expect(decodeFrame(JSON.stringify({ type: 'acp-tool-step', ...fields })))
      .toEqual({ error: 'Malformed remote frame "acp-tool-step".' });
  });

  it('drops undeclared fields', () => {
    const raw = {
      type: 'acp-tool-step', id: 'racp1', command: Buffer.from('ls').toString('base64'),
      result: Buffer.from('done').toString('base64'), workspace: false, request: 3, extra: 'drop',
    };
    expect(decodeFrame(JSON.stringify(raw)))
      .toEqual({ type: 'acp-tool-step', id: 'racp1', command: 'ls', result: 'done', workspace: false });
  });
});

describe('run-clone codec', () => {
  it.each(['create', 'release'] as const)('round-trips a %s request with its label plain on the wire', (action) => {
    const frame: RemoteFrame = { type: 'run-clone', id: 'r1', action, label: ' sub/+agent =🌍 ' };
    const encoded = encodeFrame(frame);
    expect(JSON.parse(encoded)).toMatchObject({ label: frame.label });
    expect(decodeFrame(encoded)).toEqual(frame);
  });

  it('round-trips a directory, an id-only and an error result', () => {
    for (const frame of [
      { type: 'run-clone-result', id: 'r1', dir: '/srv/ws/ sub/+run ' },
      { type: 'run-clone-result', id: 'r2' },
      { type: 'run-clone-result', id: 'r3', error: 'clone refused — 🌍' },
    ] as const) expect(roundTrip(frame)).toEqual(frame);
  });

  it.each([
    ['missing id', { action: 'create', label: 'run1' }],
    ['empty id', { id: '', action: 'create', label: 'run1' }],
    ['null id', { id: null, action: 'create', label: 'run1' }],
    ['non-string id', { id: 7, action: 'create', label: 'run1' }],
    ['missing action', { id: 'r1', label: 'run1' }],
    ['empty action', { id: 'r1', action: '', label: 'run1' }],
    ['invalid action', { id: 'r1', action: 'delete', label: 'run1' }],
    ['null action', { id: 'r1', action: null, label: 'run1' }],
    ['non-string action', { id: 'r1', action: 1, label: 'run1' }],
    ['missing label', { id: 'r1', action: 'create' }],
    ['empty label', { id: 'r1', action: 'create', label: '' }],
    ['null label', { id: 'r1', action: 'create', label: null }],
    ['non-string label', { id: 'r1', action: 'create', label: 7 }],
  ])('refuses a request with %s', (_name, fields) => {
    expect(decodeFrame(JSON.stringify({ type: 'run-clone', ...fields })))
      .toEqual({ error: 'Malformed remote frame "run-clone".' });
  });

  it.each([
    ['missing id', {}],
    ['empty id', { id: '' }],
    ['null id', { id: null }],
    ['non-string id', { id: 7 }],
    ['empty dir', { id: 'r1', dir: '' }],
    ['null dir', { id: 'r1', dir: null }],
    ['non-string dir', { id: 'r1', dir: 7 }],
    ['empty error', { id: 'r1', error: '' }],
    ['null error', { id: 'r1', error: null }],
    ['non-string error', { id: 'r1', error: 7 }],
    ['directory and error', { id: 'r1', dir: '/srv/ws/run1', error: 'denied' }],
  ])('refuses a result with %s', (_name, fields) => {
    expect(decodeFrame(JSON.stringify({ type: 'run-clone-result', ...fields })))
      .toEqual({ error: 'Malformed remote frame "run-clone-result".' });
  });

  it('drops undeclared fields from a request and a result', () => {
    expect(decodeFrame(JSON.stringify({
      type: 'run-clone', id: 'r1', action: 'create', label: 'run1', dir: 'drop', extra: 'drop',
    }))).toEqual({ type: 'run-clone', id: 'r1', action: 'create', label: 'run1' });
    expect(decodeFrame(JSON.stringify({
      type: 'run-clone-result', id: 'r1', dir: '/srv/ws/run1', action: 'drop', extra: 'drop',
    }))).toEqual({ type: 'run-clone-result', id: 'r1', dir: '/srv/ws/run1' });
  });
});

describe('child projection codec', () => {
  const created: RemoteFrame = {
    type: 'child-created', id: 'r1', runId: 'run-1', title: 'Delegated child', harness: 'opencode', caller: 'build',
  };

  it('round-trips every lifecycle edge and terminal status', () => {
    for (const state of ['started', 'blocked', 'resumed'] as const) {
      const frame: RemoteFrame = { type: 'child-state', id: 'r1', runId: 'run-1', state };
      expect(roundTrip(frame)).toEqual(frame);
    }
    for (const status of ['completed', 'failed', 'cancelled', 'timed_out'] as const) {
      const frame: RemoteFrame = { type: 'child-closed', id: 'r1', runId: 'run-1', status };
      expect(roundTrip(frame)).toEqual(frame);
    }
  });

  it('round-trips a child-created frame carrying the launch model and effort', () => {
    const frame: RemoteFrame = {
      ...created, model: 'opencode-go/deepseek-v4-pro', effort: 'high',
    };
    expect(roundTrip(frame)).toEqual(frame);
  });

  it('round-trips a child-created frame carrying the launch role', () => {
    const frame: RemoteFrame = { ...created, model: 'opus', effort: 'high', role: 'Planning' };
    expect(roundTrip(frame)).toEqual(frame);
  });

  it('round-trips a child-created frame carrying the five launch flags', () => {
    const frame: RemoteFrame = {
      ...created, autoApprove: true, autoResume: false, browser: true, mcp: true, memory: true,
    };
    expect(roundTrip(frame)).toEqual(frame);
  });

  it('round-trips a child-created frame carrying the keep-alive setting', () => {
    const frame: RemoteFrame = { ...created, keepAlive: { minutes: 50, limitMinutes: 240 } };
    const decoded = roundTrip(frame);
    expect(decoded).toEqual(frame);
    const decodedCreated = decoded as Extract<RemoteFrame, { type: 'child-created' }>;
    expect(decodedCreated.keepAlive).not.toBe((frame as Extract<RemoteFrame, { type: 'child-created' }>).keepAlive);
  });

  it('round-trips a child-created frame carrying the run-clone directory', () => {
    const frame: RemoteFrame = { ...created, directory: '/srv/.janissary/workspace/run-1' };
    expect(roundTrip(frame)).toEqual(frame);
  });

  it('keeps every child option including false flags and drops unrelated spawn fields', () => {
    const frame = {
      ...created, model: 'opus', effort: 'high', role: 'Planning', directory: '/remote/run-1',
      keepAlive: { minutes: 5, limitMinutes: 20 },
      autoApprove: false, autoResume: true, browser: false, mcp: true, memory: false,
    };
    const raw = { ...frame, command: 'opencode', cwd: '/other', mcpScope: 'private', label: 'local' };
    expect(decodeFrame(JSON.stringify(raw))).toStrictEqual(frame);
    expect(roundTrip(created)).toStrictEqual(created);
  });

  it('carries only the projection fields, never progress, question, or answer text', () => {
    const keys = (frame: RemoteFrame) => Object.keys(JSON.parse(encodeFrame(frame)) as Record<string, unknown>).toSorted((a, b) => a.localeCompare(b));
    expect(keys(created)).toEqual(['caller', 'harness', 'id', 'runId', 'title', 'type']);
    expect(keys({ type: 'child-state', id: 'r1', runId: 'run-1', state: 'blocked' })).toEqual(['id', 'runId', 'state', 'type']);
    expect(keys({ type: 'child-closed', id: 'r1', runId: 'run-1', status: 'failed' })).toEqual(['id', 'runId', 'status', 'type']);
  });

  it.each([
    ['child-created without a process id', { type: 'child-created', runId: 'run-1', title: 't', harness: 'opencode', caller: 'build' }],
    ['child-created with an empty title', { type: 'child-created', id: 'r1', runId: 'run-1', title: '', harness: 'opencode', caller: 'build' }],
    ['child-created with an empty harness', { type: 'child-created', id: 'r1', runId: 'run-1', title: 't', harness: '', caller: 'build' }],
    ['child-created with an empty run id', { type: 'child-created', id: 'r1', runId: '', title: 't', harness: 'opencode', caller: 'build' }],
    ['child-created without a caller', { type: 'child-created', id: 'r1', runId: 'run-1', title: 't', harness: 'opencode' }],
    ['child-created with an empty model', { type: 'child-created', id: 'r1', runId: 'run-1', title: 't', harness: 'opencode', caller: 'build', model: '' }],
    ['child-created with a non-string effort', { type: 'child-created', id: 'r1', runId: 'run-1', title: 't', harness: 'opencode', caller: 'build', effort: true }],
    ['child-created with an empty role', { type: 'child-created', id: 'r1', runId: 'run-1', title: 't', harness: 'opencode', caller: 'build', role: '' }],
    ['child-created with a non-string role', { type: 'child-created', id: 'r1', runId: 'run-1', title: 't', harness: 'opencode', caller: 'build', role: 7 }],
    ['child-created with an empty directory', { type: 'child-created', id: 'r1', runId: 'run-1', title: 't', harness: 'opencode', caller: 'build', directory: '' }],
    ['child-created with a non-string directory', { type: 'child-created', id: 'r1', runId: 'run-1', title: 't', harness: 'opencode', caller: 'build', directory: 7 }],
    ['child-created with a non-boolean autoApprove flag', { type: 'child-created', id: 'r1', runId: 'run-1', title: 't', harness: 'opencode', caller: 'build', autoApprove: 'yes' }],
    ['child-created with a non-boolean memory flag', { type: 'child-created', id: 'r1', runId: 'run-1', title: 't', harness: 'opencode', caller: 'build', memory: 1 }],
    ['child-created with a malformed keep-alive setting', { type: 'child-created', id: 'r1', runId: 'run-1', title: 't', harness: 'opencode', caller: 'build', keepAlive: { minutes: '50' } }],
    ['child-state without a run id', { type: 'child-state', id: 'r1', state: 'started' }],
    ['child-state with an unknown edge', { type: 'child-state', id: 'r1', runId: 'run-1', state: 'progress' }],
    ['child-state carrying a terminal status', { type: 'child-state', id: 'r1', runId: 'run-1', state: 'completed' }],
    ['child-closed with an unknown status', { type: 'child-closed', id: 'r1', runId: 'run-1', status: 'running' }],
    ['child-closed without a process id', { type: 'child-closed', runId: 'run-1', status: 'completed' }],
  ])('refuses %s as a malformed frame', (_name, record) => {
    expect(decodeFrame(JSON.stringify(record))).toEqual({ error: expect.stringContaining('Malformed remote frame') });
  });
});

describe('frame codec', () => {
  it('ties filesystem request arguments to their operation', () => {
    const request: ClientFrame = {
      type: 'filesystem-request', session: 'files1', request: 'q1',
      operation: 'read-directory', args: { path: 'src' },
    };
    expect(roundTrip(request)).toEqual(request);

    // @ts-expect-error `read-directory` requires `path`; `paths` belongs to `stat`.
    const mismatched: ClientFrame = {
      type: 'filesystem-request', session: 'files1', request: 'q2',
      operation: 'read-directory', args: { paths: ['src'] },
    };
    void mismatched;
  });

  it('round-trips a declared read operation request and its finished-text reply', () => {
    const request: ClientFrame = {
      type: 'filesystem-request', session: 'files1', request: 'q1',
      operation: 'stat-path', args: { path: 'src/index.ts' },
    };
    expect(roundTrip(request)).toEqual(request);

    const reply: RemoteFrame = {
      type: 'filesystem-reply', session: 'files1', request: 'q1',
      result: { text: 'src/index.ts  1.2 KB  file' },
    };
    expect(roundTrip(reply)).toEqual(reply);
  });

  describe('grep-files', () => {
    const args = {
      pattern: 'TODO', include: 'src/**', exclude: '**/*.test.ts',
      literal: false, word: false, caseSensitive: false, limit: 100,
    };
    const request = (extra: Record<string, unknown> = {}): ClientFrame => ({
      type: 'filesystem-request', session: 'files1', request: 'q1', operation: 'grep-files',
      args: { ...args, ...extra },
    });
    const decodedArgs = (argsValue: Record<string, unknown>) => {
      const decoded = decodeFrame(JSON.stringify({
        type: 'filesystem-request', session: 'files1', request: 'q1', operation: 'grep-files', args: argsValue,
      }));
      expect(decoded).toMatchObject({ type: 'filesystem-request', operation: 'grep-files' });
      return (decoded as Extract<ClientFrame, { type: 'filesystem-request' }>).args;
    };

    it('decodes an omitted path as a present undefined property', () => {
      const decoded = decodedArgs(args);

      expect(decoded).toMatchObject(args);
      expect(Object.hasOwn(decoded, 'path')).toBe(true);
      expect((decoded as { path?: string }).path).toBeUndefined();
    });

    it('keeps an empty path and every string field unchanged', () => {
      expect(roundTrip(request({ path: '' }))).toEqual(request({ path: '' }));
      expect(decodedArgs({ ...args, path: '' })).toMatchObject({ ...args, path: '' });
    });

    it('keeps an ordinary path and explicit false switches', () => {
      const frame = request({ path: 'src/file-grep' });
      expect(roundTrip(frame)).toEqual(frame);
      expect(decodedArgs({ ...args, path: 'src/file-grep' }))
        .toMatchObject({ ...args, path: 'src/file-grep', literal: false, word: false, caseSensitive: false });
    });

    it.each([
      ['a missing required switch', (() => { const copy: Record<string, unknown> = { ...args }; delete copy.word; return copy; })()],
      ['a nonstring path', { ...args, path: 3 }],
      ['an invalid numeric limit', { ...args, limit: 0 }],
    ])('refuses grep-files arguments with %s', (_label, value) => {
      expect(decodeFrame(JSON.stringify({
        type: 'filesystem-request', session: 'files1', request: 'q1', operation: 'grep-files', args: value,
      }))).toEqual({ error: 'Malformed remote frame "filesystem-request".' });
    });
  });

  it.each([
    { type: 'attach', session: '12345678-1234-1234-1234-123456789abc' },
    { type: 'attach', session: '12345678-1234-1234-1234-123456789abc', restore: true },
    { type: 'attach', session: '12345678-1234-1234-1234-123456789abc', restore: false },
    { type: 'attach', session: '12345678-1234-1234-1234-123456789abc', restore: true, terminate: true },
    { type: 'attach-result', accepted: true },
    { type: 'attach-result', accepted: false },
    { type: 'workspace-ready', dir: '/remote/ws', home: '/home/remote' },
  ] as const)('round-trips the $type frame', (frame) => { expect(roundTrip(frame)).toEqual(frame); });

  it.each([
    { type: 'attach', session: '../../elsewhere' }, { type: 'attach' },
    { type: 'attach', session: '12345678-1234-1234-1234-123456789abc', restore: 'true' },
    { type: 'attach', session: '12345678-1234-1234-1234-123456789abc', terminate: false },
    { type: 'attach', session: '12345678-1234-1234-1234-123456789abc', terminate: 'true' },
    { type: 'attach-result', accepted: 'true' }, { type: 'attach-result' },
  ])('rejects malformed attachment %j', (frame) => {
    expect(decodeFrame(JSON.stringify(frame))).toEqual({ error: expect.stringContaining('Malformed') });
  });
  // The two rejections are not the same fact. A line that is not a JSON object came off the far
  // side's stderr, which `ssh -t` folds into this stream; a JSON object the union does not admit is
  // the two ends disagreeing about the contract.
  it.each([
    "Unhandled pty write error [Error: EIO: i/o error, write] { errno: -5, code: 'EIO' }",
    'Warning: Permanently added devbox to the list of known hosts.',
    '"a bare json string"',
    '[1, 2, 3]',
    '',
  ])('marks far-side output as stray: %s', (line) => {
    expect(decodeFrame(line)).toMatchObject({ stray: true });
  });

  it('round-trips every client frame', () => {
    const frames: RemoteFrame[] = [
      {
        type: 'provision',
        label: 'claude',
        tokens: {
          github: 'github_pat_scoped',
          claude: 'sk-ant-oat01-scoped',
          opencode: 'oc_live_scoped',
          gemini: 'AIzaSyScoped',
          tavily: 'tvly_scoped',
          tinyfish: 'tinyfish_scoped',
          elevenlabs: 'elevenlabs_scoped',
        },
        identity: { name: 'Ada Lovelace', email: 'ada@example.com' },
      },
      {
        type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty', harness: 'claude',
        cols: 100, rows: 40, agentName: 'joined', autoApprove: true,
      },
      { type: 'input', id: 'r1', data: 'hello' },
      { type: 'resize', id: 'r1', cols: 120, rows: 50 },
      { type: 'kill', id: 'r1' },
      { type: 'capture-request', session: '12345678-1234-1234-1234-123456789abc', id: 'r1', request: 'q1' },
      { type: 'filesystem-open', session: 'files1' },
      { type: 'filesystem-open', session: 'files-child', root: '/remote/run-1' },
      { type: 'filesystem-close', session: 'files1' },
      { type: 'filesystem-request', session: 'files1', request: 'q1', operation: 'read-directory', args: { path: 'src' } },
      { type: 'filesystem-request', session: 'files1', request: 'q2', operation: 'write-file', args: { path: 'notes.txt', content: 'aMOpbGxvCndvcmxk', expectedHash: 'baseline' } },
      {
        type: 'filesystem-request', session: 'files1', request: 'q3', operation: 'replay',
        args: {
          undoStack: [{ entries: [{ from: 'a', to: 'dest/a' }] }], redoStack: [],
          direction: 'undo', overwrite: false, skipConflicts: false,
        },
      },
      {
        type: 'filesystem-request', session: 'files1', request: 'q4', operation: 'web-search',
        args: { query: 'vitest', numResults: 10, maxChars: 10_000, depth: 'basic', provider: 'auto' },
      },
      {
        type: 'filesystem-request', session: 'files1', request: 'q5', operation: 'web-fetch',
        args: { url: 'https://example.com/page', format: 'markdown', timeoutSeconds: 30, maxChars: 10_000, offset: 0, provider: 'auto' },
      },
      {
        type: 'filesystem-request', session: 'files1', request: 'q6', operation: 'tts',
        args: { kind: 'text', text: 'Hello from the remote', provider: 'auto', voice: { name: 'George' }, format: 'mp3', play: false },
      },
      {
        type: 'acp-open', id: 'racp1', command: 'opencode', args: ['acp'],
        env: { OPENCODE_CONFIG_CONTENT: '{"model":"google/gemini-3.1-flash-lite"}' }, offline: false,
      },
      { type: 'acp-close', id: 'racp1' },
      { type: 'acp-cancel', id: 'racp1' },
      { type: 'run-clone', id: 'r1', action: 'create', label: 'subagent-run1' },
      { type: 'run-clone', id: 'r2', action: 'release', label: 'subagent-run1' },
    ];
    for (const frame of frames) expect(roundTrip(frame)).toEqual(frame);
  });

  it('round-trips every server frame', () => {
    const frames: RemoteFrame[] = [
      { type: 'workspace-ready', dir: '/srv/proj/.janissary/workspace/claude' },
      {
        type: 'workspace-ready', dir: '/srv/proj/.janissary/workspace/claude', notice: 'isolation on',
        cleaned: '/srv/proj/.janissary/workspace/claude',
      },
      { type: 'workspace-ready', dir: '/srv/proj/.janissary/workspace/claude', elapsedMs: 4210.5 },
      { type: 'workspace-ready', dir: '/srv/proj/.janissary/workspace/claude', elapsedMs: 0 },
      { type: 'workspace-failed', message: 'no origin' },
      { type: 'name-in-use', label: 'claude' },
      { type: 'name-in-use', label: 'claude', path: '/srv/proj/.janissary/workspace/claude', reason: 'EACCES: permission denied' },
      { type: 'output', id: 'r1', data: 'done' },
      { type: 'exit', id: 'r1', exitCode: 0 },
      { type: 'transcript', blocks: ['first', 'second'] },
      { type: 'transcript', id: 'child1', blocks: ['child line'] },
      {
        type: 'shell-history', id: 'agent',
        runs: [
          { source: 'input', text: '{ :; ls\n} 2>&1; echo "__JS_END_3_1__"\n' },
          { source: 'output', text: 'web\n__JS_END_3_1__\n' },
        ],
      },
      { type: 'shell-history', id: 'agent', runs: [] },
      { type: 'gate-event', id: 'r1', message: 'Auto-approved a permission prompt', capturedAt: 1_700_000_000_000, capture: 'the screen text' },
      { type: 'gate-event', id: 'r1', message: 'Auto-approve could not clear the permission prompt; standing down', capturedAt: 1_700_000_000_000 },
      { type: 'busy-transition', id: 'r1', busy: true, unread: false },
      { type: 'busy-transition', id: 'r1', busy: false, unread: true },
      { type: 'busy-transition', id: 'r1', busy: true, unread: false, keepUnread: true },
      { type: 'resume-event', id: 'r1', reset: { kind: 'at', time: { hour: 13, minute: 20 } }, capturedAt: 1_700_000_000_000 },
      { type: 'resume-event', id: 'r1', reset: { kind: 'on', month: 6, day: 8, time: { hour: 10, minute: 59 } }, capturedAt: 1_700_000_000_000, capture: 'the screen text' },
      { type: 'resume-event', id: 'r1', reset: { kind: 'in', ms: 3_600_000 }, capturedAt: 1_700_000_000_000 },
      { type: 'resume-ack', id: 'r1' },
      { type: 'resume-cancel', id: 'r1' },
      { type: 'capture-reply', id: 'r1', request: 'q1', text: 'the screen text', capturedAt: 1_700_000_000_000 },
      { type: 'capture-reply', id: 'r1', request: 'q1' },
      { type: 'filesystem-reply', session: 'files1', request: 'q1', result: [] },
      { type: 'filesystem-reply', session: 'files1', request: 'q2', result: { content: 'aMOpbGxvCndvcmxk' } },
      { type: 'filesystem-event', session: 'files1', path: 'src' },
      { type: 'acp-ready', id: 'racp1', sandboxed: true },
      { type: 'acp-ready', id: 'racp1', sandboxed: false, sessionId: 'provider-abc' },
      { type: 'acp-session-started', id: 'racp1', sessionId: 'provider-abc' },
      { type: 'acp-chunk', id: 'racp1', text: 'partial reply' },
      { type: 'acp-error', id: 'racp1', message: 'rate limited', fatal: false },
      { type: 'acp-error', id: 'racp1', message: 'ACP agent exited.', fatal: true },
      { type: 'run-clone-result', id: 'r1', dir: '/srv/proj/.janissary/workspace/subagent-run1' },
      { type: 'run-clone-result', id: 'r2' },
      { type: 'run-clone-result', id: 'r3', error: 'No remote workspace has been provisioned.' },
      { type: 'child-created', id: 'r1', runId: 'run-1', title: 'Delegated child', harness: 'opencode', caller: 'build' },
      { type: 'child-state', id: 'r1', runId: 'run-1', state: 'blocked' },
      { type: 'child-closed', id: 'r1', runId: 'run-1', status: 'timed_out' },
    ];
    for (const frame of frames) expect(roundTrip(frame)).toEqual(frame);
  });

  // The provider id is opaque: no trimming, prefixing, or base64 the way payload text gets.
  it('preserves an id-bearing frame exactly, with its session id plain on the wire', () => {
    const sessionId = ' Ses/+sion =🌍 ';
    const frame: RemoteFrame = { type: 'acp-session-started', id: 'racp1', sessionId };
    const encoded = encodeFrame(frame);
    expect(JSON.parse(encoded)).toMatchObject({ sessionId });
    expect(decodeFrame(encoded)).toEqual(frame);
    expect(roundTrip({ type: 'acp-ready', id: 'racp1', sandboxed: true, sessionId }))
      .toEqual({ type: 'acp-ready', id: 'racp1', sandboxed: true, sessionId });
  });

  it('drops undeclared fields from both id-bearing frames', () => {
    expect(decodeFrame(JSON.stringify({
      type: 'acp-session-started', id: 'racp1', sessionId: 'provider-abc', sandboxed: true, extra: 'drop',
    }))).toEqual({ type: 'acp-session-started', id: 'racp1', sessionId: 'provider-abc' });
    expect(decodeFrame(JSON.stringify({
      type: 'acp-ready', id: 'racp1', sandboxed: true, sessionId: 'provider-abc', extra: 'drop',
    }))).toEqual({ type: 'acp-ready', id: 'racp1', sandboxed: true, sessionId: 'provider-abc' });
  });

  it('accepts a ready frame that omits its optional session id', () => {
    expect(decodeFrame(JSON.stringify({ type: 'acp-ready', id: 'racp1', sandboxed: true })))
      .toEqual({ type: 'acp-ready', id: 'racp1', sandboxed: true });
  });

  it('carries a reply chunk through the base64 path intact', () => {
    const text = '# heading\n\n```js\nconst x = `tick`;\n```\n\nnaïve — 🌍\n{"type":"kill"}';
    expect(roundTrip({ type: 'acp-chunk', id: 'racp1', text })).toEqual({ type: 'acp-chunk', id: 'racp1', text });
    expect(encodeFrame({ type: 'acp-chunk', id: 'racp1', text })).not.toContain('\n');
  });

  // Ordinary, not a fault: an agent can stream an empty chunk, and refusing one would fail the
  // channel over nothing. An empty *prompt* never reaches the wire — `AcpManager.run` refuses it.
  it('accepts an empty reply chunk', () => {
    expect(roundTrip({ type: 'acp-chunk', id: 'racp1', text: '' }))
      .toEqual({ type: 'acp-chunk', id: 'racp1', text: '' });
  });

  it('accepts an acp-open carrying no env and no offline flag', () => {
    const frame: RemoteFrame = { type: 'acp-open', id: 'racp1', command: 'opencode', args: [] };
    expect(roundTrip(frame)).toEqual(frame);
  });

  it('accepts an acp-open carrying empty session options', () => {
    const frame: RemoteFrame = { type: 'acp-open', id: 'racp1', command: 'opencode', args: [], sessionMeta: {} };
    expect(roundTrip(frame)).toEqual(frame);
  });

  describe('workspace selectors on request frames', () => {
    const requests = [
      ['agent-resolve', { type: 'agent-resolve', id: 'run1', task: 'fix.md', skills: [] }],
      ['acp-open', { type: 'acp-open', id: 'racp1', command: 'opencode', args: [] }],
    ] as const;
    const malformedSelectors = [
      ['an empty string', ''],
      ['null', null],
      ['a number', 7],
      ['a boolean', true],
      ['an array', []],
      ['an object', {}],
    ] as const;

    it.each(requests)('decodes %s with the selector omitted', (_type, frame) => {
      expect(decodeFrame(JSON.stringify(frame))).toEqual(frame);
      expect(roundTrip(frame)).toEqual(frame);
    });

    it.each(requests)('decodes %s with an exact selected label', (_type, frame) => {
      const selected = { ...frame, workspace: 'agent-run1' };
      expect(decodeFrame(JSON.stringify(selected))).toEqual(selected);
      expect(roundTrip(selected)).toEqual(selected);
    });

    it.each(requests)('preserves a path-shaped %s selector exactly', (_type, frame) => {
      const selected = { ...frame, workspace: ' ../clone/./agent run 1 ' };
      expect(encodeFrame(selected)).toContain(' ../clone/./agent run 1 ');
      expect(decodeFrame(JSON.stringify(selected))).toEqual(selected);
      expect(roundTrip(selected)).toEqual(selected);
    });

    it.each(malformedSelectors)('refuses %s as an agent-resolve selector', (_label, workspace) => {
      expect(decodeFrame(JSON.stringify({
        type: 'agent-resolve', id: 'run1', task: 'fix.md', skills: [], workspace,
      }))).toEqual({ error: 'Malformed remote frame "agent-resolve".' });
    });

    it.each(malformedSelectors)('refuses %s as an acp-open selector', (_label, workspace) => {
      expect(decodeFrame(JSON.stringify({
        type: 'acp-open', id: 'racp1', command: 'opencode', args: [], workspace,
      }))).toEqual({ error: 'Malformed remote frame "acp-open".' });
    });

    it('strips undeclared fields while keeping an admitted selector', () => {
      expect(decodeFrame(JSON.stringify({
        type: 'agent-resolve', id: 'run1', task: 'fix.md', skills: [], workspace: 'agent-run1', extra: 'drop',
      }))).toEqual({ type: 'agent-resolve', id: 'run1', task: 'fix.md', skills: [], workspace: 'agent-run1' });
      expect(decodeFrame(JSON.stringify({
        type: 'acp-open', id: 'racp1', command: 'opencode', args: [], workspace: 'agent-run1', extra: 'drop',
      }))).toEqual({ type: 'acp-open', id: 'racp1', command: 'opencode', args: [], workspace: 'agent-run1' });
    });
  });

  // Base64 is the whole reason the payload can't be mistaken for framing.
  it('carries terminal control bytes and embedded newlines through intact', () => {
    const data = '[2J[H first\nsecond\r\n{"type":"kill"}\n';
    expect(roundTrip({ type: 'output', id: 'r1', data })).toEqual({ type: 'output', id: 'r1', data });
  });

  it('never lets an encoded frame contain a newline of its own', () => {
    const encoded = encodeFrame({ type: 'output', id: 'r1', data: 'one\ntwo\nthree' });
    expect(encoded).not.toContain('\n');
  });

  it('carries a multi-line transcript block through intact', () => {
    const blocks = ['# heading\n\nbody line\n', 'second\nblock'];
    expect(roundTrip({ type: 'transcript', blocks })).toEqual({ type: 'transcript', blocks });
  });

  it('carries an optional transcript diagnostic beside the transcript blocks', () => {
    const frame: RemoteFrame = { type: 'transcript', blocks: ['previous line'], error: 'no such column: data' };
    expect(roundTrip(frame)).toEqual(frame);
    expect(decodeFrame(JSON.stringify({ type: 'transcript', blocks: [], error: 25 })))
      .toEqual({ error: 'Malformed remote frame "transcript".' });
  });

  it('rejects a frame with an unknown type rather than ignoring it', () => {
    expect(decodeFrame(JSON.stringify({ type: 'exec', id: 'r1' }))).toEqual({
      error: expect.stringContaining('Unknown remote frame type "exec"'),
    });
    expect(decodeFrame(JSON.stringify({ type: 'acp-prompt', id: 'racp1', text: 'hi' }))).toEqual({
      error: 'Unknown remote frame type "acp-prompt".',
    });
    expect(decodeFrame(JSON.stringify({ type: 'acp-end', id: 'racp1', stopReason: 'end_turn' }))).toEqual({
      error: 'Unknown remote frame type "acp-end".',
    });
  });

  it('rejects a frame carrying no type at all', () => {
    expect(decodeFrame(JSON.stringify({ id: 'r1' }))).toEqual({
      error: expect.stringContaining('Unknown remote frame type'),
    });
  });

  it('rejects workspace-ready with a non-string remote home', () => {
    expect(decodeFrame(JSON.stringify({ type: 'workspace-ready', dir: '/remote/ws', home: 7 })))
      .toEqual({ error: expect.stringContaining('Malformed') });
  });

  it('rejects a line that is not JSON, marking it as the far side\'s own output', () => {
    expect(decodeFrame('not json at all'))
      .toEqual({ error: expect.stringContaining('Malformed remote frame'), stray: true });
  });

  it('rejects a line that is JSON but not an object, marking it the same way', () => {
    expect(decodeFrame('[1,2,3]')).toEqual({ error: expect.stringContaining('Malformed remote frame'), stray: true });
  });

  it.each([
    ['provision without a label', { type: 'provision' }],
    ['provision with an unknown token', { type: 'provision', label: 'agent', tokens: { other: 'secret' } }],
    ['provision with a non-string token', { type: 'provision', label: 'agent', tokens: { github: 42 } }],
    ['provision with a non-object identity', { type: 'provision', label: 'agent', identity: 'Ada Lovelace' }],
    ['provision with an array identity', { type: 'provision', label: 'agent', identity: ['Ada Lovelace'] }],
    ['provision with an unknown identity key', { type: 'provision', label: 'agent', identity: { handle: 'ada' } }],
    ['provision with a non-string identity value', { type: 'provision', label: 'agent', identity: { name: 42 } }],
    ['provision with an empty identity value', { type: 'provision', label: 'agent', identity: { name: '' } }],
    ['provision with a zero depth', { type: 'provision', label: 'agent', depth: 0 }],
    ['provision with a negative depth', { type: 'provision', label: 'agent', depth: -1 }],
    ['provision with a fractional depth', { type: 'provision', label: 'agent', depth: 1.5 }],
    ['provision with a string depth', { type: 'provision', label: 'agent', depth: '1' }],
    ['provision with a non-object catalog', { type: 'provision', label: 'agent', catalog: 'catalog' }],
    ['provision with a catalog record missing an id', { type: 'provision', label: 'agent', catalog: { claude: [{ name: 'x' }] } }],
    ['models-catalog without a catalog', { type: 'models-catalog' }],
    ['spawn without an id', { type: 'spawn', program: 'bash', command: 'bash', mode: 'pty', cols: 80, rows: 24 }],
    ['spawn with an empty program', { type: 'spawn', id: 'r1', program: '', command: 'bash', mode: 'pty', cols: 80, rows: 24 }],
    ['spawn with a non-string command', { type: 'spawn', id: 'r1', program: 'bash', command: 1, mode: 'pty', cols: 80, rows: 24 }],
    ['spawn with an unknown mode', { type: 'spawn', id: 'r1', program: 'bash', command: 'bash', mode: 'tty', cols: 80, rows: 24 }],
    ['spawn with a non-boolean offline flag', { type: 'spawn', id: 'r1', program: 'bash', command: 'bash', mode: 'pty', cols: 80, rows: 24, offline: 'yes' }],
    ['spawn with a non-boolean browser flag', { type: 'spawn', id: 'r1', program: 'bash', command: 'bash', mode: 'pty', cols: 80, rows: 24, browser: 'yes' }],
    ['spawn with a non-boolean autoApprove flag', { type: 'spawn', id: 'r1', program: 'bash', command: 'bash', mode: 'pty', cols: 80, rows: 24, autoApprove: 'yes' }],
    ['spawn with a non-boolean memory flag', { type: 'spawn', id: 'r1', program: 'bash', command: 'bash', mode: 'pty', cols: 80, rows: 24, memory: 'yes' }],
    ['spawn with a malformed keep-alive setting', { type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty', harness: 'claude', cols: 80, rows: 24, keepAlive: { minutes: 10, limitMinutes: 5 } }],
    ['spawn with a non-object keep-alive setting', { type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty', harness: 'claude', cols: 80, rows: 24, keepAlive: '5' }],
    ['spawn with an empty model', { type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty', harness: 'claude', cols: 80, rows: 24, model: '' }],
    ['spawn with a non-string model', { type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty', harness: 'claude', cols: 80, rows: 24, model: 5 }],
    ['spawn with an empty effort', { type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty', harness: 'claude', cols: 80, rows: 24, effort: '' }],
    ['spawn with a non-string effort', { type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty', harness: 'claude', cols: 80, rows: 24, effort: true }],
    ['capture-request without a session', { type: 'capture-request', id: 'r1' }],
    ['capture-request with a malformed session', { type: 'capture-request', session: 'not-a-uuid', id: 'r1' }],
    ['capture-request without an id', { type: 'capture-request', session: '12345678-1234-1234-1234-123456789abc' }],
    ['capture-reply with text but no capturedAt', { type: 'capture-reply', id: 'r1', text: 'x' }],
    ['capture-reply with capturedAt but no text', { type: 'capture-reply', id: 'r1', capturedAt: 1 }],
    ['capture-reply with a non-string text', { type: 'capture-reply', id: 'r1', text: 7, capturedAt: 1 }],
    ['capture-reply with a non-integer capturedAt', { type: 'capture-reply', id: 'r1', text: 'x', capturedAt: 1.5 }],
    ['capture-reply with an out-of-range capturedAt', { type: 'capture-reply', id: 'r1', text: 'x', capturedAt: 1e16 }],
    ['gate-event without an id', { type: 'gate-event', message: 'x', capturedAt: 1 }],
    ['gate-event without a message', { type: 'gate-event', id: 'r1', capturedAt: 1 }],
    ['gate-event without a capturedAt', { type: 'gate-event', id: 'r1', message: 'x' }],
    ['gate-event with a non-integer capturedAt', { type: 'gate-event', id: 'r1', message: 'x', capturedAt: 1.5 }],
    ['gate-event with an out-of-range capturedAt', { type: 'gate-event', id: 'r1', message: 'x', capturedAt: 1e16 }],
    ['gate-event with a non-string capture', { type: 'gate-event', id: 'r1', message: 'x', capturedAt: 1, capture: 7 }],
    ['busy-transition without an id', { type: 'busy-transition', busy: true, unread: false }],
    ['busy-transition with a non-boolean busy flag', { type: 'busy-transition', id: 'r1', busy: 'yes', unread: false }],
    ['busy-transition with a non-boolean unread flag', { type: 'busy-transition', id: 'r1', busy: true, unread: 'no' }],
    ['busy-transition with a false keepUnread marker', { type: 'busy-transition', id: 'r1', busy: true, unread: false, keepUnread: false }],
    ['busy-transition with a non-boolean keepUnread marker', { type: 'busy-transition', id: 'r1', busy: true, unread: false, keepUnread: 'yes' }],
    ['keep-alive-state without an id', { type: 'keep-alive-state', state: 'waiting' }],
    ['keep-alive-state with an empty id', { type: 'keep-alive-state', id: '', state: 'waiting' }],
    ['keep-alive-state with a non-string id', { type: 'keep-alive-state', id: 7, state: 'waiting' }],
    ['keep-alive-state without a state', { type: 'keep-alive-state', id: 'r1' }],
    ['keep-alive-state with an unknown state', { type: 'keep-alive-state', id: 'r1', state: 'running' }],
    ['keep-alive-state with a non-string state', { type: 'keep-alive-state', id: 'r1', state: 7 }],
    ['resume-event without an id', { type: 'resume-event', reset: { kind: 'in', ms: 1 }, capturedAt: 1 }],
    ['resume-event without a reset', { type: 'resume-event', id: 'r1', capturedAt: 1 }],
    ['resume-event with an unknown reset kind', { type: 'resume-event', id: 'r1', reset: { kind: 'soon' }, capturedAt: 1 }],
    ['resume-event with a reset missing its time', { type: 'resume-event', id: 'r1', reset: { kind: 'at' }, capturedAt: 1 }],
    ['resume-event with an hour outside the clock', { type: 'resume-event', id: 'r1', reset: { kind: 'at', time: { hour: 24, minute: 0 } }, capturedAt: 1 }],
    ['resume-event with a negative duration', { type: 'resume-event', id: 'r1', reset: { kind: 'in', ms: -1 }, capturedAt: 1 }],
    ['resume-event without a capturedAt', { type: 'resume-event', id: 'r1', reset: { kind: 'in', ms: 1 } }],
    ['resume-event with a non-string capture', { type: 'resume-event', id: 'r1', reset: { kind: 'in', ms: 1 }, capturedAt: 1, capture: 7 }],
    ['resume-ack without an id', { type: 'resume-ack' }],
    ['resume-cancel without an id', { type: 'resume-cancel' }],
    ['resume-cancel with an empty id', { type: 'resume-cancel', id: '' }],
    ['browser-exited without an id', { type: 'browser-exited' }],
    ['browser-exited with an empty id', { type: 'browser-exited', id: '' }],
    ['browser-exited with an empty message', { type: 'browser-exited', id: 'r1', message: '' }],
    ['browser-exited with a non-string message', { type: 'browser-exited', id: 'r1', message: 7 }],
    ['browser-started without an id', { type: 'browser-started' }],
    ['browser-started with an empty id', { type: 'browser-started', id: '' }],
    ['input without string data', { type: 'input', id: 'r1', data: 1 }],
    ['resize with a zero column count', { type: 'resize', id: 'r1', cols: 0, rows: 24 }],
    ['resize with a fractional row count', { type: 'resize', id: 'r1', cols: 80, rows: 2.5 }],
    ['kill without a string id', { type: 'kill', id: 1 }],
    ['workspace-ready without a directory', { type: 'workspace-ready' }],
    ['workspace-ready with a non-string notice', { type: 'workspace-ready', dir: '/srv/ws', notice: false }],
    ['workspace-ready with an empty cleaned path', { type: 'workspace-ready', dir: '/srv/ws', cleaned: '' }],
    ['workspace-ready with a non-string cleaned path', { type: 'workspace-ready', dir: '/srv/ws', cleaned: 1 }],
    ['workspace-ready with a negative elapsed time', { type: 'workspace-ready', dir: '/srv/ws', elapsedMs: -1 }],
    ['workspace-ready with a non-number elapsed time', { type: 'workspace-ready', dir: '/srv/ws', elapsedMs: '4s' }],
    ['workspace-failed without a message', { type: 'workspace-failed' }],
    ['name-in-use without a label', { type: 'name-in-use' }],
    ['name-in-use with an empty label', { type: 'name-in-use', label: '' }],
    ['name-in-use with a path but no reason', { type: 'name-in-use', label: 'claude', path: '/srv/ws/claude' }],
    ['name-in-use with a reason but no path', { type: 'name-in-use', label: 'claude', reason: 'EACCES' }],
    ['name-in-use with a non-string reason', { type: 'name-in-use', label: 'claude', path: '/srv/ws/claude', reason: 7 }],
    ['output without string data', { type: 'output', id: 'r1', data: [] }],
    ['exit with a fractional code', { type: 'exit', id: 'r1', exitCode: 1.5 }],
    ['transcript with a non-string block', { type: 'transcript', blocks: ['b25l', 2] }],
    ['transcript with an empty process id', { type: 'transcript', id: '', blocks: [] }],
    ['transcript with a non-string process id', { type: 'transcript', id: 7, blocks: [] }],
    ['shell-history without an id', { type: 'shell-history', runs: [] }],
    ['shell-history without a runs list', { type: 'shell-history', id: 'agent' }],
    ['shell-history with an unknown run source', { type: 'shell-history', id: 'agent', runs: [{ source: 'echo', text: 'bHM=' }] }],
    ['shell-history with a non-string run text', { type: 'shell-history', id: 'agent', runs: [{ source: 'input', text: 7 }] }],
    ['shell-history with a non-object run', { type: 'shell-history', id: 'agent', runs: ['bHM='] }],
    ['filesystem request with an unknown operation', { type: 'filesystem-request', session: 'f1', request: 'q1', operation: 'unknown', args: {} }],
    ['filesystem request without a request id', { type: 'filesystem-request', session: 'f1', operation: 'search', args: {} }],
    ['filesystem request with malformed arguments', { type: 'filesystem-request', session: 'f1', request: 'q1', operation: 'rename', args: { path: 'a' } }],
    ['filesystem request with malformed write precondition', { type: 'filesystem-request', session: 'f1', request: 'q1', operation: 'write-file', args: { path: 'a', content: '', expectedHash: null } }],
    ['filesystem request with out-of-range web search arguments', { type: 'filesystem-request', session: 'f1', request: 'q1', operation: 'web-search', args: { query: 'x', numResults: 0, maxChars: 10_000, depth: 'basic', provider: 'auto' } }],
    ['filesystem request with out-of-range web fetch arguments', { type: 'filesystem-request', session: 'f1', request: 'q1', operation: 'web-fetch', args: { url: 'https://example.com/page', format: 'markdown', timeoutSeconds: 0, maxChars: 10_000, offset: 0, provider: 'auto' } }],
    ['filesystem request with an ftp web fetch URL', { type: 'filesystem-request', session: 'f1', request: 'q1', operation: 'web-fetch', args: { url: 'ftp://example.com', format: 'markdown', timeoutSeconds: 30, maxChars: 10_000, offset: 0, provider: 'auto' } }],
    ['acp-open without an id', { type: 'acp-open', command: 'opencode', args: [] }],
    ['acp-open with an empty id', { type: 'acp-open', id: '', command: 'opencode', args: [] }],
    ['acp-open with an empty command', { type: 'acp-open', id: 'racp1', command: '', args: [] }],
    ['acp-open with a non-array args list', { type: 'acp-open', id: 'racp1', command: 'opencode', args: 'acp' }],
    ['acp-open with a non-string arg', { type: 'acp-open', id: 'racp1', command: 'opencode', args: ['acp', 7] }],
    ['acp-open with an array env', { type: 'acp-open', id: 'racp1', command: 'opencode', args: [], env: ['A=1'] }],
    ['acp-open with a null env', { type: 'acp-open', id: 'racp1', command: 'opencode', args: [], env: null }],
    ['acp-open with a non-string env value', { type: 'acp-open', id: 'racp1', command: 'opencode', args: [], env: { A: 1 } }],
    ['acp-open with a non-boolean offline flag', { type: 'acp-open', id: 'racp1', command: 'opencode', args: [], offline: 'yes' }],
    ['acp-open with an array sessionMeta', { type: 'acp-open', id: 'racp1', command: 'opencode', args: [], sessionMeta: [] }],
    ['acp-open with a null sessionMeta', { type: 'acp-open', id: 'racp1', command: 'opencode', args: [], sessionMeta: null }],
    ['acp-open with a string sessionMeta', { type: 'acp-open', id: 'racp1', command: 'opencode', args: [], sessionMeta: 'tools' }],
    ['acp-close without an id', { type: 'acp-close' }],
    ['acp-cancel without an id', { type: 'acp-cancel' }],
    ['acp-cancel empty id', { type: 'acp-cancel', id: '' }],
    ['acp-cancel numeric id', { type: 'acp-cancel', id: 7 }],
    ['acp-ready without an id', { type: 'acp-ready' }],
    ['acp-ready without sandbox state', { type: 'acp-ready', id: 'racp1' }],
    ['acp-ready with an empty session id', { type: 'acp-ready', id: 'racp1', sandboxed: true, sessionId: '' }],
    ['acp-ready with a non-string session id', { type: 'acp-ready', id: 'racp1', sandboxed: true, sessionId: 7 }],
    ['acp-session-started without an id', { type: 'acp-session-started', sessionId: 'provider-abc' }],
    ['acp-session-started with an empty id', { type: 'acp-session-started', id: '', sessionId: 'provider-abc' }],
    ['acp-session-started with a non-string id', { type: 'acp-session-started', id: 7, sessionId: 'provider-abc' }],
    ['acp-session-started without a provider id', { type: 'acp-session-started', id: 'racp1' }],
    ['acp-session-started with an empty provider id', { type: 'acp-session-started', id: 'racp1', sessionId: '' }],
    ['acp-session-started with a non-string provider id', { type: 'acp-session-started', id: 'racp1', sessionId: 7 }],
    ['acp-chunk without string text', { type: 'acp-chunk', id: 'racp1', text: null }],
    ['acp-error without a message', { type: 'acp-error', id: 'racp1', fatal: true }],
    ['acp-error without a fatal flag', { type: 'acp-error', id: 'racp1', message: 'gone' }],
    ['acp-error with a non-boolean fatal flag', { type: 'acp-error', id: 'racp1', message: 'gone', fatal: 'yes' }],
    ['run-clone without an id', { type: 'run-clone', action: 'create', label: 'run1' }],
    ['run-clone with an empty id', { type: 'run-clone', id: '', action: 'create', label: 'run1' }],
    ['run-clone with a null id', { type: 'run-clone', id: null, action: 'create', label: 'run1' }],
    ['run-clone with a non-string action', { type: 'run-clone', id: 'r1', action: 1, label: 'run1' }],
    ['run-clone with an empty label', { type: 'run-clone', id: 'r1', action: 'create', label: '' }],
    ['run-clone-result with a null dir', { type: 'run-clone-result', id: 'r1', dir: null }],
    ['run-clone-result with an empty error', { type: 'run-clone-result', id: 'r1', error: '' }],
    ['run-clone-result with both dir and error', { type: 'run-clone-result', id: 'r1', dir: '/srv/ws/run1', error: 'denied' }],
    ['acp-open with an unsupported autonomous policy', { type: 'acp-open', id: 'racp1', command: 'opencode', args: [], autonomous: false }],
    ['acp-open with malformed effort', { type: 'acp-open', id: 'racp1', command: 'opencode', args: [], effort: { level: '', model: 'x' } }],
    ['acp-activity with an unknown kind', { type: 'acp-activity', id: 'racp1', kind: 'unknown', text: 'aGk=' }],
    ['acp-closed without a release result', { type: 'acp-closed', id: 'racp1' }],
  ])('rejects %s as a malformed frame', (_case, frame) => {
    expect(decodeFrame(JSON.stringify(frame))).toEqual({
      error: expect.stringContaining(`Malformed remote frame "${String(frame.type)}"`),
    });
  });

  it('preserves valid optional fields and drops undeclared properties', () => {
    const encoded = JSON.stringify({
      type: 'spawn', id: 'r1', program: 'bash', command: 'bash', mode: 'pipe',
      harness: 'claude', cols: 80, rows: 24, offline: false, extra: 'ignored',
    });
    expect(decodeFrame(encoded)).toEqual({
      type: 'spawn', id: 'r1', program: 'bash', command: 'bash', mode: 'pipe',
      harness: 'claude', cols: 80, rows: 24, offline: false,
    });
  });

  it('round-trips a spawn frame carrying the browser flag', () => {
    const encoded = encodeFrame({
      type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty',
      harness: 'claude', cols: 80, rows: 24, browser: true,
    });
    expect(decodeFrame(encoded)).toEqual({
      type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty',
      harness: 'claude', cols: 80, rows: 24, browser: true,
    });
  });

  it('round-trips a spawn frame carrying mcp: true', () => {
    const encoded = encodeFrame({
      type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty',
      harness: 'claude', cols: 80, rows: 24, mcp: true,
    });
    expect(decodeFrame(encoded)).toEqual({
      type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty',
      harness: 'claude', cols: 80, rows: 24, mcp: true,
    });
  });

  it('round-trips a spawn frame carrying a scoped MCP credential', () => {
    const encoded = encodeFrame({
      type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty',
      harness: 'claude', cols: 80, rows: 24, mcp: true, mcpScope: 'recorded-scope',
    });
    expect(decodeFrame(encoded)).toEqual({
      type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty',
      harness: 'claude', cols: 80, rows: 24, mcp: true, mcpScope: 'recorded-scope',
    });
  });

  it('round-trips a spawn frame carrying the keep-alive setting', () => {
    const frame = {
      type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty',
      harness: 'claude', cols: 80, rows: 24, keepAlive: { minutes: 50, limitMinutes: 240 },
    } as const;
    const decoded = decodeFrame(encodeFrame(frame));
    expect(decoded).toEqual(frame);
    expect(decoded).not.toBe(frame);
    const decodedSpawn = decoded as Extract<RemoteFrame, { type: 'spawn' }>;
    expect(decodedSpawn.keepAlive).not.toBe(frame.keepAlive);
  });

  it('round-trips a spawn frame carrying a keep-alive setting with no limit', () => {
    const frame = {
      type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty',
      harness: 'claude', cols: 80, rows: 24, keepAlive: { minutes: 5 },
    } as const;
    const decoded = decodeFrame(encodeFrame(frame));
    expect(decoded).toEqual(frame);
    const decodedSpawn = decoded as Extract<RemoteFrame, { type: 'spawn' }>;
    expect(Object.hasOwn(decodedSpawn.keepAlive ?? {}, 'limitMinutes')).toBe(false);
  });

  it('decodes a spawn frame carrying no keep-alive setting with no keepAlive key', () => {
    const decoded = decodeFrame(encodeFrame({
      type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty', harness: 'claude', cols: 80, rows: 24,
    }));
    expect(Object.hasOwn(decoded, 'keepAlive')).toBe(false);
  });

  it('round-trips a spawn frame carrying the harness model and effort', () => {
    const frame = {
      type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty',
      harness: 'claude', model: 'claude-opus-5-5', effort: 'high', cols: 80, rows: 24,
    } as const;
    expect(decodeFrame(encodeFrame(frame))).toEqual(frame);
  });

  it('decodes a spawn frame without a model or effort with neither key', () => {
    const decoded = decodeFrame(encodeFrame({
      type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty', harness: 'claude', cols: 80, rows: 24,
    }));
    expect(Object.hasOwn(decoded, 'model')).toBe(false);
    expect(Object.hasOwn(decoded, 'effort')).toBe(false);
  });

  it('round-trips an explicit mcp: false rather than dropping it', () => {
    const encoded = encodeFrame({
      type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty',
      harness: 'claude', cols: 80, rows: 24, mcp: false,
    });
    const decoded = decodeFrame(encoded);
    expect(decoded).toEqual({
      type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty',
      harness: 'claude', cols: 80, rows: 24, mcp: false,
    });
    expect(Object.hasOwn(decoded, 'mcp')).toBe(true);
  });

  it.each([true, false])('round-trips a spawn frame carrying memory: %s', (memory) => {
    const frame = {
      type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty',
      harness: 'claude', cols: 80, rows: 24, mcp: true, memory,
    } as const;
    const decoded = decodeFrame(encodeFrame(frame));
    expect(decoded).toEqual(frame);
    expect(Object.hasOwn(decoded, 'memory')).toBe(true);
  });

  it('decodes a spawn frame without memory with no memory key', () => {
    const decoded = decodeFrame(encodeFrame({
      type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty',
      harness: 'claude', cols: 80, rows: 24, mcp: true,
    }));
    expect(Object.hasOwn(decoded, 'memory')).toBe(false);
  });

  it('decodes a spawn frame carrying memory without mcp as given', () => {
    expect(decodeFrame(encodeFrame({
      type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty',
      harness: 'claude', cols: 80, rows: 24, memory: true,
    }))).toEqual({
      type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty',
      harness: 'claude', cols: 80, rows: 24, memory: true,
    });
  });

  it('round-trips a browser-exited frame', () => {
    expect(decodeFrame(encodeFrame({ type: 'browser-exited', id: 'r1' }))).toEqual({
      type: 'browser-exited', id: 'r1',
    });
  });

  it('round-trips a browser-started frame, dropping anything beyond its id', () => {
    expect(decodeFrame(encodeFrame({ type: 'browser-started', id: 'r1' }))).toEqual({
      type: 'browser-started', id: 'r1',
    });
    expect(decodeFrame(JSON.stringify({ type: 'browser-started', id: 'r1', message: 'up' }))).toEqual({
      type: 'browser-started', id: 'r1',
    });
  });

  // The message is the confined browser's own output, so it carries newlines. JSON escaping is what
  // keeps that from being read as the end of a frame.
  it('round-trips a browser-exited frame carrying a multi-line message', () => {
    const message = 'e2e browser exited\nbrowserType.launchServer: Executable doesn\'t exist';
    const encoded = encodeFrame({ type: 'browser-exited', id: 'r1', message });
    expect(encoded).not.toContain('\n');
    expect(decodeFrame(encoded)).toEqual({ type: 'browser-exited', id: 'r1', message });
  });

  it('round-trips a shell spawn with a nonce and working directory', () => {
    const frame: RemoteFrame = {
      type: 'spawn', id: 'shell1', program: 'zsh', command: 'zsh', mode: 'pty', cols: 80, rows: 24,
      shell: { nonce: 'a'.repeat(32) }, cwd: '/remote/workspace/src', offline: true,
    };
    expect(roundTrip(frame)).toEqual(frame);
  });

  it('round-trips plugin shell launch options and environment overrides', () => {
    const frame: RemoteFrame = {
      type: 'spawn', id: 'shell1', program: 'zsh', command: 'zsh', mode: 'pty', cols: 80, rows: 24,
      launch: { shell: '/bin/zsh', args: ['-f'] }, env: { PLUGIN_SETTING: 'enabled' },
    };
    expect(roundTrip(frame)).toEqual(frame);
  });

  it('rejects a shell spawn with an invalid nonce', () => {
    expect(decodeFrame(JSON.stringify({
      type: 'spawn', id: 'shell1', program: 'zsh', command: 'zsh', mode: 'pty', cols: 80, rows: 24,
      shell: { nonce: 'bad' },
    }))).toEqual({ error: expect.stringContaining('Malformed remote frame "spawn"') });
  });

  it.each([
    { launch: { args: ['-f', 3] } },
    { launch: null },
    { env: ['INVALID'] },
    { env: { PLUGIN_SETTING: false } },
    { launch: { args: [] }, mode: 'pipe' },
  ])('rejects malformed plugin launch options: %o', (extra) => {
    expect(decodeFrame(JSON.stringify({
      type: 'spawn', id: 'shell1', program: 'zsh', command: 'zsh', mode: 'pty', cols: 80, rows: 24,
      ...extra,
    }))).toEqual({ error: expect.stringContaining('Malformed remote frame "spawn"') });
  });

  it('drops undeclared filesystem arguments after validating the operation', () => {
    expect(decodeFrame(JSON.stringify({
      type: 'filesystem-request', session: 'files1', request: 'q1',
      operation: 'read-file', args: { path: 'src/a.txt', extra: 'ignored' },
    }))).toEqual({
      type: 'filesystem-request', session: 'files1', request: 'q1',
      operation: 'read-file', args: { path: 'src/a.txt' },
    });
  });

  // A provision that names neither keeps its shape rather than growing empty records, so a remote
  // that receives one can tell "sent nothing" from "sent nothing configured".
  it('leaves tokens and identity absent when the provision frame declares neither', () => {
    expect(decodeFrame(JSON.stringify({ type: 'provision', label: 'agent' })))
      .toEqual({ type: 'provision', label: 'agent' });
  });

  it('keeps the clone depth the provision frame carries', () => {
    expect(decodeFrame(JSON.stringify({ type: 'provision', label: 'agent', depth: 10 })))
      .toEqual({ type: 'provision', label: 'agent', depth: 10 });
  });

  it('round-trips a provision catalog and a models-catalog frame', () => {
    const catalog = { claude: [{ id: 'fixture-model' }] };
    const provision: RemoteFrame = { type: 'provision', label: 'agent', catalog };
    expect(roundTrip(provision)).toEqual(provision);
    expect(JSON.parse(encodeFrame(provision))).toMatchObject({ catalog });
    const modelsCatalog: RemoteFrame = { type: 'models-catalog', catalog };
    expect(roundTrip(modelsCatalog)).toEqual(modelsCatalog);
    expect(JSON.parse(encodeFrame(modelsCatalog))).toMatchObject({ catalog });
  });

  it('keeps the half of an identity the provision frame carries', () => {
    expect(decodeFrame(JSON.stringify({ type: 'provision', label: 'agent', identity: { email: 'ada@example.com' } })))
      .toEqual({ type: 'provision', label: 'agent', identity: { email: 'ada@example.com' } });
  });

  it('drops undeclared properties from an acp-open rather than forwarding them', () => {
    const encoded = JSON.stringify({
      type: 'acp-open', id: 'racp1', command: 'opencode', args: ['acp'], cwd: '/somewhere/else', extra: 1,
    });
    expect(decodeFrame(encoded)).toEqual({ type: 'acp-open', id: 'racp1', command: 'opencode', args: ['acp'] });
  });
});

describe('remote shell markers', () => {
  const processState = { id: 'shell1', program: 'zsh', mode: 'pty' };
  const spawn = { ...processState, type: 'spawn', command: 'zsh', cols: 80, rows: 24 };
  const nonce = 'a'.repeat(32);

  it.each([
    { shape: 'null', shell: null },
    { shape: 'an array', shell: [] },
    { shape: 'an object without a nonce', shell: {} },
  ])('rejects a spawn with $shape as the shell marker', ({ shell }) => {
    expect(decodeFrame(JSON.stringify({ ...spawn, shell }))).toEqual({ error: 'Malformed remote frame "spawn".' });
  });

  it.each([
    { shape: 'null', shell: null },
    { shape: 'an array', shell: [] },
    { shape: 'an object without a nonce', shell: {} },
  ])('rejects the whole inventory with $shape as a shell marker', ({ shell }) => {
    const frame = {
      type: 'session-state-result',
      processes: [{ id: 'other', program: 'bash', mode: 'pipe' }, { ...processState, shell }],
    };
    expect(decodeFrame(JSON.stringify(frame))).toEqual({ error: 'Malformed remote frame "session-state-result".' });
  });

  it('keeps only the nonce from the spawn marker', () => {
    const frame = { ...spawn, shell: { nonce, extra: true } };
    expect(decodeFrame(JSON.stringify(frame))).toEqual({ ...spawn, shell: { nonce } });
  });

  it('keeps only the nonce from the inventory marker', () => {
    const frame = { type: 'session-state-result', processes: [{ ...processState, shell: { nonce, extra: true } }] };
    expect(decodeFrame(JSON.stringify(frame))).toEqual({
      type: 'session-state-result', processes: [{ ...processState, shell: { nonce } }],
    });
  });

  it('rejects a valid shell marker on a pipe spawn', () => {
    const frame = { ...spawn, mode: 'pipe', shell: { nonce } };
    expect(decodeFrame(JSON.stringify(frame))).toEqual({ error: 'Malformed remote frame "spawn".' });
  });
});

describe('session-state frames', () => {
  it('round-trips the query', () => {
    expect(roundTrip({ type: 'session-state' })).toEqual({ type: 'session-state' });
  });

  it('round-trips an answer describing a harness and an agent shell', () => {
    const frame = {
      type: 'session-state-result',
      processes: [
        { id: 'spawn-1', program: 'claude', mode: 'pty', harness: 'claude', mcp: false },
        { id: 'spawn-2', program: 'bash', mode: 'pipe', agentName: 'bekir' },
        { id: 'spawn-3', program: 'zsh', mode: 'pty', shell: { nonce: 'a'.repeat(32) }, offline: true, cwd: '/ws/src', autoResume: true },
      ],
    } as const;
    expect(roundTrip(frame)).toEqual(frame);
  });

  it.each([true, false])('round-trips a process carrying memory: %s', (memory) => {
    const frame = {
      type: 'session-state-result',
      processes: [{ id: 'spawn-1', program: 'claude', mode: 'pty', harness: 'claude', mcp: true, memory }],
    } as const;
    const decoded = roundTrip(frame);
    expect(decoded).toEqual(frame);
    expect(Object.hasOwn((decoded as typeof frame).processes[0], 'memory')).toBe(true);
  });

  it('round-trips a process carrying the keep-alive setting', () => {
    const frame = {
      type: 'session-state-result',
      processes: [{ id: 'spawn-1', program: 'claude', mode: 'pty', harness: 'claude', keepAlive: { minutes: 50, limitMinutes: 240 } }],
    } as const;
    const decoded = roundTrip(frame);
    expect(decoded).toEqual(frame);
    const process = (decoded as typeof frame).processes[0];
    expect(process.keepAlive).not.toBe(frame.processes[0].keepAlive);
  });

  it('round-trips a process carrying a keep-alive setting with no limit', () => {
    const frame = {
      type: 'session-state-result',
      processes: [{ id: 'spawn-1', program: 'claude', mode: 'pty', harness: 'claude', keepAlive: { minutes: 50 } }],
    } as const;
    const decoded = roundTrip(frame);
    expect(decoded).toEqual(frame);
    const process = (decoded as typeof frame).processes[0];
    expect(Object.hasOwn(process.keepAlive, 'limitMinutes')).toBe(false);
    expect(process.keepAlive).not.toBe(frame.processes[0].keepAlive);
  });

  it('refuses the whole answer when one entry carries a malformed keep-alive setting', () => {
    expect(decodeFrame(JSON.stringify({
      type: 'session-state-result',
      processes: [
        { id: 'spawn-1', program: 'claude', mode: 'pty', harness: 'claude', keepAlive: { minutes: 50 } },
        { id: 'spawn-2', program: 'claude', mode: 'pty', harness: 'claude', keepAlive: { minutes: 0 } },
      ],
    }))).toEqual({
      error: expect.stringContaining('Malformed remote frame "session-state-result"'),
    });
  });

  it('round-trips a process carrying only its launch model', () => {
    const frame = {
      type: 'session-state-result',
      processes: [{ id: 'spawn-1', program: 'claude', mode: 'pty', harness: 'claude', model: 'claude-opus-5-5' }],
    } as const;
    const decoded = roundTrip(frame);
    expect(decoded).toEqual(frame);
    expect(Object.hasOwn((decoded as typeof frame).processes[0], 'effort')).toBe(false);
  });

  it('round-trips a delegated-child process carrying its launch role', () => {
    const frame = {
      type: 'session-state-result',
      processes: [{
        id: 'spawn-1', program: 'claude', mode: 'pty', harness: 'claude',
        runId: 'run-1', title: 'child', caller: 'r1', role: 'Planning',
      }],
    } as const;
    expect(roundTrip(frame)).toEqual(frame);
  });

  it('refuses a process whose role is not a nonempty string', () => {
    expect(roundTrip({
      type: 'session-state-result',
      processes: [{ id: 'spawn-1', program: 'claude', mode: 'pty', role: '' }],
    })).toMatchObject({ error: expect.stringContaining('Malformed remote frame') });
  });

  it('round-trips the far-minted store id alongside the memory launch decision', () => {
    const frame = {
      type: 'session-state-result',
      processes: [{ id: 'spawn-1', program: 'claude', mode: 'pty', harness: 'claude', mcp: true, memory: true, store: 'store-1' }],
    } as const;
    expect(roundTrip(frame)).toEqual(frame);
  });

  it('refuses a process whose store id is not a nonempty string', () => {
    expect(roundTrip({
      type: 'session-state-result',
      processes: [{ id: 'spawn-1', program: 'claude', mode: 'pty', store: 42 }],
    })).toMatchObject({ error: expect.stringContaining('Malformed remote frame') });
  });

  it('decodes a process without memory with no memory key', () => {
    const decoded = roundTrip({
      type: 'session-state-result',
      processes: [{ id: 'spawn-1', program: 'claude', mode: 'pty', harness: 'claude', mcp: true }],
    } as const) as { processes: object[] };
    expect(Object.hasOwn(decoded.processes[0], 'memory')).toBe(false);
  });

  it('round-trips an empty answer, which is a peer holding nothing', () => {
    const frame = { type: 'session-state-result', processes: [] } as const;
    expect(roundTrip(frame)).toEqual(frame);
  });

  it.each([
    { what: 'a missing process list', record: { type: 'session-state-result' } },
    { what: 'a process list that is not an array', record: { type: 'session-state-result', processes: {} } },
    {
      what: 'an empty spawn id',
      record: { type: 'session-state-result', processes: [{ id: '', program: 'claude', mode: 'pty' }] },
    },
    {
      what: 'a mode outside the declared values',
      record: { type: 'session-state-result', processes: [{ id: 'a', program: 'claude', mode: 'tty' }] },
    },
    {
      what: 'a process that is not an object',
      record: { type: 'session-state-result', processes: ['spawn-1'] },
    },
    {
      what: 'a process with an invalid shell nonce',
      record: { type: 'session-state-result', processes: [{ id: 'a', program: 'zsh', mode: 'pty', shell: { nonce: 'bad' } }] },
    },
    {
      what: 'a process whose MCP flag is not a boolean',
      record: { type: 'session-state-result', processes: [{ id: 'a', program: 'claude', mode: 'pty', harness: 'claude', mcp: 'yes' }] },
    },
    {
      what: 'a process whose memory flag is not a boolean',
      record: { type: 'session-state-result', processes: [{ id: 'a', program: 'claude', mode: 'pty', harness: 'claude', mcp: true, memory: 'yes' }] },
    },
  ])('refuses $what by name', ({ record }) => {
    expect(decodeFrame(JSON.stringify(record))).toEqual({
      error: expect.stringContaining('Malformed remote frame "session-state-result"'),
    });
  });

  // One malformed entry makes the whole answer malformed: a silently shortened list is
  // indistinguishable from a process that exited, and an empty one ends the session.
  it('refuses the whole answer when one entry among several is malformed', () => {
    const record = {
      type: 'session-state-result',
      processes: [{ id: 'spawn-1', program: 'claude', mode: 'pty' }, { id: 'spawn-2', mode: 'pipe' }],
    };
    expect(decodeFrame(JSON.stringify(record))).toEqual({
      error: expect.stringContaining('Malformed remote frame "session-state-result"'),
    });
  });
});

// Keyed by every frame type and mapped over the union, so the compiler demands a fixture for each new
// frame type. Each fixture fills every optional field its frame declares, which is what catches a
// hand-written decoder that validates a field and then forgets to copy it into the decoded frame.
// `filesystem-reply` carries `result` here because it and `error` are mutually exclusive; the error
// form has its own case below.
const FULLY_POPULATED_FRAMES: { [K in RemoteFrame['type']]: Extract<RemoteFrame, { type: K }> } = {
  'attach': {
    type: 'attach', session: '12345678-1234-1234-1234-123456789abc', restore: true, origin: 'git@github.com:owner/repo.git',
    terminate: true,
  },
  'session-state': { type: 'session-state' },
  'shutdown': { type: 'shutdown' },
  'provision': {
    type: 'provision', label: 'claude', tokens: { github: 'github_pat_scoped' },
    identity: { name: 'Ada Lovelace', email: 'ada@example.com' }, origin: 'git@github.com:owner/repo.git',
  },
  'clone-answer': { type: 'clone-answer', accept: true },
  'spawn': {
    type: 'spawn', id: 'r1', program: 'claude', command: 'claude', mode: 'pty', harness: 'claude',
    cols: 100, rows: 40, offline: true, agentName: 'joined', browser: true, autoApprove: true, memory: true,
    keepAlive: { minutes: 50, limitMinutes: 240 },
  },
  'input': { type: 'input', id: 'r1', data: 'hello' },
  'resize': { type: 'resize', id: 'r1', cols: 120, rows: 50 },
  'kill': { type: 'kill', id: 'r1' },
  'resume-ack': { type: 'resume-ack', id: 'r1' },
  'capture-request': {
    type: 'capture-request', session: '12345678-1234-1234-1234-123456789abc', id: 'r1', request: 'q1',
    origin: 'git@github.com:owner/repo.git',
  },
  'filesystem-open': { type: 'filesystem-open', session: 'files1' },
  'filesystem-close': { type: 'filesystem-close', session: 'files1' },
  'agent-resolve': { type: 'agent-resolve', id: 'run1', task: 'fix.md', skills: ['review'], workspace: 'agent-run1' },
  'run-clone': { type: 'run-clone', id: 'run1', action: 'create', label: 'subagent-run1' },
  'child-created': { type: 'child-created', id: 'r1', runId: 'run-1', title: 'Delegated child', harness: 'opencode', caller: 'build', keepAlive: { minutes: 50 } },
  'child-state': { type: 'child-state', id: 'r1', runId: 'run-1', state: 'resumed' },
  'child-closed': { type: 'child-closed', id: 'r1', runId: 'run-1', status: 'completed' },
  'filesystem-request': {
    type: 'filesystem-request', session: 'files1', request: 'q1', operation: 'write-file',
    args: { path: 'notes.txt', content: 'aMOpbGxvCndvcmxk' },
  },
  'acp-open': {
    type: 'acp-open', id: 'racp1', command: 'opencode', args: ['acp'], env: { A: '1' }, offline: true,
    autonomous: true, effort: { level: 'high', model: 'google/gemini-3.1-flash-lite' },
    sessionMeta: { claudeCode: { options: { tools: [] } } }, workspace: 'agent-run1',
  },
  'acp-run': { type: 'acp-run', id: 'racp1', text: 'summarize this project', snapshot: { kind: 'agent', grants: ['file'], askUser: true } },
  'acp-tool-result': { type: 'acp-tool-result', id: 'racp1', request: 0, output: 'first\nsecond' },
  'mcp-result': { type: 'mcp-result', call: 'call-1', text: 'first\nsecond', isError: true },
  'acp-close': { type: 'acp-close', id: 'racp1' },
  'acp-cancel': { type: 'acp-cancel', id: 'racp1' },
  'attach-result': { type: 'attach-result', accepted: true, truncated: true, mcpPending: ['call-1'] },
  'session-state-result': {
    type: 'session-state-result',
    processes: [{ id: 'spawn-1', program: 'claude', mode: 'pty', harness: 'claude', autoApprove: true, mcp: true, memory: true, agentName: 'bekir', keepAlive: { minutes: 50, limitMinutes: 240 } }],
  },
  'workspace-ready': {
    type: 'workspace-ready', dir: '/srv/ws/claude', notice: 'isolation on', cleaned: '/srv/ws/claude',
    cloned: { url: 'https://github.com/owner/repo.git', path: '/home/ada/repo' },
  },
  'clone-offer': { type: 'clone-offer', path: '/home/ada/repo', url: 'https://github.com/owner/repo.git', home: '/home/ada' },
  'root-refused': {
    type: 'root-refused',
    refusal: { kind: 'clone-failed', path: '/srv/proj', url: 'https://github.com/owner/repo.git', reason: 'fatal: denied' },
  },
  'workspace-failed': { type: 'workspace-failed', message: 'no origin' },
  'name-in-use': { type: 'name-in-use', label: 'claude', path: '/srv/ws/claude', reason: 'EACCES' },
  'output': { type: 'output', id: 'r1', data: 'done' },
  'exit': { type: 'exit', id: 'r1', exitCode: 1 },
  'browser-exited': { type: 'browser-exited', id: 'r1', message: 'e2e browser exited' },
  'browser-started': { type: 'browser-started', id: 'r1' },
  'transcript': { type: 'transcript', blocks: ['first'] },
  'shell-history': { type: 'shell-history', id: 'agent', runs: [{ source: 'input', text: 'ls\n' }] },
  'gate-event': { type: 'gate-event', id: 'r1', message: 'Auto-approved', capturedAt: 1_700_000_000_000, capture: 'screen' },
  'resume-event': {
    type: 'resume-event', id: 'r1', reset: { kind: 'in', ms: 3_600_000 }, capturedAt: 1_700_000_000_000, capture: 'screen',
  },
  'resume-cancel': { type: 'resume-cancel', id: 'r1' },
  'busy-transition': { type: 'busy-transition', id: 'r1', busy: true, unread: true, unreadIfClear: true, keepUnread: true },
  'keep-alive-state': { type: 'keep-alive-state', id: 'r1', state: 'active' },
  'capture-reply': { type: 'capture-reply', id: 'r1', request: 'q1', text: 'screen', capturedAt: 1_700_000_000_000 },
  'filesystem-reply': { type: 'filesystem-reply', session: 'files1', request: 'q1', result: { content: 'aMOpbGxv' } },
  'filesystem-event': { type: 'filesystem-event', session: 'files1', path: 'src' },
  'agent-resolve-result': {
    type: 'agent-resolve-result', id: 'run1',
    snapshot: {
      taskPath: '/remote/ai/tasks/fix.md', workspaceTaskPath: 'ai/tasks/fix.md', taskText: 'Fix the issue.', skills: [], grants: [],
    },
  },
  'run-clone-result': { type: 'run-clone-result', id: 'run1', dir: '/srv/ws/subagent-run1' },
  'acp-ready': { type: 'acp-ready', id: 'racp1', sandboxed: true, sessionId: 'provider-abc' },
  'acp-session-started': { type: 'acp-session-started', id: 'racp1', sessionId: 'provider-abc' },
  'acp-chunk': { type: 'acp-chunk', id: 'racp1', text: 'partial reply' },
  'acp-turn': { type: 'acp-turn', id: 'racp1', phase: 'end', display: 'first\nsecond' },
  'acp-tool-request': { type: 'acp-tool-request', id: 'racp1', request: 1, command: 'file read\nnotes.txt' },
  'mcp-call': { type: 'mcp-call', call: 'call-1', tool: 'file read', args: '{"path":"notes.txt"}' },
  'mcp-cancel': { type: 'mcp-cancel', call: 'call-1', received: true },
  'acp-tool-step': {
    type: 'acp-tool-step', id: 'racp1', command: 'db query', result: 'command not granted', workspace: false, refused: 'disabled',
  },
  'acp-run-end': { type: 'acp-run-end', id: 'racp1', reason: 'answered' },
  'acp-error': { type: 'acp-error', id: 'racp1', message: 'rate limited', fatal: false },
  'acp-activity': { type: 'acp-activity', id: 'racp1', kind: 'thought', text: 'considering 🧭' },
  'acp-closed': { type: 'acp-closed', id: 'racp1', released: true },
};

describe('optional frame fields', () => {
  it.each(Object.values(FULLY_POPULATED_FRAMES))('keeps every optional field of $type', (frame) => {
    expect(roundTrip(frame)).toEqual(frame);
  });

  it.each(KEEP_ALIVE_STATES)('round-trips a keep-alive-state frame in the %s state', (state) => {
    const frame: RemoteFrame = { type: 'keep-alive-state', id: 'r1', state };
    expect(roundTrip(frame)).toEqual(frame);
  });

  it('keeps the error of a filesystem-reply that carries one', () => {
    const frame: RemoteFrame = { type: 'filesystem-reply', session: 'files1', request: 'q1', error: 'EACCES' };
    expect(roundTrip(frame)).toEqual(frame);
  });

  it('refuses a filesystem-reply whose result matches no declared operation shape', () => {
    const raw = JSON.stringify({ type: 'filesystem-reply', session: 'files1', request: 'q1', result: { entries: [] } });

    expect(decodeFrame(raw)).toEqual({ error: 'Malformed remote frame "filesystem-reply".' });
  });

  it.each([7, ''])('refuses an agent-resolve-result whose workspace task path is %j', (workspaceTaskPath) => {
    const raw = JSON.stringify({
      type: 'agent-resolve-result', id: 'run1',
      snapshot: { taskPath: '/remote/ai/tasks/fix.md', workspaceTaskPath, taskText: 'Fix.', skills: [], grants: [] },
    });

    expect(decodeFrame(raw)).toEqual({ error: 'Malformed remote frame "agent-resolve-result".' });
  });

  it('refuses a session-state-result process whose autoApprove is not a boolean', () => {
    const record = {
      type: 'session-state-result',
      processes: [{ id: 'spawn-1', program: 'claude', mode: 'pty', harness: 'claude', autoApprove: 'yes' }],
    };
    expect(decodeFrame(JSON.stringify(record))).toEqual({
      error: expect.stringContaining('Malformed remote frame "session-state-result"'),
    });
  });

  it('keeps autoResume when decoding process state', () => {
    const record = {
      type: 'session-state-result', processes: [{
        id: 'spawn-1', program: 'codex', mode: 'pty', autoResume: true,
      }],
    };
    expect(decodeFrame(JSON.stringify(record))).toEqual(record);
  });

  it('keeps the browser launch flag when decoding process state', () => {
    const record = {
      type: 'session-state-result', processes: [{
        id: 'spawn-1', program: 'codex', mode: 'pty', harness: 'codex',
        autoApprove: true, autoResume: true, browser: true, mcp: true, memory: true,
      }],
    };
    expect(decodeFrame(JSON.stringify(record))).toEqual(record);
  });

  it('refuses a session-state-result process whose browser flag is not a boolean', () => {
    const record = {
      type: 'session-state-result',
      processes: [{ id: 'spawn-1', program: 'claude', mode: 'pty', harness: 'claude', browser: 'yes' }],
    };
    expect(decodeFrame(JSON.stringify(record))).toEqual({
      error: expect.stringContaining('Malformed remote frame "session-state-result"'),
    });
  });
});

describe('root settling frames', () => {
  it.each([
    { kind: 'not-found', path: '/srv/proj' },
    { kind: 'no-repository-found', path: '/home/ada' },
    { kind: 'not-repository', path: '/srv/proj' },
    { kind: 'no-origin', path: '/srv/proj' },
    { kind: 'different-origin', path: '/srv/proj', other: 'git@github.com:o/other.git', url: 'git@github.com:o/repo.git' },
    { kind: 'occupied', path: '/home/ada/repo' },
    { kind: 'no-repo-name', path: '/home/ada', url: 'https://github.com' },
    { kind: 'declined', path: '/srv/proj', url: 'https://github.com/o/repo.git' },
  ] as const)('round-trips a $kind refusal', (refusal) => {
    expect(roundTrip({ type: 'root-refused', refusal })).toEqual({ type: 'root-refused', refusal });
  });

  it('round-trips the offer without a home and the frames without their optional fields', () => {
    for (const frame of [
      { type: 'clone-offer', path: '/srv/proj', url: 'git@github.com:o/repo.git' },
      { type: 'clone-answer', accept: false },
      { type: 'provision', label: 'claude' },
      { type: 'workspace-ready', dir: '/srv/ws' },
    ] as const) expect(roundTrip(frame)).toEqual(frame);
  });

  it('drops a field the refusal kind does not carry', () => {
    const line = JSON.stringify({ type: 'root-refused', refusal: { kind: 'occupied', path: '/p', url: 'u' } });
    expect(decodeFrame(line)).toEqual({ type: 'root-refused', refusal: { kind: 'occupied', path: '/p' } });
  });

  it.each([
    ['clone-offer without a url', { type: 'clone-offer', path: '/srv/proj' }],
    ['clone-offer with an empty home', { type: 'clone-offer', path: '/srv/proj', url: 'u', home: '' }],
    ['clone-answer with a non-boolean accept', { type: 'clone-answer', accept: 'yes' }],
    ['root-refused with an unknown kind', { type: 'root-refused', refusal: { kind: 'exploded', path: '/p' } }],
    ['root-refused without a path', { type: 'root-refused', refusal: { kind: 'not-found' } }],
    ['root-refused missing a field its kind carries', { type: 'root-refused', refusal: { kind: 'clone-failed', path: '/p', url: 'u' } }],
    ['root-refused with no refusal', { type: 'root-refused' }],
    ['provision with an empty origin', { type: 'provision', label: 'claude', origin: '' }],
    ['provision with a non-string origin', { type: 'provision', label: 'claude', origin: 7 }],
    ['attach with an empty origin', { type: 'attach', session: '12345678-1234-1234-1234-123456789abc', origin: '' }],
    ['attach with a non-string origin', { type: 'attach', session: '12345678-1234-1234-1234-123456789abc', origin: 7 }],
    ['capture-request with an empty origin', {
      type: 'capture-request', session: '12345678-1234-1234-1234-123456789abc', id: 'r1', request: 'q1', origin: '',
    }],
    ['capture-request with a non-string origin', {
      type: 'capture-request', session: '12345678-1234-1234-1234-123456789abc', id: 'r1', request: 'q1', origin: 7,
    }],
    ['workspace-ready with a cloned record missing its path', { type: 'workspace-ready', dir: '/w', cloned: { url: 'u' } }],
    ['workspace-ready with a non-record cloned', { type: 'workspace-ready', dir: '/w', cloned: '/p' }],
  ])('refuses %s as a malformed frame', (_name, record) => {
    expect(decodeFrame(JSON.stringify(record))).toEqual({ error: expect.stringContaining('Malformed remote frame') });
  });
});

// File contents cross the wire exactly as the filesystem port encoded them: one base64 layer, carried
// verbatim, so arbitrary bytes survive and nothing is re-encoded by sniffing a result's shape.
describe('file contents on the wire', () => {
  const bytes = Buffer.from(Array.from({ length: 256 }, (_, index) => index));
  const content = bytes.toString('base64');

  it('carries a write-file request\'s bytes as the port\'s single base64 layer', () => {
    const line = encodeFrame({
      type: 'filesystem-request', session: 'files1', request: 'q1', operation: 'write-file', args: { path: 'bin', content },
    });
    expect((JSON.parse(line) as { args: { content: string } }).args.content).toBe(content);
    const decoded = decodeFrame(line) as { args: { content: string } };
    expect(Buffer.from(decoded.args.content, 'base64').equals(bytes)).toBe(true);
  });

  it('carries a read-file reply\'s bytes as the port\'s single base64 layer', () => {
    const line = encodeFrame({ type: 'filesystem-reply', session: 'files1', request: 'q1', result: { content } });
    expect((JSON.parse(line) as { result: { content: string } }).result.content).toBe(content);
    expect(decodeFrame(line)).toMatchObject({ type: 'filesystem-reply', result: { content } });
  });
});

describe('protocol version', () => {
  // Pinned as a literal so a frame added without its bump is a failing test rather than two hosts
  // agreeing on a version number while disagreeing about what it covers.
  it('is pinned at 57', () => {
    expect(REMOTE_PROTOCOL_VERSION).toBe(57);
  });

  it('refuses a version 56 handshake, whose host predates the keep-alive setting and quiet marker', () => {
    const line = `${HANDSHAKE_SENTINEL} ${JSON.stringify({ version: 56, root: '/srv/proj' })}`;
    expect(parseHandshake(line)).toEqual({
      error: 'Remote janissary speaks protocol version 56; this one speaks 57. Update janissary so both hosts match.',
      refused: true,
    });
  });

  it('refuses a version 50 handshake', () => {
    const line = `${HANDSHAKE_SENTINEL} ${JSON.stringify({ version: 50, root: '/srv/proj' })}`;
    const parsed = parseHandshake(line);
    expect(parsed).toEqual({ error: expect.stringContaining('version 50'), refused: true });
    expect('error' in parsed && parsed.error).toContain(String(REMOTE_PROTOCOL_VERSION));
  });

  it('mentions the current version in the source changelog', () => {
    const source = readFileSync(new URL('protocol.ts', import.meta.url), 'utf8');
    const history = source.slice(0, source.indexOf(`export const REMOTE_PROTOCOL_VERSION = ${REMOTE_PROTOCOL_VERSION};`));
    expect(history).toContain(`Version ${REMOTE_PROTOCOL_VERSION}`);
  });
});

// The records are keyed by the frame unions, so the compiler already refuses an entry the union does
// not declare and demands one for every member it does. The edit it cannot see is a member and its
// entry deleted together — the contract silently shrinking — which is what these pin.
describe('admitted frame types', () => {
  it('admits exactly the declared client frame types', () => {
    expect(Object.keys(CLIENT_FRAME_TYPES).toSorted((a, b) => a.localeCompare(b))).toEqual([
      'acp-cancel', 'acp-close', 'acp-open', 'acp-run', 'acp-tool-result', 'agent-resolve', 'attach', 'capture-request', 'clone-answer',
      'filesystem-close', 'filesystem-open', 'filesystem-request',
      'input', 'kill', 'mcp-result', 'models-catalog', 'provision', 'resize', 'resume-ack', 'run-clone', 'session-state', 'shutdown', 'spawn',
      'sql-artifact-ack', 'sql-artifact-request', 'sql-request',
    ]);
  });

  it('admits exactly the declared server frame types', () => {
    expect(Object.keys(SERVER_FRAME_TYPES).toSorted((a, b) => a.localeCompare(b))).toEqual([
      'acp-activity', 'acp-chunk', 'acp-closed', 'acp-error', 'acp-ready', 'acp-run-end', 'acp-session-started',
      'acp-tool-request', 'acp-tool-step', 'acp-turn',
      'agent-resolve-result', 'attach-result', 'browser-exited', 'browser-started',
      'busy-transition', 'capture-reply', 'child-closed', 'child-created', 'child-state', 'clone-offer', 'exit', 'filesystem-event', 'filesystem-reply', 'gate-event', 'keep-alive-state', 'mcp-call', 'mcp-cancel', 'name-in-use',
      'output', 'resume-cancel', 'resume-event', 'root-refused', 'run-clone-result', 'session-state-result', 'shell-history',
      'sql-artifact-chunk', 'sql-reply', 'store-ready', 'transcript',
      'workspace-failed', 'workspace-ready',
    ]);
  });

  it('keeps the two directions disjoint', () => {
    const client = Object.keys(CLIENT_FRAME_TYPES);
    expect(client.filter((type) => Object.hasOwn(SERVER_FRAME_TYPES, type))).toEqual([]);
  });

  it('decodes every admitted type rather than refusing one as unknown', () => {
    const admitted = [...Object.keys(CLIENT_FRAME_TYPES), ...Object.keys(SERVER_FRAME_TYPES)];
    // Each is sent with no fields, so every decoder rejects it as malformed — the point is that
    // none comes back as *unknown*, which is what an admitted-but-undecoded type would produce.
    // `shutdown` and `session-state` carry no fields at all — one workspace per peer leaves nothing
    // to address — so they are the two types that decode cleanly on their own.
    const payloadFree = ['shutdown', 'session-state'];
    expect(admitted).toEqual(expect.arrayContaining(payloadFree));
    expect(payloadFree.map((type) => decodeFrame(JSON.stringify({ type })))).toEqual(payloadFree.map((type) => ({ type })));
    const withPayload = admitted.filter((type) => !payloadFree.includes(type));
    for (const type of withPayload) {
      expect(decodeFrame(JSON.stringify({ type }))).toEqual({
        error: expect.stringContaining(`Malformed remote frame "${type}"`),
      });
    }
  });
});

// The expected wire values below are written out by hand, not read from BINARY_FIELDS. A field left
// out of the declaration stays plain on the wire and fails here, instead of agreeing with the
// declaration's own account of itself.
describe('base64 field declaration', () => {
  const b64 = (text: string) => Buffer.from(text, 'utf8').toString('base64');

  it.each([
    ['input', { type: 'input', id: 'r1', data: 'one\ntwo' }, { data: b64('one\ntwo') }],
    ['output', { type: 'output', id: 'r1', data: 'one\ntwo' }, { data: b64('one\ntwo') }],
    ['transcript', { type: 'transcript', blocks: ['one\ntwo', 'three'] }, { blocks: [b64('one\ntwo'), b64('three')] }],
    ['shell-history', {
      type: 'shell-history', id: 'r1',
      runs: [{ source: 'input', text: 'one\ntwo' }, { source: 'output', text: 'three' }],
    }, { runs: [{ source: 'input', text: b64('one\ntwo') }, { source: 'output', text: b64('three') }] }],
    ['acp-run', {
      type: 'acp-run', id: 'r1', text: 'one\ntwo', snapshot: { kind: 'agent', grants: [], askUser: false },
    }, { text: b64('one\ntwo') }],
    ['acp-turn', { type: 'acp-turn', id: 'r1', phase: 'end', display: 'one\ntwo' }, { display: b64('one\ntwo') }],
    ['acp-tool-result', { type: 'acp-tool-result', id: 'r1', request: 0, output: 'one\ntwo' }, { output: b64('one\ntwo') }],
    ['mcp-result', { type: 'mcp-result', call: 'call-1', text: 'one\ntwo', isError: true }, { text: b64('one\ntwo') }],
    ['acp-tool-request', { type: 'acp-tool-request', id: 'r1', request: 0, command: 'one\ntwo' }, { command: b64('one\ntwo') }],
    ['mcp-call', { type: 'mcp-call', call: 'call-1', tool: 'file read', args: 'one\ntwo' }, { args: b64('one\ntwo') }],
    ['acp-tool-step', {
      type: 'acp-tool-step', id: 'r1', command: 'one\ntwo', result: 'three\nfour', workspace: true,
    }, { command: b64('one\ntwo'), result: b64('three\nfour') }],
    ['acp-chunk', { type: 'acp-chunk', id: 'r1', text: 'one\ntwo' }, { text: b64('one\ntwo') }],
    ['acp-activity', { type: 'acp-activity', id: 'r1', kind: 'thought', text: 'one\ntwo' }, { text: b64('one\ntwo') }],
    ['gate-event', {
      type: 'gate-event', id: 'r1', message: 'gate', capturedAt: 1, capture: 'one\ntwo',
    }, { capture: b64('one\ntwo') }],
    ['resume-event', {
      type: 'resume-event', id: 'r1', reset: { kind: 'in', ms: 1 }, capturedAt: 1, capture: 'one\ntwo',
    }, { capture: b64('one\ntwo') }],
    ['capture-reply', {
      type: 'capture-reply', id: 'r1', request: 'q1', text: 'one\ntwo', capturedAt: 1,
    }, { text: b64('one\ntwo') }],
  ] as Array<[string, RemoteFrame, Record<string, unknown>]>)(
    'base64-encodes the declared fields of %s', (_type, frame, expected) => {
      expect(JSON.parse(encodeFrame(frame))).toMatchObject(expected);
      expect(decodeFrame(encodeFrame(frame))).toEqual(frame);
    },
  );

  it.each([
    ['an acp-turn start', { type: 'acp-turn', id: 'r1', phase: 'start', first: true }],
    ['an acp-tool-result without output', { type: 'acp-tool-result', id: 'r1', request: 0, error: 'failed' }],
    ['a gate-event without capture', { type: 'gate-event', id: 'r1', message: 'gate', capturedAt: 1 }],
    ['a resume-event without capture', { type: 'resume-event', id: 'r1', reset: { kind: 'in', ms: 1 }, capturedAt: 1 }],
    ['a capture-reply without text', { type: 'capture-reply', id: 'r1', request: 'q1', capturedAt: 1 }],
    ['an empty transcript', { type: 'transcript', blocks: [] }],
    ['an empty shell history', { type: 'shell-history', id: 'r1', runs: [] }],
  ] as Array<[string, RemoteFrame]>)('leaves the absent fields of %s alone', (_label, frame) => {
    expect(JSON.parse(encodeFrame(frame))).toEqual(frame);
  });

  it('declares a field list for every frame type', () => {
    const order = (a: string, b: string) => a.localeCompare(b);
    const admitted = [...Object.keys(CLIENT_FRAME_TYPES), ...Object.keys(SERVER_FRAME_TYPES)].toSorted(order);
    expect(Object.keys(BINARY_FIELDS).toSorted(order)).toEqual(admitted);
  });

  it('declares binary fields for exactly the frames that carry them', () => {
    const order = (a: string, b: string) => a.localeCompare(b);
    const withFields = Object.entries(BINARY_FIELDS)
      .filter(([, fields]) => fields.length > 0)
      .map(([type]) => type)
      .toSorted(order);
    expect(withFields).toEqual([
      'acp-activity', 'acp-chunk', 'acp-run', 'acp-tool-request', 'acp-tool-result', 'acp-tool-step', 'acp-turn',
      'capture-reply', 'gate-event', 'input', 'mcp-call', 'mcp-result', 'output', 'resume-event', 'shell-history', 'transcript',
    ]);
  });
});

describe('handshake', () => {
  // The root is settled after the handshake, by the first `provision` or `attach`, so the line
  // cannot carry it.
  it('announces the sentinel and this build\'s version, and no root', () => {
    const line = encodeHandshake();
    expect(line.startsWith(HANDSHAKE_SENTINEL)).toBe(true);
    expect(line).not.toContain('root');
    expect(parseHandshake(line)).toEqual({ version: REMOTE_PROTOCOL_VERSION });
  });

  it('parses a handshake preceded by terminal output on the same line', () => {
    expect(parseHandshake(`motd tail ${encodeHandshake()}`)).toEqual({ version: REMOTE_PROTOCOL_VERSION });
  });

  it('rejects a mismatched protocol version, naming both versions', () => {
    const line = `${HANDSHAKE_SENTINEL} ${JSON.stringify({ version: REMOTE_PROTOCOL_VERSION + 1, root: '/srv/proj' })}`;
    const parsed = parseHandshake(line);
    expect(parsed).toEqual({ error: expect.stringContaining(String(REMOTE_PROTOCOL_VERSION + 1)), refused: true });
    expect('error' in parsed && parsed.error).toContain(String(REMOTE_PROTOCOL_VERSION));
  });

  it('carries a refusal through the handshake codec', () => {
    const refusal = 'Remote Node.js is 24.9.0. Update it to 24.10.0 or later.';
    expect(parseHandshake(encodeHandshake(undefined, refusal))).toEqual({ error: refusal, refused: true });
  });

  it('marks a refusal in unfamiliar wording as refused', () => {
    const refusal = 'This host cannot serve a launch today.';
    expect(parseHandshake(encodeHandshake(undefined, refusal))).toEqual({ error: refusal, refused: true });
  });

  it('checks the protocol version before a refusal', () => {
    const line = `${HANDSHAKE_SENTINEL} ${JSON.stringify({ version: REMOTE_PROTOCOL_VERSION + 1, refusal: 'old node' })}`;
    expect(parseHandshake(line)).toEqual({
      error: expect.stringContaining('Remote janissary speaks protocol version'),
      refused: true,
    });
  });

  it('refuses a version-47 peer at the exact-version handshake', () => {
    const parsed = parseHandshake(`${HANDSHAKE_SENTINEL} ${JSON.stringify({ version: 47 })}`);
    expect(parsed).toEqual({ error: expect.stringContaining('Update janissary'), refused: true });
    expect('error' in parsed && parsed.error).toContain(String(REMOTE_PROTOCOL_VERSION));
  });

  // What each older version gets wrong is told once in the version history beside
  // `REMOTE_PROTOCOL_VERSION` in `protocol.ts`; this case only pins the handshake's refusal.
  it.each(Array.from({ length: REMOTE_PROTOCOL_VERSION - 1 }, (_unused, index) => index + 1))(
    'rejects a remote speaking older protocol version %i', (version) => {
    const parsed = parseHandshake(`${HANDSHAKE_SENTINEL} ${JSON.stringify({ version, root: '/srv/proj' })}`);
    expect(parsed).toEqual({ error: expect.stringContaining('Update janissary'), refused: true });
    expect('error' in parsed && parsed.error).toContain(String(REMOTE_PROTOCOL_VERSION));
    },
  );

  it('rejects a malformed handshake payload', () => {
    expect(parseHandshake(`${HANDSHAKE_SENTINEL} {oops`)).toEqual({
      error: expect.stringContaining('Malformed remote handshake'),
    });
  });
});

describe('heldBackLength', () => {
  it('holds nothing back for ordinary terminal output', () => {
    expect(heldBackLength('admin@devbox\'s password: ')).toBe(0);
  });

  it('holds back exactly the tail that could be the sentinel split across two reads', () => {
    expect(heldBackLength(`ready\n${HANDSHAKE_SENTINEL.slice(0, 5)}`)).toBe(5);
  });

  it('holds nothing back for a tail that only resembles the sentinel', () => {
    expect(heldBackLength('__JANUS_OTHER')).toBe(0);
  });
});

describe('remote SQL frames', () => {
  const schemaResult = {
    kind: 'schema', requestId: 'q1', database: 'memory', objects: [],
  };

  it('round-trips a correlated SQL request and its schema answer', () => {
    const operation = { action: 'schema' } as const;
    const request = {
      type: 'sql-request', session: 'session-1', id: 'r1', request: 'q1', database: 'memory', operation,
    } as const;
    expect(roundTrip(request)).toEqual(request);
    const reply = { type: 'sql-reply', id: 'r1', request: 'q1', result: schemaResult } as const;
    expect(roundTrip(reply)).toEqual(reply);
  });

  it('carries a missing-database mark through a SQL reply', () => {
    const reply = {
      type: 'sql-reply', id: 'r1', request: 'q1',
      result: { ...schemaResult, error: 'Database "memory" does not exist. Create it to start.', missing: true },
    } as const;
    expect(roundTrip(reply)).toEqual(reply);
  });

  it.each([
    [{ type: 'sql-request', session: 'session-1', id: '', request: 'q1', database: 'memory', operation: { action: 'schema' } }],
    [{ type: 'sql-request', session: 'session-1', id: 'r1', request: '', database: 'memory', operation: { action: 'schema' } }],
    [{ type: 'sql-reply', id: 'r1', request: 'q1', result: schemaResult, error: 'no' }],
    [{ type: 'sql-reply', id: 'r1', request: 'q1', result: { ...schemaResult, missing: false } }],
    [{ type: 'sql-reply', id: '', request: 'q1' }],
    [{ type: 'store-ready', id: 'r1', store: '' }],
    [{ type: 'sql-artifact-request', session: 'session-1', id: 'r1', request: 'q1', kind: 'pdf', name: 'x' }],
    [{ type: 'sql-artifact-chunk', id: 'r1', request: 'q1', index: 2, total: 2, length: 0, bytes: '', final: true }],
    [{ type: 'sql-artifact-ack', session: 'session-1', id: 'r1', request: '', index: 0 }],
  ])('refuses an undeclared or incomplete %j', (frame) => {
    expect(decodeFrame(JSON.stringify(frame))).toEqual({ error: expect.stringContaining('Malformed remote frame') });
  });

  it('withholds an absolute export path from a remote answer', () => {
    const reply = {
      type: 'sql-reply', id: 'r1', request: 'q1',
      result: {
        kind: 'export', requestId: 'q1', database: 'memory',
        path: '/srv/ws/orders.csv', name: 'orders.csv', size: '12 B', rows: 2,
      },
    } as const;
    expect(roundTrip(reply)).toEqual({
      ...reply,
      result: { ...reply.result, path: '' },
    });
  });

  it('keeps the console text but marks a withheld file path from a remote answer', () => {
    const reply = {
      type: 'sql-reply', id: 'r1', request: 'q1',
      result: {
        kind: 'query', requestId: 'q1', database: 'memory',
        grid: {
          sql: 'SELECT 1', parameters: [], columns: ['n'], rows: [],
          total: 0, unfilteredTotal: 0, offset: 0, limit: 100, order: [],
        },
        report: { text: 'Query returned 0 rows.', file: '/srv/ws/result.txt' },
      },
    } as const;
    expect(roundTrip(reply)).toEqual({
      ...reply,
      result: { ...reply.result, report: { text: 'Query returned 0 rows.', file: '' } },
    });
  });

  it.each([
    'a string',
    { text: 42 },
    { text: 'Query returned 0 rows.', file: 42 },
  ])('refuses a query result whose report is %j', (report) => {
    const frame = {
      type: 'sql-reply', id: 'r1', request: 'q1',
      result: {
        kind: 'query', requestId: 'q1', database: 'memory',
        grid: {
          sql: 'SELECT 1', parameters: [], columns: ['n'], rows: [],
          total: 0, unfilteredTotal: 0, offset: 0, limit: 100, order: [],
        },
        report,
      },
    };
    expect(decodeFrame(JSON.stringify(frame))).toEqual({
      error: 'Malformed remote frame "sql-reply".',
    });
  });

  it('carries artifact bytes verbatim rather than base64-encoding them twice', () => {
    const chunk = {
      type: 'sql-artifact-chunk', id: 'r1', request: 'q1', index: 0, total: 1, length: 4, bytes: 'YWJjZA==', final: true,
    } as const;
    expect((JSON.parse(encodeFrame(chunk)) as { bytes: string }).bytes).toBe('YWJjZA==');
    expect(roundTrip(chunk)).toEqual(chunk);
  });

  it('round-trips the artifact request and acknowledgement correlation fields', () => {
    const request = {
      type: 'sql-artifact-request', session: 'session-1', id: 'r1', request: 'q1', kind: 'json', name: 'orders.json',
    } as const;
    expect(roundTrip(request)).toEqual(request);
    const ack = { type: 'sql-artifact-ack', session: 'session-1', id: 'r1', request: 'q1', index: 3 } as const;
    expect(roundTrip(ack)).toEqual(ack);
  });

  it.each([
    { bytes: 'not base64!', length: 11 },
    { bytes: 'YWJjZA==', length: 3 },
    { bytes: Buffer.alloc(65 * 1024).toString('base64'), length: 65 * 1024 },
  ])('refuses a chunk whose bytes do not match the declared length and bound', (fields) => {
    const frame = { type: 'sql-artifact-chunk', id: 'r1', request: 'q1', index: 0, total: 1, final: true, ...fields };
    expect(decodeFrame(JSON.stringify(frame))).toEqual({ error: 'Malformed remote frame "sql-artifact-chunk".' });
  });

  it('decodes a chunk declaring more than the artifact size ceiling for staging to refuse', () => {
    const frame = {
      type: 'sql-artifact-chunk', id: 'r1', request: 'q1', index: 0,
      total: Math.ceil(SQL_ARTIFACT_MAX_BYTES / SQL_ARTIFACT_CHUNK_BYTES) + 1,
      length: 0, bytes: '', final: false,
    } as const;
    expect(decodeFrame(JSON.stringify(frame))).toEqual(frame);
  });
});
