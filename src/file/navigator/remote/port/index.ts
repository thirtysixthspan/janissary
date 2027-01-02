import type { BulkConflictPolicy, PasteMode } from '../../../../protocol.js';
import type { RemoteChannel } from '../../../../remote/channel/index.js';
import type { NavigatorListener } from '../../../../remote/channel/types.js';
import type { RemoteFilesystemArguments, RemoteFilesystemOperation, RemoteFilesystemRequest } from '../../../../remote/protocol-frames.js';
import { decodeFilesystemResult, type RemoteFilesystemOperationResult } from '../../../../remote/filesystem/operations.js';
import type { DeleteManyResult, MoveManyResult } from '../../batch.js';
import type { FileOperationResult } from '../../file-operation-result.js';
import type { MoveOneResult } from '../../filesystem.js';
import type { RenameItemResult } from '../../filesystem.js';
import type {
  FileSystemPort, GitMetadata, ReplayResult, WatchHandle,
} from '../../filesystem-port.js';
import type { FileNavigatorEntry } from '../../index.js';
import type { PasteManyResult } from '../../paste.js';
import type { RowStat } from '../../stats.js';
import type { HistoryStep } from '../../moves.js';
import type { DiffSource } from '../../../../plugins/diff/shared.js';
import { remoteGitCommit, remoteGitMetadata, remoteGitPull, type RemoteRequest } from './git.js';
import { remoteMove, remoteMoveMany } from './moves.js';
import {
  remoteApplyPatch, remoteEditFile, remoteGlobPaths, remoteGrepFiles, remoteHeadLines, remoteListDirectory, remotePathExists, remoteReadFileChunk, remoteReadLines, remoteStatPath, remoteTailLines, remoteWriteFile,
} from './reads.js';
import { createPathFreeRequests, type RemotePathFreeRequests } from './path-free.js';
import type { FileGlobArgs } from '../../../glob/command.js';
import type { FileGrepArgs } from '../../../grep/command.js';
import type { FileEditValue, FileWritePolicy } from '../../../write/types.js';
import { remoteCreateItem, remoteDeleteMany, remotePaste, remoteReadFile, remoteReplay, remoteRename, remoteSearch, remoteStatRows } from './mapped.js';
import type { CommitResult } from '../../../../git/commit.js';
import type { SearchMatch, SearchRequest } from '../../../../search/types.js';
import { RemotePortPaths, resolveRemoteWorkspace } from './paths.js';
import {
  CLOSED_REASON, ENDED_REASON, RemotePortRequests, unavailableResult,
} from './requests.js';
import { RemotePortWatchers } from './watchers.js';

export class RemoteFileSystemPort implements FileSystemPort, NavigatorListener {
  private requestNumber = 0;
  private requests = new RemotePortRequests();
  private watchers = new RemotePortWatchers();
  private closeReason: string | undefined;
  private openSent = false;
  private opened: Promise<void>;
  private workspace: Promise<string>;
  private paths: RemotePortPaths;

  constructor(
    private channel: RemoteChannel,
    private session: string,
    ready: Promise<unknown> = Promise.resolve(),
    private sessionRoot?: string,
  ) {
    channel.attachNavigator(session, this);
    this.workspace = resolveRemoteWorkspace(ready);
    this.paths = new RemotePortPaths(sessionRoot === undefined ? this.workspace : Promise.resolve(sessionRoot));
    this.opened = this.openSession();
  }

  dispose({ reason = CLOSED_REASON, closeRemote = true }: { reason?: string; closeRemote?: boolean } = {}): void {
    if (this.closeReason) return;
    this.closeReason = reason;
    if (this.openSent && closeRemote) {
      try { this.channel.send({ type: 'filesystem-close', session: this.session }); } catch { /* transport already closed */ }
    }
    void this.opened.catch(() => {});
    this.channel.detachNavigator(this.session);
    this.requests.failAll(reason);
    this.watchers.clear();
  }

  onReply(frame: Parameters<NavigatorListener['onReply']>[0]): void {
    this.requests.answer(frame.request, frame.result, frame.error);
  }

  onEvent(path: string): void {
    this.watchers.emit(path);
  }

  onClose(): void {
    if (this.closeReason) return;
    this.closeReason = ENDED_REASON;
    void this.opened.catch(() => {});
    this.requests.failAll(ENDED_REASON);
    this.watchers.clear();
  }

  async readDirectory(root: string, relPath: string): Promise<FileNavigatorEntry[]> {
    return this.request('read-directory', { path: await this.paths.to(root, relPath) });
  }

  async statRows(root: string, paths: string[]): Promise<Record<string, RowStat | null>> {
    return remoteStatRows(this.requester(), this.paths, root, paths);
  }

  async watch(root: string, relPath: string, onChange: () => void): Promise<WatchHandle> {
    const path = await this.paths.to(root, relPath);
    await this.request('watch', { path });
    this.watchers.listen(path, onChange);
    return { stop: () => { void this.unwatch(path, onChange); } };
  }

  gitMetadata(root: string, onResult: (metadata: GitMetadata) => void): void {
    remoteGitMetadata(this.requester(), this.paths, root, onResult);
  }

  // `_root` exists only to keep the port signature uniform with `gitMetadata`'s — the far side pulls
  // its own workspace root, so there is nothing to map.
  pull(_root: string): Promise<string> { return remoteGitPull(this.requester()); }

  commit(root: string, message: string, relPaths: string[]): Promise<CommitResult> {
    return remoteGitCommit(this.requester(), this.paths, root, message, relPaths);
  }

  // The far side reads the change set in its own workspace and answers with the same result a local
  // read produces, so the answer is handed back as it arrived: the tab that asked validates it,
  // because a value that crossed a channel is not one this process produced.
  changeSet(root: string, fullFiles: readonly string[], source: DiffSource): Promise<unknown> {
    return this.request('change-set', { fullFiles: [...fullFiles], source });
  }

  async search(root: string): Promise<string[]> {
    return remoteSearch(this.requester(), this.paths, root);
  }

  async searchText(root: string, request: SearchRequest): Promise<SearchMatch[]> {
    return this.request('search-text', { ...request, root: await this.paths.to(root, '') });
  }

  readFile(root: string, relPath: string): Promise<Uint8Array> {
    return remoteReadFile(this.requester(), this.paths, root, relPath);
  }

  readFileChunk(root: string, relPath: string, offset: number): Promise<{ bytes: Uint8Array; size: number; modified: number }> { return remoteReadFileChunk(this.requester(), this.paths, root, relPath, offset); }

  readLines(root: string, relPath: string, offset?: number, limit?: number): Promise<{ text: string; path: string }> { return remoteReadLines(this.requester(), this.paths, root, relPath, offset, limit); }

  globPaths(root: string, args: FileGlobArgs): Promise<{ text: string; dir: string | undefined }> { return remoteGlobPaths(this.requester(), this.paths, root, args); }

  grepFiles(root: string, args: FileGrepArgs): Promise<{ text: string; path: string | undefined }> {
    return remoteGrepFiles(this.requester(), this.paths, root, args);
  }

  listDirectory(root: string, relPath: string): Promise<{ text: string; path: string }> { return remoteListDirectory(this.requester(), this.paths, root, relPath); }
  statPath(root: string, relPath: string): Promise<{ text: string; path: string }> { return remoteStatPath(this.requester(), this.paths, root, relPath); }
  pathExists(root: string, relPath: string): Promise<{ text: string; path: string }> { return remotePathExists(this.requester(), this.paths, root, relPath); }
  headLines(root: string, relPath: string, count: number): Promise<{ text: string; path: string }> { return remoteHeadLines(this.requester(), this.paths, root, relPath, count); }
  tailLines(root: string, relPath: string, count: number): Promise<{ text: string; path: string }> { return remoteTailLines(this.requester(), this.paths, root, relPath, count); }

  pathFree(): RemotePathFreeRequests {
    return createPathFreeRequests(this.requester());
  }

  writeFile(
    root: string, relPath: string, content: Uint8Array, expectedHash?: string, policy?: FileWritePolicy, editor?: { authorizedRoot: string; sourceId: string },
  ): Promise<FileOperationResult> {
    return remoteWriteFile(this.requester(), this.paths, root, relPath, content, expectedHash, policy, editor);
  }

  editFile(
    root: string, relPath: string, oldString: string, newString: string, replaceAll: boolean,
  ): Promise<FileOperationResult<FileEditValue>> {
    return remoteEditFile(this.requester(), this.paths, root, relPath, oldString, newString, replaceAll);
  }

  applyPatch(root: string, patchText: string): Promise<string> {
    return remoteApplyPatch(this.requester(), root, patchText);
  }

  move(root: string, from: string, to: string, overwrite?: boolean): Promise<MoveOneResult> {
    return remoteMove(this.requester(), this.paths, root, from, to, overwrite);
  }

  moveMany(root: string, sources: string[], destination: string, policy?: BulkConflictPolicy): Promise<MoveManyResult> {
    return remoteMoveMany(this.requester(), this.paths, root, sources, destination, policy);
  }

  async delete(root: string, relPath: string): Promise<FileOperationResult> {
    return this.request('delete', { path: await this.paths.to(root, relPath) });
  }

  deleteMany(root: string, paths: string[]): Promise<DeleteManyResult> {
    return remoteDeleteMany(this.requester(), this.paths, root, paths);
  }

  rename(root: string, relPath: string, name: string, overwrite?: boolean): Promise<RenameItemResult> {
    return remoteRename(this.requester(), this.paths, root, relPath, name, overwrite);
  }

  paste(
    root: string, sources: string[], destination: string, mode: PasteMode, policy?: BulkConflictPolicy,
  ): Promise<PasteManyResult> {
    return remotePaste(this.requester(), this.paths, root, sources, destination, mode, policy);
  }

  async createFile(root: string, destination: string): Promise<FileOperationResult<{ path: string }>> {
    return remoteCreateItem(this.requester(), this.paths, root, destination, 'create-file');
  }

  async createDirectory(root: string, destination: string): Promise<FileOperationResult<{ path: string }>> {
    return remoteCreateItem(this.requester(), this.paths, root, destination, 'create-directory');
  }

  replay(
    root: string, undoStack: HistoryStep[], redoStack: HistoryStep[], direction: 'undo' | 'redo',
    overwrite: boolean, skipConflicts: boolean,
  ): Promise<ReplayResult> {
    return remoteReplay(this.requester(), this.paths, root, undoStack, redoStack, direction, overwrite, skipConflicts);
  }

  private async unwatch(path: string, listener: () => void): Promise<void> {
    if (!this.watchers.forget(path, listener)) return;
    try { await this.request('unwatch', { path }); } catch { /* teardown is best effort */ }
  }

  // `request` as a plain value, for the git, move, and path-free operations that live in
  // `port-git.ts`, `port-moves.ts`, and `port-path-free.ts`: they need to send frames without
  // learning anything about this port's session bookkeeping.
  private requester(): RemoteRequest {
    return (operation, args) => this.request(operation, args);
  }

  private async request<K extends RemoteFilesystemOperation>(operation: K, args: RemoteFilesystemArguments<K>): Promise<RemoteFilesystemOperationResult<K>> {
    try {
      await this.opened;
    } catch {
      return unavailableResult(operation, args, this.closeReason ?? CLOSED_REASON);
    }
    if (this.closeReason) return unavailableResult(operation, args, this.closeReason);
    const request = `${this.session}:${++this.requestNumber}`;
    const result = this.requests.add(request, { operation, args });
    this.channel.send({ type: 'filesystem-request', session: this.session, request, operation, args } as RemoteFilesystemRequest);
    return decodeFilesystemResult(operation, await result);
  }

  private async openSession(): Promise<void> {
    await this.workspace;
    if (this.closeReason) throw new Error(this.closeReason);
    this.channel.send({
      type: 'filesystem-open', session: this.session,
      ...(this.sessionRoot !== undefined && { root: this.sessionRoot }),
    });
    this.openSent = true;
  }
}
