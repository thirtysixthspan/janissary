import { describe, expect, it, vi } from 'vitest';
import { buildCaptions } from '../ai/tasks/documentation/record-demo-from-script/demo-video/captions.mjs';
import { fetchCaptions, findCue, parseCaptions } from '../documentation/.vitepress/captions.ts';
import { findVideo } from '../documentation/.vitepress/videos.ts';

const ADDRESS = 'https://raw.githubusercontent.com/thirtysixthspan/janissary-demos/abc123/demo/captions.vtt';
const VTT = 'WEBVTT\n\n00:00:01.000 --> 00:00:02.500\nHello.\n';

describe('findVideo', () => {
  it('returns the entry of a listed video', () => {
    expect(findVideo('work-an-issue').youtubeId).toBe('aIdVwNr4Yaw');
  });

  it.each(['missing', 'toString'])('throws on the unlisted name %s', (name) => {
    expect(() => findVideo(name)).toThrow(`No video named "${name}".`);
  });
});

describe('parseCaptions', () => {
  it('reads back the times and text the demo recorder writes', () => {
    const source = buildCaptions([
      { startMs: 0, durationMs: 2000, text: 'One two. Six ten.' },
      { startMs: 3_661_250, durationMs: 1500, text: 'Much later.' },
    ]);

    expect(parseCaptions(source)).toEqual([
      { start: 0, end: 1, text: 'One two.' },
      { start: 1, end: 2, text: 'Six ten.' },
      { start: 3661.25, end: 3662.75, text: 'Much later.' },
    ]);
  });

  it('keeps every line of a caption', () => {
    expect(parseCaptions('WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nTop\nBottom')[0].text).toBe('Top\nBottom');
  });

  it.each([
    ['an empty file', ''],
    ['a header alone', buildCaptions([])],
    ['a file without the header', VTT.replace('WEBVTT\n\n', '')],
  ])('finds no captions in %s', (_title, source) => {
    expect(() => parseCaptions(source)).toThrow('no captions found');
  });
});

describe('findCue', () => {
  const cues = [
    { start: 1, end: 2, text: 'first' },
    { start: 2, end: 3, text: 'second' },
    { start: 4, end: 5, text: 'third' },
  ];

  it.each([
    [0.9, undefined],
    [1, 'first'],
    [2, 'second'],
    [3, undefined],
    [4.5, 'third'],
  ])('finds the right caption at %s seconds: %s', (time, text) => {
    expect(findCue(cues, time)?.text).toBe(text);
  });
});

describe('fetchCaptions', () => {
  const ok = (text) => ({ ok: true, status: 200, text: async () => text });

  it('returns the captions when the third attempt succeeds, waiting a second between attempts', async () => {
    const fetcher = vi.fn()
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValueOnce(ok(VTT));
    const wait = vi.fn(async () => {});

    await expect(fetchCaptions('demo', 'abc123', fetcher, wait)).resolves.toEqual([{ start: 1, end: 2.5, text: 'Hello.' }]);
    expect(fetcher.mock.calls).toEqual([[ADDRESS], [ADDRESS], [ADDRESS]]);
    expect(wait.mock.calls).toEqual([[1000], [1000]]);
  });

  it.each([
    ['an HTTP error', async () => ({ ok: false, status: 404 }), 'HTTP 404'],
    [
      'a network error',
      async () => { throw new TypeError('fetch failed', { cause: new Error('getaddrinfo ENOTFOUND') }); },
      'fetch failed: getaddrinfo ENOTFOUND',
    ],
  ])('gives up after three attempts on %s', async (_title, implementation, reason) => {
    const fetcher = vi.fn(implementation);

    await expect(fetchCaptions('demo', 'abc123', fetcher, async () => {}))
      .rejects.toThrow(`Captions for video "demo" failed to load from ${ADDRESS}: ${reason}`);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it('names the video and address when the file has no captions', async () => {
    await expect(fetchCaptions('demo', 'abc123', async () => ok('WEBVTT\n')))
      .rejects.toThrow(`Captions for video "demo" failed to load from ${ADDRESS}: no captions found`);
  });
});
