import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkFiles } from './files.mjs';

let root;
let demo;

function write(relative, content, mode) {
  const full = path.join(demo, relative);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, content, { mode });
  return full;
}

function check(...destinations) {
  return checkFiles(demo, destinations.map((destination, index) => ({ destination, line: index + 1 })));
}

beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), 'demo-video-files-'));
  demo = path.join(root, 'demo');
  mkdirSync(path.join(demo, 'data'), { recursive: true });
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('checkFiles links', () => {
  it('passes a link to an existing file inside the demo', () => {
    write('data/notes.md', 'notes');
    expect(check('data/notes.md').linkProblems).toEqual([]);
  });

  it('reports a missing link at its line', () => {
    const result = check('data/missing.md');
    expect(result.linkProblems).toEqual([
      { line: 1, message: 'data/missing.md: missing or outside demo directory' },
    ]);
  });

  it('reports a broken symlink link at its line', () => {
    symlinkSync(path.join(demo, 'data', 'absent.md'), path.join(demo, 'data', 'broken.md'));
    expect(check('data/broken.md').linkProblems).toHaveLength(1);
  });

  it('reports a dot-dot escape even when the outside file exists', () => {
    writeFileSync(path.join(root, 'outside.md'), 'outside');
    expect(check('../outside.md').linkProblems).toHaveLength(1);
  });

  it('reports an absolute destination even inside the demo', () => {
    const inside = write('data/notes.md', 'notes');
    expect(check(inside).linkProblems).toHaveLength(1);
  });

  it('reports a link escaping through a symlinked file', () => {
    const outside = path.join(root, 'outside.md');
    writeFileSync(outside, 'outside');
    symlinkSync(outside, path.join(demo, 'data', 'escape.md'));
    expect(check('data/escape.md').linkProblems).toHaveLength(1);
  });

  it('reports a link escaping through a symlinked directory', () => {
    const outsideDir = path.join(root, 'outside-dir');
    mkdirSync(outsideDir, { recursive: true });
    writeFileSync(path.join(outsideDir, 'secret.md'), 'secret');
    symlinkSync(outsideDir, path.join(demo, 'linked-dir'));
    expect(check('linked-dir/secret.md').linkProblems).toHaveLength(1);
  });

  it('passes a symlink that lands back inside the demo', () => {
    write('data/real.md', 'real');
    symlinkSync(path.join(demo, 'data', 'real.md'), path.join(demo, 'data', 'alias.md'));
    expect(check('data/alias.md').linkProblems).toEqual([]);
  });

  it('passes inside links when the demo sits under a symlinked parent', () => {
    write('data/notes.md', 'notes');
    const parentLink = path.join(root, 'parent-link');
    symlinkSync(root, parentLink);
    const result = checkFiles(path.join(parentLink, 'demo'), [{ destination: 'data/notes.md', line: 1 }]);
    expect(result.linkProblems).toEqual([]);
  });

  it('ignores web and anchor destinations passed directly', () => {
    const result = check('https://example.test/x.md', '//cdn.test/x.md', '#part', 'mailto:a@b.test');
    expect(result.linkProblems).toEqual([]);
  });

  it('resolves a fragment destination to its file', () => {
    write('data/page.md', 'page');
    expect(check('data/page.md#section').linkProblems).toEqual([]);
  });

  it('percent-decodes a well-formed destination', () => {
    write('data/my file.md', 'spaced');
    expect(check('data/my%20file.md').linkProblems).toEqual([]);
  });

  it('keeps a malformed percent destination literally', () => {
    write('data/100%.md', 'percent');
    expect(check('data/100%.md').linkProblems).toEqual([]);
  });

  it('reports a directory destination as a problem', () => {
    write('data/notes.md', 'notes');
    expect(check('data').linkProblems).toHaveLength(1);
  });

  it('reports an empty destination as a problem', () => {
    expect(check('').linkProblems).toEqual([{ line: 1, message: ': missing or outside demo directory' }]);
  });
});

describe('checkFiles executable scripts', () => {
  it('flags an executable-bit file outside data', () => {
    write('run.sh', 'echo hi\n', 0o755);
    expect(checkFiles(demo, []).executableProblems).toEqual([
      { path: 'run.sh', message: 'executable script in demo directory' },
    ]);
  });

  it('flags a shebang file without the executable bit', () => {
    write('tool', '#!/bin/sh\necho hi\n');
    expect(checkFiles(demo, []).executableProblems).toEqual([
      { path: 'tool', message: 'executable script in demo directory' },
    ]);
  });

  it('allows executable and shebang files nested under data', () => {
    write('data/run.sh', '#!/bin/sh\necho hi\n', 0o755);
    write('data/deep/tool', '#!/bin/sh\necho hi\n', 0o755);
    expect(checkFiles(demo, []).executableProblems).toEqual([]);
  });

  it('flags an executable under a nested data directory', () => {
    write('sub/data/tool.sh', '#!/bin/sh\necho hi\n', 0o755);
    expect(checkFiles(demo, []).executableProblems).toEqual([
      { path: 'sub/data/tool.sh', message: 'executable script in demo directory' },
    ]);
  });

  it('passes a script-named file with neither bit nor shebang', () => {
    write('run.sh', 'echo not-a-script\n');
    expect(checkFiles(demo, []).executableProblems).toEqual([]);
  });

  it('flags a symlinked executable file outside data by its target', () => {
    const target = write('data/target.sh', 'echo hi\n', 0o755);
    symlinkSync(target, path.join(demo, 'link.sh'));
    expect(checkFiles(demo, []).executableProblems).toEqual([
      { path: 'link.sh', message: 'executable script in demo directory' },
    ]);
  });

  it('does not descend into a symlinked directory', () => {
    const outsideDir = path.join(root, 'outside-tools');
    mkdirSync(outsideDir, { recursive: true });
    writeFileSync(path.join(outsideDir, 'tool.sh'), '#!/bin/sh\n', { mode: 0o755 });
    symlinkSync(outsideDir, path.join(demo, 'tools-link'));
    expect(checkFiles(demo, []).executableProblems).toEqual([]);
  });

  it('reports nested executables sorted by demo-relative path', () => {
    write('z-tool', '#!/bin/sh\n');
    write('a/tool.sh', '#!/bin/sh\n');
    write('notes.md', 'plain');
    expect(checkFiles(demo, []).executableProblems.map((problem) => problem.path)).toEqual(['a/tool.sh', 'z-tool']);
  });

  it('never flags a file by extension or binary content alone', () => {
    write('blob.bin', Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x00, 0x01]));
    write('fake.sh', 'plain text\n');
    expect(checkFiles(demo, []).executableProblems).toEqual([]);
  });
});
