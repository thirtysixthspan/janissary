import { describe, it, expect, beforeEach, vi } from 'vitest';
import path from 'node:path';
import { mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { OpenFileManager } from './file-manager.js';
import type { Managers } from '../managers.js';
import { TabPluginHost } from '../plugins/host/index.js';
import { openerForExtension } from '../openers/index.js';
import type { OpenContext } from '../openers/types.js';
import { EDITOR_MAX_BYTES } from '../openers/editor.js';

const osOpen = vi.hoisted(() => ({ didOsOpen: vi.fn<(file: string, application?: string) => boolean>(() => true) }));
const notifications = vi.hoisted(() => ({ notify: vi.fn() }));
const launchDirBranch = vi.hoisted(() => ({
  isLaunchDirOnPrimaryBranch: vi.fn<(launchDir: string) => boolean | undefined>(),
  refreshLaunchDirBranch: vi.fn<(launchDir: string) => Promise<void>>(() => Promise.resolve()),
}));

vi.mock('../config.js', () => ({
  getConfig: () => ({ syncPaths: ['synced/'], externalViewers: { video: 'QuickTime Player' } }),
}));
vi.mock('../openers/os-open.js', () => ({ didOsOpen: osOpen.didOsOpen }));
vi.mock('../notifications/index.js', () => ({ notify: notifications.notify }));
vi.mock('./launch-dir-branch.js', () => ({
  isLaunchDirOnPrimaryBranch: launchDirBranch.isLaunchDirOnPrimaryBranch,
  refreshLaunchDirBranch: launchDirBranch.refreshLaunchDirBranch,
}));

describe('OpenFileManager.edit', () => {
  it('tracks only editor tabs newly allocated by an agent command', () => {
    const tabs: { label: string; editor?: { path: string } }[] = [{ label: 'janus' }];
    const trackCreatedTab = vi.fn();
    const managers = {
      tab: {
        tabs,
        cwdOf: () => '/working', workingDirOf: () => '/working',
        launchDir: '/working',
        append: vi.fn(),
        registerFile: (file: string) => `/open/${file.length}`,
        openEditorTab: (view: { path: string }, onCreated?: (label: string) => void) => {
          const existing = tabs.find((tab) => tab.editor?.path === view.path);
          if (existing) return existing.label;
          tabs.push({ label: 'editor', editor: { path: view.path } });
          onCreated?.('editor');
          return 'editor';
        },
      },
      agent: { trackCreatedTab },
    } as unknown as Managers;
    const manager = new OpenFileManager(managers);

    manager.edit('edit first.txt', 'first.txt', 'janus', undefined, 'run-1');
    manager.edit('edit first.txt', 'first.txt', 'janus', undefined, 'run-1');

    expect(trackCreatedTab).toHaveBeenCalledExactlyOnceWith('run-1', 'editor');
  });

  it('opens the editor for a new file that does not exist on disk', () => {
    const appended: string[] = [];
    const opened: string[] = [];
    const managers = {
      tab: {
        cwdOf: () => '/working', workingDirOf: () => '/working',
        append: (_label: string, _entry: unknown) => { appended.push(JSON.stringify(_entry)); },
        openEditorTab: (view: { path: string }) => { opened.push(view.path); return 'editor'; },
        registerFile: (p: string) => `/open/test-${p.length}`,
      },
    } as unknown as Managers;
    const mgr = new OpenFileManager(managers);

    const result = mgr.edit('edit newfile.txt', 'newfile.txt', 'janus');

    expect(opened).toHaveLength(1);
    expect(opened[0]).toBe(path.resolve('/working', 'newfile.txt'));
    expect(result).toEqual({ label: 'editor' });
    expect(appended).toHaveLength(0);
  });

  it('opens the editor for an absolute new file path', () => {
    const opened: string[] = [];
    const managers = {
      tab: {
        cwdOf: () => '/working', workingDirOf: () => '/working',
        append: () => {},
        openEditorTab: (view: { path: string }) => { opened.push(view.path); return 'editor'; },
        registerFile: (p: string) => `/open/test-${p.length}`,
      },
    } as unknown as Managers;
    const mgr = new OpenFileManager(managers);

    mgr.edit('edit /tmp/newfile.txt', '/tmp/newfile.txt', 'janus');

    expect(opened).toHaveLength(1);
    expect(opened[0]).toBe('/tmp/newfile.txt');
  });

  it('forwards a target line through to the opened editor view', () => {
    const opened: { path: string; line?: number }[] = [];
    const managers = {
      tab: {
        cwdOf: () => '/working', workingDirOf: () => '/working',
        append: () => {},
        openEditorTab: (view: { path: string; line?: number }) => { opened.push(view); return 'editor'; },
        registerFile: (p: string) => `/open/test-${p.length}`,
      },
    } as unknown as Managers;
    const mgr = new OpenFileManager(managers);

    mgr.edit('edit foo.txt:42', 'foo.txt', 'janus', 42);

    expect(opened).toHaveLength(1);
    expect(opened[0].line).toBe(42);
  });

  // Only `newfile` names its new file for the user; `edit` on a missing path keeps the rename session.
  it('does not mark a new file opened by edit as named', () => {
    const opened: { newFile?: boolean; named?: boolean }[] = [];
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-edit-new-'));
    const managers = {
      tab: {
        cwdOf: () => dir,
        workingDirOf: () => dir,
        append: () => {},
        openEditorTab: (view: { newFile?: boolean; named?: boolean }) => { opened.push(view); return 'editor'; },
        registerFile: (p: string) => `/open/test-${p.length}`,
      },
    } as unknown as Managers;

    new OpenFileManager(managers).edit('edit notes.txt', 'notes.txt', 'janus');

    expect(opened).toHaveLength(1);
    expect(opened[0].newFile).toBe(true);
    expect(opened[0].named).toBeUndefined();
  });

  it('returns no editor result when an oversized file is refused', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-large-edit-'));
    const file = path.join(dir, 'large.txt');
    writeFileSync(file, Buffer.alloc(EDITOR_MAX_BYTES + 1));
    const notes: unknown[] = [];
    const managers = {
      tab: {
        cwdOf: () => dir, workingDirOf: () => dir,
        launchDir: dir,
        append: (_label: string, entry: unknown) => { notes.push(entry); },
        openEditorTab: vi.fn(() => 'editor'),
        registerFile: vi.fn(),
      },
    } as unknown as Managers;

    const result = new OpenFileManager(managers).edit('edit large.txt', 'large.txt', 'janus');

    expect(result).toBeUndefined();
    expect(managers.tab.openEditorTab).not.toHaveBeenCalled();
    expect(managers.tab.registerFile).not.toHaveBeenCalled();
    expect(notes).toHaveLength(1);
  });
});

describe('OpenFileManager.edit (dispatch by file type)', () => {
  const makeEditManagers = (opened: string[], runOpener: ReturnType<typeof vi.fn>) => ({
    tab: {
      cwdOf: () => '/working', workingDirOf: () => '/working',
      append: () => {},
      openEditorTab: (view: { path: string }) => { opened.push(view.path); return 'editor'; },
      registerFile: (p: string) => `/open/test-${p.length}`,
    },
    plugins: { runOpener },
  } as unknown as Managers);

  it('routes an image to the image plugin edit presentation instead of the text editor', () => {
    const opened: string[] = [];
    const runOpener = vi.fn();

    new OpenFileManager(makeEditManagers(opened, runOpener)).edit('edit photo.png', 'photo.png', 'janus');

    expect(opened).toHaveLength(0);
    expect(runOpener).toHaveBeenCalledWith(
      'image', 'edit', path.resolve('/working', 'photo.png'), { label: 'janus', command: 'edit photo.png' },
    );
  });

  // The line number still parses for any file; the image editor simply has no use for one.
  it('opens the image editor for a path carrying a line suffix and discards the line', () => {
    const opened: string[] = [];
    const runOpener = vi.fn();

    new OpenFileManager(makeEditManagers(opened, runOpener))
      .edit('edit photo.png:42', 'photo.png', 'janus', 42);

    expect(runOpener).toHaveBeenCalledWith(
      'image', 'edit', path.resolve('/working', 'photo.png'),
      { label: 'janus', command: 'edit photo.png:42' },
    );
  });

  it.each([
    ['a source file', 'src/index.ts'],
    ['an extensionless file', 'Makefile'],
    ['a markdown file', 'readme.md'],
  ])('still reaches the plain-text editor for %s', (_label, target) => {
    const opened: string[] = [];
    const runOpener = vi.fn();

    new OpenFileManager(makeEditManagers(opened, runOpener)).edit(`edit ${target}`, target, 'janus');

    expect(runOpener).not.toHaveBeenCalled();
    expect(opened).toEqual([path.resolve('/working', target)]);
  });

  // Resolution reads the opener registry, which is built from declarations alone — asking whether a
  // plugin owns the verb must never be what activates it. Running the presentation is what does.
  it('resolves the claim from the registry without activating the plugin', () => {
    const managers = { tab: {} } as unknown as Managers;
    managers.nativeCommandSettings = {
      subscribe: () => () => {},
    } as unknown as Managers['nativeCommandSettings'];
    const host = new TabPluginHost(managers);

    expect(openerForExtension('.png')?.editsOwnFiles).toBe(true);
    expect(openerForExtension('.ts')?.editsOwnFiles).toBeUndefined();
    expect(host.statusFor('image')?.state).toBe('declared');
  });
});

describe('OpenFileManager.run', () => {
  // A target the parser cannot read is answered on the tab that typed it, with the usage line, and
  // nothing is dispatched — otherwise the bare `open` would fall through to an opener with an
  // empty path and report something unrelated to what went wrong.
  it('answers a command with no target with the usage line and opens nothing', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-open-bare-'));
    const notes: { input: string; output: string }[] = [];
    const runOpener = vi.fn();
    const managers = {
      tab: {
        cwdOf: () => dir, workingDirOf: () => dir,
        launchDir: dir,
        append: (_label: string, entry: { input: string; output: string }) => { notes.push(entry); },
        registerFile: vi.fn(),
      },
      plugins: { runOpener },
    } as unknown as Managers;

    await new OpenFileManager(managers).run('open', 'janus');

    expect(notes).toEqual([{ input: 'open', output: 'Usage: open [external] [page] <target>' }]);
    expect(runOpener).not.toHaveBeenCalled();
  });

  it('routes a markdown file inline to the markdown plugin opener', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-run-'));
    writeFileSync(path.join(dir, 'readme.md'), '# Hello', 'utf8');
    const runOpener = vi.fn();
    const managers = {
      tab: {
        cwdOf: () => dir, workingDirOf: () => dir,
        launchDir: dir,
        append: () => {},
        registerFile: (p: string) => `/open/test-${p.length}`,
      },
      plugins: { runOpener },
    } as unknown as Managers;
    const mgr = new OpenFileManager(managers);

    await mgr.run('open readme.md', 'janus');

    expect(runOpener).toHaveBeenCalledWith(
      'markdown', 'inline', path.join(dir, 'readme.md'), { label: 'janus', command: 'open readme.md' },
    );
  });

  // The plugin that claims `.cast` is what makes `open <file>.cast` — and a navigator double-click,
  // which resolves through the same registry — open the asciicast tab rather than the text editor.
  // Pinned here rather than left to the registry test alone: this is the assertion about the command
  // the user types, and it fails if `open` ever stops consulting that registry.
  it('routes a terminal recording inline to the asciicast plugin opener', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-cast-'));
    const file = path.join(dir, 'devbox-2026-07-10T18-30-05-123Z.cast');
    writeFileSync(file, '{"version":3,"term":{"cols":80,"rows":24}}\n', 'utf8');
    const runOpener = vi.fn();
    const managers = {
      tab: {
        cwdOf: () => dir, workingDirOf: () => dir,
        launchDir: dir,
        append: () => {},
        registerFile: (p: string) => `/open/test-${p.length}`,
      },
      plugins: { runOpener },
    } as unknown as Managers;

    await new OpenFileManager(managers).run('open devbox-2026-07-10T18-30-05-123Z.cast', 'janus');

    expect(runOpener).toHaveBeenCalledWith('asciicast', 'inline', file, {
      label: 'janus', command: 'open devbox-2026-07-10T18-30-05-123Z.cast',
    });
  });

  // A plugin's declared command reaches the same pipeline as `open`, but pinned to its own opener.
  // Without that pin, `video notes.txt` would quietly open the plain-text editor.
  it('refuses a file that resolves to a different opener when one is required', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-require-'));
    writeFileSync(path.join(dir, 'notes.txt'), 'text');
    const notes: { input: string; output: string }[] = [];
    const runOpener = vi.fn();
    const managers = {
      tab: {
        cwdOf: () => dir, workingDirOf: () => dir, launchDir: dir, registerFile: vi.fn(),
        append: (_label: string, entry: { input: string; output: string }) => { notes.push(entry); },
      },
      plugins: { runOpener },
    } as unknown as Managers;

    await new OpenFileManager(managers).runAs('open notes.txt', 'video notes.txt', 'janus', 'video');

    expect(runOpener).not.toHaveBeenCalled();
    expect(notes).toEqual([{
      input: 'video notes.txt', output: `video: ${path.join(dir, 'notes.txt')}: not a video file`,
    }]);
  });

  it('names an opener starting with a vowel with "an" when it refuses a file', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-require-'));
    writeFileSync(path.join(dir, 'notes.txt'), 'text');
    const notes: { input: string; output: string }[] = [];
    const runOpener = vi.fn();
    const managers = {
      tab: {
        cwdOf: () => dir, workingDirOf: () => dir, launchDir: dir, registerFile: vi.fn(),
        append: (_label: string, entry: { input: string; output: string }) => { notes.push(entry); },
      },
      plugins: { runOpener },
    } as unknown as Managers;

    await new OpenFileManager(managers).runAs('open notes.txt', 'image notes.txt', 'janus', 'image');

    expect(runOpener).not.toHaveBeenCalled();
    expect(notes).toEqual([{
      input: 'image notes.txt', output: `image: ${path.join(dir, 'notes.txt')}: not an image file`,
    }]);
  });

  // The web branch resolves ahead of the opener registry, so the pin has to be applied before it.
  // Both a URL scheme and a bare `page` keyword route there — `video page notes.txt` used to open a
  // browser tab pointed at `https://notes.txt/`.
  it.each([
    ['video https://example.com', 'open https://example.com', 'https://example.com'],
    ['video page notes.txt', 'open page notes.txt', 'notes.txt'],
  ])('refuses %s rather than routing it to the web claimant', async (display, parsed, target) => {
    const notes: { input: string; output: string }[] = [];
    const runOpener = vi.fn();
    const managers = {
      tab: {
        cwdOf: () => '/tmp', workingDirOf: () => '/tmp', launchDir: '/tmp', registerFile: vi.fn(),
        append: (_label: string, entry: { input: string; output: string }) => { notes.push(entry); },
      },
      plugins: { runOpener },
    } as unknown as Managers;

    await new OpenFileManager(managers).runAs(parsed, display, 'janus', 'video');

    expect(runOpener).not.toHaveBeenCalled();
    expect(notes).toEqual([{ input: display, output: `video: ${target}: not a video file` }]);
  });

  // A web address has no extension to resolve an opener by, so it goes straight to whichever plugin
  // claimed the kind — verbatim, since normalizing one is the claimant's job, not the dispatcher's.
  it.each([
    ['open https://example.com', 'inline', 'https://example.com'],
    ['open page example.com', 'inline', 'example.com'],
    ['open external https://example.com', 'external', 'https://example.com'],
  ])('routes %s to the web claimant', async (command, presentation, target) => {
    const runOpener = vi.fn();
    const managers = {
      tab: { cwdOf: () => '/tmp', workingDirOf: () => '/tmp', launchDir: '/tmp', registerFile: vi.fn(), append: vi.fn() },
      plugins: { runOpener },
    } as unknown as Managers;

    await new OpenFileManager(managers).run(command, 'janus');

    expect(runOpener).toHaveBeenCalledWith('page', presentation, target, { label: 'janus', command });
  });

  it('hands the page claimant the absolute path of an existing local file', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-open-page-'));
    mkdirSync(path.join(dir, 'reports'));
    writeFileSync(path.join(dir, 'reports', 'coverage.html'), '<h1>Coverage</h1>');
    const runOpener = vi.fn();
    const managers = {
      tab: { cwdOf: () => dir, workingDirOf: () => dir, launchDir: dir, registerFile: vi.fn(), append: vi.fn() },
      plugins: { runOpener },
    } as unknown as Managers;

    await new OpenFileManager(managers).run('open page reports/coverage.html', 'janus');

    expect(runOpener).toHaveBeenCalledWith(
      'page', 'inline', path.join(dir, 'reports', 'coverage.html'),
      { label: 'janus', command: 'open page reports/coverage.html' },
    );
  });

  it('reports a missing absolute page path without reaching the page claimant', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-open-page-'));
    const missing = path.join(dir, 'missing.html');
    const notes: { input: string; output: string }[] = [];
    const runOpener = vi.fn();
    const managers = {
      tab: {
        cwdOf: () => dir, workingDirOf: () => dir, launchDir: dir, registerFile: vi.fn(),
        append: (_label: string, entry: { input: string; output: string }) => { notes.push(entry); },
      },
      plugins: { runOpener },
    } as unknown as Managers;

    await new OpenFileManager(managers).run(`open page ${missing}`, 'janus');

    expect(runOpener).not.toHaveBeenCalled();
    expect(notes).toEqual([{ input: `open page ${missing}`, output: `open: ${missing}: no such file` }]);
  });

  it('awaits async plugin openers in sorted order across a glob', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-run-'));
    for (const name of ['c.mp4', 'a.mp4', 'b.mp4']) writeFileSync(path.join(dir, name), 'video');
    const order: string[] = [];
    const managers = {
      tab: {
        cwdOf: () => dir, workingDirOf: () => dir, launchDir: dir, append: vi.fn(), registerFile: vi.fn(),
      },
      plugins: {
        runOpener: vi.fn(async (_id: string, _mode: string, file: string) => {
          order.push(`start:${path.basename(file)}`);
          await Promise.resolve();
          order.push(`end:${path.basename(file)}`);
        }),
      },
    } as unknown as Managers;

    await new OpenFileManager(managers).run('open *.mp4', 'janus');

    expect(order).toEqual([
      'start:a.mp4', 'end:a.mp4',
      'start:b.mp4', 'end:b.mp4',
      'start:c.mp4', 'end:c.mp4',
    ]);
  });
});

describe('OpenFileManager.run (video)', () => {
  type Note = { input: string; output: string };

  const makeVideoManagers = (dir: string, opened: { path: string; player: string }[], notes: Note[]) => {
    const managers = {
      tab: {
        tabs: [{ label: 'janus' }],
        cwdOf: () => dir, workingDirOf: () => dir,
        launchDir: dir,
        append: (_label: string, entry: Note) => { notes.push(entry); },
        registerFile: (file: string) => `/open/test-${file.length}`,
        openPluginTab: (request: {
          factory: (resources: { registerFile(file: string): string }) => { payload: unknown },
        }) => {
          const created = request.factory({ registerFile: (file) => `/open/test-${file.length}` });
          opened.push(created.payload as { path: string; player: string });
        },
      },
    } as unknown as Managers;
    managers.nativeCommandSettings = {
      subscribe: () => () => {},
    } as unknown as Managers['nativeCommandSettings'];
    managers.plugins = new TabPluginHost(managers);
    return managers;
  };

  beforeEach(() => {
    osOpen.didOsOpen.mockReset();
    osOpen.didOsOpen.mockReturnValue(true);
  });

  it('opens a playable video inline in a generic plugin tab', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-video-'));
    writeFileSync(path.join(dir, 'clip.mp4'), Buffer.alloc(10));
    const opened: { path: string; player: string }[] = [];
    const mgr = new OpenFileManager(makeVideoManagers(dir, opened, []));

    await mgr.run('open clip.mp4', 'janus');

    expect(opened).toHaveLength(1);
    expect(opened[0].path).toBe(realpathSync(path.join(dir, 'clip.mp4')));
    expect(opened[0].player).toBe('QuickTime Player');
    expect(osOpen.didOsOpen).not.toHaveBeenCalled();
  });

  it('opens a video spelled through a link at its canonical target', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-video-'));
    const file = path.join(dir, 'clip.mp4');
    writeFileSync(file, Buffer.alloc(10));
    symlinkSync(file, path.join(dir, 'alias.mp4'));
    const opened: { path: string; player: string }[] = [];
    const mgr = new OpenFileManager(makeVideoManagers(dir, opened, []));

    await mgr.run('open alias.mp4', 'janus');

    expect(opened).toHaveLength(1);
    expect(opened[0].path).toBe(realpathSync(file));
  });

  it('hands a video to the configured player on `open external`, opening no tab', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-video-'));
    writeFileSync(path.join(dir, 'clip.mp4'), Buffer.alloc(10));
    const opened: { path: string; player: string }[] = [];
    const notes: Note[] = [];
    const mgr = new OpenFileManager(makeVideoManagers(dir, opened, notes));

    await mgr.run('open external clip.mp4', 'janus');

    expect(opened).toHaveLength(0);
    expect(osOpen.didOsOpen).toHaveBeenCalledWith(path.join(dir, 'clip.mp4'), 'QuickTime Player');
    expect(notes[0].output).toBe('Opening clip.mp4 in QuickTime Player…');
  });

  it('reports no such file for a missing video', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-video-'));
    const opened: { path: string; player: string }[] = [];
    const notes: Note[] = [];
    const mgr = new OpenFileManager(makeVideoManagers(dir, opened, notes));

    mgr.run('open missing.mp4', 'janus');

    expect(opened).toHaveLength(0);
    expect(notes[0].output).toContain('no such file');
  });
});

// A `.pdf` is claimed by no opener, so the registry lookup finds nothing. The external presentation
// does not need one — the OS knows which application opens a PDF — while the inline presentation
// still has no in-app view to route it to.
describe('OpenFileManager.run (unclaimed extension)', () => {
  type Note = { input: string; output: string };

  const makeManagers = (dir: string, notes: Note[], opened: string[]) => ({
    tab: {
      cwdOf: () => dir, workingDirOf: () => dir,
      launchDir: dir,
      append: (_label: string, entry: Note) => { notes.push(entry); },
      registerFile: (file: string) => `/open/test-${file.length}`,
      openEditorTab: (view: { path: string }) => { opened.push(view.path); return 'editor'; },
    },
    plugins: { runOpener: vi.fn() },
  } as unknown as Managers);

  // A `.zip` is the honest example of a type no opener claims; `.pdf` stopped being one when the
  // PDF plugin claimed it.
  const temporaryArchive = () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-unclaimed-'));
    writeFileSync(path.join(dir, 'papers.zip'), Buffer.alloc(10));
    return dir;
  };

  beforeEach(() => {
    osOpen.didOsOpen.mockReset();
    osOpen.didOsOpen.mockReturnValue(true);
    notifications.notify.mockReset();
  });

  it('hands an archive to the OS handler on `open external`, opening no tab', async () => {
    const dir = temporaryArchive();
    const notes: Note[] = [];
    const opened: string[] = [];

    await new OpenFileManager(makeManagers(dir, notes, opened)).run('open external papers.zip', 'janus');

    expect(osOpen.didOsOpen).toHaveBeenCalledWith(path.join(dir, 'papers.zip'));
    expect(opened).toHaveLength(0);
    expect(notes).toEqual([{
      input: 'open external papers.zip', output: 'Opening papers.zip in your default viewer…',
    }]);
  });

  it('reports the path when the OS handoff cannot be launched', async () => {
    const dir = temporaryArchive();
    const notes: Note[] = [];
    osOpen.didOsOpen.mockReturnValue(false);

    await new OpenFileManager(makeManagers(dir, notes, [])).run('open external papers.zip', 'janus');

    expect(notes).toEqual([{
      input: 'open external papers.zip',
      output: `No viewer available. The file is at ${path.join(dir, 'papers.zip')}`,
    }]);
  });

  // The originating tab may be a file navigator, which renders rows rather than a transcript, so
  // the unsupported-type report goes to the notifications feed instead of that tab's log.
  it('notifies rather than writing to the transcript for an inline open', async () => {
    const dir = temporaryArchive();
    const notes: Note[] = [];
    const opened: string[] = [];

    await new OpenFileManager(makeManagers(dir, notes, opened)).run('open papers.zip', 'janus');

    expect(osOpen.didOsOpen).not.toHaveBeenCalled();
    expect(opened).toHaveLength(0);
    expect(notes).toHaveLength(0);
    expect(notifications.notify).toHaveBeenCalledWith(
      expect.anything(), 'open-unsupported', 'janus', 'No opener for ".zip" files.',
    );
  });

  it('still refuses a pinned command rather than handing the file to the OS', async () => {
    const dir = temporaryArchive();
    const notes: Note[] = [];

    await new OpenFileManager(makeManagers(dir, notes, []))
      .runAs('open external papers.zip', 'video external papers.zip', 'janus', 'video');

    expect(osOpen.didOsOpen).not.toHaveBeenCalled();
    expect(notes).toHaveLength(0);
    expect(notifications.notify).toHaveBeenCalledWith(
      expect.anything(), 'open-unsupported', 'janus', 'No opener for ".zip" files.',
    );
  });

  // The regression guard for the PDF plugin's claim: `.pdf` used to reach this branch, and now
  // reaches an opener like any other claimed type.
  it('dispatches a pdf to its plugin opener rather than reporting no opener', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-claimed-'));
    writeFileSync(path.join(dir, 'paper.pdf'), Buffer.alloc(10));
    const notes: Note[] = [];
    const managers = makeManagers(dir, notes, []);

    await new OpenFileManager(managers).run('open paper.pdf', 'janus');

    expect(managers.plugins.runOpener).toHaveBeenCalledWith(
      'pdf', 'inline', path.join(dir, 'paper.pdf'), { label: 'janus', command: 'open paper.pdf' },
    );
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it.each(['shop.SQLITE', 'shop.sqlite3', 'shop.db'])('dispatches %s to SQL for open and edit', async (name) => {
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-sql-opener-'));
    const file = path.join(dir, name);
    writeFileSync(file, '');
    const managers = makeManagers(dir, [], []);
    const manager = new OpenFileManager(managers);

    await manager.run(`open ${name}`, 'janus');
    await manager.editForCommand(`edit ${name}`, name, 'janus');

    expect(managers.plugins.runOpener).toHaveBeenNthCalledWith(
      1, 'sql', 'inline', file, { label: 'janus', command: `open ${name}` },
    );
    expect(managers.plugins.runOpener).toHaveBeenNthCalledWith(
      2, 'sql', 'edit', file, { label: 'janus', command: `edit ${name}` },
    );
  });
});

describe('OpenFileManager.edit (synced path)', () => {
  type EditorTab = { label: string; editor?: { path: string; size: string; url: string; sync?: string } };

  const makeSyncedManagers = (
    dir: string,
    tabs: EditorTab[],
    openSync: () => Promise<{ dir: string } | { error: string }>,
    navigatorPrimary: boolean | undefined | (() => boolean | undefined),
    // `null` means "this label names no file-navigator tab" — the production answer, which is a
    // present manager returning `undefined`, not an absent manager. `undefined` cannot carry that
    // meaning here: it would fire the default below and silently restore the launch-dir root.
    navigatorRoot: string | null = dir,
  ) => ({
    tab: {
      cwdOf: () => dir, workingDirOf: () => dir,
      launchDir: dir,
      append: () => {},
      openEditorTab: (view: { name: string; path: string; size: string; url: string; sync?: string }) => {
        tabs.push({ label: 'janus', editor: view });
        return 'janus';
      },
      registerFile: vi.fn((p: string) => `/open/test-${p.length}`),
      tabs,
    },
    gitSync: {
      workspaceFilePath: (relative: string) => path.join('/workspace', relative),
      openSync,
    },
    fileNavigator: {
      // Resolved per call rather than closed over, so a test can flip the navigator's answer
      // between two opens and show the decision is made at open time.
      onPrimaryBranch: () => (typeof navigatorPrimary === 'function' ? navigatorPrimary() : navigatorPrimary),
      rootOf: () => navigatorRoot ?? undefined,
    },
    editorWatch: {
      watch: vi.fn(),
      refresh: vi.fn(),
    },
  } as unknown as Managers);

  it('marks the tab synced once the workspace pull succeeds', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-synced-'));
    mkdirSync(path.join(dir, 'synced'));
    writeFileSync(path.join(dir, 'synced', 'foo.md'), 'hello', 'utf8');
    const tabs: EditorTab[] = [];
    const managers = makeSyncedManagers(dir, tabs, async () => ({ dir: '/workspace' }), true);
    const mgr = new OpenFileManager(managers);

    const result = mgr.edit('edit synced/foo.md', 'synced/foo.md', 'janus');

    expect(tabs).toHaveLength(1);
    expect(tabs[0].editor?.sync).toBe('provisioning');
    expect(result).toEqual({ label: 'janus' });
    const placeholderUrl = tabs[0].editor?.url;

    await vi.waitFor(() => expect(tabs[0].editor?.sync).toBe('synced'));

    expect(tabs[0].editor?.url).toBe(placeholderUrl);
    expect(managers.tab.registerFile).toHaveBeenCalledOnce();
    expect(managers.editorWatch.watch).toHaveBeenCalledWith('janus', path.join('/workspace', 'synced/foo.md'));
    expect(managers.editorWatch.refresh).toHaveBeenCalledWith('janus');
  });

  it('marks the tab errored when the workspace pull fails', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'janus-synced-'));
    mkdirSync(path.join(dir, 'synced'));
    writeFileSync(path.join(dir, 'synced', 'foo.md'), 'hello', 'utf8');
    const tabs: EditorTab[] = [];
    const managers = makeSyncedManagers(dir, tabs, async () => ({ error: 'clone failed' }), true);
    const mgr = new OpenFileManager(managers);

    mgr.edit('edit synced/foo.md', 'synced/foo.md', 'janus');

    await vi.waitFor(() => expect(tabs[0].editor?.sync).toBe('error'));

    expect(managers.editorWatch.watch).not.toHaveBeenCalled();
    expect(managers.editorWatch.refresh).not.toHaveBeenCalled();
  });

  describe('branch gate', () => {
    beforeEach(() => {
      launchDirBranch.isLaunchDirOnPrimaryBranch.mockReset();
      launchDirBranch.refreshLaunchDirBranch.mockClear();
    });

    const setup = (
      dir: string,
      tabs: EditorTab[],
      navigatorPrimary: boolean | undefined | (() => boolean | undefined),
      navigatorRoot?: string | null,
    ) =>
      makeSyncedManagers(dir, tabs, async () => ({ dir: '/workspace' }), navigatorPrimary, navigatorRoot);

    const syncedFixture = () => {
      const dir = mkdtempSync(path.join(tmpdir(), 'janus-synced-'));
      mkdirSync(path.join(dir, 'synced'));
      writeFileSync(path.join(dir, 'synced', 'foo.md'), 'hello', 'utf8');
      return dir;
    };

    it('opens a config-listed path through the sync workspace when the navigator is on its primary branch', () => {
      const dir = mkdtempSync(path.join(tmpdir(), 'janus-synced-'));
      mkdirSync(path.join(dir, 'synced'));
      writeFileSync(path.join(dir, 'synced', 'foo.md'), 'hello', 'utf8');
      const tabs: EditorTab[] = [];
      const mgr = new OpenFileManager(setup(dir, tabs, true));

      mgr.edit('edit synced/foo.md', 'synced/foo.md', 'janus');

      expect(tabs).toHaveLength(1);
      expect(tabs[0].editor?.path).toBe(path.join('/workspace', 'synced/foo.md'));
      expect(tabs[0].editor?.sync).toBe('provisioning');
    });

    it('opens a config-listed path as an ordinary editor tab when the navigator is on a feature branch', () => {
      const dir = mkdtempSync(path.join(tmpdir(), 'janus-synced-'));
      mkdirSync(path.join(dir, 'synced'));
      writeFileSync(path.join(dir, 'synced', 'foo.md'), 'hello', 'utf8');
      const tabs: EditorTab[] = [];
      const mgr = new OpenFileManager(setup(dir, tabs, false));

      mgr.edit('edit synced/foo.md', 'synced/foo.md', 'janus');

      expect(tabs).toHaveLength(1);
      expect(tabs[0].editor?.path).toBe(path.join(dir, 'synced', 'foo.md'));
      expect(tabs[0].editor?.sync).toBeUndefined();
    });

    // The second open is what keeps the first assertion from passing vacuously: it shows the flipped
    // stub really does produce a different decision, so the already-open tab staying put is the
    // absence of a re-point rather than the absence of any change at all.
    it('never re-points an already-open synced tab; the decision is the navigator branch at open time', () => {
      const tabs: EditorTab[] = [];
      const dir = syncedFixture();
      let primary = true;
      const mgr = new OpenFileManager(setup(dir, tabs, () => primary));

      mgr.edit('edit synced/foo.md', 'synced/foo.md', 'janus');

      expect(tabs[0].editor?.path).toBe(path.join('/workspace', 'synced/foo.md'));
      expect(tabs[0].editor?.sync).toBe('provisioning');

      primary = false;

      expect(tabs[0].editor?.path).toBe(path.join('/workspace', 'synced/foo.md'));
      expect(tabs[0].editor?.sync).toBe('provisioning');

      mgr.edit('edit synced/foo.md', 'synced/foo.md', 'janus');

      expect(tabs).toHaveLength(2);
      expect(tabs[1].editor?.path).toBe(path.join(dir, 'synced', 'foo.md'));
      expect(tabs[1].editor?.sync).toBeUndefined();
      expect(tabs[0].editor?.path).toBe(path.join('/workspace', 'synced/foo.md'));
      expect(tabs[0].editor?.sync).toBe('provisioning');
    });

    // A navigator that has not yet loaded git metadata for its root answers `undefined` rather than
    // `false`, so a file activated seconds after the tree opened is classified by the launch dir
    // instead of being silently opened unsynced.
    it('falls back to the launch dir when the navigator has not yet loaded its branch', () => {
      const dir = mkdtempSync(path.join(tmpdir(), 'janus-synced-'));
      mkdirSync(path.join(dir, 'synced'));
      writeFileSync(path.join(dir, 'synced', 'foo.md'), 'hello', 'utf8');
      const tabs: EditorTab[] = [];
      launchDirBranch.isLaunchDirOnPrimaryBranch.mockReturnValue(true);
      const mgr = new OpenFileManager(setup(dir, tabs, undefined));

      mgr.edit('edit synced/foo.md', 'synced/foo.md', 'janus');

      expect(launchDirBranch.isLaunchDirOnPrimaryBranch).toHaveBeenCalledWith(dir);
      expect(tabs[0].editor?.path).toBe(path.join('/workspace', 'synced/foo.md'));
      expect(tabs[0].editor?.sync).toBe('provisioning');
    });

    // The path half of the gate is matched against the launch dir, so only a tree rooted inside the
    // launch dir is looking at the same checkout the matched file belongs to. A tree rooted above it
    // lists those same files while reporting an unrelated repository's branch.
    it('lets a navigator rooted below the launch dir govern the decision', () => {
      const tabs: EditorTab[] = [];
      const dir = syncedFixture();
      const mgr = new OpenFileManager(setup(dir, tabs, false, path.join(dir, 'synced')));

      mgr.edit('edit synced/foo.md', 'synced/foo.md', 'janus');

      expect(launchDirBranch.isLaunchDirOnPrimaryBranch).not.toHaveBeenCalled();
      expect(tabs[0].editor?.path).toBe(path.join(dir, 'synced', 'foo.md'));
      expect(tabs[0].editor?.sync).toBeUndefined();
    });

    it('ignores a navigator rooted above the launch dir and follows the launch dir instead', () => {
      const tabs: EditorTab[] = [];
      const dir = syncedFixture();
      launchDirBranch.isLaunchDirOnPrimaryBranch.mockReturnValue(true);
      const mgr = new OpenFileManager(setup(dir, tabs, false, path.dirname(dir)));

      mgr.edit('edit synced/foo.md', 'synced/foo.md', 'janus');

      expect(launchDirBranch.isLaunchDirOnPrimaryBranch).toHaveBeenCalledWith(dir);
      expect(tabs[0].editor?.path).toBe(path.join('/workspace', 'synced/foo.md'));
      expect(tabs[0].editor?.sync).toBe('provisioning');
    });

    it('leaves a non-config-listed path outside the branch decision either way', () => {
      const dir = mkdtempSync(path.join(tmpdir(), 'janus-synced-'));
      mkdirSync(path.join(dir, 'plain'));
      writeFileSync(path.join(dir, 'plain', 'foo.md'), 'hello', 'utf8');
      const tabs: EditorTab[] = [];
      const mgr = new OpenFileManager(setup(dir, tabs, true));

      mgr.edit('edit plain/foo.md', 'plain/foo.md', 'janus');

      expect(tabs[0].editor?.path).toBe(path.join(dir, 'plain', 'foo.md'));
      expect(tabs[0].editor?.sync).toBeUndefined();
    });

    it.each([
      ['an on-primary launch dir', true, () => path.join('/workspace', 'synced/foo.md'), 'provisioning'],
      ['a feature-branch launch dir', false, (dir: string) => path.join(dir, 'synced', 'foo.md'), undefined],
    ] as const)('follows the launch dir branch for a non-navigator edit with a %s', (_label, primary, editorPath, sync) => {
      const dir = mkdtempSync(path.join(tmpdir(), 'janus-synced-'));
      mkdirSync(path.join(dir, 'synced'));
      writeFileSync(path.join(dir, 'synced', 'foo.md'), 'hello', 'utf8');
      const tabs: EditorTab[] = [];
      launchDirBranch.isLaunchDirOnPrimaryBranch.mockReturnValue(primary);
      const mgr = new OpenFileManager(setup(dir, tabs, undefined, null));

      mgr.edit('edit synced/foo.md', 'synced/foo.md', 'janus');

      expect(launchDirBranch.isLaunchDirOnPrimaryBranch).toHaveBeenCalledWith(dir);
      // The read is pure, so the gate is the only thing keeping the cache current.
      expect(launchDirBranch.refreshLaunchDirBranch).toHaveBeenCalledWith(dir);
      expect(tabs).toHaveLength(1);
      expect(tabs[0].editor?.path).toBe(editorPath(dir));
      expect(tabs[0].editor?.sync).toBe(sync);
    });
  });
});

describe('OpenFileManager.openResolved', () => {
  function context() {
    const notes: string[] = [];
    const opened: { name: string; path: string; line?: number; newFile?: boolean; url: string }[] = [];
    const value: OpenContext = {
      note: (text) => { notes.push(text); },
      openEditorTab: (view) => { opened.push(view); return 'editor'; },
      registerFile: (file) => `/open/${file.length}`,
      openExternally: () => true,
      runPluginOpener: () => Promise.resolve(),
    };
    return { value, notes, opened };
  }

  const managers = { tab: {}, plugins: { runOpener: vi.fn() } } as unknown as Managers;

  it('refuses a missing literal path before opening anything', () => {
    const { value, notes, opened } = context();

    const result = new OpenFileManager(managers).openResolved('janus', '/no/such/notes.txt', value, {});

    expect(result).toBeUndefined();
    expect(notes).toEqual(['open: /no/such/notes.txt: no such file']);
    expect(opened).toHaveLength(0);
  });

  it('opens a clean empty editor for a missing edit-only target and forwards its line', () => {
    const { value, opened } = context();

    const result = new OpenFileManager(managers).openResolved(
      'janus', '/no/such/notes.txt', value, { editorOnly: true, line: 4 },
    );

    expect(result).toEqual({ label: 'editor' });
    expect(opened).toEqual([expect.objectContaining({
      name: 'notes.txt', path: '/no/such/notes.txt', line: 4, newFile: true,
    })]);
  });
});
