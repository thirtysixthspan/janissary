import path from 'node:path';
import type { Managers } from '../../managers.js';
import type { OpenContext } from '../../openers/types.js';
import { FILE_CANCELLED } from './cancelled.js';
import { EDIT_TOOL, OPEN_TOOL, type EditArgs } from './tools.js';
import {
  authorizeFileTarget, harnessFileRoot, resolveAuthorizedFileTarget, resolveRemoteFileTarget, unresolvableFileTarget,
} from './target.js';
import { isMediaFile } from '../../openers/index.js';
import { openMediaFile, unplayableMediaRefusal, unresolvableMediaRefusal } from './media.js';
import { copyRemoteMedia } from './remote-media.js';
import type { ToolIdentity, ToolResult, TypedToolExecutor } from '../tools.js';
import { tabGroupName } from '../../tab/groups.js';
import type { Tab } from '../../tab/types.js';
import { freshFileNavigatorState } from '../../file/navigator/state.js';
import { openNavigatorFile } from '../../file/navigator/manager/files.js';
import { errorText } from '../../error-text.js';
import { REMOTE_UNAVAILABLE } from '../../file/read/remote-tab-port.js';
import { remoteFileToolPort, type RemoteFileToolPort } from '../remote-file-port.js';

export const FILE_UNAUTHORIZED = 'Unauthorized';
export const CHILD_WORKSPACE_UNAVAILABLE =
  "The delegated child runs in its own run clone, outside the remote file navigator's workspace.";

// The far-side navigator serves one root, the entry's own workspace, so a session rooted at a
// projected child's run clone can only work when that clone lies inside it.
export function navigatorServesRoot(workspaceDir: string | undefined, root: string): boolean {
  if (workspaceDir === undefined) return false;
  const base = path.posix.resolve(workspaceDir);
  const target = path.posix.resolve(root);
  return target === base || target.startsWith(`${base}/`);
}

type FileAuthorization = { authorizedRoot: string; sourceId: string; localRoot?: string };

function fileContext(
  managers: Managers,
  refusal: { text?: string },
  authorization: FileAuthorization,
  group: { id: number; name: string; color: string } | undefined,
): OpenContext {
  return {
    note: (text) => { refusal.text = text; },
    openEditorTab: (view) => group === undefined
      ? managers.tab.openEditorTab({ ...view, ...authorization })
      : managers.tab.openEditorTab({ ...view, ...authorization }, undefined, group),
    registerFile: (absPath) => managers.tab.registerFile(absPath),
    openExternally: () => false,
    runPluginOpener: () => Promise.resolve(),
  };
}

async function openRemoteMediaFile(
  managers: Managers, tab: Tab, tool: RemoteFileToolPort, relative: string, signal: AbortSignal,
): Promise<ToolResult> {
  try {
    const unplayable = unplayableMediaRefusal(relative);
    if (unplayable !== undefined) return { text: unplayable, isError: true };
    const copied = await copyRemoteMedia(tool, relative, signal);
    if ('refusal' in copied) return { text: copied.refusal, isError: true };
    if (signal.aborted) return { text: FILE_CANCELLED, isError: true };
    const mediaRefusal = await openMediaFile(managers, tab.label, copied.path, signal);
    if (mediaRefusal !== undefined) return { text: mediaRefusal, isError: true };
    return { text: `Opened ${path.basename(relative)} in Janissary.`, isError: false };
  } catch (error) {
    return { text: errorText(error), isError: true };
  }
}

// A remote tab has no local workspace, so its file tools read and write through the navigator port
// that owns the source host's workspace. The editor uses the same context as a local MCP call, which
// is what puts it in the calling harness's group and carries the source root and identity on save.
async function openRemoteFile(
  managers: Managers, tab: Tab, identity: ToolIdentity, requested: string, toolName: string,
  line: number | undefined, signal: AbortSignal,
): Promise<ToolResult> {
  if (signal.aborted) return { text: FILE_CANCELLED, isError: true };
  // A projected child's tab stands for a process in its own run clone. Until that directory is
  // recorded, and unless the far-side navigator can serve a session rooted there, refuse rather
  // than resolving the call against the caller's workspace the shared entry actually serves.
  const child = managers.remote.projectedChildOf(tab.label);
  if (child !== undefined
    && (child.directory === undefined
      || !navigatorServesRoot(managers.remote.workspaceOf(tab.label), child.directory))) {
    return { text: CHILD_WORKSPACE_UNAVAILABLE, isError: true };
  }
  const tool = remoteFileToolPort(managers, tab.label);
  if (!tool) return { text: REMOTE_UNAVAILABLE, isError: true };
  const target = resolveRemoteFileTarget(tool.root, requested);
  if (!target.ok) return { text: target.reason, isError: true };
  if (toolName === OPEN_TOOL && isMediaFile(target.relative)) {
    return await openRemoteMediaFile(managers, tab, tool, target.relative, signal);
  }
  const refusal: { text?: string } = {};
  const group = tab.group === undefined ? undefined : {
    id: tab.group, name: tabGroupName(tab), color: tab.groupColor,
  };
  const authorization: FileAuthorization = { authorizedRoot: tool.root, sourceId: identity.sourceId };
  const context = fileContext(managers, refusal, authorization, group);
  const state = freshFileNavigatorState(tool.root, tool.port, 'name', tab.remote, tab.label);
  try {
    await openNavigatorFile(managers, state, tab.label, target.relative, 'edit', {
      authorization,
      line,
      note: (text) => { refusal.text = text; },
      open: (file) => {
        if (signal.aborted) { refusal.text = FILE_CANCELLED; return; }
        authorization.localRoot = path.dirname(file);
        const opened = managers.openFile.openResolved(tab.label, file, context, {
          editorOnly: true, line, refuseMissing: toolName === OPEN_TOOL,
        });
        if ((opened === undefined || opened instanceof Promise) && refusal.text === undefined) {
          refusal.text = 'Could not open the file.';
        }
      },
    });
    if (refusal.text !== undefined) return { text: refusal.text, isError: true };
    return { text: `Opened ${path.basename(target.relative)} in Janissary.`, isError: false };
  } catch (error) {
    return { text: errorText(error), isError: true };
  }
}

export function createFileExecutor(managers: Managers): TypedToolExecutor<EditArgs> {
  return async (toolName, args, signal, identity) => {
    if (identity === undefined) return { text: FILE_UNAUTHORIZED, isError: true };
    if (signal.aborted) return { text: FILE_CANCELLED, isError: true };
    const requested = args.path;
    const tab = managers.tab.byLabel(identity.sourceId);
    if (tab?.remote && !tab.workspaceDir && managers.remote.entryOf(tab.label)) {
      return await openRemoteFile(
        managers, tab, identity, requested, toolName,
        toolName === EDIT_TOOL ? args.line : undefined, signal,
      );
    }
    const root = harnessFileRoot({ workspaceDir: tab?.workspaceDir }, managers.tab.launchDir);
    const authorized = authorizeFileTarget(root, requested);
    if (!authorized.ok) {
      if (toolName === OPEN_TOOL) {
        const unresolvable = unresolvableFileTarget(root, requested);
        const refusal = unresolvable === undefined ? undefined : unresolvableMediaRefusal(unresolvable);
        if (refusal !== undefined) return { text: refusal, isError: true };
      }
      return { text: authorized.reason, isError: true };
    }
    if (toolName === OPEN_TOOL && isMediaFile(authorized.path)) {
      const refusal = await openMediaFile(managers, identity.sourceId, authorized.path, signal);
      if (refusal !== undefined) return { text: refusal, isError: true };
      return { text: `Opened ${path.basename(authorized.path)} in Janissary.`, isError: false };
    }
    const target = resolveAuthorizedFileTarget(authorized.path);
    if (!target.ok) return { text: target.reason, isError: true };
    const line = toolName === EDIT_TOOL ? args.line : undefined;
    const group = tab?.group === undefined ? undefined : {
      id: tab.group, name: tabGroupName(tab), color: tab.groupColor,
    };
    const refusal: { text?: string } = {};
    const context = fileContext(
      managers, refusal, { authorizedRoot: root, sourceId: identity.sourceId, localRoot: root }, group,
    );
    const opened = managers.openFile.openResolved(identity.sourceId, target.path, context, {
      editorOnly: true, line, refuseMissing: toolName === OPEN_TOOL,
    });
    if (opened === undefined || opened instanceof Promise) {
      return { text: refusal.text ?? 'Could not open the file.', isError: true };
    }
    return { text: `Opened ${path.basename(target.path)} in Janissary.`, isError: false };
  };
}
