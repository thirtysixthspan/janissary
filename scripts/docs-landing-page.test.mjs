import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { findVideo } from '../documentation/.vitepress/videos.ts';

const documentation = (path) => fileURLToPath(new URL(`../documentation/${path}`, import.meta.url));
const read = (path) => readFileSync(documentation(path), 'utf8');

describe('the landing page', () => {
  const page = read('index.md');

  it.each([
    ['name', '  name: Janissary\n'],
    ['headline', '  text: An Agentic Working Environment\n'],
    [
      'tagline',
      '  tagline: An interface to enhance your creative workflow by supplementing and automating the tedious parts of your work.\n',
    ],
    [
      'first button',
      '    - theme: brand\n      text: Why Janissary?\n      link: /user-documentation/getting-started/why-janissary\n',
    ],
    [
      'second button',
      '    - theme: alt\n      text: Starting the app\n      link: /user-documentation/getting-started/startup\n',
    ],
  ])('keeps its %s', (_title, source) => {
    expect(page).toContain(source);
  });

  it('shows the work-an-issue video, whose still image exists', () => {
    const name = /^ {2}video: (.+)$/m.exec(page)?.[1];

    expect(name).toBe('work-an-issue');
    expect(existsSync(documentation(`public${findVideo(name).still}`))).toBe(true);
  });
});

describe('a page without a video', () => {
  it.each(['.vitepress/config.mts', '.vitepress/theme/index.ts'])('gets no YouTube address from %s', (path) => {
    expect(read(path)).not.toMatch(/youtu\.?be|ytimg/i);
  });
});
