import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { EditorView } from '@shared/protocol';
import { SAVE_CONFLICT_CODE } from '@shared/editor/save-conflict';
import type { JanusClient } from '../shared/ws/ws';
import { useLatestRef } from '../shared/useLatestRef';
import { DocumentReads } from './document-reads';
import { toText } from './model';
import type { EditorApi } from './useEditor';
import { useEditorWatchReload } from './useEditorWatchReload';
import { SaveCoordinator } from './save-coordinator';
import { useTransientValue } from '../shared/useTransientValue';

export type EditorFileApi = {
  dirty: boolean;
  loadError: string | null;
  saveError: string | null;
  savedFlash: boolean;
  conflictOpen: boolean;
  save: () => Promise<void>;
  overwrite: () => void;
  dismissConflict: () => void;
};

const SAVED_FLASH_MS = 1500;

const zeroBasedLine = (line: number | undefined) => (line === undefined ? undefined : line - 1);

// The editor tab's file lifecycle: the initial load, save with overwrite-conflict detection, dirty
// tracking against the last-saved text, and the watched external-change reload. Split out of
// `EditorTab.tsx` so the component is left with rendering and input handling, mirroring the other
// hooks in this directory.
export function useEditorFile(client: JanusClient, editor: EditorView, api: EditorApi): EditorFileApi {
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const [savedFlash, flashSaved] = useTransientValue<true>(SAVED_FLASH_MS);
  const [conflictOpen, setConflictOpen] = useState(false);
  const [saves] = useState(() => new SaveCoordinator());
  const [reads] = useState(() => new DocumentReads());
  const latest = useLatestRef({ client, api, editor });
  const { url, name, sync } = editor;
  const setBaseline = useCallback((text: string) => {
    saves.setBaseline(text);
    setLastSaved(text);
  }, [saves]);
  // Set once a watched external change lands while the buffer is dirty; cleared on a successful
  // save. Drives the overwrite-conflict prompt instead of a normal save.
  const conflictPendingRef = useRef(false);

  // Throws on every outcome that leaves the buffer unwritten, on top of showing the error. The
  // shared dirty-handle contract (see `DirtyTabHandle`) says a resolved save means the file is on
  // disk, and the close guard closes the tab on the strength of that. With `expectedHash` the server
  // refuses to replace a file that no longer holds the text the buffer last matched — a change
  // the watcher never delivered — and that refusal raises the overwrite prompt, not an error.
  const writeToDisk = async (text: string, expectedHash?: string) => {
    setSaveError(null);
    const result = await client.saveFile(editor.url, text, expectedHash);
    if (!result.ok && result.code === SAVE_CONFLICT_CODE) {
      conflictPendingRef.current = true;
      setConflictOpen(true);
      throw new Error('Save is waiting on the overwrite confirmation');
    }
    if (!result.ok) {
      const error = result.error ?? 'not connected';
      setSaveError(error);
      throw new Error(error);
    }
    setLastSaved(text);
    conflictPendingRef.current = false;
    flashSaved(true);
  };

  const writeRef = useLatestRef(writeToDisk);
  const queueWrite = (text: string, overwrite = false) => saves.save(
    text, (content, expectedHash) => writeRef.current(content, expectedHash), overwrite,
  );

  const save = async () => {
    const s = api.stateRef.current;
    if (!s) throw new Error('No buffer to save yet');
    if (conflictPendingRef.current) {
      setConflictOpen(true);
      throw new Error('Save is waiting on the overwrite confirmation');
    }
    await queueWrite(toText(s));
  };

  useEffect(() => {
    // A synced tab opens immediately, before its shared workspace clone exists; loading here would
    // fetch a not-yet-real file and get stuck. Wait for `sync` to leave 'provisioning' — the same
    // signal `finishOpenSynced` already flips once the workspace is ready — before fetching.
    if (sync === 'provisioning') return;
    if (latest.current.api.stateRef.current !== null) return;
    // A new file has nothing to read: its path is deliberately one that isn't taken yet, and stays
    // off disk until the first save, so its registered reference answers 404 by design (see
    // `src/open/route.ts`). Fetching it would report a real resource failure for a file the user has
    // not created yet. Start on the empty buffer that first save will write instead.
    if (latest.current.editor.newFile) {
      latest.current.api.load('', zeroBasedLine(latest.current.editor.line));
      setBaseline('');
      return;
    }
    const read = reads.begin();
    const load = async () => {
      try {
        const text = await latest.current.client.readFile(url);
        if (!read.isCurrent()) return;
        const { api: liveApi, editor: liveEditor } = latest.current;
        if (liveApi.stateRef.current === null) liveApi.load(text, zeroBasedLine(liveEditor.line));
        setBaseline(text);
      } catch {
        if (read.isCurrent()) setLoadError(`Failed to load ${name}`);
      }
    };
    void load();
    return read.cancel;
  }, [url, name, sync, latest, reads, setBaseline]);

  const dirty = useMemo(
    () => api.state !== null && lastSaved !== null && toText(api.state) !== lastSaved,
    [api.state, lastSaved],
  );

  useEditorWatchReload({
    mtimeMs: editor.mtimeMs, dirty, conflictPendingRef, api, setBaseline, client, url, initialLine: editor.line, reads,
  });

  return {
    dirty,
    loadError,
    saveError,
    savedFlash: savedFlash !== null,
    conflictOpen,
    save,
    // The overwrite dialog's own button, not a handle call: nothing is awaiting an answer, and a
    // failed write is already on screen as the save error, so the rejection is consumed here.
    overwrite: () => {
      setConflictOpen(false);
      const s = api.stateRef.current;
      if (s) void queueWrite(toText(s), true).catch(() => {});
    },
    dismissConflict: () => { setConflictOpen(false); },
  };
}
