import { openSync, readSync, closeSync, statSync } from 'node:fs';
import { StringDecoder } from 'node:string_decoder';
import { parseRecordLine } from './json.js';

// An incremental reader over a JSONL file another process is appending to. It reads only the bytes
// added since the previous call (a positional read from its own offset, never a whole-file re-read —
// a session file grows without bound), and holds back a trailing partial line until its newline
// arrives, because a read routinely lands mid-record.
export class JsonlTail {
  private offset = 0;
  private pending = '';
  private decoder = new StringDecoder('utf8');

  constructor(readonly file: string) {}

  // The complete records appended since the last read. A file that has shrunk (rotated or replaced)
  // is treated as a fresh file and read from the start; a read error yields nothing, leaving the
  // offset where it was so the next poll retries.
  read(): Record<string, unknown>[] {
    const size = this.size();
    if (size === undefined) return [];
    if (size < this.offset) {
      this.offset = 0;
      this.pending = '';
      this.decoder = new StringDecoder('utf8');
    }
    if (size === this.offset) return [];
    const chunk = this.readFrom(size - this.offset);
    if (chunk === undefined) return [];
    const lines = (this.pending + chunk).split('\n');
    this.pending = lines.pop() ?? '';
    return lines.map((line) => parseRecordLine(line)).filter((record) => record !== undefined);
  }

  private size(): number | undefined {
    try {
      return statSync(this.file).size;
    } catch {
      return undefined;
    }
  }

  // Advance by the bytes read. The decoder holds an incomplete character until the next poll
  // so a split inside a filename or tool argument preserves the original text.
  private readFrom(length: number): string | undefined {
    const buffer = Buffer.alloc(length);
    let handle: number | undefined;
    try {
      handle = openSync(this.file, 'r');
      const read = readSync(handle, buffer, 0, length, this.offset);
      this.offset += read;
      return this.decoder.write(buffer.subarray(0, read));
    } catch {
      return undefined;
    } finally {
      if (handle !== undefined) closeSync(handle);
    }
  }
}
