import { useEffect, useRef, type RefObject } from 'react';
import { useLatestRef } from '../shared/useLatestRef';
import type { TabView } from '@shared/protocol';
import type { JanusClient } from '../shared/ws/ws';
import type { DirtyTabHandle } from '../shared/tab/handles';

type Properties = {
  tabs: TabView[];
  activeTab: number;
  tabHandles: RefObject<Map<string, DirtyTabHandle>>;
  client: JanusClient;
  revealDocked: (label: string) => boolean;
  labelRef: RefObject<string>;
  startSave: () => { label: string; generation: number } | undefined;
  isCurrentAttempt: (attempt: { generation: number }) => boolean;
  dismiss: () => void;
};

// The single-tab close: one save-changes dialog for the tab named by `labelRef`, resolved against
// the tab list as it stands when a button is pressed rather than the position it held when the
// dialog opened. A tab arriving or leaving in between shifts every position after it, but a label
// still names the same tab.
export function useCloseSave({
  tabs, activeTab, tabHandles, client, revealDocked, labelRef, startSave, isCurrentAttempt, dismiss,
}: Properties) {
  const tabsRef = useLatestRef(tabs);
  const pendingFocusLabelRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    const label = pendingFocusLabelRef.current;
    if (!label) return;
    if (tabs.every((tab) => tab.label !== label)) {
      pendingFocusLabelRef.current = undefined;
      return;
    }
    if (tabs[activeTab]?.label !== label) return;
    pendingFocusLabelRef.current = undefined;
    const frame = requestAnimationFrame(() => tabHandles.current.get(label)?.focus());
    return () => cancelAnimationFrame(frame);
  }, [activeTab, tabs, tabHandles]);

  // `closeTab` names the tab by label and the server resolves it on receipt, so a tab that is gone
  // by then closes nothing rather than closing whatever took its place.
  const closeTarget = (label: string) => {
    client.send({ method: 'closeTab', params: { label } });
  };

  const revealAndFocusCloseTarget = () => {
    const label = labelRef.current;
    const targetExists = tabsRef.current.some((tab) => tab.label === label);
    const handle = tabHandles.current.get(label);
    if (!targetExists || !handle) return;
    if (revealDocked(label)) {
      handle.focus();
      return;
    }
    if (tabsRef.current[activeTab]?.label === label) {
      handle.focus();
      return;
    }
    pendingFocusLabelRef.current = label;
    client.send({ method: 'focusTab', params: { label } });
  };

  const save = async () => {
    const attempt = startSave();
    if (!attempt) return;
    const handle = tabHandles.current.get(attempt.label);
    if (handle) {
      try {
        await handle.save();
      } catch {
        if (!isCurrentAttempt(attempt)) return;
        // The work is still unsaved (see `DirtyTabHandle`), so the tab stays. This dialog is
        // dismissed rather than held open because it is modal: whatever the surface raised in
        // its place — a save error, an overwrite prompt — is only reachable once it is gone.
        dismiss();
        handle.focus();
        return;
      }
    }
    if (!isCurrentAttempt(attempt)) return;
    dismiss();
    closeTarget(attempt.label);
  };

  const discard = () => {
    const label = labelRef.current;
    dismiss();
    closeTarget(label);
  };

  const cancel = () => {
    dismiss();
    revealAndFocusCloseTarget();
  };

  return { save, discard, cancel };
}
