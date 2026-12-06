import { describe, expect, it } from 'vitest';
import xterm, { type Terminal } from '@xterm/headless';
import { serializeScreen, type ScreenSnapshotOptions } from './screen-snapshot.js';

const { Terminal: HeadlessTerminal } = xterm;

function terminal(cols = 40, rows = 8): Terminal {
  return new HeadlessTerminal({ cols, rows, scrollback: 0, allowProposedApi: true });
}

function write(term: Terminal, data: string): Promise<void> {
  return new Promise((resolve) => { term.write(data, () => { resolve(); }); });
}

// What the buffer shows, row by row, trailing blanks dropped.
function visibleText(term: Terminal): string {
  const buffer = term.buffer.active;
  const lines: string[] = [];
  for (let y = 0; y < term.rows; y++) lines.push(buffer.getLine(buffer.viewportY + y)?.translateToString(true) ?? '');
  return lines.join('\n').trimEnd();
}

// The two states the public modes do not expose. Read privately on purpose: the point of the
// round-trip is that a real terminal, not the string we emitted, ended up in the source's state.
function unexposed(term: Terminal): { encoding: string; cursorHidden: boolean } {
  const core = (term as unknown as { _core: { coreMouseService: { _activeEncoding: string }; coreService: { isCursorHidden: boolean } } })._core;
  return { encoding: core.coreMouseService._activeEncoding, cursorHidden: core.coreService.isCursorHidden };
}

async function roundTrip(source: Terminal, options: ScreenSnapshotOptions): Promise<Terminal> {
  const target = terminal(source.cols, source.rows);
  await write(target, serializeScreen(source, options));
  return target;
}

describe('serializeScreen', () => {
  it('round-trips the screen, buffer, cursor, modes, encoding, and cursor visibility', async () => {
    const source = terminal();
    await write(source, '\u{1B}[?1049h\u{1B}[H\u{1B}[2J');
    await write(source, '\u{1B}[1;31mred\u{1B}[0m plain \u{1B}[1;4;38;5;200mstyled\u{1B}[0m\r\n');
    await write(source, 'wide 漢 char\r\n');
    await write(source, '\u{1B}[5;10Hpositioned');
    await write(source, '\u{1B}[?1002h\u{1B}[?1006h\u{1B}[?2004h\u{1B}[?25l');

    const target = await roundTrip(source, { mouseEncodingMode: 1006, cursorVisible: false });

    expect(visibleText(target)).toBe(visibleText(source));
    expect(target.modes).toEqual(source.modes);
    expect(target.buffer.active.type).toBe('alternate');
    expect({ x: target.buffer.active.cursorX, y: target.buffer.active.cursorY })
      .toEqual({ x: source.buffer.active.cursorX, y: source.buffer.active.cursorY });
    expect(unexposed(target)).toEqual(unexposed(source));
    expect(unexposed(target).encoding).toBe('SGR');
  });

  it('trims trailing blanks but keeps a blank cell that carries a background color', async () => {
    const source = terminal(20, 4);
    await write(source, 'hi\u{1B}[44m \u{1B}[0m');

    const target = await roundTrip(source, { cursorVisible: true });

    expect(visibleText(target)).toBe('hi');
    const cell = target.buffer.active.getNullCell();
    target.buffer.active.getLine(0)?.getCell(2, cell);
    expect(cell.getBgColor()).toBe(4);
  });

  it('resets every mouse encoding before setting the tracked one', () => {
    const source = terminal();
    const output = serializeScreen(source, { mouseEncodingMode: 1015, cursorVisible: true });
    const resets = output.indexOf('\u{1B}[?1005l\u{1B}[?1006l\u{1B}[?1015l\u{1B}[?1016l');
    expect(resets).toBeGreaterThanOrEqual(0);
    expect(output.indexOf('\u{1B}[?1015h')).toBeGreaterThan(resets);
    expect(output).not.toContain('\u{1B}[?1006h');
  });

  it('restores the normal buffer when the source is not on the alternate screen', async () => {
    const source = terminal();
    await write(source, 'normal screen text');
    const target = await roundTrip(source, { cursorVisible: true });
    expect(target.buffer.active.type).toBe('normal');
    expect(visibleText(target)).toBe('normal screen text');
  });
});
