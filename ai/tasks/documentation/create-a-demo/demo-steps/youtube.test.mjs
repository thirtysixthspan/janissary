import { describe, expect, it } from 'vitest';
import { checkUpload, youtubeId, youtubeTextProblems } from './youtube.mjs';

const text = (...lines) => ['# Title', '', 'About the demo.', ...lines].join('\n');

describe('youtubeTextProblems', () => {
  it('accepts chapters that are exactly ten seconds long', () => {
    expect(youtubeTextProblems(text('Chapters', '0:00 One', '0:10 Two', '1:00:00 Three'), 3610)).toEqual([]);
  });

  it('accepts a description without chapters', () => {
    expect(youtubeTextProblems(text(), 20)).toEqual([]);
  });

  it.each([
    ['a late first chapter', ['0:01 One', '0:20 Two', '0:40 Three'], 'the first chapter must start at 0:00'],
    ['two chapters', ['0:00 One', '0:20 Two'], 'there are 2 chapters, and YouTube needs at least 3'],
    ['a short middle chapter', ['0:00 One', '0:20 Two', '0:29 Three'], '"0:20 Two" is shorter than 10 seconds'],
    ['a short last chapter', ['0:00 One', '0:20 Two', '0:51 Three'], '"0:51 Three" is shorter than 10 seconds'],
  ])('reports a description with %s', (_, chapters, problem) => {
    expect(youtubeTextProblems(text(...chapters), 60)).toEqual([problem]);
  });

  it('allows a 100-character title and refuses 101', () => {
    expect(youtubeTextProblems(`# ${'a'.repeat(100)}\nText.`, 60)).toEqual([]);
    expect(youtubeTextProblems(`# ${'a'.repeat(101)}\nText.`, 60)).toEqual(['the title is 101 characters, and YouTube allows 100']);
  });

  it('counts the description in bytes', () => {
    expect(youtubeTextProblems(`# Title\n${'é'.repeat(2500)}`, 60)).toEqual([]);
    expect(youtubeTextProblems(`# Title\n${'é'.repeat(2501)}`, 60)).toEqual(['the description is 5002 bytes, and YouTube allows 5000']);
  });

  it('reports a missing title, a missing description and angle brackets', () => {
    expect(youtubeTextProblems('Title', 60)).toEqual(['the first line must be "# " and the title', 'there is no description under the title']);
    expect(youtubeTextProblems('# A <b> title\nText.', 60)).toEqual(['YouTube refuses < and >']);
  });
});

describe('youtubeId', () => {
  it.each(['https://youtu.be/kJeE3SN2jGg?si=x', 'https://www.youtube.com/watch?t=3&v=kJeE3SN2jGg', 'https://youtube.com/embed/kJeE3SN2jGg', 'kJeE3SN2jGg'])('reads the ID from %s', (link) => {
    expect(youtubeId(link)).toBe('kJeE3SN2jGg');
  });

  it.each(['https://example.com/watch?v=kJeE3SN2jGg', 'https://youtu.be/short', 'not a link'])('finds no ID in %s', (link) => {
    expect(youtubeId(link)).toBeNull();
  });
});

describe('checkUpload', () => {
  const page = (length, embed = true) => `{"lengthSeconds":"${length}","isUnlisted":true,"playableInEmbed":${embed}}`;
  const check = (title, watchPage, status = 200) => checkUpload({
    link: 'https://youtu.be/kJeE3SN2jGg',
    title: 'Work in Tabs',
    videoSeconds: 145.6,
    fetchImpl: async (url) => (url.includes('/oembed?') ? Response.json({ title }, { status }) : new Response(watchPage)),
  });

  it('accepts the released video', async () => {
    expect(await check('Work in Tabs', page(146))).toEqual({ id: 'kJeE3SN2jGg', title: 'Work in Tabs', length: '146 seconds', visibility: 'unlisted', problems: [] });
  });

  it('reports another video by its title and length', async () => {
    const { problems } = await check('An Older Demo', page(195));

    expect(problems).toEqual(['the title on YouTube is "An Older Demo", not "Work in Tabs"', 'the video on YouTube is 195 seconds long, and the released one is 145.6']);
  });

  it('reports a video that can\'t be embedded', async () => {
    const { problems } = await check('Work in Tabs', page(146, false));

    expect(problems).toEqual(['embedding isn\'t allowed']);
  });

  it('calls the length and visibility unknown when the watch page doesn\'t give them', async () => {
    expect(await check('Work in Tabs', '')).toMatchObject({ length: 'unknown', visibility: 'unknown', problems: [] });
  });

  it.each([[401, 'the video is private'], [404, 'YouTube has no such video'], [500, 'YouTube answered 500']])('explains a %i answer', async (status, message) => {
    await expect(check('Work in Tabs', '', status)).rejects.toThrow(message);
  });
});
