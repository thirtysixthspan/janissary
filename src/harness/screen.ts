import xterm, { type Terminal } from '@xterm/headless';
import { messageBus, type Subscription } from '../bus.js';
import { serializeScreen, isMouseEncodingMode, type MouseEncodingMode } from './screen-snapshot.js';

// `@xterm/headless` ships a CommonJS bundle whose named exports Node's ESM loader cannot detect
// statically — the module namespace it synthesizes holds only `default`. So `import { Terminal }`
// type-checks but throws SyntaxError under Node, while `import Terminal` binds the whole
// `module.exports` object (not the class) and fails as "default is not a constructor". Take the
// class off the default import, which Node sets to `module.exports`, and keep the named import
// type-only so it erases at compile time.
const { Terminal: HeadlessTerminal } = xterm;

// `settled` marks the one confirming re-read taken after output stops (see below): the screen is
// unchanged since the capture before it.
export type ScreenCapture = { text: string; capturedAt: number; title?: string; settled?: true };

// Delay between a PTY byte arriving and the screen being read: long enough for a burst of output
// to settle into a coherent frame, short enough that the capture reflects "now".
const CAPTURE_DELAY_MS = 1000;

// Mirrors one harness or SSH PTY into a headless terminal so its on-screen text can be read server-side.
// Captures are throttled on activity: the first `data` event schedules a read 1s later, and further
// events in that window neither reschedule nor extend it. Once output stops, the screen is re-read
// exactly once more a further 1s later, marked `settled`, so a consumer that needs an idle reading
// to hold across two captures (busy/ready tracking) gets its second one even when the harness goes
// silent the moment it returns to its prompt. Any data cancels that re-read, and after it an idle
// PTY schedules nothing at all. Only the latest capture is kept.
export class HarnessScreenReader {
  private term: Terminal;
  private subscription: Subscription;
  private pending: ReturnType<typeof setTimeout> | undefined;
  private settle: ReturnType<typeof setTimeout> | undefined;
  private capture: ScreenCapture | undefined;
  private title: string | undefined;
  private mouseEncodingMode: MouseEncodingMode | undefined;
  private cursorVisible = true;
  private disposed = false;
  private readonly observers = new Set<(capture: ScreenCapture) => void>();

  constructor(private id: string, cols: number, rows: number, private onCapture?: (capture: ScreenCapture) => void) {
    // allowProposedApi: the headless build gates the `buffer` read API behind it.
    this.term = new HeadlessTerminal({ cols, rows, scrollback: 0, allowProposedApi: true });
    // The terminal parses OSC 0/2 title sequences itself; retain the latest so each capture can
    // carry the title alongside the rendered text (harness busy/ready detection reads it).
    this.term.onTitleChange((title) => { this.title = title; });
    // Two states a snapshot needs that the terminal's public modes do not expose: cursor
    // visibility and the mouse encoding. Both arrive as DEC private modes, and xterm hands a CSI
    // handler the whole parameter list of every sequence it matches, so one handler per set/reset
    // reads all of them while returning false so the terminal still applies them itself.
    for (const final of ['h', 'l'] as const) {
      this.term.parser.registerCsiHandler({ prefix: '?', final }, (params) => {
        this.rememberModes(params, final === 'h');
        return false;
      });
    }
    this.subscription = messageBus.on('pty', ['data', 'exit', 'resize'], (event) => {
      if (event.id !== this.id) return;
      if (event.type === 'data') this.onData(event.data);
      else if (event.type === 'resize') this.term.resize(event.cols, event.rows);
      else this.dispose();
    });
  }

  // The most recent capture, or undefined if the PTY has never been quiet 1s after output.
  latestCapture(): ScreenCapture | undefined { return this.capture; }

  // Register an additional capture consumer after the wiring callback, for an observer that starts
  // with a later lifecycle edge than the tab's own. Returns an unsubscribe that is safe to call
  // after the reader is disposed.
  observe(observer: (capture: ScreenCapture) => void): () => void {
    this.observers.add(observer);
    return () => { this.observers.delete(observer); };
  }

  // The terminal's whole current state as one self-contained sequence, for a terminal attaching
  // to this PTY. The empty write's callback runs after every byte already received has been
  // parsed, so the snapshot cannot lag the stream it describes.
  snapshot(onReady: (data: string) => void): void {
    if (this.disposed) return;
    this.term.write('', () => {
      if (this.disposed) return;
      onReady(serializeScreen(this.term, {
        mouseEncodingMode: this.mouseEncodingMode,
        cursorVisible: this.cursorVisible,
      }));
    });
  }

  private rememberModes(params: (number | number[])[], set: boolean): void {
    for (const param of params) {
      if (typeof param !== 'number') continue;
      if (param === 25) this.cursorVisible = set;
      else if (isMouseEncodingMode(param)) {
        if (set) this.mouseEncodingMode = param;
        else if (this.mouseEncodingMode === param) this.mouseEncodingMode = undefined;
      }
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.pending !== undefined) clearTimeout(this.pending);
    this.pending = undefined;
    this.cancelSettle();
    this.observers.clear();
    this.subscription.unsubscribe();
    this.term.dispose();
  }

  private onData(data: string): void {
    this.term.write(data);
    this.cancelSettle();
    if (this.pending !== undefined) return;
    this.pending = setTimeout(() => {
      this.pending = undefined;
      // xterm parses write() input asynchronously; read the buffer only after the queue drains.
      this.term.write('', () => {
        if (this.disposed) return;
        this.captureNow(false);
        this.settle = setTimeout(() => {
          this.settle = undefined;
          this.captureNow(true);
        }, CAPTURE_DELAY_MS);
      });
    }, CAPTURE_DELAY_MS);
  }

  private cancelSettle(): void {
    if (this.settle !== undefined) clearTimeout(this.settle);
    this.settle = undefined;
  }

  private captureNow(settled: boolean): void {
    const buffer = this.term.buffer.active;
    const lines: string[] = [];
    for (let i = 0; i < buffer.length; i++) {
      lines.push(buffer.getLine(i)?.translateToString(true) ?? '');
    }
    while (lines.length > 0 && lines.at(-1) === '') lines.pop();
    this.capture = { text: lines.join('\n'), capturedAt: Date.now(), title: this.title, ...(settled && { settled: true as const }) };
    this.onCapture?.(this.capture);
    for (const observer of this.observers) observer(this.capture);
  }
}
