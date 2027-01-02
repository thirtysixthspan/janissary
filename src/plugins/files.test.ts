import { afterEach, describe, expect, it, vi } from 'vitest';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type * as Fs from 'node:fs';
import type { TabPluginResources, TabPluginServerCapabilities } from './api/index.js';
import { audioManifest } from './audio/manifest.js';
import { markdownManifest } from './markdown/manifest.js';
import {
  dropFileStamp, fileSize, fileTabPayload, isInsideRoot, openFileExternally, openFileInConfiguredViewer, openOrRefreshFileTab, readJsonConfigFile, readProjectOrHomeFile, replaceFileAtomically, sameFileStamp, servesContentType,
} from './files.js';
import type { FileStamp, ProjectOrHomeAttempt, ProjectOrHomeSource } from './files.js';

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof Fs>();
  return { ...actual, renameSync: vi.fn(actual.renameSync) };
});

describe('isInsideRoot', () => {
  it('accepts the root itself and anything beneath it', () => {
    expect(isInsideRoot('/repo', '/repo')).toBe(true);
    expect(isInsideRoot('/repo', '/repo/src/a.ts')).toBe(true);
    expect(isInsideRoot('/repo', '/repo/a/b/c/d/e.ts')).toBe(true);
    expect(isInsideRoot('/repo/', '/repo/src/a.ts')).toBe(true);
  });

  it('refuses a path that escapes with ..', () => {
    expect(isInsideRoot('/repo', '/repo/../etc/passwd')).toBe(false);
    expect(isInsideRoot('/repo', '/repo/src/../../etc/passwd')).toBe(false);
  });

  it('refuses an absolute path elsewhere', () => {
    expect(isInsideRoot('/repo', '/etc/passwd')).toBe(false);
    expect(isInsideRoot('/repo', '/Users/someone/dev/other/a.ts')).toBe(false);
  });

  it('refuses a sibling directory whose name starts with the root name', () => {
    expect(isInsideRoot('/repo', '/repo-evil/a.ts')).toBe(false);
    expect(isInsideRoot('/repo', '/repository/a.ts')).toBe(false);
    expect(isInsideRoot('/repo', '/repository')).toBe(false);
  });

  it('refuses everything when the root is empty', () => {
    expect(isInsideRoot('', '/repo/src/a.ts')).toBe(false);
    expect(isInsideRoot('', '')).toBe(false);
  });

  it('resolves a relative candidate before comparing it', () => {
    expect(isInsideRoot(process.cwd(), 'package.json')).toBe(true);
    expect(isInsideRoot('/definitely-not-here', 'package.json')).toBe(false);
  });
});

// Only the three primitives these helpers compose over. Everything else is left off deliberately: a
// helper reaching for anything more would fail here rather than in whichever plugin adopted it.
function fakeCapabilities(options: { viewer?: string; launches?: boolean } = {}) {
  const notes: string[] = [];
  const openExternally = vi.fn(() => options.launches ?? true);
  const capabilities = {
    note: (text: string) => { notes.push(text); },
    configuredViewer: () => options.viewer ?? '',
    openExternally,
  } as unknown as TabPluginServerCapabilities;
  return { capabilities, notes, openExternally };
}

function temporaryFile(name: string, bytes: number): string {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'janus-plugin-files-')), name);
  writeFileSync(file, Buffer.alloc(bytes));
  return file;
}

describe('fileSize', () => {
  it('renders the file size the way every other size in the app is rendered', () => {
    expect(fileSize(temporaryFile('clip.mp4', 1500))).toBe('1.5 KB');
  });

  it('answers unknown for a path that no longer exists', () => {
    expect(fileSize('/no/such/file.mp4')).toBe('unknown');
  });
});

describe('fileTabPayload', () => {
  it('composes the name, path, size, and registered url', () => {
    const file = temporaryFile('clip.mp4', 1500);
    const registerFile = vi.fn(() => '/resource/url');

    expect(fileTabPayload(file, { registerFile })).toEqual({
      name: 'clip.mp4', path: file, size: '1.5 KB', url: '/resource/url',
    });
    expect(registerFile).toHaveBeenCalledWith(file);
  });
});

describe('sameFileStamp', () => {
  const stamp: FileStamp = { size: 10, modifiedMs: 1_700_000_000_000, device: 1, inode: 42 };

  it('answers unchanged when every field matches', () => {
    expect(sameFileStamp(stamp, { ...stamp })).toBe(true);
  });

  it('answers changed when only the size differs', () => {
    expect(sameFileStamp(stamp, { ...stamp, size: 20 })).toBe(false);
  });

  it('answers changed when only the modification time differs', () => {
    expect(sameFileStamp(stamp, { ...stamp, modifiedMs: 1_700_000_060_000 })).toBe(false);
  });

  it('answers changed when only the device differs', () => {
    expect(sameFileStamp(stamp, { ...stamp, device: 2 })).toBe(false);
  });

  it('answers changed when only the inode differs', () => {
    expect(sameFileStamp(stamp, { ...stamp, inode: 43 })).toBe(false);
  });

  it('answers changed when the recorded stamp is missing', () => {
    expect(sameFileStamp(undefined, stamp)).toBe(false);
  });

  it('answers changed when the current stamp is missing', () => {
    expect(sameFileStamp(stamp, undefined)).toBe(false);
  });

  it('answers changed when both stamps are missing', () => {
    expect(sameFileStamp(undefined, undefined)).toBe(false);
  });
});

describe('dropFileStamp', () => {
  const stamp: FileStamp = { size: 10, modifiedMs: 1_700_000_000_000, device: 1, inode: 42 };

  it('removes only the named stamp and keeps a sibling stamp for an open tab', () => {
    const stamps = new Map<string, FileStamp>([['/a/clip.mp4', stamp], ['/b/clip.mp4', stamp]]);

    dropFileStamp(stamps, '/a/clip.mp4');

    expect(stamps.get('/a/clip.mp4')).toBeUndefined();
    expect(stamps.get('/b/clip.mp4')).toBe(stamp);
  });

  it('tolerates a key with no recorded stamp', () => {
    const stamps = new Map<string, FileStamp>([['/b/clip.mp4', stamp]]);

    dropFileStamp(stamps, '/no/such/clip.mp4');

    expect(stamps.get('/b/clip.mp4')).toBe(stamp);
  });
});

// Models the host the helper relies on: `openOrFocusTab` runs its factory only the first time a
// key is seen and only focuses it after that, `updateTab` calls are recorded, and `registerFile`
// mints a new reference on every call so a changed reopen shows up as a different reference.
describe('openOrRefreshFileTab', () => {
  function fakeOpenCapabilities() {
    const seen = new Set<string>();
    const opened: Array<{ title: string; payload: unknown }> = [];
    const updated: Array<{ key: string; payload: unknown }> = [];
    let refs = 0;
    const resources = {
      registerFile: () => {
        refs += 1;
        return `/open/ref-${refs}`;
      },
      spawnTerminal: () => { throw new Error('unexpected terminal'); },
    };
    const capabilities = {
      openOrFocusTab: (key: string, factory: (resources: TabPluginResources) => { title: string; payload: unknown }) => {
        if (seen.has(key)) return;
        seen.add(key);
        opened.push(factory(resources));
      },
      updateTab: (key: string, factory: (resources: TabPluginResources) => { payload: unknown }) => {
        updated.push({ key, payload: factory(resources).payload });
      },
    } as unknown as TabPluginServerCapabilities;
    return { capabilities, opened, updated };
  }

  function builderFor(file: string) {
    return vi.fn((resources: TabPluginResources) => fileTabPayload(file, resources));
  }

  it('records a stamp when it creates the tab', () => {
    const file = temporaryFile('clip.mp4', 1500);
    const stamps = new Map<string, FileStamp>();
    const fixture = fakeOpenCapabilities();
    const build = builderFor(file);

    openOrRefreshFileTab(file, fixture.capabilities, stamps, build);

    expect(fixture.opened).toEqual([{
      title: 'clip.mp4',
      payload: { name: 'clip.mp4', path: file, size: '1.5 KB', url: '/open/ref-1' },
    }]);
    expect(fixture.updated).toEqual([]);
    expect(build).toHaveBeenCalledTimes(1);
    expect(stamps.get(file)?.size).toBe(1500);
    expect(Number.isSafeInteger(stamps.get(file)?.modifiedMs)).toBe(true);
  });

  it('refreshes once with a new reference when the file changes, then not again', () => {
    const file = temporaryFile('clip.mp4', 10);
    const stamps = new Map<string, FileStamp>();
    const fixture = fakeOpenCapabilities();
    const build = builderFor(file);
    openOrRefreshFileTab(file, fixture.capabilities, stamps, build);

    writeFileSync(file, Buffer.alloc(20));
    openOrRefreshFileTab(file, fixture.capabilities, stamps, build);

    expect(fixture.opened).toHaveLength(1);
    expect(fixture.updated).toEqual([{
      key: file,
      payload: { name: 'clip.mp4', path: file, size: '20 B', url: '/open/ref-2' },
    }]);
    expect(build).toHaveBeenCalledTimes(2);
    expect(stamps.get(file)?.size).toBe(20);

    openOrRefreshFileTab(file, fixture.capabilities, stamps, build);
    expect(fixture.updated).toHaveLength(1);
    expect(build).toHaveBeenCalledTimes(2);
  });

  it('refreshes when a different-size rewrite restores the modification time', () => {
    const file = temporaryFile('clip.mp4', 10);
    const stampTime = new Date(1_700_000_000_000);
    utimesSync(file, stampTime, stampTime);
    const stamps = new Map<string, FileStamp>();
    const fixture = fakeOpenCapabilities();
    const build = builderFor(file);
    openOrRefreshFileTab(file, fixture.capabilities, stamps, build);

    writeFileSync(file, Buffer.alloc(20, 1));
    utimesSync(file, stampTime, stampTime);
    openOrRefreshFileTab(file, fixture.capabilities, stamps, build);

    expect(fixture.updated).toEqual([{
      key: file,
      payload: { name: 'clip.mp4', path: file, size: '20 B', url: '/open/ref-2' },
    }]);
    expect(build).toHaveBeenCalledTimes(2);
    expect(stamps.get(file)?.size).toBe(20);
    expect(stamps.get(file)?.modifiedMs).toBe(1_700_000_000_000);

    openOrRefreshFileTab(file, fixture.capabilities, stamps, build);
    expect(fixture.updated).toHaveLength(1);
    expect(build).toHaveBeenCalledTimes(2);
  });

  it('refreshes when only the modification time changes', () => {
    const file = temporaryFile('clip.mp4', 10);
    utimesSync(file, new Date(1_700_000_000_000), new Date(1_700_000_000_000));
    const stamps = new Map<string, FileStamp>();
    const fixture = fakeOpenCapabilities();
    const build = builderFor(file);
    openOrRefreshFileTab(file, fixture.capabilities, stamps, build);

    utimesSync(file, new Date(1_700_000_060_000), new Date(1_700_000_060_000));
    openOrRefreshFileTab(file, fixture.capabilities, stamps, build);

    expect(fixture.updated).toHaveLength(1);
    expect(stamps.get(file)?.modifiedMs).toBe(1_700_000_060_000);
  });

  it('refreshes when a same-size replacement preserves the modification time', () => {
    const file = temporaryFile('clip.mp4', 10);
    const stampTime = new Date(1_700_000_000_000);
    utimesSync(file, stampTime, stampTime);
    const stamps = new Map<string, FileStamp>();
    const fixture = fakeOpenCapabilities();
    const build = builderFor(file);
    openOrRefreshFileTab(file, fixture.capabilities, stamps, build);

    const replacement = path.join(path.dirname(file), 'replacement.mp4');
    writeFileSync(replacement, Buffer.alloc(10, 1));
    utimesSync(replacement, stampTime, stampTime);
    renameSync(replacement, file);
    openOrRefreshFileTab(file, fixture.capabilities, stamps, build);

    expect(fixture.updated).toEqual([{
      key: file,
      payload: { name: 'clip.mp4', path: file, size: '10 B', url: '/open/ref-2' },
    }]);
    expect(build).toHaveBeenCalledTimes(2);

    openOrRefreshFileTab(file, fixture.capabilities, stamps, build);
    expect(fixture.updated).toHaveLength(1);
    expect(build).toHaveBeenCalledTimes(2);
  });

  it('does not refresh when a same-size in-place rewrite restores the modification time', () => {
    const file = temporaryFile('clip.mp4', 10);
    const stampTime = new Date(1_700_000_000_000);
    utimesSync(file, stampTime, stampTime);
    const stamps = new Map<string, FileStamp>();
    const fixture = fakeOpenCapabilities();
    const build = builderFor(file);
    openOrRefreshFileTab(file, fixture.capabilities, stamps, build);

    writeFileSync(file, Buffer.alloc(10, 1));
    utimesSync(file, stampTime, stampTime);
    openOrRefreshFileTab(file, fixture.capabilities, stamps, build);

    expect(fixture.opened).toHaveLength(1);
    expect(fixture.updated).toEqual([]);
    expect(build).toHaveBeenCalledTimes(1);
    expect(stamps.get(file)?.size).toBe(10);
    expect(stamps.get(file)?.modifiedMs).toBe(1_700_000_000_000);

    openOrRefreshFileTab(file, fixture.capabilities, stamps, build);
    expect(fixture.updated).toEqual([]);
    expect(build).toHaveBeenCalledTimes(1);
  });

  it('does nothing beyond focusing when only the file permissions change', () => {
    const file = temporaryFile('clip.mp4', 10);
    const stamps = new Map<string, FileStamp>();
    const fixture = fakeOpenCapabilities();
    const build = builderFor(file);
    openOrRefreshFileTab(file, fixture.capabilities, stamps, build);
    const changedBefore = statSync(file).ctimeMs;

    chmodSync(file, 0o400);
    expect(statSync(file).ctimeMs).not.toBe(changedBefore);
    openOrRefreshFileTab(file, fixture.capabilities, stamps, build);

    expect(fixture.opened).toHaveLength(1);
    expect(fixture.updated).toEqual([]);
    expect(build).toHaveBeenCalledTimes(1);

    openOrRefreshFileTab(file, fixture.capabilities, stamps, build);
    expect(fixture.updated).toEqual([]);
    expect(build).toHaveBeenCalledTimes(1);
  });

  it('does nothing beyond focusing when only the access time changes', () => {
    const file = temporaryFile('clip.mp4', 10);
    const stampTime = new Date(1_700_000_000_000);
    utimesSync(file, stampTime, stampTime);
    const stamps = new Map<string, FileStamp>();
    const fixture = fakeOpenCapabilities();
    const build = builderFor(file);
    openOrRefreshFileTab(file, fixture.capabilities, stamps, build);
    const changedBefore = statSync(file).ctimeMs;

    utimesSync(file, new Date(1_700_000_060_000), stampTime);
    expect(statSync(file).ctimeMs).not.toBe(changedBefore);
    expect(stamps.get(file)?.modifiedMs).toBe(1_700_000_000_000);
    openOrRefreshFileTab(file, fixture.capabilities, stamps, build);

    expect(fixture.opened).toHaveLength(1);
    expect(fixture.updated).toEqual([]);
    expect(build).toHaveBeenCalledTimes(1);

    openOrRefreshFileTab(file, fixture.capabilities, stamps, build);
    expect(fixture.updated).toEqual([]);
    expect(build).toHaveBeenCalledTimes(1);
  });

  it('does nothing beyond focusing when the file is unchanged', () => {
    const file = temporaryFile('clip.mp4', 10);
    const stamps = new Map<string, FileStamp>();
    const fixture = fakeOpenCapabilities();
    const build = builderFor(file);
    openOrRefreshFileTab(file, fixture.capabilities, stamps, build);

    openOrRefreshFileTab(file, fixture.capabilities, stamps, build);

    expect(fixture.opened).toHaveLength(1);
    expect(fixture.updated).toEqual([]);
    expect(build).toHaveBeenCalledTimes(1);
  });

  it('records no stamp for a file that cannot be read when its tab is created', () => {
    const stamps = new Map<string, FileStamp>();
    const fixture = fakeOpenCapabilities();
    const build = builderFor('/no/such/clip.mp4');

    openOrRefreshFileTab('/no/such/clip.mp4', fixture.capabilities, stamps, build);
    openOrRefreshFileTab('/no/such/clip.mp4', fixture.capabilities, stamps, build);

    expect(fixture.opened).toHaveLength(1);
    expect(fixture.updated).toEqual([]);
    expect(build).toHaveBeenCalledTimes(1);
    expect(stamps.get('/no/such/clip.mp4')).toBeUndefined();
  });

  it('refreshes a tab opened while its file could not be read once the file can be read', () => {
    const file = path.join(mkdtempSync(path.join(tmpdir(), 'janus-plugin-files-')), 'clip.mp4');
    const stamps = new Map<string, FileStamp>();
    const fixture = fakeOpenCapabilities();
    const build = builderFor(file);
    openOrRefreshFileTab(file, fixture.capabilities, stamps, build);

    expect(fixture.opened).toEqual([{
      title: 'clip.mp4',
      payload: { name: 'clip.mp4', path: file, size: 'unknown', url: '/open/ref-1' },
    }]);
    expect(stamps.get(file)).toBeUndefined();

    writeFileSync(file, Buffer.alloc(1500));
    openOrRefreshFileTab(file, fixture.capabilities, stamps, build);

    expect(fixture.opened).toHaveLength(1);
    expect(fixture.updated).toEqual([{
      key: file,
      payload: { name: 'clip.mp4', path: file, size: '1.5 KB', url: '/open/ref-2' },
    }]);
    expect(build).toHaveBeenCalledTimes(2);
    expect(stamps.get(file)?.size).toBe(1500);

    openOrRefreshFileTab(file, fixture.capabilities, stamps, build);
    expect(fixture.updated).toHaveLength(1);
    expect(build).toHaveBeenCalledTimes(2);
  });

  it('never refreshes for a file that can no longer be read', () => {
    const file = temporaryFile('clip.mp4', 10);
    const stamps = new Map<string, FileStamp>();
    const fixture = fakeOpenCapabilities();
    const build = builderFor(file);
    openOrRefreshFileTab(file, fixture.capabilities, stamps, build);
    rmSync(file);

    openOrRefreshFileTab(file, fixture.capabilities, stamps, build);

    expect(fixture.opened).toHaveLength(1);
    expect(fixture.updated).toEqual([]);
    expect(build).toHaveBeenCalledTimes(1);
  });
});

describe('replaceFileAtomically', () => {
  it('preserves existing bytes when the atomic replacement fails', () => {
    const file = temporaryFile('photo.png', 4);
    const previous = Buffer.from([0, 255, 17, 42]);
    writeFileSync(file, previous);
    vi.mocked(renameSync).mockImplementationOnce(() => {
      throw Object.assign(new Error('forced replacement failure'), { code: 'EIO' });
    });

    expect(() => replaceFileAtomically(file, Uint8Array.from([1, 2, 3]))).toThrow('forced replacement failure');

    expect(readFileSync(file)).toEqual(previous);
    expect(readdirSync(path.dirname(file))).toEqual(['photo.png']);
  });
});

describe('openFileExternally', () => {
  it('hands the file to the OS and names the default viewer in the confirmation', () => {
    const fixture = fakeCapabilities();

    openFileExternally('/tmp/notes.md', fixture.capabilities, 'viewer');

    expect(fixture.openExternally).toHaveBeenCalledWith('/tmp/notes.md');
    expect(fixture.notes).toEqual(['Opening notes.md in your default viewer…']);
  });

  it('reports the path when nothing launches', () => {
    const fixture = fakeCapabilities({ launches: false });

    openFileExternally('/tmp/notes.md', fixture.capabilities, 'viewer');

    expect(fixture.notes).toEqual(['No viewer available. The file is at /tmp/notes.md']);
  });
});

describe('openFileInConfiguredViewer', () => {
  it('launches the configured application and confirms it by name', () => {
    const fixture = fakeCapabilities({ viewer: 'VLC' });

    openFileInConfiguredViewer('/tmp/clip.mp4', fixture.capabilities, 'video player');

    expect(fixture.openExternally).toHaveBeenCalledWith('/tmp/clip.mp4', 'VLC');
    expect(fixture.notes).toEqual(['Opening clip.mp4 in VLC…']);
  });

  it('goes straight to the OS default when no application is configured', () => {
    const fixture = fakeCapabilities();

    openFileInConfiguredViewer('/tmp/clip.mp4', fixture.capabilities, 'video player');

    expect(fixture.openExternally).toHaveBeenCalledTimes(1);
    expect(fixture.openExternally).toHaveBeenCalledWith('/tmp/clip.mp4');
    expect(fixture.notes).toEqual(['Opening clip.mp4 in your default video player…']);
  });

  it('falls back to the OS default after a named launch fails', () => {
    const fixture = fakeCapabilities({ viewer: 'VLC' });
    fixture.openExternally.mockImplementation(
      (...args: unknown[]) => args[1] === undefined,
    );

    openFileInConfiguredViewer('/tmp/clip.mp4', fixture.capabilities, 'video player');

    expect(fixture.openExternally).toHaveBeenNthCalledWith(1, '/tmp/clip.mp4', 'VLC');
    expect(fixture.openExternally).toHaveBeenNthCalledWith(2, '/tmp/clip.mp4');
    expect(fixture.notes).toEqual(['Opening clip.mp4 in your default video player…']);
  });

  it('reports the path when neither the configured application nor the default launches', () => {
    const fixture = fakeCapabilities({ viewer: 'VLC', launches: false });

    openFileInConfiguredViewer('/tmp/clip.mp4', fixture.capabilities, 'video player');

    expect(fixture.notes).toEqual(['No video player available. The file is at /tmp/clip.mp4']);
  });
});

describe('servesContentType', () => {
  it('accepts an extension the declaration serves a content type for', () => {
    expect(servesContentType(audioManifest, '/music/one.mp3')).toBe(true);
  });

  // The extension has an owner so the navigator row opens somewhere, but no browser decodes it, so
  // it must answer false and route out to the external player.
  it('rejects an extension the declaration claims but serves with nothing', () => {
    expect(servesContentType(audioManifest, '/music/old.wma')).toBe(false);
  });

  it('rejects an extension the declaration does not claim at all', () => {
    expect(servesContentType(markdownManifest, '/notes/one.mp3')).toBe(false);
  });

  it('matches case-insensitively, as the opener registry does', () => {
    expect(servesContentType(audioManifest, '/music/one.FLAC')).toBe(true);
    expect(servesContentType(markdownManifest, '/notes/README.MD')).toBe(true);
  });
});

describe('readJsonConfigFile', () => {
  function scratchFile(contents: string): string {
    const directory = mkdtempSync(path.join(tmpdir(), 'json-config-'));
    const file = path.join(directory, 'conf.json');
    writeFileSync(file, contents);
    return file;
  }

  const decodeList = (parsed: unknown) => Array.isArray(parsed) ? parsed.filter((entry) => typeof entry === 'string') : undefined;

  it('passes the original source text to the decoder alongside the parsed value', () => {
    const text = '{ "10": [], "2": [] }\n';
    const file = scratchFile(text);
    const decode = vi.fn((_parsed: unknown, source: string) => source);

    expect(readJsonConfigFile(file, 'conf.json', decode, 'is unusable')).toEqual({ value: text });
    expect(decode).toHaveBeenCalledWith({ '10': [], '2': [] }, text);
  });

  it('answers a read that cannot happen', () => {
    expect(readJsonConfigFile('/nowhere/conf.json', 'conf.json', decodeList, 'is not a list')).toEqual({
      problem: 'conf.json could not be read at /nowhere/conf.json',
    });
  });

  it('answers a file that is not valid JSON', () => {
    const file = scratchFile('{ broken');

    expect(readJsonConfigFile(file, 'conf.json', decodeList, 'is not a list')).toEqual({
      problem: `conf.json is not valid JSON at ${file}`,
    });
  });

  it("answers the caller's wording when the parsed value does not decode", () => {
    const file = scratchFile('{"a":1}');

    expect(readJsonConfigFile(file, 'conf.json', decodeList, 'is not a list')).toEqual({
      problem: `conf.json is not a list at ${file}`,
    });
  });

  it('answers the decoded value when it decodes', () => {
    const file = scratchFile('["a","b",3]');

    expect(readJsonConfigFile(file, 'conf.json', decodeList, 'is not a list')).toEqual({ value: ['a', 'b'] });
  });
});

describe('readProjectOrHomeFile', () => {
  const roots: string[] = [];

  afterEach(() => {
    for (const root of roots) rmSync(root, { recursive: true, force: true });
    roots.length = 0;
  });

  function directories(): { root: string; home: string; projectPath: string; homePath: string } {
    const base = mkdtempSync(path.join(tmpdir(), 'janus-project-home-'));
    roots.push(base);
    const root = path.join(base, 'project');
    const home = path.join(base, 'home');
    return {
      root,
      home,
      projectPath: path.join(root, '.janissary', 'conf.json'),
      homePath: path.join(home, '.janissary', 'conf.json'),
    };
  }

  function put(filePath: string): void {
    mkdirSync(path.dirname(filePath), { recursive: true });
    writeFileSync(filePath, '{}');
  }

  function reader(outcomes: Map<string, ProjectOrHomeAttempt<string>>) {
    const calls: Array<{ path: string; source: ProjectOrHomeSource }> = [];
    const readOne = (filePath: string, source: ProjectOrHomeSource): ProjectOrHomeAttempt<string> => {
      calls.push({ path: filePath, source });
      const outcome = outcomes.get(filePath);
      if (outcome === undefined) throw new Error(`unexpected read at ${filePath}`);
      return outcome;
    };
    return { calls, readOne };
  }

  it('chooses the project file and does not consult the home file when both read', () => {
    const { root, home, projectPath, homePath } = directories();
    put(projectPath);
    put(homePath);
    const { calls, readOne } = reader(new Map([
      [projectPath, { ok: true, value: 'project value' }],
      [homePath, { ok: true, value: 'home value' }],
    ]));

    expect(readProjectOrHomeFile(root, home, 'conf.json', readOne)).toEqual({
      kind: 'chosen', value: 'project value', path: projectPath, source: 'project',
    });
    expect(calls).toEqual([{ path: projectPath, source: 'project' }]);
  });

  it('chooses the home file when the project file does not exist', () => {
    const { root, home, homePath } = directories();
    put(homePath);
    const { calls, readOne } = reader(new Map([
      [homePath, { ok: true, value: 'home value' }],
    ]));

    expect(readProjectOrHomeFile(root, home, 'conf.json', readOne)).toEqual({
      kind: 'chosen', value: 'home value', path: homePath, source: 'home',
    });
    expect(calls).toEqual([{ path: homePath, source: 'home' }]);
  });

  it('falls back to the home file carrying the project problem as the skipped problem', () => {
    const { root, home, projectPath, homePath } = directories();
    put(projectPath);
    put(homePath);
    const { calls, readOne } = reader(new Map([
      [projectPath, { ok: false, problem: `bad project at ${projectPath}` }],
      [homePath, { ok: true, value: 'home value' }],
    ]));

    expect(readProjectOrHomeFile(root, home, 'conf.json', readOne)).toEqual({
      kind: 'chosen', value: 'home value', path: homePath, source: 'home',
      skippedProblem: `bad project at ${projectPath}`,
    });
    expect(calls).toEqual([
      { path: projectPath, source: 'project' },
      { path: homePath, source: 'home' },
    ]);
  });

  it('reports the first problem at the last broken path when both files fail', () => {
    const { root, home, projectPath, homePath } = directories();
    put(projectPath);
    put(homePath);
    const { calls, readOne } = reader(new Map([
      [projectPath, { ok: false, problem: `bad project at ${projectPath}` }],
      [homePath, { ok: false, problem: `bad home at ${homePath}` }],
    ]));

    expect(readProjectOrHomeFile(root, home, 'conf.json', readOne)).toEqual({
      kind: 'broken', problem: `bad project at ${projectPath}`, path: homePath,
    });
    expect(calls).toEqual([
      { path: projectPath, source: 'project' },
      { path: homePath, source: 'home' },
    ]);
  });

  it('reports the home problem at the home path when only the home file exists and fails', () => {
    const { root, home, homePath } = directories();
    put(homePath);
    const { calls, readOne } = reader(new Map([
      [homePath, { ok: false, problem: `bad home at ${homePath}` }],
    ]));

    expect(readProjectOrHomeFile(root, home, 'conf.json', readOne)).toEqual({
      kind: 'broken', problem: `bad home at ${homePath}`, path: homePath,
    });
    expect(calls).toEqual([{ path: homePath, source: 'home' }]);
  });

  it('reports no file with both paths and never calls the reader when neither file exists', () => {
    const { root, home, projectPath, homePath } = directories();
    const { calls, readOne } = reader(new Map());

    expect(readProjectOrHomeFile(root, home, 'conf.json', readOne)).toEqual({
      kind: 'none', projectPath, homePath,
    });
    expect(calls).toEqual([]);
  });
});
