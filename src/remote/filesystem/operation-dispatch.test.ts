import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { TestWorkspace } from './descriptor-test-workspace.js';
import { createWorkspace } from './descriptor-test-workspace.js';
import { filesystemPaths, filesystemRefusal, filesystemRequestFrame, runFilesystemOperation } from './operation-dispatch.js';

let workspace: TestWorkspace;

beforeEach(() => { workspace = createWorkspace(); });
afterEach(() => workspace.cleanup());

describe('filesystemPaths', () => {
  it('returns every source and the destination a paste names', () => {
    expect(filesystemPaths('paste', { sources: ['a.txt', 'b.txt'], destination: 'dir', mode: 'copy' }))
      .toEqual(['a.txt', 'b.txt', 'dir']);
  });

  it('returns the single path a read-directory names', () => {
    expect(filesystemPaths('read-directory', { path: 'src' })).toEqual(['src']);
  });
});

describe('filesystemRefusal', () => {
  it('answers the classified refusal shape for an operation that names one', () => {
    expect(filesystemRefusal('delete', { path: '../outside.txt' }, ['../outside.txt'], 'outside'))
      .toEqual({ classified: true, value: { ok: false, reason: 'outside' } });
  });

  it('answers unclassified for an operation whose result carries no reason', () => {
    expect(filesystemRefusal('read-file', { path: '../outside.txt' }, ['../outside.txt'], 'outside'))
      .toEqual({ classified: false });
  });
});

describe('runFilesystemOperation', () => {
  it('runs read-directory against the workspace context', async () => {
    workspace.makeFile('a.txt');
    workspace.makeDir('dir');
    expect(await runFilesystemOperation('read-directory', workspace.context, { path: '' }))
      .toEqual(expect.arrayContaining([
        expect.objectContaining({ name: 'a.txt', dir: false }),
        expect.objectContaining({ name: 'dir', dir: true }),
      ]));
  });
});

describe('filesystemRequestFrame', () => {
  it('builds the frame from the correlated operation and arguments pair', () => {
    expect(filesystemRequestFrame('files1', 'q1', 'read-directory', { path: 'src' }))
      .toEqual({
        type: 'filesystem-request', session: 'files1', request: 'q1',
        operation: 'read-directory', args: { path: 'src' },
      });
  });
});
