import type { HarnessDetection } from './serve-processes-detect.js';
import type { ClientFrame } from './protocol-frames.js';

// The remote server's process table. Every remote harness tab, every remote tab's persistent
// shell, every PTY takeover, and every inline terminal card is one entry here — there is no second
// frame family, so there is no second table either.
//
// `pty` mode runs the program in a pseudo-terminal, exactly as the local server does. `pipe` mode
// runs a shell tab's persistent shell with plain pipes: that shell's protocol is sentinel-delimited
// text, and a tty's echo would feed each written command straight back into the reader's buffer and
// match the sentinel before the command had run.
//
// The spawn frame is kept beside the kill so the table can describe itself. An attaching janissary
// knows what it once started but not what survived, and only this side does — so `states()` reads
// the entries that are still here, which is the same fact `kill` and `finish` maintain rather than a
// second record that could disagree with them.
export type ProcessResources = {
  kill: () => void;
  writer: (data: string) => void;
  resizer?: (cols: number, rows: number) => void;
  detection?: HarnessDetection;
  browser?: BrowserHandle;
};
export type SpawnFrame = Extract<ClientFrame, { type: 'spawn' }>;
export type Entry = ProcessResources & { frame: SpawnFrame; store?: string };

// The e2e browser a `-b` spawn started on this host, if any. Closing it stops the guard, kills the
// confined Chromium, and removes the browser's scratch workspace — so a harness that exits on its
// own leaves nothing running, exactly as a killed one does.
export type BrowserHandle = { close: () => void } | undefined;

export type McpResultFrame = Extract<ClientFrame, { type: 'mcp-result' }>;
