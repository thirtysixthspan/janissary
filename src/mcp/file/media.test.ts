import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { OpenFileManager } from '../../open/file-manager.js';
import { TabPluginHost } from '../../plugins/host/index.js';
import type { Managers } from '../../managers.js';
import { TabManager } from '../../tab/manager.js';
import { makeHarnessTab } from '../../tab/index.js';
import { seedRootTab } from '../../tab/root-tab-test-fixture.js';
import { isMediaFile, openMediaFile } from './media.js';

const LABEL = 'build';

const roots: string[] = [];
const hosts: TabPluginHost[] = [];

function tempRoot(): string {
  const root = mkdtempSync(path.join(tmpdir(), 'janus-mcp-media-'));
  roots.push(root);
  return root;
}

afterEach(() => {
  for (const host of hosts) host.dispose();
  hosts.length = 0;
  for (const root of roots) rmSync(root, { recursive: true, force: true });
  roots.length = 0;
});

function mediaFixture(root: string) {
  const managers = {} as Managers;
  managers.tab = new TabManager(managers, root);
  seedRootTab(managers.tab);
  managers.tab.tabs.push(makeHarnessTab(
    LABEL, '#00f', 2, 2, '#0f0',
    { name: 'claude', program: 'claude', ptyId: 'pty-1', status: 'running' },
    root, 'review',
  ));
  managers.tab.activeTab = 0;
  Object.assign(managers, { editorWatch: { watch: vi.fn() } } as unknown as Managers);
  managers.openFile = new OpenFileManager(managers);
  managers.nativeCommandSettings = {
    subscribe: () => () => {},
  } as unknown as Managers['nativeCommandSettings'];
  managers.plugins = new TabPluginHost(managers);
  hosts.push(managers.plugins);
  return { managers, tm: managers.tab };
}

function mediaFile(root: string, name: string): string {
  const file = path.join(root, name);
  writeFileSync(file, Buffer.alloc(10));
  return file;
}

function pluginTab(managers: Managers, id: string) {
  return managers.tab.tabs.find((tab) => tab.plugin?.id === id);
}

function payloadPath(tab: ReturnType<typeof pluginTab>): string {
  return (tab?.plugin?.payload as { path: string }).path;
}

function expectMediaTab(managers: Managers, id: string, file: string, checkPath = true) {
  const tab = pluginTab(managers, id);
  expect(tab).toBeDefined();
  if (checkPath) expect(payloadPath(tab)).toBe(realpathSync(file));
  expect(tab?.group).toBe(2);
  expect(tab?.groupName).toBe('review');
  expect(managers.tab.activeTab).toBe(managers.tab.tabs.indexOf(tab!));
  return tab!;
}

function removeHarnessTab(managers: Managers) {
  const index = managers.tab.tabs.findIndex((tab) => tab.label === LABEL);
  managers.tab.tabs.splice(index, 1);
}

describe('isMediaFile', () => {
  it.each([
    ['photo.png', true],
    ['icon.svg', true],
    ['clip.mp4', true],
    ['song.mp3', true],
    ['clip.mkv', true],
    ['song.wma', true],
    ['notes.txt', false],
    ['readme.md', false],
    ['archive.zip', false],
  ])('answers %s as media=%s', (name, expected) => {
    expect(isMediaFile(path.join('/tmp', name))).toBe(expected);
  });

  it('decides by the extension ignoring case', () => {
    expect(isMediaFile('/tmp/PHOTO.PNG')).toBe(true);
    expect(isMediaFile('/tmp/CLIP.MKV')).toBe(true);
  });
});

describe('openMediaFile classification agreement', () => {
  it.each([
    ['photo.png', 'image'],
    ['clip.mp4', 'video'],
    ['song.mp3', 'audio'],
  ])('opens %s, which it classifies as media', async (name, plugin) => {
    const root = tempRoot();
    const file = mediaFile(root, name);
    const { managers } = mediaFixture(root);

    expect(isMediaFile(file)).toBe(true);
    const result = await openMediaFile(managers, LABEL, file);
    expect(result).toBeUndefined();
    expectMediaTab(managers, plugin, file, false);
  });

  it.each([
    ['clip.mkv', 'video', 'open: clip.mkv: no in-app player for .mkv files.'],
    ['song.wma', 'audio', 'open: song.wma: no in-app player for .wma files.'],
  ])('refuses %s, which it classifies as media, with its exact text', async (name, plugin, refusal) => {
    const root = tempRoot();
    const file = mediaFile(root, name);
    const { managers } = mediaFixture(root);

    expect(isMediaFile(file)).toBe(true);
    const result = await openMediaFile(managers, LABEL, file);
    expect(result).toBe(refusal);
    expect(pluginTab(managers, plugin)).toBeUndefined();
  });

  it.each([
    ['notes.txt'],
    ['readme.md'],
    ['archive.zip'],
  ])('leaves %s, which it classifies as not media, to the fallthrough and opens nothing', async (name) => {
    const root = tempRoot();
    const file = mediaFile(root, name);
    const { managers } = mediaFixture(root);
    const runOpenerResult = vi.spyOn(managers.plugins, 'runOpenerResult');

    expect(isMediaFile(file)).toBe(false);
    const result = await openMediaFile(managers, LABEL, file);
    expect(result).toBeUndefined();
    expect(runOpenerResult).not.toHaveBeenCalled();
    expect(managers.tab.tabs.filter((tab) => tab.plugin !== undefined)).toHaveLength(0);
    expect(managers.tab.tabs.filter((tab) => tab.editor !== undefined)).toHaveLength(0);
  });
});

describe('openMediaFile opening', () => {
  it('opens a resolved image in the image tab in the harness group with focus', async () => {
    const root = tempRoot();
    const file = mediaFile(root, 'photo.png');
    const { managers } = mediaFixture(root);

    const result = await openMediaFile(managers, LABEL, file);

    expect(result).toBeUndefined();
    const tab = expectMediaTab(managers, 'image', file);
    expect(tab.plugin?.payload).toMatchObject({ name: 'photo.png', path: realpathSync(file) });
    expect((tab.plugin?.payload as { url: string }).url).toMatch(/^\/open\//u);
  });

  it('opens a resolved video in the video tab in the harness group with focus', async () => {
    const root = tempRoot();
    const file = mediaFile(root, 'clip.mp4');
    const { managers } = mediaFixture(root);

    const result = await openMediaFile(managers, LABEL, file);

    expect(result).toBeUndefined();
    const tab = expectMediaTab(managers, 'video', file);
    expect(tab.plugin?.payload).toMatchObject({ name: 'clip.mp4', path: realpathSync(file) });
  });

  it('queues a resolved audio file as the current track in the single audio tab', async () => {
    const root = tempRoot();
    const file = mediaFile(root, 'song.mp3');
    const { managers } = mediaFixture(root);

    const result = await openMediaFile(managers, LABEL, file);

    expect(result).toBeUndefined();
    const tab = expectMediaTab(managers, 'audio', file, false);
    const payload = tab.plugin?.payload as {
      tracks: Array<{ name: string; path: string; url: string }>;
      current: number;
    };
    expect(payload.current).toBe(0);
    expect(payload.tracks).toHaveLength(1);
    expect(payload.tracks[0]).toMatchObject({ name: 'song.mp3', path: realpathSync(file) });
    expect(payload.tracks[0].url).toMatch(/^\/open\//u);
    expect(managers.tab.tabs.filter((candidate) => candidate.plugin?.id === 'audio')).toHaveLength(1);
  });

  it('opens an uppercase-extension image by its resolved extension', async () => {
    const root = tempRoot();
    const file = mediaFile(root, 'PHOTO.PNG');
    const { managers } = mediaFixture(root);

    const result = await openMediaFile(managers, LABEL, file);

    expect(result).toBeUndefined();
    expectMediaTab(managers, 'image', file);
  });

  it('opens the canonical target an image link points at', async () => {
    const root = tempRoot();
    const file = mediaFile(root, 'photo.png');
    const link = path.join(root, 'shortcut.txt');
    symlinkSync(file, link);
    const target = realpathSync(link);
    const { managers } = mediaFixture(root);

    const result = await openMediaFile(managers, LABEL, target);

    expect(result).toBeUndefined();
    expectMediaTab(managers, 'image', target);
  });

  it('opens an svg in the image tab', async () => {
    const root = tempRoot();
    const file = path.join(root, 'icon.svg');
    writeFileSync(file, '<svg xmlns="http://www.w3.org/2000/svg"/>');
    const { managers } = mediaFixture(root);

    const result = await openMediaFile(managers, LABEL, file);

    expect(result).toBeUndefined();
    expectMediaTab(managers, 'image', file);
  });
});

describe('openMediaFile refusals', () => {
  it.each(['.mkv', '.avi', '.wmv', '.flv', '.mpg', '.mpeg', '.wma'])(
    'refuses a %s container from its extension alone and never calls the opener',
    async (extension) => {
      const root = tempRoot();
      const file = mediaFile(root, `clip${extension}`);
      const { managers } = mediaFixture(root);
      const runOpenerResult = vi.spyOn(managers.plugins, 'runOpenerResult');

      const result = await openMediaFile(managers, LABEL, file);

      expect(result).toBe(`open: clip${extension}: no in-app player for ${extension} files.`);
      expect(runOpenerResult).not.toHaveBeenCalled();
      expect(managers.tab.tabs.filter((tab) => tab.plugin !== undefined)).toHaveLength(0);
      expect(managers.tab.tabs.filter((tab) => tab.editor !== undefined)).toHaveLength(0);
    },
  );

  it('refuses CLIP.MKV with the lowercased extension in the exact text', async () => {
    const root = tempRoot();
    const file = mediaFile(root, 'CLIP.MKV');
    const { managers } = mediaFixture(root);

    const result = await openMediaFile(managers, LABEL, file);

    expect(result).toBe('open: CLIP.MKV: no in-app player for .mkv files.');
  });

  it('still refuses a missing .mkv from its extension alone, not as missing', async () => {
    const root = tempRoot();
    const file = path.join(root, 'missing.mkv');
    const { managers } = mediaFixture(root);
    const runOpenerResult = vi.spyOn(managers.plugins, 'runOpenerResult');

    const result = await openMediaFile(managers, LABEL, file);

    expect(result).toBe('open: missing.mkv: no in-app player for .mkv files.');
    expect(runOpenerResult).not.toHaveBeenCalled();
  });

  it('refuses a directory named like an image as not a media file', async () => {
    const root = tempRoot();
    const file = path.join(root, 'photo.png');
    mkdirSync(file);
    const { managers } = mediaFixture(root);

    const result = await openMediaFile(managers, LABEL, file);

    expect(result).toBe('open: photo.png: not a media file.');
    expect(pluginTab(managers, 'image')).toBeUndefined();
  });

  it('leaves a missing playable file to the no such file refusal and opens nothing', async () => {
    const root = tempRoot();
    const file = path.join(root, 'missing.png');
    const { managers } = mediaFixture(root);

    const result = await openMediaFile(managers, LABEL, file);

    expect(result).toBe(`open: ${file}: no such file`);
    expect(result).toContain('no such file');
    expect(pluginTab(managers, 'image')).toBeUndefined();
    expect(managers.tab.tabs.filter((tab) => tab.editor !== undefined)).toHaveLength(0);
  });

  it('leaves a playable target under a regular file to the no such file refusal and opens nothing', async () => {
    const root = tempRoot();
    mediaFile(root, 'blocker');
    const file = path.join(root, 'blocker', 'photo.png');
    const { managers } = mediaFixture(root);
    const runOpenerResult = vi.spyOn(managers.plugins, 'runOpenerResult');

    const result = await openMediaFile(managers, LABEL, file);

    expect(result).toBe(`open: ${file}: no such file`);
    expect(runOpenerResult).not.toHaveBeenCalled();
    expect(pluginTab(managers, 'image')).toBeUndefined();
    expect(managers.tab.tabs.filter((tab) => tab.editor !== undefined)).toHaveLength(0);
  });

  it('refuses a self-referencing image link as not a media file and opens nothing', async () => {
    const root = tempRoot();
    const file = path.join(root, 'loop.png');
    symlinkSync(file, file);
    const { managers } = mediaFixture(root);
    const runOpenerResult = vi.spyOn(managers.plugins, 'runOpenerResult');

    const result = await openMediaFile(managers, LABEL, file);

    expect(result).toBe('open: loop.png: not a media file.');
    expect(runOpenerResult).not.toHaveBeenCalled();
    expect(pluginTab(managers, 'image')).toBeUndefined();
    expect(managers.tab.tabs.filter((tab) => tab.editor !== undefined)).toHaveLength(0);
  });
});

describe('openMediaFile plugin outcomes', () => {
  it('returns the standard plugin failure text for a failed outcome', async () => {
    const root = tempRoot();
    const file = mediaFile(root, 'photo.png');
    const { managers } = mediaFixture(root);
    vi.spyOn(managers.plugins, 'runOpenerResult').mockResolvedValue({
      status: 'failed', error: new Error('boom'),
    });

    const result = await openMediaFile(managers, LABEL, file);

    expect(result).toBe('Tab plugin "image" disabled: boom.');
  });

  it('returns a rejected outcome reason verbatim', async () => {
    const root = tempRoot();
    const file = mediaFile(root, 'photo.png');
    const { managers } = mediaFixture(root);
    vi.spyOn(managers.plugins, 'runOpenerResult').mockResolvedValue({
      status: 'rejected', reason: 'image refused here',
    });

    const result = await openMediaFile(managers, LABEL, file);

    expect(result).toBe('image refused here');
  });

  it('returns a throw escaping the opener as its error text', async () => {
    const root = tempRoot();
    const file = mediaFile(root, 'photo.png');
    const { managers } = mediaFixture(root);
    vi.spyOn(managers.plugins, 'runOpenerResult').mockRejectedValue(new Error('kaboom'));

    const result = await openMediaFile(managers, LABEL, file);

    expect(result).toBe('kaboom');
  });

  it('answers File call cancelled when the calling tab is gone after a successful outcome', async () => {
    const root = tempRoot();
    const file = mediaFile(root, 'photo.png');
    const { managers } = mediaFixture(root);
    vi.spyOn(managers.plugins, 'runOpenerResult').mockImplementation(async () => {
      removeHarnessTab(managers);
      return { status: 'ok', value: undefined };
    });

    const result = await openMediaFile(managers, LABEL, file);

    expect(result).toBe('File call cancelled.');
    expect(pluginTab(managers, 'image')).toBeUndefined();
  });

  it('answers File call cancelled for an already-cancelled call and never calls the opener', async () => {
    const root = tempRoot();
    const file = mediaFile(root, 'photo.png');
    const { managers, tm } = mediaFixture(root);
    const runOpenerResult = vi.spyOn(managers.plugins, 'runOpenerResult');
    const controller = new AbortController();
    controller.abort();

    const result = await openMediaFile(managers, LABEL, file, controller.signal);

    expect(result).toBe('File call cancelled.');
    expect(runOpenerResult).not.toHaveBeenCalled();
    expect(tm.tabs.filter((tab) => tab.plugin !== undefined)).toHaveLength(0);
    expect(tm.tabs.filter((tab) => tab.editor !== undefined)).toHaveLength(0);
  });

  it('answers File call cancelled when the signal aborts while a successful opener outcome is in flight', async () => {
    const root = tempRoot();
    const file = mediaFile(root, 'photo.png');
    const { managers, tm } = mediaFixture(root);
    const controller = new AbortController();
    vi.spyOn(managers.plugins, 'runOpenerResult').mockImplementation(async () => {
      controller.abort();
      return { status: 'ok', value: undefined };
    });

    const result = await openMediaFile(managers, LABEL, file, controller.signal);

    expect(result).toBe('File call cancelled.');
    expect(pluginTab(managers, 'image')).toBeUndefined();
    expect(tm.activeTab).toBe(0);
  });

  it('answers File call cancelled when the signal aborts while a rejected cancelled outcome is in flight', async () => {
    const root = tempRoot();
    const file = mediaFile(root, 'photo.png');
    const { managers, tm } = mediaFixture(root);
    const controller = new AbortController();
    vi.spyOn(managers.plugins, 'runOpenerResult').mockImplementation(async () => {
      controller.abort();
      return { status: 'rejected', reason: 'cancelled' };
    });

    const result = await openMediaFile(managers, LABEL, file, controller.signal);

    expect(result).toBe('File call cancelled.');
    expect(pluginTab(managers, 'image')).toBeUndefined();
    expect(tm.activeTab).toBe(0);
  });

  it('keeps the plugin failure text when the signal aborts while a failed outcome is in flight', async () => {
    const root = tempRoot();
    const file = mediaFile(root, 'photo.png');
    const { managers } = mediaFixture(root);
    const controller = new AbortController();
    vi.spyOn(managers.plugins, 'runOpenerResult').mockImplementation(async () => {
      controller.abort();
      return { status: 'failed' as const, error: new Error('boom') };
    });

    const result = await openMediaFile(managers, LABEL, file, controller.signal);

    expect(result).toBe('Tab plugin "image" disabled: boom.');
    expect(pluginTab(managers, 'image')).toBeUndefined();
  });

  it('keeps the thrown error text when the signal aborts while the opener throws', async () => {
    const root = tempRoot();
    const file = mediaFile(root, 'photo.png');
    const { managers } = mediaFixture(root);
    const controller = new AbortController();
    vi.spyOn(managers.plugins, 'runOpenerResult').mockImplementation(async () => {
      controller.abort();
      throw new Error('kaboom');
    });

    const result = await openMediaFile(managers, LABEL, file, controller.signal);

    expect(result).toBe('kaboom');
    expect(pluginTab(managers, 'image')).toBeUndefined();
  });

  it('keeps the failure text when the calling tab is also gone after a failed outcome', async () => {
    const root = tempRoot();
    const file = mediaFile(root, 'photo.png');
    const { managers } = mediaFixture(root);
    vi.spyOn(managers.plugins, 'runOpenerResult').mockImplementation(async () => {
      removeHarnessTab(managers);
      return { status: 'failed' as const, error: new Error('boom') };
    });

    const result = await openMediaFile(managers, LABEL, file);

    expect(result).toBe('Tab plugin "image" disabled: boom.');
  });
});
