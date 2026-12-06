import type { IBufferCell, IBufferLine, Terminal } from '@xterm/headless';

// The mouse encodings a program selects with DECSET, kept as the mode numbers themselves: they
// are what the snapshot has to write back, and xterm's names for them are internal.
export type MouseEncodingMode = 1005 | 1006 | 1015 | 1016;

const MOUSE_ENCODING_MODES: readonly MouseEncodingMode[] = [1005, 1006, 1015, 1016];

export function isMouseEncodingMode(value: number): value is MouseEncodingMode {
  // The widening cast is what lets a number be looked up in a tuple of literals.
  return (MOUSE_ENCODING_MODES as readonly number[]).includes(value);
}

export type ScreenSnapshotOptions = {
  // The encoding last selected by the harness, if it selected one. Tracked beside the mirror
  // because the terminal's public modes expose the tracking protocol but not the encoding.
  mouseEncodingMode?: MouseEncodingMode;
  cursorVisible: boolean;
};

// One self-contained sequence that brings any terminal to the mirror's current state: what a
// terminal attaching to an already-running PTY needs, since the program on the other end draws
// diffs against a screen the new terminal never had. Everything the program enabled earlier is
// restored here, the mouse modes among it, and everything unknown is reset rather than kept.
export function serializeScreen(term: Terminal, options: ScreenSnapshotOptions): string {
  const buffer = term.buffer.active;
  // RIS first: a terminal that lost output can be holding a half-parsed escape sequence, a stray
  // charset or scroll margins. Resetting everything and restoring what is known is the only way to
  // guarantee the snapshot itself parses as intended. Synchronized output is turned off for the
  // same reason: a mirror caught mid-frame would otherwise hold everything after it back.
  const parts = ['\u{1B}c', '\u{1B}[?2026l', buffer.type === 'alternate' ? '\u{1B}[?1049h' : '\u{1B}[?1049l', '\u{1B}[H\u{1B}[2J'];
  const cell = buffer.getNullCell();
  for (let y = 0; y < term.rows; y++) {
    const line = buffer.getLine(buffer.viewportY + y);
    if (line) drawRow(parts, line, y, term.cols, cell);
  }
  parts.push('\u{1B}[0m', ...modeSequences(term, options),
    // The cursor is placed last because setting origin mode moves it, and the snapshot never
    // restores scroll margins, so a coordinate under origin mode with full-screen margins is the
    // absolute one.
    `\u{1B}[${buffer.baseY + buffer.cursorY - buffer.viewportY + 1};${buffer.cursorX + 1}H`);
  return parts.join('');
}

// One row of the snapshot: cursor-addressed to its own line, styled runs as short as they can be,
// and nothing after the last painted column.
function drawRow(parts: string[], line: IBufferLine, y: number, cols: number, cell: IBufferCell): void {
  const last = lastPaintedColumn(line, cols, cell);
  if (last < 0) return;
  parts.push(`\u{1B}[${y + 1};1H`);
  let style = '';
  for (let x = 0; x <= last; x++) {
    line.getCell(x, cell);
    // A zero-width cell is the second half of a wide character the cell before it already drew.
    if (!cell || cell.getWidth() === 0) continue;
    const next = sgr(cell);
    parts.push(next === style ? cell.getChars() || ' ' : next + (cell.getChars() || ' '));
    style = next;
  }
}

// The rightmost column holding something other than a plain space, or -1 for an empty row.
function lastPaintedColumn(line: IBufferLine, cols: number, cell: IBufferCell): number {
  let last = -1;
  for (let x = 0; x < cols; x++) {
    line.getCell(x, cell);
    if (cell && painted(cell)) last = x;
  }
  return last;
}

// Whether a cell would show anything: text, or any styling a space still paints with.
function painted(cell: IBufferCell): boolean {
  const chars = cell.getChars();
  if (chars !== '' && chars !== ' ') return true;
  return !cell.isFgDefault() || !cell.isBgDefault() || cell.isBold() !== 0 || cell.isDim() !== 0
    || cell.isItalic() !== 0 || cell.isUnderline() !== 0 || cell.isBlink() !== 0 || cell.isInverse() !== 0
    || cell.isInvisible() !== 0 || cell.isStrikethrough() !== 0;
}

function sgr(cell: IBufferCell): string {
  return `\u{1B}[${[0, ...attributeCodes(cell), ...colorCodes(cell)].join(';')}m`;
}

function attributeCodes(cell: IBufferCell): number[] {
  const codes: number[] = [];
  if (cell.isBold()) codes.push(1);
  if (cell.isDim()) codes.push(2);
  if (cell.isItalic()) codes.push(3);
  if (cell.isUnderline()) codes.push(4);
  if (cell.isBlink()) codes.push(5);
  if (cell.isInverse()) codes.push(7);
  if (cell.isInvisible()) codes.push(8);
  if (cell.isStrikethrough()) codes.push(9);
  return codes;
}

// Default and palette colors as their short SGR forms, everything else in the extended form.
function colorCodes(cell: IBufferCell): (string | number)[] {
  return [...foregroundCodes(cell), ...backgroundCodes(cell)];
}

function foregroundCodes(cell: IBufferCell): (string | number)[] {
  const color = cell.getFgColor();
  if (cell.isFgDefault()) return [39];
  if (cell.isFgPalette()) return [paletteCode(color, true)];
  if (cell.isFgRGB()) return [`38;2;${(color >> 16) & 255};${(color >> 8) & 255};${color & 255}`];
  return [];
}

function backgroundCodes(cell: IBufferCell): (string | number)[] {
  const color = cell.getBgColor();
  if (cell.isBgDefault()) return [49];
  if (cell.isBgPalette()) return [paletteCode(color, false)];
  if (cell.isBgRGB()) return [`48;2;${(color >> 16) & 255};${(color >> 8) & 255};${color & 255}`];
  return [];
}

// A palette entry: the 16 base colors keep their dedicated codes, the rest go through 38/48;5.
function paletteCode(color: number, foreground: boolean): string | number {
  if (color >= 16) return `${foreground ? 38 : 48};5;${color}`;
  if (color < 8) return (foreground ? 30 : 40) + color;
  return (foreground ? 90 : 100) + color - 8;
}

// Every mode the snapshot restores, set or reset explicitly so the result does not depend on what
// the receiving terminal had before. Mouse tracking is the one that matters most: without it the
// harness's click, drag and wheel handling is simply never enabled.
function modeSequences(term: Terminal, options: ScreenSnapshotOptions): string[] {
  const modes = term.modes;
  const toggles: [boolean, string, string][] = [
    [modes.applicationCursorKeysMode, '\u{1B}[?1h', '\u{1B}[?1l'],
    [modes.applicationKeypadMode, '\u{1B}=', '\u{1B}>'],
    [modes.bracketedPasteMode, '\u{1B}[?2004h', '\u{1B}[?2004l'],
    [modes.insertMode, '\u{1B}[4h', '\u{1B}[4l'],
    [modes.originMode, '\u{1B}[?6h', '\u{1B}[?6l'],
    [modes.reverseWraparoundMode, '\u{1B}[?45h', '\u{1B}[?45l'],
    [modes.sendFocusMode, '\u{1B}[?1004h', '\u{1B}[?1004l'],
    [modes.wraparoundMode, '\u{1B}[?7h', '\u{1B}[?7l'],
  ];
  return [
    ...toggles.map(([on, set, reset]) => on ? set : reset),
    '\u{1B}[?9l\u{1B}[?1000l\u{1B}[?1002l\u{1B}[?1003l',
    '\u{1B}[?1005l\u{1B}[?1006l\u{1B}[?1015l\u{1B}[?1016l',
    ...mouseTracking(modes.mouseTrackingMode),
    ...(options.mouseEncodingMode === undefined ? [] : [`\u{1B}[?${options.mouseEncodingMode}h`]),
    options.cursorVisible ? '\u{1B}[?25h' : '\u{1B}[?25l',
  ];
}

function mouseTracking(mode: 'none' | 'x10' | 'vt200' | 'drag' | 'any'): string[] {
  if (mode === 'x10') return ['\u{1B}[?9h'];
  if (mode === 'vt200') return ['\u{1B}[?1000h'];
  if (mode === 'drag') return ['\u{1B}[?1002h'];
  if (mode === 'any') return ['\u{1B}[?1003h'];
  return [];
}
