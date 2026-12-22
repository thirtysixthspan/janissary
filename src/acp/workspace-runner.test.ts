import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import type * as nodeOs from 'node:os';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FILE_GREP_USAGE } from '../file-grep/command.js';
import { FILE_GLOB_USAGE } from '../file-glob/command.js';
import { FILE_READ_USAGE } from '../file-read/command.js';
import { FILE_WRITE_USAGE } from '../file-write/command.js';
import { FILE_LIST_USAGE } from '../file-list/command.js';
import { FILE_EXISTS_USAGE } from '../file-exists/command.js';
import { FILE_HEAD_USAGE } from '../file-head-tail/command.js';
import type * as Glob from '../file-glob/glob.js';
import type * as Grep from '../file-grep/grep.js';
import * as projectTokens from '../project/tokens.js';
import { WEB_USAGE } from '../web/command-line.js';
import { parseWebFetch, WEB_FETCH_USAGE } from '../web/fetch/command.js';
import * as fetchCore from '../web/fetch/fetch.js';
import { parseWebSearch, WEB_SEARCH_USAGE } from '../web/search/command.js';
import * as searchCore from '../web/search/search.js';
import * as ttsWorkspace from '../tts/workspace-run.js';

const mocks = vi.hoisted(() => ({ globWorkspaceCommand: vi.fn(), grepWorkspaceCommand: vi.fn() }));
const home = vi.hoisted(() => ({ dir: '' }));

vi.mock('node:os', async (importOriginal) => ({
  ...await importOriginal<typeof nodeOs>(),
  homedir: vi.fn(() => home.dir),
}));

vi.mock('../file-glob/glob.js', async (importOriginal) => {
  const actual = await importOriginal<typeof Glob>();
  mocks.globWorkspaceCommand.mockImplementation(actual.globWorkspaceCommand);
  return { ...actual, globWorkspaceCommand: mocks.globWorkspaceCommand };
});

vi.mock('../file-grep/grep.js', async (importOriginal) => {
  const actual = await importOriginal<typeof Grep>();
  mocks.grepWorkspaceCommand.mockImplementation(actual.grepWorkspaceCommand);
  return { ...actual, grepWorkspaceCommand: mocks.grepWorkspaceCommand };
});

import { runWorkspaceCommandIn } from './workspace-runner.js';

let base: string;
let target: string;
let caller: string;

beforeEach(() => {
  base = mkdtempSync(path.join(tmpdir(), 'janus-workspace-runner-'));
  target = path.join(base, 'target');
  caller = path.join(base, 'caller');
  mkdirSync(target);
  mkdirSync(caller);
  mkdirSync(path.join(base, 'home'));
  home.dir = path.join(base, 'home');
  mocks.globWorkspaceCommand.mockClear();
  mocks.grepWorkspaceCommand.mockClear();
});

afterEach(() => {
  vi.restoreAllMocks();
  rmSync(base, { recursive: true, force: true });
});

describe('runWorkspaceCommandIn web routing', () => {
  it('normalizes search and forwards the exact signal and injected dependencies', async () => {
    const search = vi.spyOn(searchCore, 'webSearch').mockResolvedValue('search output');
    const localTokens = vi.spyOn(projectTokens, 'getProjectTokens').mockReturnValue({ tavily: 'local-key' });
    const signal = new AbortController().signal;
    const fetch = vi.fn<typeof globalThis.fetch>();
    const reportDisabled = vi.fn();
    const tokens = {};
    const line = 'web search test query --results 2';

    await expect(runWorkspaceCommandIn(target, ` /${line} `, signal, { tokens, fetch, reportDisabled }))
      .resolves.toBe('search output');

    expect(search).toHaveBeenCalledExactlyOnceWith(parseWebSearch(line), { tokens, fetch, signal, reportDisabled });
    expect(localTokens).not.toHaveBeenCalled();
  });

  it('uses the host fetch and cached project tokens for fetch without options', async () => {
    const fetch = vi.spyOn(fetchCore, 'webFetch').mockResolvedValue('page output');
    const tokens = { tavily: 'local-key' };
    vi.spyOn(projectTokens, 'getProjectTokens').mockReturnValue(tokens);
    const signal = new AbortController().signal;
    const line = 'web fetch https://example.com/page --format text';

    await expect(runWorkspaceCommandIn(target, line, signal)).resolves.toBe('page output');

    expect(fetch).toHaveBeenCalledExactlyOnceWith(parseWebFetch(line), { tokens, fetch: globalThis.fetch, signal });
  });

  it.each([
    ['web', WEB_USAGE],
    ['web other', WEB_USAGE],
    ['web search query --results 30', WEB_SEARCH_USAGE],
    ['web fetch example.com', WEB_FETCH_USAGE],
  ])('returns usage for %s without invoking a provider', (line, usage) => {
    const search = vi.spyOn(searchCore, 'webSearch').mockResolvedValue('search output');
    const fetch = vi.spyOn(fetchCore, 'webFetch').mockResolvedValue('page output');

    expect(runWorkspaceCommandIn(target, line)).toBe(usage);
    expect(search).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('runWorkspaceCommandIn tts routing', () => {
  it('normalizes a tts line and forwards the signal, dependencies, and the tts reporter', async () => {
    const speak = vi.spyOn(ttsWorkspace, 'runWorkspaceTtsCommand').mockResolvedValue('Wrote a.wav (1.00 s).');
    const search = vi.spyOn(searchCore, 'webSearch').mockResolvedValue('search output');
    const signal = new AbortController().signal;
    const fetch = vi.fn<typeof globalThis.fetch>();
    const reportDisabled = vi.fn();
    const reportTtsDisabled = vi.fn();
    const tokens = {};

    await expect(runWorkspaceCommandIn(target, ' /tts text hi ', signal, {
      tokens, fetch, reportDisabled, reportTtsDisabled,
    })).resolves.toBe('Wrote a.wav (1.00 s).');

    expect(speak).toHaveBeenCalledExactlyOnceWith(target, 'tts text hi', signal, {
      tokens, fetch, reportDisabled: reportTtsDisabled,
    });
    expect(search).not.toHaveBeenCalled();
  });

  it('never hands the web reporter to a tts line', async () => {
    const speak = vi.spyOn(ttsWorkspace, 'runWorkspaceTtsCommand').mockResolvedValue('ok');
    const reportDisabled = vi.fn();

    await runWorkspaceCommandIn(target, 'tts file a.txt', undefined, { reportDisabled });

    expect(speak).toHaveBeenCalledExactlyOnceWith(target, 'tts file a.txt', undefined, {
      tokens: undefined, fetch: undefined, reportDisabled: undefined,
    });
  });

  it('keeps a web search line away from the tts runner', async () => {
    const speak = vi.spyOn(ttsWorkspace, 'runWorkspaceTtsCommand').mockResolvedValue('ok');
    vi.spyOn(searchCore, 'webSearch').mockResolvedValue('search output');

    await expect(runWorkspaceCommandIn(target, 'web search x', undefined, { tokens: {} })).resolves.toBe('search output');

    expect(speak).not.toHaveBeenCalled();
  });
});

describe('runWorkspaceCommandIn routes to the target root', () => {
  beforeEach(() => {
    writeFileSync(path.join(target, 'a.md'), 'one\ntwo\n');
    writeFileSync(path.join(target, 'note.txt'), 'TODO here\n');
    writeFileSync(path.join(caller, 'a.md'), 'caller one\n');
    writeFileSync(path.join(caller, 'note.txt'), 'caller TODO\n');
  });

  it('reads from the target root', async () => {
    expect(await runWorkspaceCommandIn(target, 'file read a.md')).toBe('1\tone\n2\ttwo');
  });

  it('globs the target root', async () => {
    await expect(runWorkspaceCommandIn(target, 'file glob *.md')).resolves.toBe('a.md');
  });

  it('greps the target root', async () => {
    await expect(runWorkspaceCommandIn(target, 'file grep TODO')).resolves.toBe('note.txt:1: TODO here');
  });

  it('writes into the target root and leaves the caller untouched', async () => {
    await expect(runWorkspaceCommandIn(target, 'file write {"path":"new.md","content":"made"}'))
      .resolves.toBe('Wrote new.md.');
    expect(readFileSync(path.join(target, 'new.md'), 'utf8')).toBe('made');
    expect(existsSync(path.join(caller, 'new.md'))).toBe(false);
    expect(readFileSync(path.join(caller, 'a.md'), 'utf8')).toBe('caller one\n');
    expect(readFileSync(path.join(caller, 'note.txt'), 'utf8')).toBe('caller TODO\n');
  });

  it('edits in the target root and leaves the caller untouched', async () => {
    const edit = 'file edit {"path":"a.md","oldString":"one","newString":"uno"}';
    await expect(runWorkspaceCommandIn(target, edit)).resolves.toBe('Edited a.md (1 replacements).');
    expect(readFileSync(path.join(target, 'a.md'), 'utf8')).toBe('uno\ntwo\n');
    expect(readFileSync(path.join(caller, 'a.md'), 'utf8')).toBe('caller one\n');
  });
});

describe('runWorkspaceCommandIn routes additional file commands to the target root', () => {
  beforeEach(() => {
    mkdirSync(path.join(target, 'docs'));
    writeFileSync(path.join(target, 'a.md'), 'one\ntwo\nthree\n');
    writeFileSync(path.join(target, 'docs', 'b.md'), 'nested\n');
    writeFileSync(path.join(caller, 'a.md'), 'caller one\n');
  });

  it('lists a directory in the target root', async () => {
    expect(await runWorkspaceCommandIn(target, 'file list docs')).toContain('b.md');
    expect(await runWorkspaceCommandIn(target, 'file ls docs')).toContain('b.md');
  });

  it('stats a file in the target root', async () => {
    expect(await runWorkspaceCommandIn(target, 'file stat a.md')).toContain('a.md');
  });

  it('checks existence in the target root', async () => {
    expect(await runWorkspaceCommandIn(target, 'file exists a.md')).toBe('file');
    expect(await runWorkspaceCommandIn(target, 'file exists missing.md')).toBe('missing');
  });

  it('reads the head and tail of a file in the target root', async () => {
    expect(await runWorkspaceCommandIn(target, 'file head a.md -n 1')).toContain('1\tone');
    expect(await runWorkspaceCommandIn(target, 'file tail a.md -n 1')).toContain('3\tthree');
  });

  it('answers malformed new commands with their own usage text', async () => {
    expect(await runWorkspaceCommandIn(target, 'file list')).toBe(FILE_LIST_USAGE);
    expect(await runWorkspaceCommandIn(target, 'file exists')).toBe(FILE_EXISTS_USAGE);
    expect(await runWorkspaceCommandIn(target, 'file head')).toBe(FILE_HEAD_USAGE);
  });

  it('still falls through to file read for an unrecognized line', async () => {
    expect(await runWorkspaceCommandIn(target, 'totally unknown command')).toBe(FILE_READ_USAGE);
  });
});

describe('runWorkspaceCommandIn command normalization', () => {
  beforeEach(() => {
    writeFileSync(path.join(target, 'a.md'), 'one\ntwo\n');
    writeFileSync(path.join(target, 'note.txt'), 'TODO here\n');
  });

  it('trims outer whitespace and removes one leading slash', async () => {
    expect(await runWorkspaceCommandIn(target, '  /file read a.md  ')).toBe('1\tone\n2\ttwo');
  });

  it('routes case-insensitive subcommands', async () => {
    await expect(runWorkspaceCommandIn(target, 'FILE GLOB *.md')).resolves.toBe('a.md');
    await expect(runWorkspaceCommandIn(target, 'File GREP TODO')).resolves.toBe('note.txt:1: TODO here');
    await expect(runWorkspaceCommandIn(target, 'FILE WRITE {"path":"c.md","content":"x"}'))
      .resolves.toBe('Wrote c.md.');
    await expect(runWorkspaceCommandIn(target, 'FiLe EdIt {"path":"a.md","oldString":"two","newString":"dos"}'))
      .resolves.toBe('Edited a.md (1 replacements).');
  });

  it('answers bare glob and grep lines with their own usage text', async () => {
    await expect(runWorkspaceCommandIn(target, 'file glob')).resolves.toBe(FILE_GLOB_USAGE);
    await expect(runWorkspaceCommandIn(target, 'file grep')).resolves.toBe(FILE_GREP_USAGE);
  });

  it('answers malformed mutation JSON with the write usage', async () => {
    await expect(runWorkspaceCommandIn(target, 'file write {nope')).resolves.toBe(FILE_WRITE_USAGE);
  });

  it('falls back to the read parser for an unrecognized command', async () => {
    expect(await runWorkspaceCommandIn(target, 'totally unknown command')).toBe(FILE_READ_USAGE);
  });
});

describe('runWorkspaceCommandIn stays inside the passed root', () => {
  beforeEach(() => {
    writeFileSync(path.join(caller, 'a.md'), 'caller one\n');
  });

  it('refuses a traversal read', async () => {
    expect(await runWorkspaceCommandIn(target, 'file read ../caller/a.md')).toMatch(/^Outside the workspace/);
    expect(readFileSync(path.join(caller, 'a.md'), 'utf8')).toBe('caller one\n');
  });

  it('refuses a traversal write', async () => {
    await expect(runWorkspaceCommandIn(target, 'file write {"path":"../caller/escape.md","content":"x"}'))
      .resolves.toMatch(/^Outside the workspace/);
    expect(existsSync(path.join(caller, 'escape.md'))).toBe(false);
  });

  it('refuses an outside-resolving symlink for reads and edits', async () => {
    writeFileSync(path.join(caller, 'secret.md'), 'caller secret\n');
    symlinkSync(path.join(caller, 'secret.md'), path.join(target, 'link.md'));
    expect(await runWorkspaceCommandIn(target, 'file read link.md')).toMatch(/^Outside the workspace/);
    const edit = 'file edit {"path":"link.md","oldString":"secret","newString":"nope"}';
    await expect(runWorkspaceCommandIn(target, edit)).resolves.toMatch(/^Outside the workspace/);
    expect(readFileSync(path.join(caller, 'secret.md'), 'utf8')).toBe('caller secret\n');
  });

  it('refuses a protected .janissary mutation without changing anything', async () => {
    mkdirSync(path.join(target, '.janissary'));
    writeFileSync(path.join(target, '.janissary', 'roles.json'), '{"roles":[]}');
    const write = 'file write {"path":".janissary/roles.json","content":"x"}';
    await expect(runWorkspaceCommandIn(target, write)).resolves.toMatch(/^Protected file/);
    expect(readFileSync(path.join(target, '.janissary', 'roles.json'), 'utf8')).toBe('{"roles":[]}');
  });
});

describe('runWorkspaceCommandIn signal handling', () => {
  beforeEach(() => {
    writeFileSync(path.join(target, 'a.md'), 'one\n');
    writeFileSync(path.join(target, 'note.txt'), 'TODO here\n');
  });

  it('passes the exact signal to glob, which aborts with its controller', async () => {
    const controller = new AbortController();
    const pending = runWorkspaceCommandIn(target, 'file glob *.md', controller.signal);
    expect(mocks.globWorkspaceCommand).toHaveBeenCalledWith(target, 'file glob *.md', controller.signal);
    const signal = mocks.globWorkspaceCommand.mock.calls[0]?.[2] as AbortSignal;
    expect(signal).toBe(controller.signal);
    expect(signal.aborted).toBe(false);
    controller.abort();
    expect(signal.aborted).toBe(true);
    await pending;
  });

  it('does not forward the signal to grep', async () => {
    await runWorkspaceCommandIn(target, 'file grep TODO', new AbortController().signal);
    expect(mocks.grepWorkspaceCommand).toHaveBeenCalledWith(target, 'file grep TODO');
    expect(mocks.grepWorkspaceCommand.mock.calls[0]).toHaveLength(2);
  });

  it('propagates a rejected grep call unchanged', async () => {
    const failure = new Error('grep worker stopped');
    mocks.grepWorkspaceCommand.mockImplementationOnce(() => Promise.reject(failure));
    await expect(runWorkspaceCommandIn(target, 'file grep TODO')).rejects.toBe(failure);
  });
});
