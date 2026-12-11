import type React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { handleShellBarKeyDown, type ShellBarKeyDeps } from './shell-bar-keys';

function makeEvent(overrides: Partial<{
  key: string;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}> = {}) {
  return {
    key: 'a',
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    nativeEvent: new KeyboardEvent('keydown', { cancelable: true }),
    preventDefault: vi.fn(),
    stopPropagation: vi.fn(),
    ...overrides,
  } as unknown as React.KeyboardEvent<HTMLTextAreaElement>;
}

function makeDeps() {
  const handleQueueKey = vi.fn(() => false);
  const handleTerminalCopyKey = vi.fn(() => false);
  const handleShellControlKey = vi.fn(() => false);
  const onPickerKey = vi.fn(() => false);
  const request = vi.fn();
  const barOnKeyDown = vi.fn();
  const focusTerminal = vi.fn();
  const setDraft = vi.fn();
  const setMatches = vi.fn();
  const onDeleteQueued = vi.fn();
  const terminalSelection = vi.fn(() => '');
  const write = vi.fn();
  const copyText = vi.fn();
  const input = { selectionStart: 2, selectionEnd: 2, value: 'ls' } as unknown as HTMLTextAreaElement;
  const deps: ShellBarKeyDeps = {
    blockingOverlayOpen: false,
    overlayOwnsCommandBar: false,
    onDeleteQueued,
    queueOpen: false,
    draft: 'ls',
    historyOpen: false,
    handleQueueKey,
    handleTerminalCopyKey,
    handleShellControlKey,
    completion: { onPickerKey, request },
    barOnKeyDown,
    focusTerminal,
    setDraft,
    setMatches,
    inputReference: { current: input },
    terminalSelection,
    write,
    copyText,
  };
  return {
    deps, handleQueueKey, handleTerminalCopyKey, handleShellControlKey, onPickerKey, request,
    barOnKeyDown, focusTerminal, setDraft, setMatches, onDeleteQueued, terminalSelection, write, copyText, input,
  };
}

describe('handleShellBarKeyDown', () => {
  it('does nothing while a blocking overlay is open', () => {
    const made = makeDeps();
    made.deps.blockingOverlayOpen = true;
    const event = makeEvent({ key: 'Tab', shiftKey: true });

    handleShellBarKeyDown(made.deps, event);

    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(made.focusTerminal).not.toHaveBeenCalled();
    expect(made.handleQueueKey).not.toHaveBeenCalled();
    expect(made.onPickerKey).not.toHaveBeenCalled();
    expect(made.barOnKeyDown).not.toHaveBeenCalled();
  });

  it('moves focus to the terminal on Shift+Tab before any other probe', () => {
    const made = makeDeps();
    const event = makeEvent({ key: 'Tab', shiftKey: true });

    handleShellBarKeyDown(made.deps, event);

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(event.stopPropagation).toHaveBeenCalledOnce();
    expect(made.focusTerminal).toHaveBeenCalledOnce();
    expect(made.handleQueueKey).not.toHaveBeenCalled();
    expect(made.onPickerKey).not.toHaveBeenCalled();
    expect(made.barOnKeyDown).not.toHaveBeenCalled();
  });

  it('returns when the queue key is handled, before the overlay and picker probes', () => {
    const made = makeDeps();
    made.deps.queueOpen = true;
    made.deps.overlayOwnsCommandBar = true;
    made.deps.historyOpen = true;
    made.handleQueueKey.mockReturnValue(true);
    const event = makeEvent({ key: 'Enter' });

    handleShellBarKeyDown(made.deps, event);

    expect(made.handleQueueKey).toHaveBeenCalledWith(event, true, 'ls', made.onDeleteQueued);
    expect(made.onPickerKey).not.toHaveBeenCalled();
    expect(made.handleTerminalCopyKey).not.toHaveBeenCalled();
    expect(made.handleShellControlKey).not.toHaveBeenCalled();
    expect(made.barOnKeyDown).not.toHaveBeenCalled();
  });

  it('returns when an overlay owns the command bar, after the queue probe', () => {
    const made = makeDeps();
    made.deps.overlayOwnsCommandBar = true;
    const event = makeEvent({ key: 'Tab' });

    handleShellBarKeyDown(made.deps, event);

    expect(made.handleQueueKey).toHaveBeenCalledOnce();
    expect(made.onPickerKey).not.toHaveBeenCalled();
    expect(made.request).not.toHaveBeenCalled();
    expect(made.barOnKeyDown).not.toHaveBeenCalled();
  });

  it('returns while the history popup is open, leaving the picker and baseline untouched', () => {
    const made = makeDeps();
    made.deps.historyOpen = true;
    const event = makeEvent({ key: 'ArrowUp' });

    handleShellBarKeyDown(made.deps, event);

    expect(made.handleQueueKey).toHaveBeenCalledOnce();
    expect(made.onPickerKey).not.toHaveBeenCalled();
    expect(made.handleTerminalCopyKey).not.toHaveBeenCalled();
    expect(made.handleShellControlKey).not.toHaveBeenCalled();
    expect(made.barOnKeyDown).not.toHaveBeenCalled();
  });

  it('returns when the completion picker takes the key, before Escape clears the draft', () => {
    const made = makeDeps();
    made.onPickerKey.mockReturnValue(true);
    const event = makeEvent({ key: 'Escape' });

    handleShellBarKeyDown(made.deps, event);

    expect(made.onPickerKey).toHaveBeenCalledWith(event);
    expect(made.setDraft).not.toHaveBeenCalled();
    expect(made.setMatches).not.toHaveBeenCalled();
    expect(made.handleTerminalCopyKey).not.toHaveBeenCalled();
    expect(made.handleShellControlKey).not.toHaveBeenCalled();
    expect(made.barOnKeyDown).not.toHaveBeenCalled();
  });

  it('clears a nonempty draft on a bare Escape, before the copy and control probes', () => {
    const made = makeDeps();
    made.deps.draft = 'git status';
    const event = makeEvent({ key: 'Escape' });

    handleShellBarKeyDown(made.deps, event);

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(event.stopPropagation).toHaveBeenCalledOnce();
    expect(made.setDraft).toHaveBeenCalledWith('');
    expect(made.setMatches).toHaveBeenCalledWith([]);
    expect(made.handleTerminalCopyKey).not.toHaveBeenCalled();
    expect(made.handleShellControlKey).not.toHaveBeenCalled();
    expect(made.barOnKeyDown).not.toHaveBeenCalled();
  });

  it('falls through on a bare Escape with an empty draft', () => {
    const made = makeDeps();
    made.deps.draft = '';
    const event = makeEvent({ key: 'Escape' });

    handleShellBarKeyDown(made.deps, event);

    expect(made.setDraft).not.toHaveBeenCalled();
    expect(made.setMatches).not.toHaveBeenCalled();
    expect(made.handleTerminalCopyKey).toHaveBeenCalledOnce();
    expect(made.handleShellControlKey).toHaveBeenCalledOnce();
    expect(made.barOnKeyDown).toHaveBeenCalledWith(event);
  });

  it('returns when the terminal copy key is handled, before the control and baseline probes', () => {
    const made = makeDeps();
    made.handleTerminalCopyKey.mockReturnValue(true);
    const event = makeEvent({ key: 'c', ctrlKey: true });

    handleShellBarKeyDown(made.deps, event);

    expect(made.handleTerminalCopyKey).toHaveBeenCalledWith(
      event.nativeEvent, made.input, made.terminalSelection, made.copyText,
    );
    expect(made.handleShellControlKey).not.toHaveBeenCalled();
    expect(made.barOnKeyDown).not.toHaveBeenCalled();
  });

  it('returns when a shell control key is handled, before Tab completion and the baseline', () => {
    const made = makeDeps();
    made.handleShellControlKey.mockReturnValue(true);
    const event = makeEvent({ key: 'c', ctrlKey: true });

    handleShellBarKeyDown(made.deps, event);

    expect(made.handleShellControlKey).toHaveBeenCalledWith(event, made.input, made.copyText, made.write);
    expect(made.request).not.toHaveBeenCalled();
    expect(made.barOnKeyDown).not.toHaveBeenCalled();
  });

  it('requests completion on Tab at the caret, without stopping propagation or reaching the baseline', () => {
    const made = makeDeps();
    const event = makeEvent({ key: 'Tab' });

    handleShellBarKeyDown(made.deps, event);

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(event.stopPropagation).not.toHaveBeenCalled();
    expect(made.request).toHaveBeenCalledWith('ls', 2);
    expect(made.barOnKeyDown).not.toHaveBeenCalled();
  });

  it('requests completion on Tab at the end of the draft when there is no input element', () => {
    const made = makeDeps();
    made.deps.inputReference = { current: null };
    const event = makeEvent({ key: 'Tab' });

    handleShellBarKeyDown(made.deps, event);

    expect(made.request).toHaveBeenCalledWith('ls', 2);
    expect(made.barOnKeyDown).not.toHaveBeenCalled();
  });

  it('reaches the baseline handler only after every probe declines', () => {
    const made = makeDeps();
    const event = makeEvent({ key: 'ArrowUp' });

    handleShellBarKeyDown(made.deps, event);

    expect(made.handleQueueKey).toHaveBeenCalledWith(event, false, 'ls', made.onDeleteQueued);
    expect(made.onPickerKey).toHaveBeenCalledWith(event);
    expect(made.handleTerminalCopyKey).toHaveBeenCalledWith(
      event.nativeEvent, made.input, made.terminalSelection, made.copyText,
    );
    expect(made.handleShellControlKey).toHaveBeenCalledWith(event, made.input, made.copyText, made.write);
    expect(made.request).not.toHaveBeenCalled();
    expect(made.focusTerminal).not.toHaveBeenCalled();
    expect(made.barOnKeyDown).toHaveBeenCalledWith(event);
  });
});
