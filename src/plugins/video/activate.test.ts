import { describe, expect, it, vi } from 'vitest';
import { existsSync, mkdtempSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  TabPluginRejection, type TabPluginPayload, type TabPluginServerCapabilities,
} from '../api/index.js';
import { openerForExtension, playablePluginForExtension } from '../../openers/index.js';
import { activate } from './activate.js';
import { videoManifest } from './manifest.js';

function fakeCapabilities(options: {
  player?: string;
  openExternally?: (file: string, application?: string) => boolean;
} = {}) {
  const notes: string[] = [];
  const opened: TabPluginPayload[] = [];
  const keys: string[] = [];
  const claimedOpens: string[] = [];
  const updated: Array<{ key: string; payload: unknown }> = [];
  const external = vi.fn(options.openExternally ?? (() => true));
  // Models the host: the factory runs only the first time a key is seen, and every
  // registration mints a new reference.
  const seen = new Set<string>();
  let refs = 0;
  const registerFile = () => {
    refs += 1;
    return `/open/ref-${refs}`;
  };
  const capabilities: TabPluginServerCapabilities = {
    note: (text) => { notes.push(text); },
    openOrFocusTab: (key, factory) => {
      keys.push(key);
      if (seen.has(key)) return;
      seen.add(key);
      opened.push(factory({ registerFile }));
    },
    updateTab: (key, factory) => {
      updated.push({ key, payload: factory({ registerFile }).payload });
    },
    openClaimedFiles: (target) => { claimedOpens.push(target); },
    configuredViewer: () => options.player ?? 'QuickTime Player',
    openExternally: external,
    rejectRequest: (reason): never => { throw new TabPluginRejection(reason); },
    reportFailure: (reason): never => { throw new Error(String(reason)); },
  };
  // Models the host closing a tab: the factory runs again on the next open of that key. The
  // plugin is told separately, through its own `tabClosed`, as the host calls it.
  const close = (key: string) => { seen.delete(key); };
  return { capabilities, claimedOpens, close, external, keys, notes, opened, updated };
}

describe('video opener registration', () => {
  it('claims video extensions case-insensitively through the generic adapter', () => {
    expect(openerForExtension('.mp4')?.name).toBe('video');
    expect(openerForExtension('.MOV')?.name).toBe('video');
    expect(openerForExtension('.MKV')?.name).toBe('video');
    expect(openerForExtension('.mp3')?.name).not.toBe('video');
  });

  // What makes `play` reach this plugin at all. It is the plugin's own declaration, so the command that
  // has to know about it does not: `play clip.mp4` reaches the same tab `video clip.mp4` opens.
  it('declares its claimed containers playable, so `play` routes one here', () => {
    expect(videoManifest.playable).toBe(true);
    expect(playablePluginForExtension('.mp4')).toBe('video');
    // The external-only containers are playable through the configured player rather than in a tab.
    expect(playablePluginForExtension('.mkv')).toBe('video');
  });

  it('declares updateTab so a changed reopen can refresh its tab', () => {
    expect(videoManifest.capabilities).toContain('updateTab');
  });
});

describe('video plugin opener', () => {
  const opener = activate().opener;

  it('opens playable video metadata and a served-file reference', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-video-'));
    const file = path.join(dir, 'clip.mp4');
    writeFileSync(file, Buffer.alloc(1500));
    const fixture = fakeCapabilities();

    opener.inline(file, fixture.capabilities);

    expect(fixture.keys).toEqual([file]);
    expect(fixture.opened[0]).toMatchObject({
      title: 'clip.mp4',
      payload: {
        name: 'clip.mp4', path: file, size: '1.5 KB', player: 'QuickTime Player',
      },
    });
    expect((fixture.opened[0].payload as { url: string }).url).toMatch(/^\/open\//u);
  });

  it('matches playable extensions case-insensitively', () => {
    const fixture = fakeCapabilities();
    opener.inline('/tmp/clip.MP4', fixture.capabilities);
    expect(fixture.opened).toHaveLength(1);
  });

  it('reports unknown size when the file disappears during opening', () => {
    const fixture = fakeCapabilities();
    opener.inline('/no/such/file.webm', fixture.capabilities);
    expect(fixture.opened[0].payload).toMatchObject({ size: 'unknown' });
  });

  it('routes external-only containers without opening a tab', () => {
    const fixture = fakeCapabilities();
    opener.inline('/tmp/show.mkv', fixture.capabilities);
    expect(fixture.opened).toHaveLength(0);
    expect(fixture.external).toHaveBeenCalledWith('/tmp/show.mkv', 'QuickTime Player');
    expect(fixture.notes).toEqual(['Opening show.mkv in QuickTime Player…']);
  });
});

describe('video plugin reopening', () => {
  function temporaryVideo(bytes: number): string {
    const file = path.join(mkdtempSync(path.join(tmpdir(), 'janus-video-')), 'clip.mp4');
    writeFileSync(file, Buffer.alloc(bytes));
    return file;
  }

  it('updates the existing tab with a new reference when the file changed', () => {
    const plugin = activate();
    const fixture = fakeCapabilities();
    const file = temporaryVideo(10);

    plugin.opener.inline(file, fixture.capabilities);
    const firstUrl = (fixture.opened[0].payload as { url: string }).url;
    writeFileSync(file, Buffer.alloc(20));
    plugin.opener.inline(file, fixture.capabilities);

    expect(fixture.keys).toEqual([file, file]);
    expect(fixture.opened).toHaveLength(1);
    expect(fixture.updated).toHaveLength(1);
    expect(fixture.updated[0].key).toBe(file);
    expect(fixture.updated[0].payload).toMatchObject({
      name: 'clip.mp4', path: file, size: '20 B', player: 'QuickTime Player',
    });
    expect((fixture.updated[0].payload as { url: string }).url).not.toBe(firstUrl);
  });

  it('makes no update when the file is unchanged on reopen', () => {
    const plugin = activate();
    const fixture = fakeCapabilities();
    const file = temporaryVideo(10);

    plugin.opener.inline(file, fixture.capabilities);
    plugin.opener.inline(file, fixture.capabilities);

    expect(fixture.keys).toEqual([file, file]);
    expect(fixture.opened).toHaveLength(1);
    expect(fixture.updated).toEqual([]);
  });

  // The host reports a close through `tabClosed`, which drops the stamp the plugin kept for that
  // tab. The drop is observable when the reopened tab is created while the file cannot be read —
  // so no stamp is recorded then — and the unchanged file becomes readable again: a retained stamp
  // would still match and leave the unknown size showing, while a dropped one refreshes once.
  // Moving the file directory aside and back leaves the file itself untouched, so its stamp at the
  // end is exactly the one recorded when its tab first opened.
  it('drops the stamp of a closed tab and keeps the stamp of an open tab', () => {
    const plugin = activate();
    const fixture = fakeCapabilities();
    const file = temporaryVideo(10);
    const other = temporaryVideo(10);

    plugin.opener.inline(file, fixture.capabilities);
    plugin.opener.inline(other, fixture.capabilities);
    fixture.close(file);
    plugin.tabClosed?.(file);
    plugin.tabClosed?.('/no/such/clip.mp4');

    plugin.opener.inline(other, fixture.capabilities);
    expect(fixture.updated).toEqual([]);

    const dir = path.dirname(file);
    const away = `${dir}-away`;
    renameSync(dir, away);
    plugin.opener.inline(file, fixture.capabilities);
    renameSync(away, dir);
    expect(fixture.opened.at(-1)?.payload).toMatchObject({ size: 'unknown' });

    plugin.opener.inline(file, fixture.capabilities);

    expect(fixture.updated).toHaveLength(1);
    expect(fixture.updated[0].key).toBe(file);
    expect(fixture.updated[0].payload).toMatchObject({
      name: 'clip.mp4', path: file, size: '10 B', player: 'QuickTime Player',
    });
    const unknownUrl = (fixture.opened.at(-1)?.payload as { url: string }).url;
    expect((fixture.updated[0].payload as { url: string }).url).not.toBe(unknownUrl);

    plugin.opener.inline(file, fixture.capabilities);

    expect(fixture.opened).toHaveLength(3);
    expect(fixture.updated).toHaveLength(1);
  });
});

describe('video plugin external opening', () => {
  const opener = activate().opener;

  it('launches the configured application and confirms it by name', () => {
    const fixture = fakeCapabilities({ player: 'VLC' });
    opener.external('/tmp/clip.mp4', fixture.capabilities);
    expect(fixture.external).toHaveBeenCalledWith('/tmp/clip.mp4', 'VLC');
    expect(fixture.notes).toEqual(['Opening clip.mp4 in VLC…']);
  });

  it('uses the OS default when no application is configured', () => {
    const fixture = fakeCapabilities({ player: '' });
    opener.external('/tmp/clip.mp4', fixture.capabilities);
    expect(fixture.external).toHaveBeenCalledWith('/tmp/clip.mp4');
    expect(fixture.notes[0]).toContain('your default video player');
  });

  it('falls back to the OS default after a named launch fails', () => {
    const fixture = fakeCapabilities({
      openExternally: (_file, application) => application === undefined,
    });
    opener.external('/tmp/clip.mp4', fixture.capabilities);
    expect(fixture.external).toHaveBeenNthCalledWith(1, '/tmp/clip.mp4', 'QuickTime Player');
    expect(fixture.external).toHaveBeenNthCalledWith(2, '/tmp/clip.mp4');
  });

  it('reports the path when no external player launches', () => {
    const fixture = fakeCapabilities({ openExternally: () => false });
    opener.external('/tmp/clip.mp4', fixture.capabilities);
    expect(fixture.notes).toEqual(['No video player available. The file is at /tmp/clip.mp4']);
  });
});

describe('video plugin intents', () => {
  it('writes captures beside only the server-owned tab video path', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-video-intent-'));
    const videoPath = path.join(dir, 'clip.mp4');
    const clientChoice = path.join(dir, 'client-choice.mp4');
    writeFileSync(videoPath, 'video');
    const fixture = fakeCapabilities();

    const result = activate().intent({
      tab: 'video', intent: 'capture-frame',
      payload: { dataUrl: 'data:image/png;base64,AA==', path: clientChoice },
      tabPayload: {
        name: 'clip.mp4', path: videoPath, size: '5 B', url: '/open/allowed', player: '',
      },
    }, fixture.capabilities);

    expect(result).toEqual({ name: 'clip.shot-1.png' });
    expect(existsSync(path.join(dir, 'clip.shot-1.png'))).toBe(true);
    expect(existsSync(path.join(dir, 'client-choice.shot-1.png'))).toBe(false);
  });

  // The in-app player showing an undecodable container is a normal video outcome, not a failure, so
  // the fallback is an explicit user action routed back through the plugin's own external handler —
  // the server picks the player, and the intent answers `null` because there is nothing to report.
  it('hands an unplayable video to the configured player on the external intent', () => {
    const fixture = fakeCapabilities({ player: 'VLC' });
    const tabPayload = {
      name: 'clip.mp4', path: '/tmp/clip.mp4', size: '5 B', url: '/open/allowed', player: 'VLC',
    };

    const result = activate().intent(
      { tab: 'video', intent: 'open-external', payload: {}, tabPayload }, fixture.capabilities,
    );

    expect(result).toBeNull();
    expect(fixture.external).toHaveBeenCalledWith('/tmp/clip.mp4', 'VLC');
    expect(fixture.notes).toEqual(['Opening clip.mp4 in VLC…']);
  });

  it('answers malformed and unknown intents with a rejection, not a plugin failure', () => {
    const fixture = fakeCapabilities();
    const tabPayload = {
      name: 'clip.mp4', path: '/tmp/clip.mp4', size: '5 B', url: '/open/allowed', player: '',
    };
    for (const [intent, message] of [
      ['capture-frame', 'invalid capture-frame payload'],
      ['open-external', 'invalid open-external payload'],
      ['unknown', 'unknown video intent "unknown"'],
    ]) {
      const payload = intent === 'open-external' ? { unexpected: true } : {};
      expect(() => activate().intent({ tab: 'video', intent, payload, tabPayload }, fixture.capabilities))
        .toThrow(new TabPluginRejection(message));
    }
  });

  // A bad tab payload is the host's own record rather than client input, so it means this plugin
  // produced something invalid — the one video case that should genuinely disable the plugin.
  it('treats an invalid tab payload as a plugin failure rather than a rejection', () => {
    const fixture = fakeCapabilities();
    let thrown: unknown;
    try {
      activate().intent(
        { tab: 'video', intent: 'capture-frame', payload: {}, tabPayload: { nope: true } },
        fixture.capabilities,
      );
    } catch (error) { thrown = error; }
    expect(thrown).not.toBeInstanceOf(TabPluginRejection);
    expect((thrown as Error).message).toBe('invalid video tab payload');
  });
});

describe('video plugin command', () => {
  it('hands the whole argument to the host open pipeline, pinned to its own opener', () => {
    const fixture = fakeCapabilities();
    activate().command?.('~/clips/*.mp4', fixture.capabilities);
    expect(fixture.claimedOpens).toEqual(['~/clips/*.mp4']);
    expect(fixture.opened).toEqual([]);
  });

  it('routes the snapshot subcommand away from the open pipeline', () => {
    const fixture = fakeCapabilities();
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-video-snapshot-'));
    fixture.capabilities.originTab = () => ({ label: 'shell', cwd: dir, root: dir });
    expect(() => activate().command?.('snapshot missing.mp4 at 3 out.png', fixture.capabilities))
      .toThrow(new TabPluginRejection('Cannot snapshot missing.mp4: no such file.'));
    expect(fixture.claimedOpens).toEqual([]);
  });

  it('rejects an incomplete snapshot with its own usage', () => {
    const fixture = fakeCapabilities();
    expect(() => activate().command?.('snapshot clip.mp4', fixture.capabilities))
      .toThrow(new TabPluginRejection('Usage: video snapshot <video path> at <time> <destination path>'));
    expect(fixture.claimedOpens).toEqual([]);
  });

  it('rejects a bare command with usage instead of disabling the plugin', () => {
    const fixture = fakeCapabilities();
    expect(() => activate().command?.('', fixture.capabilities))
      .toThrow(new TabPluginRejection('Usage: video <path>'));
    expect(fixture.claimedOpens).toEqual([]);
  });
});
