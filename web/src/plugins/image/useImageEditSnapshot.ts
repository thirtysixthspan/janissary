import { useCallback, useEffect, useRef, useState } from 'react';
import type { TabPluginState } from '../api';
import { emptyEditModel, type EditModel, type ImageOperation, type Size } from './edit-model';

const EDIT_STATE_KEY = 'image-edit';

type ImageEditSnapshot = {
  model: EditModel;
  sourceSize: Size | null;
  savedOperations: readonly ImageOperation[];
};

const EMPTY_SNAPSHOT: ImageEditSnapshot = {
  model: emptyEditModel,
  sourceSize: null,
  savedOperations: [],
};

// The stored part of the editor: the edit model, the source size and the operations last saved, each
// held in React state and copied to the host's tab state so they survive the body being remounted.
// Every change goes through one of the returned functions, which keep the copies in step.
export function useImageEditSnapshot(tabState: TabPluginState | undefined) {
  const [initialSnapshot] = useState(
    () => tabState?.get<ImageEditSnapshot>(EDIT_STATE_KEY) ?? EMPTY_SNAPSHOT,
  );
  const snapshotRef = useRef(initialSnapshot);
  const modelRef = useRef(initialSnapshot.model);
  const savedOperationsRef = useRef(initialSnapshot.savedOperations);
  const [model, setModel] = useState(initialSnapshot.model);
  const [sourceSize, setSourceSize] = useState<Size | null>(initialSnapshot.sourceSize);
  const [savedOperations, setSavedOperations] = useState<readonly ImageOperation[]>(initialSnapshot.savedOperations);

  const writeSnapshot = useCallback((update: Partial<ImageEditSnapshot>) => {
    const current = tabState?.get<ImageEditSnapshot>(EDIT_STATE_KEY) ?? snapshotRef.current;
    const next = { ...current, ...update };
    snapshotRef.current = next;
    tabState?.set(EDIT_STATE_KEY, next);
  }, [tabState]);

  useEffect(() => {
    const syncSnapshot = () => {
      const snapshot = tabState?.get<ImageEditSnapshot>(EDIT_STATE_KEY);
      if (!snapshot) return;
      snapshotRef.current = snapshot;
      if (snapshot.savedOperations === savedOperationsRef.current) return;
      savedOperationsRef.current = snapshot.savedOperations;
      setSavedOperations(snapshot.savedOperations);
    };
    const unsubscribe = tabState?.subscribe?.(syncSnapshot);
    syncSnapshot();
    return unsubscribe;
  }, [tabState]);

  const updateModel = useCallback((update: (previous: EditModel) => EditModel) => {
    const next = update(modelRef.current);
    modelRef.current = next;
    setModel(next);
    writeSnapshot({ model: next });
  }, [writeSnapshot]);

  const updateSourceSize = useCallback((size: Size) => {
    setSourceSize(size);
    writeSnapshot({ sourceSize: size });
  }, [writeSnapshot]);

  // Stores the array it is given, never a copy: the subscription above compares by identity.
  const updateSavedOperations = useCallback((operations: readonly ImageOperation[]) => {
    writeSnapshot({ savedOperations: operations });
    savedOperationsRef.current = operations;
    setSavedOperations(operations);
  }, [writeSnapshot]);

  return { model, sourceSize, savedOperations, updateModel, updateSourceSize, updateSavedOperations };
}
