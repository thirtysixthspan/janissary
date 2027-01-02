import { describe, expect, it, vi } from 'vitest';
import { mkdtempSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  TabPluginRejection, type TabPluginPayload, type TabPluginServerCapabilities,
} from '../api/index.js';
import { openerForExtension } from '../../openers/index.js';
import { activate } from './activate.js';
import { isImagePayload } from './shared.js';

function fakeCapabilities(options: { openExternally?: (file: string) => boolean } = {}) {
  const notes: string[] = [];
  const opened: TabPluginPayload[] = [];
  const keys: string[] = [];
  const updated: { key: string; payload: unknown }[] = [];
  const claimedOpens: string[] = [];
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
      updated.push({
        key,
        payload: factory({ registerFile }).payload,
      });
    },
    openClaimedFiles: (target) => { claimedOpens.push(target); },
    configuredViewer: () => { throw new Error('image declares no configured viewer'); },
    openExternally: external,
    rejectRequest: (reason): never => { throw new TabPluginRejection(reason); },
    reportFailure: (reason): never => { throw new Error(String(reason)); },
  };
  // Models the host closing a tab: the factory runs again on the next open of that key. The
  // plugin is told separately, through its own `tabClosed`, as the host calls it.
  const close = (key: string) => { seen.delete(key); };
  return { capabilities, claimedOpens, close, external, keys, notes, opened, updated };
}

function temporaryImage(name: string, bytes: number): string {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'janus-image-')), name);
  writeFileSync(file, Buffer.alloc(bytes));
  return file;
}

describe('image opener registration', () => {
  it('claims image extensions case-insensitively through the generic adapter', () => {
    expect(openerForExtension('.png')?.name).toBe('image');
    expect(openerForExtension('.JPEG')?.name).toBe('image');
    expect(openerForExtension('.svg')?.name).toBe('image');
    expect(openerForExtension('.psd')).toBeUndefined();
  });
});

describe('image plugin opener', () => {
  const opener = activate().opener;

  it('opens image metadata and a served-file reference keyed by path', () => {
    const file = temporaryImage('diagram.png', 1500);
    const fixture = fakeCapabilities();

    opener.inline(file, fixture.capabilities);

    expect(fixture.keys).toEqual([file]);
    expect(fixture.opened[0]).toMatchObject({
      title: 'diagram.png',
      payload: { name: 'diagram.png', path: file, size: '1.5 KB' },
    });
    expect((fixture.opened[0].payload as { url: string }).url).toMatch(/^\/open\//u);
  });

  it('reports unknown size when the file disappears during opening', () => {
    const fixture = fakeCapabilities();
    opener.inline('/no/such/pic.png', fixture.capabilities);
    expect(fixture.opened[0].payload).toMatchObject({ size: 'unknown' });
  });

  it('hands the file to the OS viewer and confirms, without opening a tab', () => {
    const fixture = fakeCapabilities();
    opener.external('/tmp/pic.png', fixture.capabilities);
    expect(fixture.external).toHaveBeenCalledWith('/tmp/pic.png');
    expect(fixture.notes).toEqual(['Opening pic.png in your default image viewer…']);
    expect(fixture.opened).toHaveLength(0);
  });

  it('reports the path when no viewer could be launched', () => {
    const fixture = fakeCapabilities({ openExternally: () => false });
    opener.external('/tmp/pic.png', fixture.capabilities);
    expect(fixture.notes).toEqual(['No image viewer available. The file is at /tmp/pic.png']);
  });
});

describe('image plugin edit presentation', () => {
  const opener = activate().opener;

  it('opens the tab in edit mode under the file-path instance key', () => {
    const file = temporaryImage('diagram.png', 1500);
    const fixture = fakeCapabilities();

    opener.edit!(file, fixture.capabilities);

    expect(fixture.keys).toEqual([file]);
    expect(fixture.opened[0].payload).toMatchObject({ name: 'diagram.png', mode: 'edit' });
  });

  // The same file already open as a viewer is the same tab: `edit` focuses it and flips it through
  // `updateTab` rather than opening a second tab for one image.
  it('carries the mode across to an already-open viewer through updateTab', () => {
    const file = temporaryImage('diagram.png', 1500);
    const fixture = fakeCapabilities();

    opener.edit!(file, fixture.capabilities);

    expect(fixture.updated).toHaveLength(1);
    expect(fixture.updated[0].key).toBe(file);
    expect(fixture.updated[0].payload).toMatchObject({ mode: 'edit' });
  });

  it('leaves the viewer presentation free of a mode and of any tab update', () => {
    const file = temporaryImage('diagram.png', 1500);
    const fixture = fakeCapabilities();

    opener.inline(file, fixture.capabilities);

    expect(fixture.updated).toHaveLength(0);
    expect(Object.hasOwn(fixture.opened[0].payload as object, 'mode')).toBe(false);
  });
});

describe('image plugin reopening', () => {
  it('updates the existing tab with a new reference when the file changed', () => {
    const plugin = activate();
    const fixture = fakeCapabilities();
    const file = temporaryImage('diagram.png', 10);

    plugin.opener.inline(file, fixture.capabilities);
    const firstUrl = (fixture.opened[0].payload as { url: string }).url;
    writeFileSync(file, Buffer.alloc(20));
    plugin.opener.inline(file, fixture.capabilities);

    expect(fixture.keys).toEqual([file, file]);
    expect(fixture.opened).toHaveLength(1);
    expect(fixture.updated).toHaveLength(1);
    expect(fixture.updated[0].key).toBe(file);
    expect(fixture.updated[0].payload).toMatchObject({ name: 'diagram.png', path: file, size: '20 B' });
    expect(Object.hasOwn(fixture.updated[0].payload as object, 'mode')).toBe(false);
    expect((fixture.updated[0].payload as { url: string }).url).not.toBe(firstUrl);
  });

  it('makes no update when the file is unchanged on reopen', () => {
    const plugin = activate();
    const fixture = fakeCapabilities();
    const file = temporaryImage('diagram.png', 10);

    plugin.opener.inline(file, fixture.capabilities);
    plugin.opener.inline(file, fixture.capabilities);

    expect(fixture.keys).toEqual([file, file]);
    expect(fixture.opened).toHaveLength(1);
    expect(fixture.updated).toEqual([]);
  });

  it('makes no viewer update on a reopen after edit recorded the changed file', () => {
    const plugin = activate();
    const fixture = fakeCapabilities();
    const file = temporaryImage('diagram.png', 10);

    plugin.opener.inline(file, fixture.capabilities);
    writeFileSync(file, Buffer.alloc(20));
    plugin.opener.edit!(file, fixture.capabilities);
    expect(fixture.updated).toHaveLength(1);
    expect(fixture.updated[0].payload).toMatchObject({ mode: 'edit' });

    plugin.opener.inline(file, fixture.capabilities);

    expect(fixture.opened).toHaveLength(1);
    expect(fixture.updated).toHaveLength(1);
  });

  it('makes no update on a reopen after save-edit wrote the file', () => {
    const plugin = activate();
    const fixture = fakeCapabilities();
    const file = temporaryImage('pic.png', 10);
    plugin.opener.inline(file, fixture.capabilities);
    const tabPayload = fixture.opened[0].payload as {
      name: string; path: string; size: string; url: string;
    };

    const result = plugin.intent(
      {
        tab: 'image',
        intent: 'save-edit',
        payload: { dataUrl: `data:image/png;base64,${Buffer.alloc(4).toString('base64')}` },
        tabPayload,
      },
      fixture.capabilities,
    );
    expect(result).toEqual({ name: 'pic.png' });
    expect(fixture.updated).toHaveLength(1);

    plugin.opener.inline(file, fixture.capabilities);

    expect(fixture.opened).toHaveLength(1);
    expect(fixture.updated).toHaveLength(1);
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
    const file = temporaryImage('diagram.png', 10);
    const other = temporaryImage('other.png', 10);

    plugin.opener.inline(file, fixture.capabilities);
    plugin.opener.inline(other, fixture.capabilities);
    fixture.close(file);
    plugin.tabClosed?.(file);
    plugin.tabClosed?.('/no/such/image.png');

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
      name: 'diagram.png', path: file, size: '10 B',
    });
    const unknownUrl = (fixture.opened.at(-1)?.payload as { url: string }).url;
    expect((fixture.updated[0].payload as { url: string }).url).not.toBe(unknownUrl);

    plugin.opener.inline(file, fixture.capabilities);

    expect(fixture.opened).toHaveLength(3);
    expect(fixture.updated).toHaveLength(1);
  });
});

describe('image plugin command', () => {
  it('hands the whole argument to the host open pipeline, pinned to its own opener', () => {
    const fixture = fakeCapabilities();
    activate().command?.('~/pictures/*.png', fixture.capabilities);
    expect(fixture.claimedOpens).toEqual(['~/pictures/*.png']);
    expect(fixture.opened).toEqual([]);
  });

  it('rejects a bare command with usage instead of disabling the plugin', () => {
    const fixture = fakeCapabilities();
    expect(() => activate().command?.('', fixture.capabilities))
      .toThrow(new TabPluginRejection('Usage: image <path>'));
    expect(fixture.claimedOpens).toEqual([]);
  });
});

describe('image plugin intents', () => {
  const intent = activate().intent;
  const payload = { name: 'pic.png', path: '/tmp/pic.png', size: '1 KB', url: '/open/1' };

  it('writes an edit and returns the name the server chose', () => {
    const file = temporaryImage('pic.png', 8);
    const fixture = fakeCapabilities();

    const result = intent(
      {
        tab: 'image',
        intent: 'save-edit',
        payload: { dataUrl: `data:image/png;base64,${Buffer.alloc(4).toString('base64')}` },
        tabPayload: { ...payload, path: file },
      },
      fixture.capabilities,
    );

    expect(result).toEqual({ name: 'pic.png' });
  });

  it('restates the written file size on the tab it saved, keeping the rest of the payload', () => {
    const file = temporaryImage('vector.svg', 283);
    const fixture = fakeCapabilities();
    const tabPayload = { ...payload, name: 'vector.svg', path: file, size: '283 B', mode: 'edit' };

    intent(
      {
        tab: 'image',
        intent: 'save-edit',
        payload: { dataUrl: `data:image/png;base64,${Buffer.alloc(3940).toString('base64')}` },
        tabPayload,
      },
      fixture.capabilities,
    );

    expect(fixture.updated).toEqual([{ key: file, payload: { ...tabPayload, size: '3.8 KB' } }]);
  });

  it('rejects a malformed save-edit payload without disabling the plugin', () => {
    const fixture = fakeCapabilities();
    expect(() => intent(
      { tab: 'image', intent: 'save-edit', payload: { dataUrl: 42 }, tabPayload: payload },
      fixture.capabilities,
    )).toThrow(TabPluginRejection);
  });

  it('rejects an unknown intent name', () => {
    const fixture = fakeCapabilities();
    expect(() => intent(
      { tab: 'image', intent: 'capture-frame', payload: {}, tabPayload: payload },
      fixture.capabilities,
    )).toThrow(TabPluginRejection);
  });

  it('reports a failure when the authoritative tab payload is not its own', () => {
    const fixture = fakeCapabilities();
    expect(() => intent(
      { tab: 'image', intent: 'anything', payload: {}, tabPayload: { name: 'pic.png' } },
      fixture.capabilities,
    )).toThrow('invalid image tab payload');
  });
});

describe('isImagePayload', () => {
  const payload = { name: 'pic.png', path: '/tmp/pic.png', size: '1 KB', url: '/open/1' };

  it('accepts a complete payload', () => {
    expect(isImagePayload(payload)).toBe(true);
  });

  it('rejects a non-object, null, and an array', () => {
    expect(isImagePayload('pic.png')).toBe(false);
    expect(isImagePayload(null)).toBe(false);
    expect(isImagePayload([payload])).toBe(false);
  });

  it('rejects a payload missing any required field', () => {
    for (const key of Object.keys(payload)) {
      expect(isImagePayload({ ...payload, [key]: undefined })).toBe(false);
    }
  });

  it('accepts the optional edit mode and rejects any other value for it', () => {
    expect(isImagePayload({ ...payload, mode: 'edit' })).toBe(true);
    expect(isImagePayload({ ...payload, mode: 'view' })).toBe(false);
    expect(isImagePayload({ ...payload, mode: 1 })).toBe(false);
  });
});
