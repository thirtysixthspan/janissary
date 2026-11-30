import { useEffect } from 'react';
import type React from 'react';
import type { TabView } from '@shared/protocol';
import type { HarnessTabHandle, QuestionPanelHandle } from './shared/tab/handles';

// Focuses the harness/shell PTY tab's terminal, or the command line for everything else — the
// center section's "visible tab" target, shared by tab-switch and by section navigation
// (`useSectionNav`) landing focus back on center.
export function focusCenterVisibleTab(
  currentTab: TabView | undefined,
  harnessHandles: React.RefObject<Map<string, HarnessTabHandle>>,
  inputReference: React.RefObject<HTMLTextAreaElement | null>,
): void {
  if (!currentTab || currentTab.hidden || currentTab.dock) return;
  const harnessPtyId = currentTab?.view === 'harness' ? currentTab.harness?.ptyId : undefined;
  if (harnessPtyId) harnessHandles.current.get(harnessPtyId)?.focus();
  else inputReference.current?.focus();
}

// Switching tabs: a tab with a pending question focuses its dialog's Cancel button; harness/shell
// PTY tabs focus the terminal; everything else focuses the command line.
// While `suppressRef` is true (the quit walk's dialog is open), a tab switch focuses nothing.
export function useFocusOnTabSwitch(
  activeTab: number,
  currentRef: React.RefObject<TabView | undefined>,
  harnessHandles: React.RefObject<Map<string, HarnessTabHandle>>,
  inputReference: React.RefObject<HTMLTextAreaElement | null>,
  questionPanelRef: React.RefObject<QuestionPanelHandle | null>,
  suppressRef?: React.RefObject<boolean>,
) {
  useEffect(() => {
    if (suppressRef?.current) return;
    if (currentRef.current?.hidden || currentRef.current?.dock) return;
    const pending = currentRef.current?.pendingQuestion ?? currentRef.current?.pendingBatch;
    if (pending) {
      if (pending.kind !== 'choose' && pending.kind !== 'pick' && pending.kind !== 'batch') questionPanelRef.current?.focusCancel();
      return;
    }
    focusCenterVisibleTab(currentRef.current, harnessHandles, inputReference);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refs and focus helper are stable; activeTab is the trigger
  }, [activeTab]);
}
