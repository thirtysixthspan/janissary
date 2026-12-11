import type { KeyboardEvent as ReactKeyboardEvent, RefObject } from 'react';

export type ShellBarKeyDeps = {
  blockingOverlayOpen: boolean;
  overlayOwnsCommandBar: boolean;
  onDeleteQueued?: () => void;
  queueOpen: boolean;
  draft: string;
  historyOpen: boolean;
  handleQueueKey: (
    event: { key: string; preventDefault(): void },
    queueOpen: boolean,
    draft: string,
    onDeleteQueued?: () => void,
  ) => boolean;
  handleTerminalCopyKey: (
    event: KeyboardEvent,
    element: HTMLTextAreaElement | null,
    terminalSelection: () => string,
    copyText: (text: string) => void,
  ) => boolean;
  handleShellControlKey: (
    event: { key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; preventDefault(): void },
    element: HTMLTextAreaElement | null,
    copyText: (text: string) => void,
    write: (data: string) => void,
  ) => boolean;
  completion: {
    onPickerKey: (event: ReactKeyboardEvent<HTMLTextAreaElement>) => boolean;
    request: (line: string, cursor: number) => void;
  };
  barOnKeyDown: (event: ReactKeyboardEvent<HTMLTextAreaElement>) => void;
  focusTerminal: () => void;
  setDraft: (value: string) => void;
  setMatches: (matches: string[]) => void;
  inputReference: RefObject<HTMLTextAreaElement | null>;
  terminalSelection: () => string;
  write: (data: string) => void;
  copyText: (text: string) => void;
};

export function handleShellBarKeyDown(deps: ShellBarKeyDeps, event: ReactKeyboardEvent<HTMLTextAreaElement>): void {
  if (deps.blockingOverlayOpen) return;
  if (event.key === 'Tab' && event.shiftKey) {
    event.preventDefault();
    event.stopPropagation();
    deps.focusTerminal();
    return;
  }
  if (deps.handleQueueKey(event, deps.queueOpen, deps.draft, deps.onDeleteQueued)) return;
  if (deps.overlayOwnsCommandBar) return;
  // The history popup is modal over the bar while it is open, exactly as the tab's own history
  // picker is: its window listener owns Up, Down, Return and Escape. Handling them here as well would
  // mean one ArrowUp both moved its selection and rewrote the bar, since the bar's recall walks the
  // very lines the popup lists.
  if (deps.historyOpen) return;
  if (deps.completion.onPickerKey(event)) return;
  if (event.key === 'Escape' && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && deps.draft) {
    event.preventDefault();
    event.stopPropagation();
    deps.setDraft('');
    deps.setMatches([]);
    return;
  }
  if (deps.handleTerminalCopyKey(event.nativeEvent, deps.inputReference.current, deps.terminalSelection, deps.copyText)) return;
  // The shell's own control keys, before the baseline keymap: that one returns early on any held
  // modifier, so without this they would reach the window handler and be lost.
  if (deps.handleShellControlKey(event, deps.inputReference.current, deps.copyText, deps.write)) return;
  if (event.key === 'Tab') {
    event.preventDefault();
    deps.completion.request(deps.draft, deps.inputReference.current?.selectionStart ?? deps.draft.length);
    return;
  }
  deps.barOnKeyDown(event);
}
