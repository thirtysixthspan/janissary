import { renderHook } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import type { TabView } from '@shared/protocol';
import type { HarnessTabHandle, QuestionPanelHandle } from './shared/tab/handles';
import { useFocusOnTabSwitch } from './useFocusOnTabSwitch';

function refOf<T>(value: T): React.RefObject<T> {
  return { current: value };
}

function noQuestionPanel() {
  return refOf<QuestionPanelHandle | null>(null);
}

describe('useFocusOnTabSwitch', () => {
  it('focuses the harness handle for the active tab when it has a harness PTY', () => {
    const focus = vi.fn();
    const harnessHandles = refOf(new Map([['pty-1', { focus } as unknown as HarnessTabHandle]]));
    const inputReference = refOf<HTMLTextAreaElement | null>(null);
    const currentRef = refOf<TabView | undefined>({ view: 'harness', harness: { ptyId: 'pty-1' } } as unknown as TabView);

    renderHook(() => useFocusOnTabSwitch(0, currentRef, harnessHandles, inputReference, noQuestionPanel()));

    expect(focus).toHaveBeenCalledTimes(1);
  });

  it('focuses the command line for any other tab', () => {
    const focus = vi.fn();
    const harnessHandles = refOf(new Map<string, HarnessTabHandle>());
    const inputReference = refOf<HTMLTextAreaElement | null>({ focus } as unknown as HTMLTextAreaElement);
    const currentRef = refOf<TabView | undefined>({ view: undefined } as unknown as TabView);

    renderHook(() => useFocusOnTabSwitch(0, currentRef, harnessHandles, inputReference, noQuestionPanel()));

    expect(focus).toHaveBeenCalledTimes(1);
  });

  it('focuses no control for a hidden tab or an absent center selection', () => {
    const terminalFocus = vi.fn();
    const inputFocus = vi.fn();
    const harnessHandles = refOf(new Map([['pty-1', { focus: terminalFocus } as unknown as HarnessTabHandle]]));
    const inputReference = refOf<HTMLTextAreaElement | null>({ focus: inputFocus } as unknown as HTMLTextAreaElement);
    const currentRef = refOf<TabView | undefined>({
      hidden: true, view: 'harness', harness: { ptyId: 'pty-1' },
    } as unknown as TabView);

    const { rerender } = renderHook(
      ({ activeTab }) => useFocusOnTabSwitch(activeTab, currentRef, harnessHandles, inputReference, noQuestionPanel()),
      { initialProps: { activeTab: 0 } },
    );
    currentRef.current = undefined;
    rerender({ activeTab: 1 });

    expect(terminalFocus).not.toHaveBeenCalled();
    expect(inputFocus).not.toHaveBeenCalled();
  });

  it('re-focuses only when activeTab changes', () => {
    const focus = vi.fn();
    const harnessHandles = refOf(new Map<string, HarnessTabHandle>());
    const inputReference = refOf<HTMLTextAreaElement | null>({ focus } as unknown as HTMLTextAreaElement);
    const currentRef = refOf<TabView | undefined>({ view: undefined } as unknown as TabView);

    const { rerender } = renderHook(
      ({ activeTab }) => useFocusOnTabSwitch(activeTab, currentRef, harnessHandles, inputReference, noQuestionPanel()),
      { initialProps: { activeTab: 0 } },
    );
    expect(focus).toHaveBeenCalledTimes(1);

    rerender({ activeTab: 0 });
    expect(focus).toHaveBeenCalledTimes(1);

    rerender({ activeTab: 1 });
    expect(focus).toHaveBeenCalledTimes(2);
  });

  it('focuses the question dialog Cancel button instead when the active tab has a pending question', () => {
    const focus = vi.fn();
    const focusCancel = vi.fn();
    const harnessHandles = refOf(new Map([['pty-1', { focus } as unknown as HarnessTabHandle]]));
    const inputReference = refOf<HTMLTextAreaElement | null>({ focus } as unknown as HTMLTextAreaElement);
    const currentRef = refOf<TabView | undefined>({
      view: 'harness', harness: { ptyId: 'pty-1' }, pendingQuestion: { id: 'q1', tab: 't', kind: 'approve', question: 'Continue?' },
    } as unknown as TabView);
    const questionPanelRef = refOf<QuestionPanelHandle | null>({ focusCancel });

    renderHook(() => useFocusOnTabSwitch(0, currentRef, harnessHandles, inputReference, questionPanelRef));

    expect(focusCancel).toHaveBeenCalledTimes(1);
    expect(focus).not.toHaveBeenCalled();
  });

  it('focuses nothing for a pending choose question so its own form sets focus', () => {
    const focus = vi.fn();
    const focusCancel = vi.fn();
    const harnessHandles = refOf(new Map([['pty-1', { focus } as unknown as HarnessTabHandle]]));
    const inputReference = refOf<HTMLTextAreaElement | null>({ focus } as unknown as HTMLTextAreaElement);
    const currentRef = refOf<TabView | undefined>({
      view: 'harness', harness: { ptyId: 'pty-1' }, pendingQuestion: { id: 'q1', tab: 't', kind: 'choose', question: 'Pick one' },
    } as unknown as TabView);
    const questionPanelRef = refOf<QuestionPanelHandle | null>({ focusCancel });

    renderHook(() => useFocusOnTabSwitch(0, currentRef, harnessHandles, inputReference, questionPanelRef));

    expect(focusCancel).not.toHaveBeenCalled();
    expect(focus).not.toHaveBeenCalled();
  });

  it('focuses nothing for a pending pick question so its own form sets focus', () => {
    const focus = vi.fn();
    const focusCancel = vi.fn();
    const harnessHandles = refOf(new Map([['pty-1', { focus } as unknown as HarnessTabHandle]]));
    const inputReference = refOf<HTMLTextAreaElement | null>({ focus } as unknown as HTMLTextAreaElement);
    const currentRef = refOf<TabView | undefined>({
      view: 'harness', harness: { ptyId: 'pty-1' }, pendingQuestion: { id: 'q1', tab: 't', kind: 'pick', question: 'Which sections?' },
    } as unknown as TabView);
    const questionPanelRef = refOf<QuestionPanelHandle | null>({ focusCancel });

    renderHook(() => useFocusOnTabSwitch(0, currentRef, harnessHandles, inputReference, questionPanelRef));

    expect(focusCancel).not.toHaveBeenCalled();
    expect(focus).not.toHaveBeenCalled();
  });

  it('focuses the question dialog Cancel button for a pending ask question', () => {
    const focus = vi.fn();
    const focusCancel = vi.fn();
    const harnessHandles = refOf(new Map([['pty-1', { focus } as unknown as HarnessTabHandle]]));
    const inputReference = refOf<HTMLTextAreaElement | null>({ focus } as unknown as HTMLTextAreaElement);
    const currentRef = refOf<TabView | undefined>({
      view: 'harness', harness: { ptyId: 'pty-1' }, pendingQuestion: { id: 'q1', tab: 't', kind: 'ask', question: 'Port?' },
    } as unknown as TabView);
    const questionPanelRef = refOf<QuestionPanelHandle | null>({ focusCancel });

    renderHook(() => useFocusOnTabSwitch(0, currentRef, harnessHandles, inputReference, questionPanelRef));

    expect(focusCancel).toHaveBeenCalledTimes(1);
    expect(focus).not.toHaveBeenCalled();
  });

  it('focuses nothing while suppressed and resumes on the next activeTab change after it clears', () => {
    const terminalFocus = vi.fn();
    const inputFocus = vi.fn();
    const focusCancel = vi.fn();
    const harnessHandles = refOf(new Map([
      ['pty-1', { focus: terminalFocus } as unknown as HarnessTabHandle],
      ['pty-2', { focus: terminalFocus } as unknown as HarnessTabHandle],
    ]));
    const inputReference = refOf<HTMLTextAreaElement | null>({ focus: inputFocus } as unknown as HTMLTextAreaElement);
    const questionPanelRef = refOf<QuestionPanelHandle | null>({ focusCancel });
    const suppressRef = refOf(true);
    const currentRef = refOf<TabView | undefined>({
      view: 'harness', harness: { ptyId: 'pty-1' }, pendingQuestion: { id: 'q1', tab: 't', kind: 'approve', question: 'Continue?' },
    } as unknown as TabView);
    const expectFocusCalls = (terminal: number) => {
      expect(terminalFocus).toHaveBeenCalledTimes(terminal);
      expect(inputFocus).not.toHaveBeenCalled();
      expect(focusCancel).not.toHaveBeenCalled();
    };

    const { rerender } = renderHook(
      ({ activeTab }) => useFocusOnTabSwitch(activeTab, currentRef, harnessHandles, inputReference, questionPanelRef, suppressRef),
      { initialProps: { activeTab: 0 } },
    );
    expectFocusCalls(0);

    currentRef.current = { view: undefined } as unknown as TabView;
    rerender({ activeTab: 1 });
    expectFocusCalls(0);

    suppressRef.current = false;
    rerender({ activeTab: 1 });
    expectFocusCalls(0);

    currentRef.current = { view: 'harness', harness: { ptyId: 'pty-2' } } as unknown as TabView;
    rerender({ activeTab: 2 });
    expectFocusCalls(1);
  });

  it('focuses nothing for a pending batch so its own form sets focus', () => {
    const focus = vi.fn();
    const focusCancel = vi.fn();
    const harnessHandles = refOf(new Map([['pty-1', { focus } as unknown as HarnessTabHandle]]));
    const inputReference = refOf<HTMLTextAreaElement | null>({ focus } as unknown as HTMLTextAreaElement);
    const currentRef = refOf<TabView | undefined>({
      view: 'harness', harness: { ptyId: 'pty-1' },
      pendingQuestion: {
        kind: 'batch', id: 'batch-1', tab: 'release',
        questions: [{ id: 'notes', header: 'Notes', kind: 'ask', question: 'Notes?' }],
      },
    } as unknown as TabView);
    const questionPanelRef = refOf<QuestionPanelHandle | null>({ focusCancel });

    renderHook(() => useFocusOnTabSwitch(0, currentRef, harnessHandles, inputReference, questionPanelRef));

    expect(focusCancel).not.toHaveBeenCalled();
    expect(focus).not.toHaveBeenCalled();
  });
});
