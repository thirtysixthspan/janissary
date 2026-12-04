import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SQL_ARTIFACT_CHUNK_BYTES, SQL_ARTIFACT_MAX_BYTES } from '../sql-frames.js';
import { SqlArtifactStaging } from './sql-artifact-staging.js';

function chunk(index: number, total: number, text: string, final = index === total - 1) {
  return { index, total, length: Buffer.byteLength(text), bytes: Buffer.from(text).toString('base64'), final };
}

function gone(staging: SqlArtifactStaging): boolean {
  return !existsSync(path.dirname(staging.completedPath()));
}

describe('SqlArtifactStaging', () => {
  it('appends ordered chunks and exposes the path only after the final validated chunk', () => {
    const staging = new SqlArtifactStaging('orders.csv');
    expect(staging.accept(chunk(0, 2, 'first,'))).toBe('accepted');
    expect(existsSync(staging.completedPath())).toBe(true);
    expect(staging.accept(chunk(1, 2, 'second'))).toBe('complete');
    expect(readFileSync(staging.completedPath(), 'utf8')).toBe('first,second');
    staging.discard();
    expect(gone(staging)).toBe(true);
  });

  it('rejects a duplicate chunk and deletes the staged bytes', () => {
    const staging = new SqlArtifactStaging('orders.csv');
    expect(staging.accept(chunk(0, 2, 'first,'))).toBe('accepted');
    expect(staging.accept(chunk(0, 2, 'first,'))).toBe('invalid');
    expect(gone(staging)).toBe(true);
  });

  it('rejects an out-of-order chunk and deletes the staged bytes', () => {
    const staging = new SqlArtifactStaging('orders.csv');
    expect(staging.accept(chunk(0, 3, 'first,'))).toBe('accepted');
    expect(staging.accept(chunk(2, 3, 'third'))).toBe('invalid');
    expect(gone(staging)).toBe(true);
  });

  it('rejects a declared-length mismatch and an inconsistent total', () => {
    const staging = new SqlArtifactStaging('orders.csv');
    expect(staging.accept({ ...chunk(0, 2, 'abcd'), length: 3 })).toBe('invalid');
    expect(gone(staging)).toBe(true);

    const other = new SqlArtifactStaging('orders.csv');
    expect(other.accept(chunk(0, 2, 'first,'))).toBe('accepted');
    expect(other.accept(chunk(1, 3, 'second'))).toBe('invalid');
    expect(gone(other)).toBe(true);
  });

  it('rejects a chunk larger than the 64 KiB bound', () => {
    const staging = new SqlArtifactStaging('orders.csv');
    const bytes = 'a'.repeat(SQL_ARTIFACT_CHUNK_BYTES + 1);
    expect(staging.accept(chunk(0, 1, bytes))).toBe('invalid');
    expect(gone(staging)).toBe(true);
  });

  it('rejects a cumulative byte total beyond the artifact ceiling and deletes the staged bytes', () => {
    const staging = new SqlArtifactStaging('orders.csv');
    const bytes = Buffer.alloc(SQL_ARTIFACT_CHUNK_BYTES, 'a').toString('base64');
    const total = Math.ceil(SQL_ARTIFACT_MAX_BYTES / SQL_ARTIFACT_CHUNK_BYTES) + 1;
    for (let index = 0; index < total - 1; index += 1) {
      expect(staging.accept({ index, total, length: SQL_ARTIFACT_CHUNK_BYTES, bytes, final: false })).toBe('accepted');
    }
    expect(staging.accept({ index: total - 1, total, length: 1, bytes: 'YQ==', final: true })).toBe('invalid');
    expect(gone(staging)).toBe(true);
  });
});
