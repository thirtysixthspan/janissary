import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { completeFilePath, type DirectoryListing, type DirectoryReader } from './fs.js';
import { readCompletionCursor } from './cursor.js';

const at = (line: string) => readCompletionCursor(line, line.length);

let root: string;

beforeAll(() => {
  root = mkdtempSync(path.join(tmpdir(), 'complete-file-path-'));
  mkdirSync(path.join(root, 'docs'));
  writeFileSync(path.join(root, 'dogs.md'), '');
  mkdirSync(path.join(root, '.config'));
});

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('completeFilePath', () => {
  it('keeps only directories when directoriesOnly is set and appends a slash to the unique match', () => {
    const result = completeFilePath(at('cd do'), root, { directoriesOnly: true });
    expect(result.matches).toEqual(['docs']);
    expect(result.newInput).toBe('cd docs/');
  });

  it('offers a hidden directory only when the typed name starts with a dot', () => {
    expect(completeFilePath(at('cd '), root, { directoriesOnly: true }).matches).toEqual(['docs']);
    expect(completeFilePath(at('cd .c'), root, { directoriesOnly: true }).newInput).toBe('cd .config/');
  });

  it('offers files and directories without the option', () => {
    const result = completeFilePath(at('cd do'), root);
    expect(result.matches).toEqual(['docs', 'dogs.md']);
    expect(result.newInput).toBe('cd do');
  });
});

describe('completeFilePath with an injected directory reader', () => {
  const listing: DirectoryListing = {
    names: ['src', 'scripts', 'setup.sh', '.env'],
    isDirectory: (name) => name === 'src' || name === 'scripts',
  };
  const remote = (asked: string[]): DirectoryReader => (dir) => {
    asked.push(dir);
    return dir === '/far/app' ? listing : undefined;
  };

  it('completes from the reader rather than the local disk, with a slash on a sole directory', () => {
    const asked: string[] = [];
    const result = completeFilePath(at('cat sr'), '/far/app', { readDirectory: remote(asked) });
    expect(asked).toEqual(['/far/app']);
    expect(result).toEqual({ newInput: 'cat src/', newCursor: 8, matches: ['src'] });
  });

  it('appends a space to a sole file the reader lists', () => {
    expect(completeFilePath(at('cat se'), '/far/app', { readDirectory: remote([]) }).newInput).toBe('cat setup.sh ');
  });

  it('asks the reader whether an entry is a directory when only directories are wanted', () => {
    const result = completeFilePath(at('cd s'), '/far/app', { directoriesOnly: true, readDirectory: remote([]) });
    expect(result.matches).toEqual(['scripts', 'src']);
  });

  it('hides a listed dotfile unless the typed name starts with a dot', () => {
    expect(completeFilePath(at('cat '), '/far/app', { readDirectory: remote([]) }).matches)
      .toEqual(['scripts', 'setup.sh', 'src']);
    expect(completeFilePath(at('cat .e'), '/far/app', { readDirectory: remote([]) }).newInput).toBe('cat .env ');
  });

  it('leaves the line unchanged when the reader cannot list the directory', () => {
    const result = completeFilePath(at('cat do'), root, { readDirectory: () => {} });
    expect(result).toEqual({ newInput: 'cat do', newCursor: 6, matches: [] });
  });
});
