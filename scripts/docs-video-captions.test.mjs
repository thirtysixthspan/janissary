import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCaptions } from '../ai/tasks/documentation/record-demo-from-script/demo-video/captions.mjs';
import captionsLoader from '../documentation/.vitepress/captions.data.ts';
import { fetchCaptions, findCue, parseCaptions } from '../documentation/.vitepress/captions.ts';
import { findVideo, videos } from '../documentation/.vitepress/videos.ts';

const ADDRESS = 'https://raw.githubusercontent.com/thirtysixthspan/janissary-demos/abc123/demo/captions.vtt';
const CUE = '00:00:01.000 --> 00:00:02.500\nHello.\n';
const VTT = `WEBVTT\n\n${CUE}`;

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
    ['a file without the header', `${CUE}\n${CUE}`],
  ])('finds no captions in %s', (_title, source) => {
    expect(() => parseCaptions(source)).toThrow('no captions found');
  });

  it.each([
    ['a cue number', '2\n00:00:03.000 --> 00:00:04.000\nBye.', '2'],
    ['a cue setting', '00:00:03.000 --> 00:00:04.000 align:start\nBye.', '00:00:03.000 --> 00:00:04.000 align:start'],
    ['a time without hours', '00:03.000 --> 00:04.000\nBye.', '00:03.000 --> 00:04.000'],
    ['no text', '00:00:03.000 --> 00:00:04.000', '00:00:03.000 --> 00:00:04.000'],
  ])('refuses a file where one block has %s', (_title, block, firstLine) => {
    expect(() => parseCaptions(`${VTT}\n${block}\n`)).toThrow(`unreadable caption block starting "${firstLine}"`);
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

describe('the captions loader', () => {
  const failures = [
    ['a failed download', () => ({ ok: false, status: 503 }), 'HTTP 503'],
    ['a file without captions', () => ({ ok: true, status: 200, text: async () => 'WEBVTT\n' }), 'no captions found'],
    [
      'a file with an unreadable block',
      () => ({ ok: true, status: 200, text: async () => `${VTT}\nNOTE\n` }),
      'unreadable caption block starting "NOTE"',
    ],
  ];
  const message = (reason) => `Captions for video "demo" failed to load from ${ADDRESS}: ${reason}`;
  let originalVideos;
  let warn;

  beforeEach(() => {
    originalVideos = { ...videos };
    for (const name of Object.keys(videos)) delete videos[name];
    Object.assign(videos, { demo: { commit: 'abc123' }, other: { commit: 'def456' } });
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.useFakeTimers();
  });

  afterEach(() => {
    for (const name of Object.keys(videos)) delete videos[name];
    Object.assign(videos, originalVideos);
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function load(environment, respond) {
    vi.stubEnv('NODE_ENV', environment);
    vi.stubGlobal('fetch', async (address) => (
      address === ADDRESS ? respond() : { ok: true, status: 200, text: async () => VTT }
    ));
    return captionsLoader.load();
  }

  it.each(failures)('warns and leaves only that video without captions in the dev server after %s', async (_title, respond, reason) => {
    const loading = load('development', respond);
    await vi.runAllTimersAsync();

    await expect(loading).resolves.toEqual({ demo: [], other: [{ start: 1, end: 2.5, text: 'Hello.' }] });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(message(reason)));
  });

  it.each(failures)('fails the docs build after %s', async (_title, respond, reason) => {
    await Promise.all([
      expect(load('production', respond)).rejects.toThrow(message(reason)),
      vi.runAllTimersAsync(),
    ]);
    expect(warn).not.toHaveBeenCalled();
  });

  it.each([undefined, 'test'])('fails after a failed download when NODE_ENV is %s', async (environment) => {
    const [[, respond, reason]] = failures;
    await Promise.all([
      expect(load(environment, respond)).rejects.toThrow(message(reason)),
      vi.runAllTimersAsync(),
    ]);
    expect(warn).not.toHaveBeenCalled();
  });
});
