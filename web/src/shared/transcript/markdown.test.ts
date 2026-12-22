import { describe, it, expect, vi } from 'vitest';
import DOMPurify from 'dompurify';
import { FILE_READ_USAGE } from '@shared/file-read/command';
import { QUESTION_USAGE } from '@shared/shared/question-single';
import { TTS_USAGE } from '@shared/tts/command';
import { WEB_USAGE } from '@shared/web/command-line';
import { WEB_FETCH_USAGE } from '@shared/web/fetch/command';
import { WEB_SEARCH_USAGE } from '@shared/web/search/command';

vi.mock('marked', () => ({ marked: { parse: vi.fn() } }));

type MarkedParse = ReturnType<typeof vi.fn> & ((source: string, options?: unknown) => string);
type MarkedModule = { marked: { parse: MarkedParse } };

// The sanitize cases below exercise the real marked pipeline, so each one points the module-level
// mock at the actual implementation before running the same options renderMarkdown uses.
const withRealParse = async () => {
  const mocked = await import('marked') as unknown as MarkedModule;
  const actual = await vi.importActual('marked') as {
    marked: { parse: (source: string, options?: unknown) => string };
  };
  mocked.marked.parse.mockImplementation(actual.marked.parse);
  return mocked;
};

const sanitize = async (text: string) => {
  const { marked } = await withRealParse();
  return DOMPurify.sanitize(marked.parse(text, { gfm: true, breaks: true, async: false }));
};

describe('renderMarkdown', () => {
  it('returns undefined when marked.parse throws', async () => {
    const { marked } = await import('marked') as unknown as MarkedModule;
    marked.parse.mockImplementation(() => { throw new Error('boom'); });
    const { renderMarkdown } = await import('./markdown');
    expect(renderMarkdown('# hello')).toBeUndefined();
  });

  it('strips inline event handlers from img tags', async () => {
    const out = await sanitize('<img src=x onerror=alert(1)>');
    expect(out).not.toContain('onerror');
  });

  it('strips javascript: URLs from links', async () => {
    const out = await sanitize('[click me](javascript:alert(1))');
    expect(out).not.toContain('javascript:');
  });

  it('strips script tags', async () => {
    const out = await sanitize('<script>alert(1)</script>');
    expect(out).not.toContain('<script');
  });

  it('strips event handlers smuggled out of a style block', async () => {
    const out = await sanitize('<style>a{}</style><img src=x onerror=alert(1)></style>');
    expect(out).not.toContain('onerror');
  });

  it('keeps SVG pointer-events and vector-effect presentation attributes', async () => {
    const out = await sanitize('<svg><path d="M0 0" pointer-events="none" vector-effect="non-scaling-stroke"></path></svg>');
    expect(out).toContain('pointer-events="none"');
    expect(out).toContain('vector-effect="non-scaling-stroke"');
  });

  it('preserves safe markdown (headings, bold, links)', async () => {
    const out = await sanitize('# Hello\n**bold** [safe](https://example.com)');
    expect(out).toContain('<h1');
    expect(out).toContain('<strong');
    expect(out).toContain('https://example.com');
  });

  // An escaped angle bracket is what keeps a `<placeholder>` in a usage error visible: a bare
  // `<label>` reaches marked as raw HTML, which sanitize keeps as an element rather than as text,
  // and a `<name>` it does not know is dropped outright (see `src/harness/command-parse.ts`).
  it('renders escaped angle brackets as text', async () => {
    const out = await sanitize(String.raw`Usage: harness \<claude|opencode|codex\> as \<label\>.`);
    const host = document.createElement('div');
    host.innerHTML = out;
    expect(host.textContent).toBe('Usage: harness <claude|opencode|codex> as <label>.\n');
    expect(out).toContain('&lt;label&gt;');
  });

  it('renders diff refusal placeholders literally in the transcript', async () => {
    await withRealParse();
    const { renderMarkdown } = await import('./markdown');
    const messages = [
      String.raw`Cannot diff on \<no-such-tab\>: no open shell or harness tab named "no-such-tab" has a workspace.`,
      String.raw`Usage: diff [path] [on \<tab name\>]`,
    ];
    const visibleText = messages.map((message) => {
      const html = renderMarkdown(message);
      const host = document.createElement('div');
      host.innerHTML = html ?? '';
      return host.textContent;
    });
    expect(visibleText).toEqual([
      'Cannot diff on <no-such-tab>: no open shell or harness tab named "no-such-tab" has a workspace.\n',
      'Usage: diff [path] [on <tab name>]\n',
    ]);
  });

  it('renders a single-line usage reply with its placeholders literal', async () => {
    await withRealParse();
    const { renderMarkdown } = await import('./markdown');
    const host = document.createElement('div');
    host.innerHTML = renderMarkdown(FILE_READ_USAGE) ?? '';
    expect(host.textContent).toBe(`${FILE_READ_USAGE}\n`);
  });

  it('renders the full multi-line question usage with its pick line and placeholders literal', async () => {
    await withRealParse();
    const { renderMarkdown } = await import('./markdown');
    const host = document.createElement('div');
    host.innerHTML = renderMarkdown(QUESTION_USAGE) ?? '';
    expect(host.textContent).toContain('Usage: question ask "<question>"');
    expect(host.textContent).toContain('       question approve "<question>" <option> [<option> …]');
    expect(host.textContent).toContain('       question choose "<question>" [--default <label>] <option> [--description <text>] ...');
    expect(host.textContent).toContain('       question pick "<question>" [--max <n>] [--default <label>]... <option> [--description <text>] ...');
  });

  it('renders the two-line tts usage with both lines and their placeholders literal', async () => {
    await withRealParse();
    const { renderMarkdown } = await import('./markdown');
    const host = document.createElement('div');
    host.innerHTML = renderMarkdown(TTS_USAGE) ?? '';
    const flags = '[--provider <name>] [--model <id>] [--voice-name <name> | --voice-id <id>] [--format wav|mp3] [--output <path>] [--play]';
    expect(host.textContent).toContain(`Usage: tts text <text> ${flags}`);
    expect(host.textContent).toContain(`Usage: tts file <path> ${flags}`);
  });

  it('renders the joined web usage with both lines and their placeholders literal', async () => {
    await withRealParse();
    const { renderMarkdown } = await import('./markdown');
    const host = document.createElement('div');
    host.innerHTML = renderMarkdown(WEB_USAGE) ?? '';
    expect(host.textContent).toContain(WEB_SEARCH_USAGE);
    expect(host.textContent).toContain(WEB_FETCH_USAGE);
  });

  it('leaves a usage line followed by an unindented prose line on the Markdown path', async () => {
    await withRealParse();
    const { renderMarkdown } = await import('./markdown');
    const html = renderMarkdown('Usage: demo <arg>\n**Bold** follow-up.') ?? '';
    expect(html).toContain('<strong');
  });

  it('renders a usage reply with a leading newline with its placeholders literal', async () => {
    await withRealParse();
    const { renderMarkdown } = await import('./markdown');
    const host = document.createElement('div');
    host.innerHTML = renderMarkdown('\nUsage: notify <message>.') ?? '';
    expect(host.textContent).toBe('Usage: notify <message>.\n');
  });

  it('renders a prefixed usage reply with its placeholders literal', async () => {
    await withRealParse();
    const { renderMarkdown } = await import('./markdown');
    const text = 'Unknown option "--bogus". Usage: shell [name] [-w|--workspace|--no-workspace] [--offline] [on <address>] [in group <name|id>]';
    const host = document.createElement('div');
    host.innerHTML = renderMarkdown(text) ?? '';
    expect(host.textContent).toBe(`${text}\n`);
  });

  it('leaves a single-line Markdown reply on the Markdown path', async () => {
    await withRealParse();
    const { renderMarkdown } = await import('./markdown');
    const html = renderMarkdown('**Bold** and [a link](https://example.com).') ?? '';
    expect(html).toContain('<strong');
    expect(html).toContain('href="https://example.com"');
  });

  it('leaves raw HTML outside a usage reply alone', async () => {
    await withRealParse();
    const { renderMarkdown } = await import('./markdown');
    expect(renderMarkdown('<label>Kept</label>')).toContain('<label>');
  });

  it('renders a bare angle-bracket placeholder as raw HTML, dropping its text', async () => {
    const out = await sanitize('Usage: harness <claude|opencode|codex> as <label>.');
    const host = document.createElement('div');
    host.innerHTML = out;
    expect(host.textContent).toBe('Usage: harness <claude|opencode|codex> as .\n');
  });
});
