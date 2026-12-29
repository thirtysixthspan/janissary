import path from 'node:path';
import { containedAbsolute, containedPath } from '../../path-containment.js';
import { errorText } from '../../error-text.js';
import {
  LocalFileSystemPort,
  type FileSystemPort,
  type GitMetadata,
  type WatchHandle,
} from '../../file/navigator/filesystem-port.js';
import type { MaybePromise } from '../../maybe-promise.js';
import type { ProjectTokens } from '../../project/tokens.js';
import { refusalFor, refusedPaths } from '../filesystem/refusal.js';
import { runFilesystemOperation } from '../filesystem/operation-dispatch.js';
import { type AnyRemoteFilesystemOperationResult } from '../filesystem/operations.js';
import type { OperationContext } from '../filesystem/operation-types.js';
import { OUTSIDE_ROOT_REASON } from '../../file/navigator/file-operation-result.js';
import type { ClientFrame, RemoteFilesystemArgumentsByOperation, ServerFrame } from '../protocol-frames.js';

type RequestFrame = Extract<ClientFrame, { type: 'filesystem-request' }>;

type FilesSession = { root: string; watchers: Map<string, WatchHandle> };

export class RemoteFileNavigators {
  private sessions = new Map<string, FilesSession>();

  constructor(
    private emit: (frame: ServerFrame) => void,
    private root: string,
    private filesystem: FileSystemPort = new LocalFileSystemPort(),
    private tokens: ProjectTokens = {},
    private workspaceBase: string = path.dirname(root),
  ) {}

  // A session without a root serves the entry workspace, as every session did before roots were
  // carried. An explicit root must lie under the workspace base — the entry clone's own parent,
  // which also holds a delegated child's run clone — or no session opens at all, so the near
  // side's requests are answered as a session that was never opened.
  open(session: string, requestedRoot?: string): void {
    if (requestedRoot !== undefined && !this.serveRoot(requestedRoot)) {
      this.sessions.delete(session);
      return;
    }
    if (!this.sessions.has(session)) {
      this.sessions.set(session, {
        root: requestedRoot === undefined ? this.root : path.resolve(requestedRoot),
        watchers: new Map(),
      });
    }
  }

  private serveRoot(requestedRoot: string): boolean {
    const resolved = path.resolve(requestedRoot);
    const base = path.resolve(this.workspaceBase);
    return resolved !== base && containedAbsolute(base, resolved);
  }

  close(session: string): void {
    const state = this.sessions.get(session);
    if (!state) return;
    for (const watcher of state.watchers.values()) watcher.stop();
    this.sessions.delete(session);
  }

  request(frame: RequestFrame): void {
    if (!this.sessions.has(frame.session)) {
      this.reply(frame, undefined, 'The remote file navigator session is not open.');
      return;
    }
    if (this.refuse(frame)) return;
    try {
      const result = this.dispatch(frame);
      void Promise.resolve(result).then(
        (value) => this.reply(frame, value),
        (error: unknown) => this.reply(frame, undefined, errorText(error)),
      );
    } catch (error) {
      this.reply(frame, undefined, errorText(error));
    }
  }

  dispose(): void {
    for (const session of this.sessions.keys()) this.close(session);
  }

  private dispatch(frame: RequestFrame): MaybePromise<unknown> {
    return runFilesystemOperation(frame.operation, this.context(frame.session), frame.args);
  }

  // The session-scoped half of what an operation runs against, bound per request: the watcher map
  // and the emit callback stay private to this class, and the operation table stays plain data.
  private context(session: string): OperationContext {
    const state = this.sessions.get(session);
    const root = state?.root ?? this.root;
    return {
      root,
      filesystem: this.filesystem,
      tokens: this.tokens,
      watch: (relPath) => this.watch(session, relPath),
      unwatch: (relPath) => this.unwatch(session, relPath),
      git: () => this.git(root),
      readFile: (relPath) => this.readFile(root, relPath),
      pasteSources: (args) => this.pasteSources(args, root),
    };
  }

  private watch(session: string, relPath: string): MaybePromise<Record<string, never>> {
    const state = this.sessions.get(session);
    if (!state || state.watchers.has(relPath)) return {};
    const result = this.filesystem.watch(state.root, relPath, () => {
      this.emit({ type: 'filesystem-event', session, path: relPath });
    });
    if (result instanceof Promise) {
      return this.storeWatcher(result, state.watchers, relPath);
    }
    state.watchers.set(relPath, result);
    return {};
  }

  private async storeWatcher(
    pending: Promise<WatchHandle>, watchers: Map<string, WatchHandle>, relPath: string,
  ): Promise<Record<string, never>> {
    watchers.set(relPath, await pending);
    return {};
  }

  private unwatch(session: string, relPath: string): Record<string, never> {
    const state = this.sessions.get(session);
    state?.watchers.get(relPath)?.stop();
    state?.watchers.delete(relPath);
    return {};
  }

  private git(root: string): Promise<GitMetadata> {
    return new Promise((resolve) => { this.filesystem.gitMetadata(root, resolve); });
  }

  private async readFile(root: string, relPath: string): Promise<{ content: string }> {
    const content = await this.filesystem.readFile(root, relPath);
    return { content: Buffer.from(content).toString('base64') };
  }

  private pasteSources(args: RemoteFilesystemArgumentsByOperation['paste'], root: string): string[] {
    return (args.sources ?? []).map((source) => {
      const relative = path.isAbsolute(source) ? path.relative(root, source) : source;
      const absolute = containedPath(root, relative);
      if (!absolute) throw new Error('The path is outside this file navigator; choose an item inside the tree');
      return absolute;
    });
  }

  // The workspace-containment gate: a request naming any path outside the root runs nothing at all.
  // Answers in the operation's own result shape when that shape can carry a reason, so the client
  // reports the refusal the way it reports a local one, and falls back to an error reply for the
  // operations whose result has nowhere to put it. Returns whether the request was refused.
  private refuse(frame: RequestFrame): boolean {
    const root = this.sessions.get(frame.session)?.root ?? this.root;
    if (refusedPaths(frame, root).length === 0) return false;
    const refusal = refusalFor(frame);
    if (refusal.classified) this.reply(frame, refusal.value);
    else this.reply(frame, undefined, OUTSIDE_ROOT_REASON);
    return true;
  }

  private reply(frame: RequestFrame, result?: unknown, error?: string): void {
    this.emit(error === undefined
      ? { type: 'filesystem-reply', session: frame.session, request: frame.request, result: result as AnyRemoteFilesystemOperationResult }
      : { type: 'filesystem-reply', session: frame.session, request: frame.request, error });
  }
}
