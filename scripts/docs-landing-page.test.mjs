import { beforeAll, describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createMarkdownRenderer } from 'vitepress';
import { findVideo } from '../documentation/.vitepress/videos.ts';

const documentation = (path) => fileURLToPath(new URL(`../documentation/${path}`, import.meta.url));
const read = (path) => readFileSync(documentation(path), 'utf8');

describe('the landing page', () => {
  let hero;
  let html;

  beforeAll(async () => {
    const page = {};
    const markdown = await createMarkdownRenderer(documentation(''));
    html = await markdown.renderAsync(read('index.md'), page);
    ({ hero } = page.frontmatter);
  });

  it.each([
    ['name', 'name', 'Janissary'],
    ['headline', 'text', 'An Agentic Working Environment'],
    [
      'tagline',
      'tagline',
      'An interface to enhance your creative workflow by supplementing and automating the tedious parts of your work.',
    ],
  ])('keeps its %s', (_title, key, value) => {
    expect(hero[key]).toBe(value);
  });

  it('keeps its two buttons, in order', () => {
    expect(hero.actions).toEqual([
      { theme: 'brand', text: 'Why Janissary?', link: '/user-documentation/getting-started/why-janissary' },
      { theme: 'alt', text: 'Starting the app', link: '/user-documentation/getting-started/startup' },
    ]);
  });

  it('shows the work-an-issue video, whose still image exists', () => {
    expect(hero.video).toBe('work-an-issue');
    expect(existsSync(documentation(`public${findVideo(hero.video).still}`))).toBe(true);
  });

  it('introduces tabs, the text editor, agents and databases, in order, each with its page and video', () => {
    const rows = html.split('<div class="feature-row">').slice(1);

    expect(
      rows.map((row) => [/<a href="([^"#]+)"/.exec(row)?.[1], /<DocVideo ([^>]*?) ?\/>/.exec(row)?.[1]]),
    ).toEqual([
      ['/user-documentation/getting-started/tabs.html', 'name="use-tabs"'],
      ['/user-documentation/getting-started/text-editor.html', 'name="use-text-editor"'],
      ['/user-documentation/getting-started/agents.html', 'name="use-agents"'],
      ['/user-documentation/getting-started/database.html', 'name="use-database"'],
    ]);
  });
});

describe('a page without a video', () => {
  it.each(['.vitepress/config.mts', '.vitepress/theme/index.ts'])('gets no YouTube address from %s', (path) => {
    expect(read(path)).not.toMatch(/youtu\.?be|ytimg/i);
  });
});
