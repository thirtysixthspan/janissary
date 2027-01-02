import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  EDIT_TOOL,
  OPEN_DESCRIPTION,
  OPEN_TOOL,
  editInputSchema,
  openInputSchema,
  validateEditArgs,
  validateOpenArgs,
} from './tools.js';
import { resolveFileTarget } from './target.js';
import { createFileExecutor } from './executor.js';
import type { TabManager } from '../../tab/manager.js';
import type { TabPluginHost } from '../../plugins/host/index.js';
import { mcpFileFixture } from './file-test-fixture.js';

const FILE = 'notes.md';
const OUTSIDE = 'Outside the workspace';
const NOT_TEXT = 'Not a text file';

const roots: string[] = [];
const hosts: TabPluginHost[] = [];
function tempRoot(): string {
  const root = mkdtempSync(path.join(tmpdir(), 'janus-mcp-file-tool-'));
  roots.push(root);
  return root;
}

afterEach(() => {
  for (const host of hosts) host.dispose();
  hosts.length = 0;
  for (const root of roots) rmSync(root, { recursive: true, force: true });
  roots.length = 0;
});

describe('open tool contract', () => {
  it('advertises a distinct tool name', () => {
    expect(OPEN_TOOL).toBe('open');
    expect(EDIT_TOOL).toBe('edit');
  });

  it('accepts a valid path and narrows it to the path field', () => {
    expect(openInputSchema.safeParse({ path: FILE }).success).toBe(true);
    expect(validateOpenArgs({ path: FILE, extra: true })).toEqual({ path: FILE });
  });

  it.each([
    { label: 'missing', args: {} },
    { label: 'non-string', args: { path: 42 } },
    { label: 'empty', args: { path: '' } },
  ])('refuses a $label path in both the schema and the validator', ({ args }) => {
    expect(openInputSchema.safeParse(args).success).toBe(false);
    expect(validateOpenArgs(args)).toEqual({ error: expect.any(String) });
  });

  it('describes media opening in their own tabs with playback', () => {
    expect(OPEN_DESCRIPTION).toContain('images, video and audio open in their own tabs');
    expect(OPEN_DESCRIPTION).toContain('video and audio start playing');
    expect(OPEN_DESCRIPTION).toContain('open example: {"path":"notes.md"}');
  });

  it('keeps wildcard characters literal without expanding them', () => {
    expect(openInputSchema.safeParse({ path: '*.md' }).success).toBe(true);
    expect(validateOpenArgs({ path: '*.md' })).toEqual({ path: '*.md' });
    expect(validateEditArgs({ path: 'notes?.md', line: 1 })).toEqual({ path: 'notes?.md', line: 1 });
  });
});

describe('edit line contract', () => {
  it('accepts line 1 and keeps it 1-based', () => {
    expect(editInputSchema.safeParse({ path: FILE, line: 1 }).success).toBe(true);
    expect(validateEditArgs({ path: FILE, line: 1 })).toEqual({ path: FILE, line: 1 });
  });

  it('accepts an omitted line and leaves it out of the narrowed record', () => {
    expect(editInputSchema.safeParse({ path: FILE }).success).toBe(true);
    expect(validateEditArgs({ path: FILE })).toEqual({ path: FILE });
  });

  it.each([
    { label: 'zero', line: 0 },
    { label: 'negative', line: -2 },
    { label: 'fraction', line: 1.5 },
    { label: 'numeric string', line: '3' },
    { label: 'non-number', line: null },
    { label: 'beyond safe integer', line: Number.MAX_SAFE_INTEGER + 1 },
  ])('refuses a $label line in both the schema and the validator', ({ line }) => {
    expect(editInputSchema.safeParse({ path: FILE, line }).success).toBe(false);
    expect(validateEditArgs({ path: FILE, line })).toEqual({ error: expect.any(String) });
  });

  it('applies the same path rules as open', () => {
    expect(editInputSchema.safeParse({ line: 1 }).success).toBe(false);
    expect(validateEditArgs({ line: 1 })).toEqual({ error: expect.any(String) });
  });
});

describe('file target resolution', () => {
  it('resolves a root-relative path against the harness root', () => {
    const root = tempRoot();
    const target = path.join(root, FILE);
    writeFileSync(target, 'hello');
    expect(resolveFileTarget(root, FILE)).toEqual({ ok: true, path: target, newFile: false });
  });

  it('accepts an in-root absolute path after converting it to a relative one', () => {
    const root = tempRoot();
    const target = path.join(root, FILE);
    writeFileSync(target, 'hello');
    expect(resolveFileTarget(root, target)).toEqual({ ok: true, path: target, newFile: false });
  });

  it('refuses an absolute target that escapes the root', () => {
    const root = tempRoot();
    const outside = path.join(tempRoot(), FILE);
    writeFileSync(outside, 'hello');
    expect(resolveFileTarget(root, outside)).toEqual({ ok: false, reason: OUTSIDE });
  });

  it('keeps same-named files in different workspaces separate with no cross reach', () => {
    const first = tempRoot();
    const second = tempRoot();
    writeFileSync(path.join(first, FILE), 'first');
    writeFileSync(path.join(second, FILE), 'second');
    expect(resolveFileTarget(first, FILE)).toEqual({ ok: true, path: path.join(first, FILE), newFile: false });
    expect(resolveFileTarget(second, FILE)).toEqual({ ok: true, path: path.join(second, FILE), newFile: false });
    expect(resolveFileTarget(first, path.join(second, FILE))).toEqual({ ok: false, reason: OUTSIDE });
  });

  it('accepts an empty file without an extension', () => {
    const root = tempRoot();
    const target = path.join(root, 'LICENSE');
    writeFileSync(target, '');
    expect(resolveFileTarget(root, 'LICENSE')).toEqual({ ok: true, path: target, newFile: false });
  });

  it.each([
    { label: 'invalid UTF-8', name: 'bad.bin', bytes: Buffer.from([0xff, 0xfe, 0xfd]) },
    { label: 'a NUL byte', name: 'nul.txt', bytes: Buffer.from('a\u{0}b') },
  ])('refuses $label as a non-text file', ({ name, bytes }) => {
    const root = tempRoot();
    writeFileSync(path.join(root, name), bytes);
    expect(resolveFileTarget(root, name)).toEqual({ ok: false, reason: NOT_TEXT });
  });

  it('refuses a directory before registering it', () => {
    const root = tempRoot();
    mkdirSync(path.join(root, 'folder'));
    expect(resolveFileTarget(root, 'folder')).toEqual({ ok: false, reason: NOT_TEXT });
  });

  it('refuses a secret path', () => {
    const root = tempRoot();
    writeFileSync(path.join(root, '.env'), 'SECRET=1');
    expect(resolveFileTarget(root, '.env')).toEqual({ ok: false, reason: 'Secret file' });
  });

  it('refuses a protected path on the mutation side', () => {
    const root = tempRoot();
    mkdirSync(path.join(root, '.git'));
    writeFileSync(path.join(root, '.git', 'config'), 'x');
    expect(resolveFileTarget(root, path.join('.git', 'config'))).toEqual({ ok: false, reason: 'Protected file' });
  });
});

function executorFixture(root: string, withWorkspace = true) {
  const { managers, tm } = mcpFileFixture(root, hosts, withWorkspace ? root : undefined);
  return { execute: createFileExecutor(managers), tm, managers };
}

const identity = { sourceId: 'build' };
const signal = () => new AbortController().signal;

describe('MCP file tool tab placement', () => {
  it('opens a local editor in the calling harness group for a background harness', async () => {
    const root = tempRoot();
    writeFileSync(path.join(root, FILE), 'hello');
    const { execute, tm } = executorFixture(root);

    const result = await execute(OPEN_TOOL, { path: FILE }, signal(), identity);

    expect(result).toEqual({ text: `Opened ${FILE} in Janissary.`, isError: false });
    const editor = tm.tabs.find((tab) => tab.editor?.path === path.join(root, FILE));
    expect(editor?.group).toBe(2);
    expect(editor?.groupName).toBe('review');
    expect(tm.activeTab).toBe(tm.tabs.indexOf(editor!));
    expect(editor?.remote).toBeUndefined();
  });

  it('reuses an editor without replacing its draft and leaves the caret alone when no line is given', async () => {
    const root = tempRoot();
    const file = path.join(root, FILE);
    writeFileSync(file, 'one\ntwo\nthree\n');
    const { execute, tm } = executorFixture(root);

    await execute(OPEN_TOOL, { path: FILE }, signal(), identity);
    const first = tm.tabs.find((tab) => tab.editor?.path === file)!;
    first.editorDraft = { content: 'unsaved', updatedAt: Date.now() };
    const url = first.editor!.url;

    const again = await execute(OPEN_TOOL, { path: FILE }, signal(), identity);
    expect(again.isError).toBe(false);
    expect(tm.tabs.filter((tab) => tab.editor?.path === file)).toHaveLength(1);
    expect(first.editorDraft?.content).toBe('unsaved');
    expect(first.editor!.url).toBe(url);
    expect(first.editor!.lineRequest).toBeUndefined();

    const withLine = await execute(EDIT_TOOL, { path: FILE, line: 3 }, signal(), identity);
    expect(withLine.isError).toBe(false);
    expect(tm.tabs.filter((tab) => tab.editor?.path === file)).toHaveLength(1);
    expect(first.editor!.line).toBe(3);
    expect(first.editor!.lineRequest).toBe(1);
    expect(first.editorDraft?.content).toBe('unsaved');

    const withoutLine = await execute(EDIT_TOOL, { path: FILE }, signal(), identity);
    expect(withoutLine.isError).toBe(false);
    expect(first.editor!.line).toBe(3);
    expect(first.editor!.lineRequest).toBe(1);
    expect(first.editorDraft?.content).toBe('unsaved');
  });

  it('opens a clean empty editor for a missing edit target', async () => {
    const root = tempRoot();
    const { execute, tm } = executorFixture(root);

    const result = await execute(EDIT_TOOL, { path: 'new/nested.txt' }, signal(), identity);

    expect(result.isError).toBe(false);
    const editor = tm.tabs.find((tab) => tab.editor?.name === 'nested.txt');
    expect(editor?.editor?.path).toBe(path.join(root, 'new', 'nested.txt'));
    expect(editor?.editor?.newFile).toBe(true);
    expect(existsSync(editor!.editor!.path)).toBe(false);
  });

  it('refuses an open on a missing file without creating a tab', async () => {
    const root = tempRoot();
    const { execute, tm } = executorFixture(root);

    const result = await execute(OPEN_TOOL, { path: FILE }, signal(), identity);

    expect(result.isError).toBe(true);
    expect(result.text).toContain('no such file');
    expect(tm.tabs.filter((tab) => tab.view === 'editor')).toHaveLength(0);
  });
});

describe('MCP file tool media opening', () => {
  function mediaTab(tm: TabManager, id: string) {
    return tm.tabs.find((tab) => tab.plugin?.id === id);
  }

  function writeMedia(root: string, name: string, bytes: Buffer = Buffer.alloc(10)): string {
    const file = path.join(root, name);
    writeFileSync(file, bytes);
    return file;
  }

  it.each([
    ['photo.png', 'image'],
    ['clip.mp4', 'video'],
  ])('opens a local %s in its %s tab in the calling harness group with focus', async (name, id) => {
    const root = tempRoot();
    const file = writeMedia(root, name);
    const { execute, tm } = executorFixture(root);

    const result = await execute(OPEN_TOOL, { path: name }, signal(), identity);

    expect(result).toEqual({ text: `Opened ${name} in Janissary.`, isError: false });
    const tab = mediaTab(tm, id);
    expect(tab).toBeDefined();
    expect(tm.tabs.filter((candidate) => candidate.plugin?.id === id)).toHaveLength(1);
    expect(tab?.group).toBe(2);
    expect(tab?.groupName).toBe('review');
    expect(tm.activeTab).toBe(tm.tabs.indexOf(tab!));
    expect(tab?.plugin?.payload).toMatchObject({ name, path: realpathSync(file) });
    expect(tm.tabs.filter((candidate) => candidate.editor !== undefined)).toHaveLength(0);
  });

  it('queues a local audio file as the current track in the single audio tab', async () => {
    const root = tempRoot();
    const file = writeMedia(root, 'song.mp3');
    const { execute, tm } = executorFixture(root);

    const result = await execute(OPEN_TOOL, { path: 'song.mp3' }, signal(), identity);

    expect(result).toEqual({ text: 'Opened song.mp3 in Janissary.', isError: false });
    const tab = mediaTab(tm, 'audio');
    expect(tab).toBeDefined();
    expect(tm.tabs.filter((candidate) => candidate.plugin?.id === 'audio')).toHaveLength(1);
    expect(tab?.group).toBe(2);
    expect(tab?.groupName).toBe('review');
    expect(tm.activeTab).toBe(tm.tabs.indexOf(tab!));
    const payload = tab?.plugin?.payload as {
      tracks: Array<{ name: string; path: string; url: string }>;
      current: number;
    };
    expect(payload.current).toBe(0);
    expect(payload.tracks).toHaveLength(1);
    expect(payload.tracks[0]).toMatchObject({ name: 'song.mp3', path: realpathSync(file) });
    expect(payload.tracks[0].url).toMatch(/^\/open\//u);
    expect(tm.tabs.filter((candidate) => candidate.editor !== undefined)).toHaveLength(0);
  });

  it('opens a media file against the launch directory for a harness without a workspace', async () => {
    const root = tempRoot();
    const file = writeMedia(root, 'photo.png');
    const { execute, tm } = executorFixture(root, false);

    const result = await execute(OPEN_TOOL, { path: 'photo.png' }, signal(), identity);

    expect(result).toEqual({ text: 'Opened photo.png in Janissary.', isError: false });
    const tab = mediaTab(tm, 'image');
    expect(tab?.plugin?.payload).toMatchObject({ name: 'photo.png', path: realpathSync(file) });
    expect(tab?.group).toBe(2);
    expect(tm.activeTab).toBe(tm.tabs.indexOf(tab!));
  });

  it('opens an svg in the image tab and edits the same file in the editor', async () => {
    const root = tempRoot();
    const file = path.join(root, 'icon.svg');
    writeFileSync(file, '<svg xmlns="http://www.w3.org/2000/svg"/>');
    const { execute, tm } = executorFixture(root);

    const opened = await execute(OPEN_TOOL, { path: 'icon.svg' }, signal(), identity);

    expect(opened).toEqual({ text: 'Opened icon.svg in Janissary.', isError: false });
    expect(mediaTab(tm, 'image')?.plugin?.payload).toMatchObject({ name: 'icon.svg', path: realpathSync(file) });

    const edited = await execute(EDIT_TOOL, { path: 'icon.svg' }, signal(), identity);

    expect(edited).toEqual({ text: 'Opened icon.svg in Janissary.', isError: false });
    const editor = tm.tabs.find((tab) => tab.editor?.path === realpathSync(file));
    expect(editor).toBeDefined();
    expect(editor?.group).toBe(2);
    expect(tm.tabs.filter((tab) => tab.plugin?.id === 'image')).toHaveLength(1);
  });

  it('still refuses edit on a png as not a text file and opens nothing', async () => {
    const root = tempRoot();
    writeMedia(root, 'photo.png', Buffer.from([0xff, 0xfe, 0xfd]));
    const { execute, tm } = executorFixture(root);

    const result = await execute(EDIT_TOOL, { path: 'photo.png' }, signal(), identity);

    expect(result).toEqual({ text: NOT_TEXT, isError: true });
    expect(tm.tabs.filter((tab) => tab.plugin !== undefined)).toHaveLength(0);
    expect(tm.tabs.filter((tab) => tab.editor !== undefined)).toHaveLength(0);
  });

  it('refuses open on an mkv with the media refusal and no fallback tab', async () => {
    const root = tempRoot();
    writeMedia(root, 'clip.mkv');
    const { execute, tm } = executorFixture(root);

    const result = await execute(OPEN_TOOL, { path: 'clip.mkv' }, signal(), identity);

    expect(result).toEqual({ text: 'open: clip.mkv: no in-app player for .mkv files.', isError: true });
    expect(tm.tabs.filter((tab) => tab.plugin !== undefined)).toHaveLength(0);
    expect(tm.tabs.filter((tab) => tab.editor !== undefined)).toHaveLength(0);
    expect(tm.activeTab).toBe(0);
  });

  it('judges a link by the media file it points at', async () => {
    const root = tempRoot();
    const file = writeMedia(root, 'photo.png');
    symlinkSync(file, path.join(root, 'shortcut.txt'));
    const { execute, tm } = executorFixture(root);

    const result = await execute(OPEN_TOOL, { path: 'shortcut.txt' }, signal(), identity);

    expect(result).toEqual({ text: 'Opened photo.png in Janissary.', isError: false });
    expect(mediaTab(tm, 'image')?.plugin?.payload).toMatchObject({ name: 'photo.png', path: realpathSync(file) });
    expect(tm.tabs.filter((tab) => tab.editor !== undefined)).toHaveLength(0);
  });

  it.each([
    ['photo.png', 'image', 'alias.png'],
    ['clip.mp4', 'video', 'alias.mp4'],
  ])('focuses the same %s tab when MCP and typed opens spell it through a link, in either order', async (name, id, alias) => {
    const root = tempRoot();
    const file = writeMedia(root, name);
    const link = path.join(root, alias);
    symlinkSync(file, link);
    const { execute, tm, managers } = executorFixture(root);

    const viaMcp = await execute(OPEN_TOOL, { path: name }, signal(), identity);
    expect(viaMcp).toEqual({ text: `Opened ${name} in Janissary.`, isError: false });
    await managers.openFile.run(`open ${link}`, 'build');
    expect(tm.tabs.filter((tab) => tab.plugin?.id === id)).toHaveLength(1);
    expect(mediaTab(tm, id)?.plugin?.payload).toMatchObject({ name, path: realpathSync(file) });
    expect(tm.activeTab).toBe(tm.tabs.indexOf(mediaTab(tm, id)!));

    const second = executorFixture(root);
    await second.managers.openFile.run(`open ${link}`, 'build');
    const viaTypedFirst = await second.execute(OPEN_TOOL, { path: name }, signal(), identity);
    expect(viaTypedFirst).toEqual({ text: `Opened ${name} in Janissary.`, isError: false });
    expect(second.tm.tabs.filter((tab) => tab.plugin?.id === id)).toHaveLength(1);
    expect(mediaTab(second.tm, id)?.plugin?.payload).toMatchObject({ name, path: realpathSync(file) });
    expect(second.tm.activeTab).toBe(second.tm.tabs.indexOf(mediaTab(second.tm, id)!));
  });

  it('refreshes the same image tab when the file changes and a link spelling reopens it', async () => {
    const root = tempRoot();
    const file = writeMedia(root, 'photo.png');
    const link = path.join(root, 'alias.png');
    symlinkSync(file, link);
    const { execute, tm, managers } = executorFixture(root);

    await execute(OPEN_TOOL, { path: 'photo.png' }, signal(), identity);
    const firstUrl = (mediaTab(tm, 'image')?.plugin?.payload as { url: string }).url;
    writeFileSync(file, Buffer.alloc(20));

    await managers.openFile.run(`open ${link}`, 'build');

    expect(tm.tabs.filter((tab) => tab.plugin?.id === 'image')).toHaveLength(1);
    const payload = mediaTab(tm, 'image')?.plugin?.payload as { url: string; size: string };
    expect(payload.size).toBe('20 B');
    expect(payload.url).not.toBe(firstUrl);
  });

  it('flips the same image tab to its editor when a link spelling edits it', async () => {
    const root = tempRoot();
    const file = writeMedia(root, 'photo.png');
    const link = path.join(root, 'alias.png');
    symlinkSync(file, link);
    const { execute, tm, managers } = executorFixture(root);

    await execute(OPEN_TOOL, { path: 'photo.png' }, signal(), identity);
    await managers.openFile.editForCommand(`edit ${link}`, link, 'build');

    expect(tm.tabs.filter((tab) => tab.plugin?.id === 'image')).toHaveLength(1);
    expect(mediaTab(tm, 'image')?.plugin?.payload).toMatchObject({ path: realpathSync(file), mode: 'edit' });
  });

  it('queues one audio entry when MCP and typed opens spell the file through a link, in either order', async () => {
    const root = tempRoot();
    const file = writeMedia(root, 'song.mp3');
    const link = path.join(root, 'alias.mp3');
    symlinkSync(file, link);
    const trackPaths = (tm: TabManager) => {
      const payload = mediaTab(tm, 'audio')?.plugin?.payload as {
        tracks: Array<{ name: string; path: string; url: string }>;
        current: number;
      };
      return payload;
    };

    const first = executorFixture(root);
    await first.execute(OPEN_TOOL, { path: 'song.mp3' }, signal(), identity);
    await first.managers.openFile.run(`open ${link}`, 'build');
    expect(trackPaths(first.tm).tracks).toHaveLength(1);
    expect(trackPaths(first.tm).tracks[0]).toMatchObject({ name: 'song.mp3', path: realpathSync(file) });
    expect(trackPaths(first.tm).current).toBe(0);
    const firstUrl = trackPaths(first.tm).tracks[0].url;
    writeFileSync(file, Buffer.alloc(20));
    await first.managers.openFile.run(`open ${link}`, 'build');
    expect(trackPaths(first.tm).tracks).toHaveLength(1);
    expect(trackPaths(first.tm).current).toBe(0);
    expect(trackPaths(first.tm).tracks[0].url).not.toBe(firstUrl);

    const second = executorFixture(root);
    await second.managers.openFile.run(`open ${link}`, 'build');
    await second.execute(OPEN_TOOL, { path: 'song.mp3' }, signal(), identity);
    expect(trackPaths(second.tm).tracks).toHaveLength(1);
    expect(trackPaths(second.tm).tracks[0]).toMatchObject({ name: 'song.mp3', path: realpathSync(file) });
    expect(trackPaths(second.tm).current).toBe(0);
  });

  it('refuses a self-referencing image link as not a media file and opens nothing', async () => {
    const root = tempRoot();
    const link = path.join(root, 'loop.png');
    symlinkSync(link, link);
    const { execute, tm } = executorFixture(root);

    const result = await execute(OPEN_TOOL, { path: 'loop.png' }, signal(), identity);

    expect(result).toEqual({ text: 'open: loop.png: not a media file.', isError: true });
    expect(tm.tabs.filter((tab) => tab.plugin !== undefined)).toHaveLength(0);
    expect(tm.tabs.filter((tab) => tab.editor !== undefined)).toHaveLength(0);
    expect(tm.activeTab).toBe(0);
  });

  it('refuses a self-referencing mkv link with the no-player refusal and opens nothing', async () => {
    const root = tempRoot();
    const link = path.join(root, 'loop.mkv');
    symlinkSync(link, link);
    const { execute, tm } = executorFixture(root);

    const result = await execute(OPEN_TOOL, { path: 'loop.mkv' }, signal(), identity);

    expect(result).toEqual({ text: 'open: loop.mkv: no in-app player for .mkv files.', isError: true });
    expect(tm.tabs.filter((tab) => tab.plugin !== undefined)).toHaveLength(0);
    expect(tm.tabs.filter((tab) => tab.editor !== undefined)).toHaveLength(0);
    expect(tm.activeTab).toBe(0);
  });

  it('keeps the outside refusal for a self-referencing non-media link', async () => {
    const root = tempRoot();
    const link = path.join(root, 'loop.txt');
    symlinkSync(link, link);
    const { execute, tm } = executorFixture(root);

    const result = await execute(OPEN_TOOL, { path: 'loop.txt' }, signal(), identity);

    expect(result).toEqual({ text: OUTSIDE, isError: true });
    expect(tm.tabs.filter((tab) => tab.plugin !== undefined)).toHaveLength(0);
    expect(tm.tabs.filter((tab) => tab.editor !== undefined)).toHaveLength(0);
    expect(tm.activeTab).toBe(0);
  });

  it('keeps the outside refusal for edit on a self-referencing image link', async () => {
    const root = tempRoot();
    const link = path.join(root, 'loop.png');
    symlinkSync(link, link);
    const { execute, tm } = executorFixture(root);

    const result = await execute(EDIT_TOOL, { path: 'loop.png' }, signal(), identity);

    expect(result).toEqual({ text: OUTSIDE, isError: true });
    expect(tm.tabs.filter((tab) => tab.plugin !== undefined)).toHaveLength(0);
    expect(tm.tabs.filter((tab) => tab.editor !== undefined)).toHaveLength(0);
    expect(tm.activeTab).toBe(0);
  });

  it('keeps the outside refusal for a self-referencing secret image link and opens nothing', async () => {
    const root = tempRoot();
    const link = path.join(root, '.env.png');
    symlinkSync(link, link);
    const { execute, tm } = executorFixture(root);

    const result = await execute(OPEN_TOOL, { path: '.env.png' }, signal(), identity);

    expect(result).toEqual({ text: OUTSIDE, isError: true });
    expect(tm.tabs.filter((tab) => tab.plugin !== undefined)).toHaveLength(0);
    expect(tm.tabs.filter((tab) => tab.editor !== undefined)).toHaveLength(0);
    expect(tm.activeTab).toBe(0);
  });

  it('keeps the outside refusal for a self-referencing protected image link and opens nothing', async () => {
    const root = tempRoot();
    const folder = path.join(root, '.git');
    mkdirSync(folder);
    const link = path.join(folder, 'loop.png');
    symlinkSync(link, link);
    const { execute, tm } = executorFixture(root);

    const result = await execute(OPEN_TOOL, { path: path.join('.git', 'loop.png') }, signal(), identity);

    expect(result).toEqual({ text: OUTSIDE, isError: true });
    expect(tm.tabs.filter((tab) => tab.plugin !== undefined)).toHaveLength(0);
    expect(tm.tabs.filter((tab) => tab.editor !== undefined)).toHaveLength(0);
    expect(tm.activeTab).toBe(0);
  });

  it('keeps the outside refusal for a media link that resolves outside the root', async () => {
    const root = tempRoot();
    const outside = writeMedia(tempRoot(), 'photo.png');
    symlinkSync(outside, path.join(root, 'link.png'));
    const { execute, tm } = executorFixture(root);

    const result = await execute(OPEN_TOOL, { path: 'link.png' }, signal(), identity);

    expect(result).toEqual({ text: OUTSIDE, isError: true });
    expect(tm.tabs.filter((tab) => tab.plugin !== undefined)).toHaveLength(0);
    expect(tm.tabs.filter((tab) => tab.editor !== undefined)).toHaveLength(0);
    expect(tm.activeTab).toBe(0);
  });

  it('keeps the protected refusal for a media link that resolves to a protected path', async () => {
    const root = tempRoot();
    mkdirSync(path.join(root, '.git'));
    const target = writeMedia(root, path.join('.git', 'config.png'));
    symlinkSync(target, path.join(root, 'link.png'));
    const { execute, tm } = executorFixture(root);

    const result = await execute(OPEN_TOOL, { path: 'link.png' }, signal(), identity);

    expect(result).toEqual({ text: 'Protected file', isError: true });
    expect(tm.tabs.filter((tab) => tab.plugin !== undefined)).toHaveLength(0);
    expect(tm.tabs.filter((tab) => tab.editor !== undefined)).toHaveLength(0);
    expect(tm.activeTab).toBe(0);
  });

  it('answers File call cancelled and opens nothing when the call is cancelled while an image is opening', async () => {
    const root = tempRoot();
    writeMedia(root, 'photo.png');
    const { execute, tm, managers } = executorFixture(root);
    const controller = new AbortController();
    vi.spyOn(managers.plugins, 'runOpenerResult').mockImplementation(async () => {
      controller.abort();
      return { status: 'ok', value: undefined };
    });

    const result = await execute(OPEN_TOOL, { path: 'photo.png' }, controller.signal, identity);

    expect(result).toEqual({ text: 'File call cancelled.', isError: true });
    expect(mediaTab(tm, 'image')).toBeUndefined();
    expect(tm.tabs.filter((tab) => tab.editor !== undefined)).toHaveLength(0);
    expect(tm.activeTab).toBe(0);
  });

  it('focuses the same image tab with a new reference after a change and the same reference when unchanged', async () => {
    const root = tempRoot();
    const file = writeMedia(root, 'photo.png');
    const { execute, tm } = executorFixture(root);

    const first = await execute(OPEN_TOOL, { path: 'photo.png' }, signal(), identity);
    expect(first).toEqual({ text: 'Opened photo.png in Janissary.', isError: false });
    const firstUrl = (mediaTab(tm, 'image')!.plugin!.payload as { url: string }).url;

    writeFileSync(file, Buffer.alloc(20, 1));
    const changed = await execute(OPEN_TOOL, { path: 'photo.png' }, signal(), identity);

    expect(changed).toEqual({ text: 'Opened photo.png in Janissary.', isError: false });
    expect(tm.tabs.filter((tab) => tab.plugin?.id === 'image')).toHaveLength(1);
    const changedUrl = (mediaTab(tm, 'image')!.plugin!.payload as { url: string }).url;
    expect(changedUrl).not.toBe(firstUrl);
    expect(mediaTab(tm, 'image')?.plugin?.payload).toMatchObject({ path: realpathSync(file) });

    const unchanged = await execute(OPEN_TOOL, { path: 'photo.png' }, signal(), identity);

    expect(unchanged).toEqual({ text: 'Opened photo.png in Janissary.', isError: false });
    expect(tm.tabs.filter((tab) => tab.plugin?.id === 'image')).toHaveLength(1);
    expect((mediaTab(tm, 'image')!.plugin!.payload as { url: string }).url).toBe(changedUrl);
  });
});
