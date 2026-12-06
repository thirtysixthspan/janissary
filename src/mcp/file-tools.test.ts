import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  EDIT_TOOL,
  OPEN_TOOL,
  editInputSchema,
  openInputSchema,
  validateEditArgs,
  validateOpenArgs,
} from './file-tools.js';
import { resolveFileTarget } from './file-target.js';
import { createFileExecutor } from './file-executor.js';
import { OpenFileManager } from '../open/file-manager.js';
import { TabManager } from '../tab/manager.js';
import { makeHarnessTab } from '../tab/index.js';
import { seedRootTab } from '../tab/root-tab-test-fixture.js';
import type { Managers } from '../managers.js';

const FILE = 'notes.md';
const OUTSIDE = 'Outside the workspace';
const NOT_TEXT = 'Not a text file';

const roots: string[] = [];
function tempRoot(): string {
  const root = mkdtempSync(path.join(tmpdir(), 'janus-mcp-file-tool-'));
  roots.push(root);
  return root;
}

afterEach(() => {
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

function executorFixture(root: string) {
  const managers = {} as Managers;
  managers.tab = new TabManager(managers, root);
  seedRootTab(managers.tab);
  managers.tab.tabs.push(makeHarnessTab(
    'build', '#00f', 2, 2, '#0f0',
    { name: 'claude', program: 'claude', ptyId: 'pty-1', status: 'running' },
    root, 'review',
  ));
  managers.tab.activeTab = 0;
  Object.assign(managers, { editorWatch: { watch: vi.fn() } } as unknown as Managers);
  managers.openFile = new OpenFileManager(managers);
  return { execute: createFileExecutor(managers), tm: managers.tab };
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
