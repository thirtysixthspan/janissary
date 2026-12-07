import { describe, it, expect } from 'vitest';
import { WriteBoundary, type WriteLease } from './write-boundary.js';

describe('WriteBoundary', () => {
  it('releases the lease when a start callback throws so a later acquire still runs', () => {
    const writes: string[] = [];
    const boundary = new WriteBoundary((_id, data) => { writes.push(data); });
    const ran: string[] = [];

    expect(() => {
      boundary.acquire('pty-1', () => {
        boundary.hold('pty-1', 'typed');
        boundary.acquire('pty-1', (next) => {
          ran.push('second');
          next.release();
        });
        throw new Error('paste failed');
      });
    }).toThrow('paste failed');

    expect(ran).toEqual(['second']);
    expect(writes).toEqual(['typed']);
    expect(boundary.hold('pty-1', 'later')).toBe(false);
  });

  it('advances the waiting queue when a replay write throws', () => {
    const boundary = new WriteBoundary((_id, data) => {
      if (data === 'typed') throw new Error('replay failed');
    });
    const ran: string[] = [];
    let lease: WriteLease | undefined;

    boundary.acquire('pty-1', (held) => { lease = held; });
    boundary.hold('pty-1', 'typed');
    boundary.acquire('pty-1', (next) => {
      ran.push('second');
      next.release();
    });

    expect(() => lease!.release()).toThrow('replay failed');
    expect(ran).toEqual(['second']);
    expect(boundary.hold('pty-1', 'later')).toBe(false);
  });
});
