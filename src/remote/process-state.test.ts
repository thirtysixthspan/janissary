import { describe, expect, it } from 'vitest';
import { normalizeSpawnFrame, spawnFrameState } from './process-state.js';

describe('spawnFrameState', () => {
  it('reports the remote shell identity, location, and launch mode', () => {
    expect(spawnFrameState({
      type: 'spawn', id: 'shell1', program: 'zsh', command: '', mode: 'pty', cols: 80, rows: 24,
      shell: { nonce: 'a'.repeat(32) }, offline: true, cwd: '/remote/workspace/src',
    })).toEqual({
      id: 'shell1', program: 'zsh', mode: 'pty', shell: { nonce: 'a'.repeat(32) },
      offline: true, cwd: '/remote/workspace/src',
    });
  });

  it('reports the MCP decision a harness spawn was launched with', () => {
    expect(spawnFrameState({
      type: 'spawn', id: 'rpty1', program: 'claude', command: 'claude', mode: 'pty', cols: 80, rows: 24,
      harness: 'claude', offline: false, mcp: true,
    })).toEqual({ id: 'rpty1', program: 'claude', mode: 'pty', harness: 'claude', offline: false, mcp: true });
  });

  it('reports the memory decision a harness spawn was launched with', () => {
    expect(spawnFrameState({
      type: 'spawn', id: 'rpty1', program: 'claude', command: 'claude', mode: 'pty', cols: 80, rows: 24,
      harness: 'claude', mcp: true, memory: true,
    })).toEqual({ id: 'rpty1', program: 'claude', mode: 'pty', harness: 'claude', mcp: true, memory: true });
  });

  it('reports the browser decision a harness spawn was launched with', () => {
    expect(spawnFrameState({
      type: 'spawn', id: 'rpty1', program: 'claude', command: 'claude', mode: 'pty', cols: 80, rows: 24,
      harness: 'claude', browser: true,
    })).toEqual({ id: 'rpty1', program: 'claude', mode: 'pty', harness: 'claude', browser: true });
  });

  it('reports the keep-alive setting a harness spawn was launched with', () => {
    expect(spawnFrameState({
      type: 'spawn', id: 'rpty1', program: 'claude', command: 'claude', mode: 'pty', cols: 80, rows: 24,
      harness: 'claude', keepAlive: { minutes: 50, limitMinutes: 240 },
    })).toEqual({
      id: 'rpty1', program: 'claude', mode: 'pty', harness: 'claude',
      keepAlive: { minutes: 50, limitMinutes: 240 },
    });
  });

  it('leaves the keepAlive key out when the spawn carries none', () => {
    const state = spawnFrameState({
      type: 'spawn', id: 'rpty1', program: 'claude', command: 'claude', mode: 'pty', cols: 80, rows: 24,
      harness: 'claude', mcp: true,
    });
    expect(Object.hasOwn(state, 'keepAlive')).toBe(false);
  });

  it('leaves the browser key out when the spawn carries none', () => {
    const state = spawnFrameState({
      type: 'spawn', id: 'rpty1', program: 'claude', command: 'claude', mode: 'pty', cols: 80, rows: 24,
      harness: 'claude', mcp: true,
    });
    expect(Object.hasOwn(state, 'browser')).toBe(false);
  });

  it('leaves the memory key out when the spawn carries none', () => {
    const state = spawnFrameState({
      type: 'spawn', id: 'rpty1', program: 'claude', command: 'claude', mode: 'pty', cols: 80, rows: 24,
      harness: 'claude', mcp: true,
    });
    expect(Object.hasOwn(state, 'memory')).toBe(false);
  });
});

describe('normalizeSpawnFrame', () => {
  it('turns an offline frame carrying mcp and memory into no MCP and no memory', () => {
    const normalized = normalizeSpawnFrame({
      type: 'spawn', id: 'rpty1', program: 'claude', command: 'claude', mode: 'pty', cols: 80, rows: 24,
      harness: 'claude', offline: true, mcp: true, memory: true,
    });

    expect(normalized).toEqual({
      type: 'spawn', id: 'rpty1', program: 'claude', command: 'claude', mode: 'pty', cols: 80, rows: 24,
      harness: 'claude', offline: true, mcp: false,
    });
    expect(Object.hasOwn(normalized, 'memory')).toBe(false);
  });

  it('keeps the keep-alive setting on an offline frame', () => {
    const normalized = normalizeSpawnFrame({
      type: 'spawn', id: 'rpty1', program: 'claude', command: 'claude', mode: 'pty', cols: 80, rows: 24,
      harness: 'claude', offline: true, mcp: true, memory: true, keepAlive: { minutes: 50 },
    });

    expect(normalized.keepAlive).toEqual({ minutes: 50 });
  });

  it('leaves a frame whose offline is false identical', () => {
    const frame = {
      type: 'spawn' as const, id: 'rpty1', program: 'claude', command: 'claude', mode: 'pty' as const,
      cols: 80, rows: 24, harness: 'claude', offline: false, mcp: true, memory: true,
    };

    expect(normalizeSpawnFrame(frame)).toBe(frame);
  });

  it('leaves a frame with no offline key identical', () => {
    const frame = {
      type: 'spawn' as const, id: 'rpty1', program: 'claude', command: 'claude', mode: 'pty' as const,
      cols: 80, rows: 24, harness: 'claude', mcp: true, memory: true,
    };

    expect(normalizeSpawnFrame(frame)).toBe(frame);
  });
});
