import { encodeFrame } from '../protocol.js';
import type { ServerFrame } from '../protocol-frames.js';

export function writeFrame(frame: ServerFrame): void {
  process.stdout.write(`${encodeFrame(frame)}\n`);
}
