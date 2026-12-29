import { useCallback, useEffect, useRef, useState } from 'react';
import { isSaveEditResult } from '@shared/plugins/image/shared';
import { useLatestRef, useTransientValue, type TabPluginClientCapabilities } from '../api';
import {
  activeOperations, applyOperation, outputSize, redoOperation, sameOperations, undoOperation, type ImageOperation,
} from './edit-model';
import { flattenToPng, renderOperations } from './edit-render';
import { useImageEditKeys } from './useImageEditKeys';
import { useImageEditSnapshot } from './useImageEditSnapshot';

// How long the saved-file name stays in the image tab's header after a save.
const CONFIRMATION_MS = 4000;

// The editor's whole state: the operation list with its undo cursor, the decoded source dimensions,
// the save intent, and the dirty handle the host's close guard reads. The canvas is re-rendered from
// the source on every change, so nothing is destructively baked in until Save.
export function useImageEdit(capabilities: TabPluginClientCapabilities) {
  const sourceRef = useRef<HTMLImageElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [saved, showSaved] = useTransientValue<string>(CONFIRMATION_MS);
  const [busy, setBusy] = useState(false);
  const {
    model, sourceSize, savedOperations, updateModel, updateSourceSize, updateSavedOperations,
  } = useImageEditSnapshot(capabilities.tabState);
  const active = activeOperations(model);
  // The operations this tab last wrote, not the cursor position they stood at. Dirty is the distance
  // from that sequence, not from the original: a save leaves the edits on the canvas but settles the
  // unsaved question, and undoing back to the saved sequence makes the tab clean again. A cursor
  // number cannot stand in for the sequence — editing after an undo rewrites the list beneath the
  // same position, which is how a flip applied over an undone save used to read as saved.
  const dirty = !sameOperations(active, savedOperations);
  const dimensions = sourceSize ? outputSize(sourceSize, active) : null;

  const compose = useCallback((): HTMLCanvasElement | null => {
    const source = sourceRef.current;
    if (!source || !sourceSize) return null;
    return renderOperations(source, sourceSize, activeOperations(model));
  }, [model, sourceRef, sourceSize]);

  // Replay onto the visible canvas. The rendered surface is the authority on its own dimensions, so
  // a rotate resizes the element rather than squashing the drawing into the old box.
  useEffect(() => {
    const canvas = canvasRef.current;
    const rendered = compose();
    if (!canvas || !rendered) return;
    canvas.width = rendered.width;
    canvas.height = rendered.height;
    canvas.getContext('2d')?.drawImage(rendered, 0, 0);
  }, [canvasRef, compose]);

  const apply = useCallback((operation: ImageOperation) => {
    updateModel((previous) => applyOperation(previous, operation));
  }, [updateModel]);
  const undo = useCallback(() => { updateModel(undoOperation); }, [updateModel]);
  const redo = useCallback(() => { updateModel(redoOperation); }, [updateModel]);

  // Throws on every outcome that leaves the edits unwritten. The host's close guard closes a tab on
  // a resolved save (see `TabDirtyHandle`), so resolving after a failed write would discard the
  // operation list the user was asked about.
  const save = useCallback(async () => {
    const rendered = compose();
    if (!rendered) throw new Error('No rendered image to save');
    // The sequence this request carries, captured before the await. Recording the latest model on
    // completion instead would mark an edit made while the save was in flight as saved.
    const sent = activeOperations(model);
    setBusy(true);
    try {
      const result = await capabilities.intent<unknown>('save-edit', { dataUrl: flattenToPng(rendered) });
      if (!isSaveEditResult(result)) {
        capabilities.reportFailure('invalid save-edit result');
        throw new Error('invalid save-edit result');
      }
      // The edits stay live and the tab keeps the original's identity, so the user can keep working
      // and save again as the next number — names never chain into `photo.edit-1.edit-1.png`.
      updateSavedOperations(sent);
      showSaved(result.name);
    } finally {
      setBusy(false);
    }
  }, [capabilities, compose, model, showSaved, updateSavedOperations]);

  useImageEditKeys(capabilities.active, undo, redo);

  // Read through refs so the handle can answer for the latest state without the host having to be
  // told about every keystroke — but re-register whenever the dirty answer itself changes, because
  // that is how the tab strip learns to show or drop the unsaved marker.
  const dirtyRef = useLatestRef(dirty);
  const saveRef = useLatestRef(save);

  useEffect(() => {
    const register = capabilities.registerDirtyHandle;
    if (!register) return;
    register({
      isDirty: () => dirtyRef.current,
      save: () => saveRef.current(),
      focus: () => canvasRef.current?.focus(),
    });
  }, [canvasRef, capabilities, dirty, dirtyRef, saveRef]);

  const onSourceLoad = useCallback((element: HTMLImageElement) => {
    updateSourceSize({ width: element.naturalWidth, height: element.naturalHeight });
  }, [updateSourceSize]);

  return {
    sourceRef, canvasRef, model, dimensions, sourceSize, dirty, saved, busy,
    apply, undo, redo, save, onSourceLoad,
  };
}
