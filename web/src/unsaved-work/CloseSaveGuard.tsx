import React, { useEffect, useRef } from 'react';
import { useLatestRef } from '../shared/useLatestRef';
import type { TabView } from '@shared/protocol';
import type { JanusClient } from '../shared/ws/ws';
import type { DirtyTabHandle } from '../shared/tab/handles';
import { useSaveConfirm } from './useSaveConfirm';
import { useQuitWalk } from './useQuitWalk';
import { useCloseSave } from './useCloseSave';
import { SaveChangesDialog } from './SaveChangesDialog';

type Properties = {
  tabs: TabView[];
  activeTab?: number;
  tabHandles: React.RefObject<Map<string, DirtyTabHandle>>;
  client: JanusClient;
  guardRef: React.RefObject<((index: number) => boolean) | null>;
  quitWalkRef?: React.RefObject<(() => boolean) | null>;
  saveWalkOpenRef?: React.RefObject<boolean>;
  onQuit?: () => void;
  revealDocked?: (label: string) => boolean;
};

const noQuit = () => {};
const nothingDocked = () => false;

export function CloseSaveGuard({
  tabs, activeTab = 0, tabHandles, client, guardRef,
  quitWalkRef, saveWalkOpenRef, onQuit = noQuit, revealDocked = nothingDocked,
}: Properties) {
  const {
    request, saveConfirmOpen, openClose, dismiss, labelRef, saving, startSave, isCurrentAttempt,
    openQuitWalk, advanceQuitWalk, select,
  } = useSaveConfirm();
  const localWalkOpenRef = useRef(false);
  const effectiveWalkOpenRef = saveWalkOpenRef ?? localWalkOpenRef;
  const tabsRef = useLatestRef(tabs);

  const { start: startQuitWalk, save, discard, cancel, title } = useQuitWalk({
    tabs, tabHandles, client, onQuit, revealDocked, saveWalkOpenRef: effectiveWalkOpenRef,
    request, startSave, isCurrentAttempt, openQuitWalk, advanceQuitWalk, dismiss,
  });

  const { save: closeSave, discard: closeDiscard, cancel: closeCancel } = useCloseSave({
    tabs, activeTab, tabHandles, client, revealDocked, labelRef, startSave, isCurrentAttempt, dismiss,
  });

  useEffect(() => {
    guardRef.current = (index: number) => {
      const tab = tabsRef.current[index];
      if (!tab) return false;
      const handle = tabHandles.current.get(tab.label);
      if (handle?.isDirty()) {
        effectiveWalkOpenRef.current = false;
        openClose(tab.label);
        return true;
      }
      return false;
    };
    return () => { guardRef.current = null; };
  }, [tabHandles, openClose, guardRef, effectiveWalkOpenRef, tabsRef]);

  useEffect(() => {
    if (!quitWalkRef) return;
    quitWalkRef.current = startQuitWalk;
    return () => { quitWalkRef.current = null; };
  }, [quitWalkRef, startQuitWalk]);

  if (!saveConfirmOpen || request === null) return null;

  if (request.kind === 'quit') {
    return (
      <SaveChangesDialog
        key={request.label}
        title={title}
        selected={request.selection}
        onSelect={select}
        className="save-walk-dialog"
        saving={saving}
        onSave={save}
        onDiscard={discard}
        onCancel={cancel}
      />
    );
  }

  return (
    <SaveChangesDialog
      saving={saving}
      onSave={closeSave}
      onDiscard={closeDiscard}
      onCancel={closeCancel}
    />
  );
}
