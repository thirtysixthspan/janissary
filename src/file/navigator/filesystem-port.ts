import { lstatSync, mkdirSync, readFileSync, realpathSync, watch } from 'node:fs';
import path from 'node:path';
import {
  changedPaths, currentBranch, defaultBranch, remoteUrl, type GitFileStatus,
} from '../../git/status.js';
import { pullRoot } from '../../git/pull.js';
import { commitRoot, type CommitResult } from '../../git/commit.js';
import { githubCommitsUrl } from '../../github-url.js';
import { nextFreeName } from '../../editor/next-free-name.js';
import { readDirSortedStrict, type FileNavigatorEntry } from './index.js';
import { realDirectory } from './batch-paths.js';
import { containedPath, containedPathOrRoot } from '../../path-containment.js';
import { deleteBatch, moveBatch, type DeleteManyResult, type MoveManyResult } from './batch.js';
import { deleteItem, moveItem, renameItem, type MoveOneResult, type RenameItemResult } from './filesystem.js';
import { listProjectFiles } from './search.js';
import { readRowStat, type RowStat } from './stats.js';
import { pasteBatch, type PasteManyResult } from './paste.js';
import { failureResult, OUTSIDE_ROOT_REASON, runFileOperation, type FileOperationResult } from './file-operation-result.js';
import { atomicWriteFile } from '../../atomic-write.js';
import type { FileEditValue, FileWritePolicy } from '../write/types.js';
import { editToolTextFile } from '../write/edit.js';
import { writeToolTextBytes } from '../write/port-adapter.js';
import { contentHash, SAVE_CONFLICT_ERROR } from '../../editor/save-conflict.js';
import type { BulkConflictPolicy, PasteMode } from '../../protocol.js';
import type { UndoRedoResult } from '../../protocol.js';
import type { HistoryStep } from './moves.js';
import type { MaybePromise } from '../../maybe-promise.js';
import { replayHistory } from './manager/history.js';
import { readChangeSet } from '../../plugins/diff/change-set.js';
import type { DiffSource } from '../../plugins/diff/shared.js';
import { searchText as searchTextAtRoot } from './search-text.js';
import type { SearchMatch, SearchRequest } from '../../search/types.js';
import { applyPatchText } from '../patch/apply.js';
import { settleInBackground } from '../../background.js';

export type WatchHandle = { stop: () => void };
export type GitMetadata = {
  statuses: [string, GitFileStatus][];
  branch?: string;
  githubUrl?: string;
  // The remote's detected default branch (`origin/HEAD`'s name, `src/git/status.ts`), as resolved by
  // whichever host read the tree — a remote tree forwards what its own host resolved for its
  // workspace, not nothing. Absent means only "not determinable there"; it does not mean unsynced,
  // because `isPrimaryBranch` reads an absent default as its cue to fall back to exact membership in
  // `master`/`main`, so an absent default with `master` checked out classifies as primary. What
  // actually keeps a remote tree out of the GitHub-sync gate is path shape, not this field: a remote
  // file is materialized under `<projectDir>/.janissary/remote-files/` by `remote/file-cache.ts` and
  // so never matches a launch-dir-relative sync path.
  defaultBranch?: string;
};
export type ReplayResult = {
  result: UndoRedoResult;
  undoStack: HistoryStep[];
  redoStack: HistoryStep[];
  mutated: boolean;
};

// One tree's view of a filesystem, implemented once for a local root and once over a remote
// workspace channel. Both implementations answer a refusal the same way, and which way that is
// follows from the method's own return type:
//
//   - A method whose result can express failure — `FileOperationResult`, `MoveManyResult`,
//     `DeleteManyResult`, `PasteManyResult`, `ReplayResult` — reports every refusal it can classify
//     **as a value** and never rejects for one. A path outside the tree comes back as
//     `{ ok: false, reason }`, or as a `failedPaths`/`failureReasons` report for a batch.
//   - A method that returns raw data with nowhere to put a reason — `readDirectory`, `statRows`,
//     `watch`, `gitMetadata`, `search`, `readFile` — has only rejection available and uses it.
//
// Callers branch on the result; a rejection from the first group is a bug in the implementation,
// not a refusal, because it would reach the client as a bare transport error where the same action
// on a local tree produces a per-path report the navigator can render.
export interface FileSystemPort {
  dispose(): void;
  readDirectory(root: string, relPath: string): MaybePromise<FileNavigatorEntry[]>;
  statRows(root: string, relPaths: string[]): MaybePromise<Record<string, RowStat | null>>;
  watch(root: string, relPath: string, onChange: () => void): MaybePromise<WatchHandle>;
  gitMetadata(root: string, onResult: (metadata: GitMetadata) => void): void;
  // Pull the tree root's repository up to date from `origin` (the header's pull button). Resolves
  // with git's own outcome summary, so the caller can report what the pull did rather than only that
  // it finished. Rejects with the git error on failure — like `readFile`, raw work with nowhere to
  // put a reason.
  pull(root: string): Promise<string>;
  // Commit the named tree-relative paths — or everything under the tree's root, for an empty list —
  // and push them to `origin` (the header's commit button and the row menu's `Commit to origin`).
  // Resolves with git's own outcome, including the nothing-to-commit case, and rejects with the git
  // error on failure, for the same reason `pull` does.
  commit(root: string, message: string, relPaths: string[]): Promise<CommitResult>;
  // Read the working tree's changes against `HEAD`, with the named files expanded to their whole
  // contents. Answers the same three results on either machine, so the tab that shows them renders
  // local and remote workspaces the same way — and answers them as they arrived, because a value
  // that crossed a channel is one the caller has to check rather than one it produced. `source`
  // names which changes: all of them, the staged ones, or the most recent commit's.
  changeSet(root: string, fullFiles: readonly string[], source: DiffSource): Promise<unknown>;
  search(root: string): Promise<string[]>;
  searchText(root: string, request: SearchRequest): Promise<SearchMatch[]>;
  readFile(root: string, relPath: string): Promise<Uint8Array>;
  // `policy` selects the stricter tool-text write; without it the write keeps editor and binary semantics.
  // `editor` carries the cached authorization root and source identity of an MCP-opened editor.
  writeFile(
    root: string, relPath: string, content: Uint8Array, expectedHash?: string, policy?: FileWritePolicy, editor?: { authorizedRoot: string; sourceId: string },
  ): MaybePromise<FileOperationResult>;
  // Always applies the tool-text rules; `replaceAll` is required, as on the wire.
  editFile(
    root: string, relPath: string, oldString: string, newString: string, replaceAll: boolean,
  ): MaybePromise<FileOperationResult<FileEditValue>>;
  // Applies a whole patch and resolves with its output text, every refusal already in that text;
  // rejects only when the patch could not be delivered — a connection failure, or text a remote port
  // cannot encode. `root` is the tree's root, which for a remote port is its workspace.
  applyPatch(root: string, patchText: string): MaybePromise<string>;
  // Refuses to replace an existing destination unless `overwrite` is set, answering the conflict as
  // `{ conflictPaths }` instead — the same contract `moveMany` keeps for an unset policy.
  move(root: string, fromRelPath: string, toRelPath: string, overwrite?: boolean): MaybePromise<MoveOneResult>;
  moveMany(root: string, sources: string[], destination: string, policy?: BulkConflictPolicy): MaybePromise<MoveManyResult>;
  delete(root: string, relPath: string): MaybePromise<FileOperationResult>;
  deleteMany(root: string, paths: string[]): MaybePromise<DeleteManyResult>;
  rename(root: string, relPath: string, newName: string, overwrite?: boolean): MaybePromise<RenameItemResult>;
  paste(root: string, sources: string[], destination: string, mode: PasteMode, policy?: BulkConflictPolicy): MaybePromise<PasteManyResult>;
  createFile(root: string, destination: string): MaybePromise<FileOperationResult<{ path: string }>>;
  createDirectory(root: string, destination: string): MaybePromise<FileOperationResult<{ path: string }>>;
  replay(
    root: string, undoStack: HistoryStep[], redoStack: HistoryStep[], direction: 'undo' | 'redo',
    overwrite: boolean, skipConflicts: boolean,
  ): MaybePromise<ReplayResult>;
}

function absoluteDirectory(root: string, relPath: string): string | undefined {
  return containedPathOrRoot(root, relPath);
}

export class LocalFileSystemPort implements FileSystemPort {
  dispose(): void {}
  readDirectory(root: string, relPath: string): FileNavigatorEntry[] {
    const directory = absoluteDirectory(root, relPath);
    return directory ? readDirSortedStrict(directory) : [];
  }

  statRows(root: string, relPaths: string[]): Record<string, RowStat | null> {
    return Object.fromEntries(relPaths.map((relPath) => [relPath, readRowStat(path.join(root, relPath))]));
  }

  watch(root: string, relPath: string, onChange: () => void): WatchHandle {
    const directory = absoluteDirectory(root, relPath);
    if (!directory) return { stop: () => {} };
    try {
      const watcher = watch(directory, onChange);
      return { stop: () => { try { watcher.close(); } catch { /* already gone */ } } };
    } catch {
      return { stop: () => {} };
    }
  }

  gitMetadata(root: string, onResult: (metadata: GitMetadata) => void): void {
    settleInBackground(this.loadGitMetadata(root, onResult));
  }

  // The working tree's changes against `HEAD`, for the far side's `change-set` operation. The reader
  // is the diff plugin's own, imported here rather than written a second time: one definition of what
  // a change set is. `src/plugins/loaders.ts` stays the only route to a plugin's *behavior* — this is
  // a pure reader with no activation behind it, and the far side is a separate process where lazy
  // loading buys nothing.
  changeSet(root: string, fullFiles: readonly string[], source: DiffSource): Promise<unknown> {
    return readChangeSet(root, new Set(fullFiles), undefined, source);
  }

  private async loadGitMetadata(root: string, onResult: (metadata: GitMetadata) => void): Promise<void> {
    const [statuses, branch, remote, detectedDefault] = await Promise.all([
      changedPaths(root), currentBranch(root), remoteUrl(root), defaultBranch(root),
    ]);
    onResult({
      statuses: [...statuses], branch, defaultBranch: detectedDefault,
      githubUrl: remote && branch ? githubCommitsUrl(remote, branch) : undefined,
    });
  }

  search(root: string): Promise<string[]> { return listProjectFiles(root); }

  searchText(root: string, request: SearchRequest): Promise<SearchMatch[]> {
    return searchTextAtRoot(root, request);
  }

  pull(root: string): Promise<string> { return pullRoot(root); }

  // Every named path is resolved against the tree's own root, and the whole set is refused if any
  // one of them escapes it — half a commit is not a coherent thing to make, so this is all-or-
  // nothing rather than per-path, the rule `resolveSelectionPaths` already applies to a selection.
  commit(root: string, message: string, relPaths: string[]): Promise<CommitResult> {
    const resolved: string[] = [];
    for (const relPath of relPaths) {
      const absolute = containedPath(root, relPath);
      if (!absolute) return Promise.reject(new Error(OUTSIDE_ROOT_REASON));
      resolved.push(absolute);
    }
    return commitRoot(root, message, resolved);
  }

  async readFile(root: string, relPath: string): Promise<Uint8Array> {
    const absolute = containedPath(root, relPath);
    if (!absolute) throw new Error(OUTSIDE_ROOT_REASON);
    return readFileSync(absolute);
  }

  writeFile(root: string, relPath: string, content: Uint8Array, expectedHash?: string, policy?: FileWritePolicy): FileOperationResult {
    if (policy === 'tool-text') return writeToolTextBytes(root, relPath, content, expectedHash);
    const absolute = containedPath(root, relPath);
    if (!absolute) return failureResult(OUTSIDE_ROOT_REASON);
    if (expectedHash !== undefined) {
      try {
        const onDisk = readFileSync(absolute, 'utf8');
        const text = onDisk.startsWith('\u{FEFF}') ? onDisk.slice(1) : onDisk;
        if (contentHash(text) !== expectedHash) return failureResult(SAVE_CONFLICT_ERROR);
      } catch { /* a target that no longer exists is still safe to create */ }
    }
    return runFileOperation(() => {
      let target = path.join(realpathSync(path.dirname(absolute)), path.basename(absolute));
      try {
        if (lstatSync(target).isSymbolicLink()) target = realpathSync(target);
      } catch { /* a missing destination is written at its requested path */ }
      atomicWriteFile(target, content);
    });
  }

  editFile(root: string, relPath: string, oldString: string, newString: string, replaceAll: boolean): FileOperationResult<FileEditValue> {
    return editToolTextFile(root, relPath, oldString, newString, replaceAll);
  }

  applyPatch(root: string, patchText: string): string {
    return applyPatchText(root, patchText);
  }

  move(root: string, from: string, to: string, overwrite?: boolean) { return moveItem(root, from, to, overwrite); }
  moveMany(root: string, sources: string[], destination: string, policy?: BulkConflictPolicy) {
    return moveBatch(root, sources, destination, policy);
  }
  delete(root: string, relPath: string) { return deleteItem(root, relPath); }
  deleteMany(root: string, paths: string[]) { return deleteBatch(root, paths); }
  rename(root: string, relPath: string, newName: string, overwrite?: boolean) {
    return renameItem(root, relPath, newName, overwrite);
  }
  paste(root: string, sources: string[], destination: string, mode: PasteMode, policy?: BulkConflictPolicy) {
    return pasteBatch(root, sources, destination, mode, policy);
  }

  createFile(root: string, destination: string): FileOperationResult<{ path: string }> {
    const directory = realDirectory(root, destination);
    if (!directory) return failureResult(OUTSIDE_ROOT_REASON);
    const name = nextFreeName(directory, 'untitled.md');
    return { ok: true, value: { path: destination ? `${destination}/${name}` : name } };
  }

  createDirectory(root: string, destination: string): FileOperationResult<{ path: string }> {
    const directory = realDirectory(root, destination);
    if (!directory) return failureResult(OUTSIDE_ROOT_REASON);
    const name = nextFreeName(directory, 'untitled');
    return runFileOperation(() => {
      mkdirSync(path.join(directory, name));
      return { path: destination ? `${destination}/${name}` : name };
    });
  }

  replay(
    root: string, undoStack: HistoryStep[], redoStack: HistoryStep[], direction: 'undo' | 'redo',
    overwrite: boolean, skipConflicts: boolean,
  ): ReplayResult {
    const state = { root, undoStack: structuredClone(undoStack), redoStack: structuredClone(redoStack) };
    let mutated = false;
    const result = replayHistory(state, direction, overwrite, skipConflicts, () => { mutated = true; });
    if (result instanceof Promise) throw new Error('Local history replay unexpectedly became asynchronous.');
    return { result, undoStack: state.undoStack, redoStack: state.redoStack, mutated };
  }
}
