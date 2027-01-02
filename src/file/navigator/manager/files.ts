import { utimesSync } from 'node:fs';
import path from 'node:path';
import type { Managers } from '../../../managers.js';
import { notify } from '../../../notifications/index.js';
import { settleInBackground } from '../../../background.js';
import type { FileOpenerChoice } from '../../../protocol.js';
import { mapMaybe, type MaybePromise } from '../../../maybe-promise.js';
import {
  cachedRemoteCopyMatches, materializeRemoteFile, rememberRemoteFile, remoteCacheFilePath,
} from '../remote/file-cache.js';
import { editorSizeRefusal } from '../../../openers/editor.js';
import { isMediaFile } from '../../../mcp/file/media.js';
import { findOpenEditor } from '../../../tab/open-editor-tab.js';
import { remoteCacheOwner } from '../../../remote/attach.js';
import { ENDED_REASON } from '../remote/port/requests.js';
import type { FilesTabState } from '../state.js';

export type NavigatorFileOptions = {
  // The source-host root and calling identity a file-tool editor carries into later saves.
  authorization?: { authorizedRoot: string; sourceId: string };
  line?: number;
  // A caller that must answer with the refusal instead of notifying a tab takes it here.
  note?: (text: string) => void;
  // A caller with its own open context supplies it; navigator rows keep the ordinary gesture.
  open?: (file: string) => void;
};

type AcceptedRemoteFile =
  | { kind: 'cached'; file: string }
  | { kind: 'content'; content: Uint8Array; modified: number | undefined };

// The size comes from the source host, so the ceiling can refuse before a body crosses the channel.
// A host that cannot stat reports no size and leaves the check to the source-side read. A reusable
// cached copy whose size and modification time still match the source answers from the cache alone,
// so the file the caller is about to open is neither transferred nor rewritten.
async function readAcceptedRemoteFile(
  managers: Managers, filesystem: FilesTabState['filesystem'], root: string, relPath: string, label: string,
  reusableFile: string | undefined, note?: (text: string) => void,
): Promise<AcceptedRemoteFile | undefined> {
  const rows = await filesystem.statRows(root, [relPath]);
  const row = rows[relPath];
  const size = row?.size;
  const refusal = size === undefined ? undefined : editorSizeRefusal(path.basename(relPath), size);
  if (refusal !== undefined) {
    if (note) note(refusal);
    else notify(managers, 'file-operation', label, refusal);
    return undefined;
  }
  if (reusableFile !== undefined && row && cachedRemoteCopyMatches(reusableFile, row.size, row.modified)) {
    return { kind: 'cached', file: reusableFile };
  }
  const content = await filesystem.readFile(root, relPath);
  return { kind: 'content', content, modified: row?.modified };
}

export function openNavigatorFile(
  managers: Managers, state: FilesTabState, label: string, relPath: string,
  command: FileOpenerChoice['command'], options: NavigatorFileOptions = {},
): MaybePromise<void> {
  const { remote, root, filesystem } = state;
  if (!remote) {
    openMaterialized(managers, label, path.resolve(state.root, relPath), command);
    return;
  }
  if (command === 'open external') {
    notify(managers, 'file-operation', label, 'Remote files cannot be opened externally. Edit or open the file in a tab instead.');
    return;
  }
  const entry = managers.remote.entryOf(state.ownerLabel ?? label);
  const owner = entry && remoteCacheOwner(entry);
  if (!owner) throw new Error('The remote workspace is not ready yet.');
  const cached = remoteCacheFilePath(owner, root, relPath);
  const candidate = cached === undefined ? undefined : findOpenEditor(managers.tab.tabs, cached);
  const existing = candidate !== undefined && !candidate.editor.newFile ? candidate : undefined;
  if (existing) {
    // No new reference is registered, so the dedupe branch must not release the one the editor
    // already holds; its URL is what later saves resolve through. A line-less call clears the old
    // one so a focus does not move the cursor again.
    if (entry.closed) options.note?.(ENDED_REASON);
    else managers.tab.openEditorTab({
      ...existing.editor, ...options.authorization, url: '', line: options.line,
    });
    return;
  }
  const mediaOpen = command === 'open' && isMediaFile(relPath);
  return mapMaybe(
    readAcceptedRemoteFile(managers, filesystem, root, relPath, label, mediaOpen ? cached : undefined, options.note),
    (accepted) => {
      if (entry.closed) { options.note?.(ENDED_REASON); return; }
      if (accepted === undefined) return;
      if (accepted.kind === 'cached') {
        rememberRemoteFile(owner, root, relPath, { filesystem, root, relPath, label, ...options.authorization });
        if (options.open) options.open(accepted.file);
        else openMaterialized(managers, label, accepted.file, command);
        return;
      }
      const file = materializeRemoteFile(
        owner, relPath, accepted.content,
        { filesystem, root, relPath, label, ...options.authorization },
      );
      if (mediaOpen && accepted.modified !== undefined) {
        const modified = new Date(Math.round(accepted.modified));
        utimesSync(file, modified, modified);
      }
      if (options.open) options.open(file);
      else openMaterialized(managers, label, file, command);
    },
  );
}

export function createNavigatorFile(
  managers: Managers, state: FilesTabState, label: string, destination: string,
): MaybePromise<void> {
  const { remote, root, filesystem } = state;
  const entry = remote ? managers.remote.entryOf(state.ownerLabel ?? label) : undefined;
  const owner = entry && remoteCacheOwner(entry);
  return mapMaybe(filesystem.createFile(root, destination), (result) => {
    if (!result.ok) { notify(managers, 'file-operation', label, result.reason); return; }
    if (!remote) {
      settleInBackground(Promise.resolve(openNavigatorFile(managers, state, label, result.value.path, 'edit')));
      return;
    }
    if (!owner) throw new Error('The remote workspace is not ready yet.');
    const file = materializeRemoteFile(
      owner, result.value.path, new Uint8Array(),
      { filesystem, root, relPath: result.value.path, label },
    );
    const opened = managers.openFile.edit(`edit ${file}`, file, label);
    const tab = opened && managers.tab.tabs.find((candidate) => candidate.label === opened.label);
    if (tab?.editor) tab.editor = { ...tab.editor, newFile: true };
  });
}

export function createNavigatorDirectory(
  managers: Managers, state: FilesTabState, label: string, destination: string, rebuild: () => void,
): MaybePromise<string | undefined> {
  return mapMaybe(state.filesystem.createDirectory(state.root, destination), (result) => {
    if (!result.ok) { notify(managers, 'file-operation', label, result.reason); return; }
    rebuild();
    return result.value.path;
  });
}

function openMaterialized(
  managers: Managers, label: string, file: string, command: FileOpenerChoice['command'],
): void {
  if (command === 'edit') { managers.openFile.edit(`edit ${file}`, file, label); return; }
  if (command === 'edit text') { managers.openFile.editAsText(file, label); return; }
  settleInBackground(managers.openFile.run(`${command} ${file}`, label));
}
