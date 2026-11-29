import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Terminal } from '@xterm/xterm';
import { parseHarnessCommand } from '@shared/harness/command-parse';
import { parseTabCommand } from '@shared/commands/parse-tab';
import { parseQuestionCommand } from '@shared/question-command';
import { FILE_READ_USAGE } from '@shared/file-read/command';
import { insertMarkdownBlock } from './markdown-block';

// The usage error the `harness` command itself answers with for `command`, so the test renders the
// reply the way the shell tab receives it rather than a string retyped here.
function usageError(command: string): string {
  const parsed = parseHarnessCommand(command);
  return 'error' in parsed ? parsed.error : `no usage error for ${command}`;
}

const LAYOUT_USAGE = String.raw`Usage: layout window \<width\> \<height\> | sidebar left|right \<width\> | split \<percent\> | reporting \<percent\> | show.`;
const DISPLAYED_LAYOUT_USAGE = 'Usage: layout window <width> <height> | sidebar left|right <width> | split <percent> | reporting <percent> | show.';

type Fake = {
  terminal: Terminal;
  written: string[];
  markers: number[];
  decorations: { width?: number; height?: number; layer?: string }[];
  probeLineHeights: string[];
  render: (element: HTMLElement) => void;
  active: { type: string; viewportY: number };
};

function fakeTerminal({
  probeHeight = 48, screenHeight = 240, rows = 20, buffer = 'normal', withScreen = true,
  markerLine = 0, viewportY = 0,
} = {}): Fake {
  const element = document.createElement('div');
  const probeLineHeights: string[] = [];
  if (withScreen) {
    const screen = document.createElement('div');
    screen.className = 'xterm-screen';
    Object.defineProperties(screen, { clientHeight: { value: screenHeight }, clientWidth: { value: 800 } });
    const append = screen.append.bind(screen);
    vi.spyOn(screen, 'append').mockImplementation((...nodes) => {
      const probe = nodes.find((node) => node instanceof HTMLElement && node.classList.contains('shell-output-block'));
      if (probe instanceof HTMLElement) probeLineHeights.push(probe.style.lineHeight);
      append(...nodes);
    });
    element.append(screen);
  }
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(probeHeight);
  const fake: Fake = {
    terminal: undefined as unknown as Terminal, written: [], markers: [], decorations: [], render: () => {},
    probeLineHeights,
    active: { type: buffer, viewportY },
  };
  fake.terminal = {
    element,
    rows,
    cols: 100,
    buffer: { active: fake.active },
    write: (data: string, callback?: () => void) => { fake.written.push(data); callback?.(); },
    registerMarker: (offset: number) => { fake.markers.push(offset); return { line: markerLine }; },
    registerDecoration: (options: { width?: number; height?: number; layer?: string }) => {
      fake.decorations.push({ width: options.width, height: options.height, layer: options.layer });
      return { onRender: (handler: (element: HTMLElement) => void) => { fake.render = handler; } };
    },
  } as unknown as Terminal;
  return fake;
}

describe('insertMarkdownBlock', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('reserves rows under the echoed command and renders the reply into a decoration over them', () => {
    const fake = fakeTerminal({ probeHeight: 48, screenHeight: 240, rows: 20 });

    expect(insertMarkdownBlock(fake.terminal, 'help', '# Commands\n\n| a | b |\n| - | - |\n| 1 | 2 |', vi.fn())).toBe(true);

    expect(fake.written[0]).toBe(`\r\u{1B}[2K\u{1B}[1m> help\u{1B}[22m\r\n${'\r\n'.repeat(4)}`);
    expect(fake.markers).toEqual([-1]);
    expect(fake.decorations).toEqual([{ width: 100, height: 4, layer: 'top' }]);
    expect(fake.probeLineHeights).toEqual(['12px']);
    expect(fake.written.at(-1)).toBe('\u{1B}[1m>\u{1B}[22m ');

    const element = document.createElement('div');
    fake.render(element);
    expect(element).toHaveClass('line', 'markdown', 'shell-output-block');
    expect(element.querySelector('h1')?.textContent).toBe('Commands');
    expect(element.querySelector(':scope table td')?.textContent).toBe('1');
  });

  it('starts the block on the cleared prompt row beneath an echo when given no line', () => {
    const fake = fakeTerminal({ probeHeight: 48, screenHeight: 240, rows: 20 });

    expect(insertMarkdownBlock(fake.terminal, undefined, '# Answer', vi.fn())).toBe(true);

    expect(fake.written[0]).toBe(`\r\u{1B}[2K${'\r\n'.repeat(4)}`);
    expect(fake.markers).toEqual([-1]);
    expect(fake.decorations).toEqual([{ width: 100, height: 4, layer: 'top' }]);
    expect(fake.written.at(-1)).toBe('\u{1B}[1m>\u{1B}[22m ');
  });

  it('reserves the marker row and a blank row before the block', () => {
    const plain = fakeTerminal({ probeHeight: 48, screenHeight: 240, rows: 20 });
    const reserved = fakeTerminal({ probeHeight: 48, screenHeight: 240, rows: 20 });

    insertMarkdownBlock(plain.terminal, undefined, '# Answer', vi.fn());
    insertMarkdownBlock(reserved.terminal, undefined, '# Answer', vi.fn(), true);

    expect(reserved.written[0]).toBe(`\r\n\r\n${plain.written[0]}`);
    expect(reserved.markers).toEqual(plain.markers);
    expect(reserved.decorations).toEqual(plain.decorations);
    expect(reserved.written.at(-1)).toBe(plain.written.at(-1));
  });

  it('starts the block two rows lower when the marker row and a blank row are reserved', () => {
    const blockAt = (reserveRow: boolean): string => {
      const fake = fakeTerminal({ probeHeight: 48, screenHeight: 240, rows: 20 });
      let cursor = 4;
      const write = fake.terminal.write;
      fake.terminal.write = ((data: string, callback?: () => void) => {
        cursor += (data.match(/\r\n/gu) ?? []).length;
        write(data, callback);
      }) as typeof fake.terminal.write;
      fake.terminal.registerMarker = ((offset: number) => {
        fake.markers.push(offset);
        return { line: cursor + offset };
      }) as typeof fake.terminal.registerMarker;
      insertMarkdownBlock(fake.terminal, undefined, '# Answer', vi.fn(), reserveRow);
      const element = document.createElement('div');
      fake.render(element);
      return element.style.top;
    };

    const plainTop = blockAt(false);
    expect(blockAt(true)).toBe(`${Number(plainTop.slice(0, -2)) + 24}px`);
  });

  it('reserves the full measured height for a reply taller than the viewport', () => {
    const fake = fakeTerminal({ probeHeight: 240, screenHeight: 240, rows: 4 });

    expect(insertMarkdownBlock(fake.terminal, 'help', 'a long reply', vi.fn())).toBe(true);

    expect(fake.written[0]).toBe(`\r\u{1B}[2K\u{1B}[1m> help\u{1B}[22m\r\n${'\r\n'.repeat(4)}`);
    expect(fake.markers).toEqual([-1]);
    expect(fake.decorations[0]?.height).toBe(4);
  });

  it('keeps the visible portion rendered after the first row scrolls above the viewport', () => {
    const fake = fakeTerminal({ probeHeight: 180, screenHeight: 300, rows: 5, markerLine: 10, viewportY: 9 });
    insertMarkdownBlock(fake.terminal, 'help', 'a tall reply', vi.fn());
    const element = document.createElement('div');

    fake.render(element);
    expect(element.style.top).toBe('-60px');
    expect(element.style.display).toBe('block');

    fake.active.viewportY = 12;
    fake.render(element);
    expect(element.style.display).toBe('none');
  });

  it('keeps decorations hidden while the terminal uses its alternate buffer', () => {
    const fake = fakeTerminal();
    insertMarkdownBlock(fake.terminal, 'help', 'hello', vi.fn());
    const element = document.createElement('div');

    fake.active.type = 'alternate';
    fake.render(element);

    expect(element.style.display).toBe('none');
  });

  it('fills the decoration once however often it is rendered', () => {
    const fake = fakeTerminal();
    insertMarkdownBlock(fake.terminal, 'help', 'hello', vi.fn());
    const element = document.createElement('div');
    fake.render(element);
    element.append(document.createElement('span'));
    fake.render(element);

    expect(element.querySelectorAll('span')).toHaveLength(1);
  });

  it('opens a clicked link through the opener instead of navigating the window', () => {
    const fake = fakeTerminal();
    const openLink = vi.fn();
    insertMarkdownBlock(fake.terminal, 'help', 'See [the docs](https://example.com/docs) for more.', openLink);
    const element = document.createElement('div');
    fake.render(element);
    const anchor = element.querySelector('a');
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });

    anchor?.dispatchEvent(click);

    expect(click.defaultPrevented).toBe(true);
    expect(openLink).toHaveBeenCalledWith('https://example.com/docs');
  });

  it('leaves a click outside any link alone', () => {
    const fake = fakeTerminal();
    const openLink = vi.fn();
    insertMarkdownBlock(fake.terminal, 'help', 'See [the docs](https://example.com/docs) for more.', openLink);
    const element = document.createElement('div');
    fake.render(element);
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });

    element.querySelector('p')?.dispatchEvent(click);

    expect(click.defaultPrevented).toBe(false);
    expect(openLink).not.toHaveBeenCalled();
  });

  it('opens a clicked link once however often the block is rendered', () => {
    const fake = fakeTerminal();
    const openLink = vi.fn();
    insertMarkdownBlock(fake.terminal, 'help', '[the docs](https://example.com/docs)', openLink);
    const element = document.createElement('div');
    fake.render(element);
    fake.render(element);

    element.querySelector('a')?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

    expect(openLink).toHaveBeenCalledOnce();
  });

  it('draws the placeholders of a usage error as visible text', () => {
    const fake = fakeTerminal();
    const markdown = usageError('harness claude as');

    expect(insertMarkdownBlock(fake.terminal, 'harness claude as', markdown, vi.fn())).toBe(true);

    const element = document.createElement('div');
    fake.render(element);
    expect(element.textContent).toContain('Usage: harness <claude|opencode|codex> as <label>.');
  });

  it('draws the full multi-line question usage after a malformed pick command', () => {
    const parsed = parseQuestionCommand('question pick "Q" --foo a');
    const markdown = 'error' in parsed ? parsed.error : '';
    const fake = fakeTerminal();

    expect(insertMarkdownBlock(fake.terminal, 'question pick "Q" --foo a', markdown, vi.fn())).toBe(true);

    const element = document.createElement('div');
    fake.render(element);
    expect(element.textContent).toContain('Usage: question ask "<question>"');
    expect(element.textContent).toContain('       question pick "<question>" [--max <n>] [--default <label>]... <option> [--description <text>] ...');
  });

  it('draws the placeholder of a subcommand usage error as visible text', () => {
    const fake = fakeTerminal();
    const markdown = usageError('harness capture');

    expect(insertMarkdownBlock(fake.terminal, 'harness capture', markdown, vi.fn())).toBe(true);

    const element = document.createElement('div');
    fake.render(element);
    expect(element.textContent).toContain('Usage: harness capture <name>.');
  });

  it.each([
    'layout window 0 900',
    'layout split 100',
    'layout reporting 101',
    'layout sidebar center 300',
  ])('draws every layout usage placeholder for %s', (command) => {
    const fake = fakeTerminal();
    insertMarkdownBlock(fake.terminal, command, LAYOUT_USAGE, vi.fn());
    const element = document.createElement('div');

    fake.render(element);

    expect(element.querySelector('p')?.textContent).toBe(DISPLAYED_LAYOUT_USAGE);
  });

  it('draws every placeholder and flag of the typed file read usage line', () => {
    const fake = fakeTerminal();

    expect(insertMarkdownBlock(fake.terminal, 'file read', FILE_READ_USAGE, vi.fn())).toBe(true);

    const element = document.createElement('div');
    fake.render(element);
    expect(element.textContent).toBe(`${FILE_READ_USAGE}\n`);
  });

  it('draws the ask usage placeholder as visible text', () => {
    const fake = fakeTerminal();

    expect(insertMarkdownBlock(fake.terminal, 'ask', 'Usage: ask <prompt>.', vi.fn())).toBe(true);

    const element = document.createElement('div');
    fake.render(element);
    expect(element.textContent).toBe('Usage: ask <prompt>.\n');
  });

  it('still renders a single-line Markdown reply as Markdown', () => {
    const fake = fakeTerminal();

    expect(insertMarkdownBlock(fake.terminal, 'help', '**Bold** and [a link](https://example.com).', vi.fn())).toBe(true);

    const element = document.createElement('div');
    fake.render(element);
    expect(element.querySelector('strong')?.textContent).toBe('Bold');
    expect(element.querySelector('a')?.getAttribute('href')).toBe('https://example.com');
  });

  it.each([
    ['tab focus', 'Usage: tab focus <name>.'],
    ['tab move', 'Usage: tab move <tab> <position>.'],
    ['tab pane', 'Usage: tab pane <tab> left|right.'],
    ['tab split', 'Usage: tab split <tab>.'],
    ['tab color', 'Usage: tab color <tab> <#rrggbb>.'],
    ['tab group', 'Usage: tab group <tab> <id|name>.'],
    ['tab dock', 'Usage: tab dock <tab> left|right.'],
    ['tab undock', 'Usage: tab undock <tab>.'],
    ['tab close', 'Usage: tab focus|move|pane|split|color|group|dock|undock <tab> [argument].'],
  ])('renders tab usage placeholders literally for %s', (input, visibleUsage) => {
    const parsed = parseTabCommand(input);
    const reply = 'error' in parsed ? parsed.error : '';
    const fake = fakeTerminal();

    expect(insertMarkdownBlock(fake.terminal, input, reply, vi.fn())).toBe(true);

    const element = document.createElement('div');
    fake.render(element);
    expect(element.textContent).toBe(`${visibleUsage}\n`);
  });

  it('places nothing when the reply measures nothing', () => {
    const fake = fakeTerminal({ probeHeight: 0 });
    expect(insertMarkdownBlock(fake.terminal, 'help', 'hello', vi.fn())).toBe(false);
    expect(fake.written).toEqual([]);
  });

  it('places nothing while a full-screen program holds the alternate buffer', () => {
    const fake = fakeTerminal({ buffer: 'alternate' });
    expect(insertMarkdownBlock(fake.terminal, 'help', 'hello', vi.fn())).toBe(false);
    expect(fake.written).toEqual([]);
  });

  it('places nothing before the terminal has a screen to measure against', () => {
    const fake = fakeTerminal({ withScreen: false });
    expect(insertMarkdownBlock(fake.terminal, 'help', 'hello', vi.fn())).toBe(false);
    expect(fake.written).toEqual([]);
  });
});
