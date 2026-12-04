import { closeSync, mkdtempSync, openSync, rmSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { SQL_ARTIFACT_CHUNK_BYTES, SQL_ARTIFACT_MAX_BYTES, type RemoteSqlArtifactChunkFrame } from '../sql-frames.js';

export type SqlArtifactChunk = Pick<RemoteSqlArtifactChunkFrame, 'index' | 'total' | 'length' | 'bytes' | 'final'>;
export type SqlArtifactAcceptance = 'invalid' | 'accepted' | 'complete';

function stagedName(name: string): string {
  const safe = path.basename(name).replaceAll(/[^A-Za-z0-9._-]/gu, '-');
  return /[A-Za-z0-9]/u.test(safe) ? safe : 'artifact';
}

export class SqlArtifactStaging {
  private readonly dir: string;
  private readonly file: string;
  private handle: number | undefined;
  private total = 0;
  private next = 0;
  private stagedBytes = 0;

  constructor(name: string) {
    this.dir = mkdtempSync(path.join(tmpdir(), 'janus-sql-artifact-'));
    this.file = path.join(this.dir, stagedName(name));
    this.handle = openSync(this.file, 'w');
  }

  accept(chunk: SqlArtifactChunk): SqlArtifactAcceptance {
    const bytes = Buffer.from(chunk.bytes, 'base64');
    const valid = chunk.index === this.next
      && chunk.total > 0
      && (this.total === 0 || this.total === chunk.total)
      && chunk.index < chunk.total
      && chunk.length === bytes.length
      && chunk.length <= SQL_ARTIFACT_CHUNK_BYTES
      && chunk.total <= Math.ceil(SQL_ARTIFACT_MAX_BYTES / SQL_ARTIFACT_CHUNK_BYTES)
      && this.stagedBytes + bytes.length <= SQL_ARTIFACT_MAX_BYTES
      && (!chunk.final || chunk.index === chunk.total - 1);
    if (!valid) { this.discard(); return 'invalid'; }
    if (this.total === 0) this.total = chunk.total;
    this.stagedBytes += bytes.length;
    writeSync(this.handle!, bytes);
    this.next += 1;
    if (!chunk.final) return 'accepted';
    closeSync(this.handle!);
    this.handle = undefined;
    return 'complete';
  }

  completedPath(): string { return this.file; }

  discard(): void {
    if (this.handle !== undefined) {
      closeSync(this.handle);
      this.handle = undefined;
    }
    rmSync(this.dir, { recursive: true, force: true });
  }
}
