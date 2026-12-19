import type { Terminal } from '@xterm/xterm';
import { reportedPort } from '@shared/plugins/serve/shared';

// The port the server's startup line reports, and no other line, read from the terminal's finished
// rows so escape sequences and carriage-return redraws are already interpreted. A row the terminal
// wrapped is joined to the one before it, so a startup line wider than the terminal still reads
// whole, starting with `Serving` as `reportedPort` requires. The row the cursor sits on is still
// being written and is left for a later scan, and so is a line that wraps onto it, whose first rows
// could otherwise pass a half-written port for a finished one.
export function scanReportedPort(terminal: Pick<Terminal, 'buffer'>): number | undefined {
  const buffer = terminal.buffer.active;
  const finished = buffer.baseY + buffer.cursorY;
  let logical = '';
  for (let row = 0; row < finished; row++) {
    const line = buffer.getLine(row);
    if (!line) continue;
    const text = line.translateToString(true);
    if (line.isWrapped) {
      logical += text;
      continue;
    }
    const port = reportedPort(logical);
    if (port !== undefined) return port;
    logical = text;
  }
  if (buffer.getLine(finished)?.isWrapped) return undefined;
  return reportedPort(logical);
}
