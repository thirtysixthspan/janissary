import { renderHook } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, describe, it, expect, vi } from 'vitest';
import type { TabView } from '@shared/protocol';
import { useDialogKeyboard } from './shared/useDialogKeyboard';
import { getPresentSections, resolveCurrentSection, useSectionNav } from './useSectionNav';
import { keyboardCaptured, type OverlayOpenState } from './pickers/overlay-registry';
import { openContributedOverlay, registerContributedOverlay } from './shared/contributed-overlays';

function makeTab(overrides: Partial<TabView> = {}): TabView {
  return {
    label: 'janus', number: 1, dotColor: '#fff', group: 0, groupColor: '#000',
    busy: false, hasUnread: false, cwd: '/tmp', connections: [], schedule: [],
    bufferLines: [], cmdHistory: [], commandQueue: [],
    ...overrides,
  } as TabView;
}

function renderSectionNav(tabs: TabView[], focusCenter: () => void, captured = false) {
  return renderHook(() => {
    const keyboardCapturedRef = useRef({
      get current(): boolean { return captured || keyboardCaptured(NO_OVERLAYS); },
    }).current;
    return useSectionNav(tabs, focusCenter, keyboardCapturedRef);
  });
}

const NO_OVERLAYS: OverlayOpenState = {
  syntaxTheme: false, appTheme: false, quickOpen: false, tabNav: false,
  history: false, queue: false, task: false, profile: false,
};
const registrations: (() => void)[] = [];
afterEach(() => { while (registrations.length > 0) registrations.pop()?.(); });

describe('getPresentSections', () => {
  it('yields every section, in order, for a full layout', () => {
    const tabs = [
      makeTab({ dock: 'left' }),
      makeTab({ dock: 'right', label: 'right' }),
      makeTab({ view: 'monitor', label: 'monitor' }),
    ];
    expect(getPresentSections(tabs)).toEqual(['left', 'center', 'right', 'reporting']);
  });

  it('always includes center and skips absent sidebars/reporting', () => {
    expect(getPresentSections([makeTab()])).toEqual(['center']);
  });

  it('does not create sidebar or reporting sections for hidden records', () => {
    expect(getPresentSections([
      makeTab({ label: 'system-left', dock: 'left', hidden: true }),
      makeTab({ label: 'system-report', view: 'monitor', hidden: true }),
      makeTab({ label: 'system-right', dock: 'right', hidden: true }),
    ])).toEqual(['center']);
  });
});

describe('resolveCurrentSection', () => {
  it('returns center when nothing is focused', () => {
    expect(resolveCurrentSection(null)).toBe('center');
  });

  it('returns the reporting section, not the enclosing center, for an element nested inside it', () => {
    document.body.innerHTML = '<div class="app-center"><div class="reporting-section"><button id="target"></button></div></div>';
    const target = document.querySelector('#target');
    expect(resolveCurrentSection(target)).toBe('reporting');
  });

  it('resolves a sidebar element to its side', () => {
    document.body.innerHTML = '<div class="sidebar-left"><button id="target"></button></div>';
    const target = document.querySelector('#target');
    expect(resolveCurrentSection(target)).toBe('left');
  });
});

describe('useSectionNav', () => {
  it('Shift+Tab focuses the next present section and prevents default', () => {
    document.body.innerHTML = '<div class="app-center"></div><div class="reporting-section"><div class="reporting-body" tabindex="0" id="reporting-target"></div></div>';
    const tabs = [makeTab({ view: 'monitor' })];
    const focusCenter = vi.fn();
    renderSectionNav(tabs, focusCenter);

    const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
    document.dispatchEvent(event);

    expect(document.activeElement).toBe(document.querySelector('#reporting-target'));
    expect(event.defaultPrevented).toBe(true);
  });

  it('ignores bare Tab', () => {
    document.body.innerHTML = '<div class="app-center"></div>';
    const focusCenter = vi.fn();
    renderSectionNav([makeTab()], focusCenter);

    const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    document.dispatchEvent(event);

    expect(focusCenter).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });

  it('ignores Ctrl+Tab and Shift+Ctrl+Tab', () => {
    document.body.innerHTML = '<div class="app-center"></div>';
    const focusCenter = vi.fn();
    renderSectionNav([makeTab()], focusCenter);

    const ctrlEvent = new KeyboardEvent('keydown', { key: 'Tab', ctrlKey: true, bubbles: true, cancelable: true });
    document.dispatchEvent(ctrlEvent);
    const shiftCtrlEvent = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, ctrlKey: true, bubbles: true, cancelable: true });
    document.dispatchEvent(shiftCtrlEvent);

    expect(focusCenter).not.toHaveBeenCalled();
  });

  it('focusing a sidebar via section nav does not emit any client RPC', () => {
    document.body.innerHTML = '<div class="app-center"></div><div class="sidebar-left"><div class="files-tab" tabindex="0" id="files-target"></div></div>';
    const tabs = [makeTab({ dock: 'left', view: 'files' })];
    const focusCenter = vi.fn();
    renderSectionNav(tabs, focusCenter);

    const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
    document.dispatchEvent(event);

    expect(document.activeElement).toBe(document.querySelector('#files-target'));
    expect(focusCenter).not.toHaveBeenCalled();
  });

  it('does nothing while a dialog built on useDialogKeyboard is open', () => {
    document.body.innerHTML = '<div class="app-center"></div><div class="sidebar-left"><div class="files-tab" tabindex="0" id="files-target"></div></div>';
    const tabs = [makeTab({ dock: 'left', view: 'files' })];
    const focusCenter = vi.fn();
    renderSectionNav(tabs, focusCenter);
    renderHook(() => { useDialogKeyboard(useRef<HTMLDivElement>(null), { escape: vi.fn() }); });

    const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
    document.dispatchEvent(event);

    expect(document.activeElement).not.toBe(document.querySelector('#files-target'));
    expect(focusCenter).not.toHaveBeenCalled();
  });

  it('does nothing while a contributed overlay is open', () => {
    document.body.innerHTML = '<div class="app-center"></div><div class="sidebar-left"><div class="files-tab" tabindex="0" id="files-target"></div></div>';
    registrations.push(registerContributedOverlay({
      name: 'clipboard-history', claimsCommandBar: true, render: () => null, onKey: () => {}, onOpen: () => {},
    }));
    openContributedOverlay('clipboard-history', null);
    const focusCenter = vi.fn();
    renderSectionNav([makeTab({ dock: 'left', view: 'files' })], focusCenter, keyboardCaptured(NO_OVERLAYS));

    const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
    document.dispatchEvent(event);

    expect(document.activeElement).not.toBe(document.querySelector('#files-target'));
    expect(focusCenter).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });

  it('leaves Shift+Tab to an element that claims the chord', () => {
    document.body.innerHTML = '<div class="app-center"><textarea data-claims-shift-tab id="buffer"></textarea></div>';
    const focusCenter = vi.fn();
    renderSectionNav([makeTab()], focusCenter);

    const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
    document.querySelector('#buffer')!.dispatchEvent(event);

    expect(focusCenter).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });

  it('leaves Shift+Tab to an element inside one that claims the chord', () => {
    document.body.innerHTML = '<div class="app-center"><div data-claims-shift-tab><button id="inner"></button></div></div>';
    const focusCenter = vi.fn();
    renderSectionNav([makeTab()], focusCenter);

    const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
    document.querySelector('#inner')!.dispatchEvent(event);

    expect(focusCenter).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });

  it('falls back to center when the focused section is not present', () => {
    document.body.innerHTML = '<div class="app-center"></div><div class="sidebar-left"><div class="files-tab" tabindex="0" id="files-target"></div></div><div class="reporting-section"><div class="reporting-body" tabindex="0" id="reporting-target"></div></div>';
    const tabs = [makeTab({ dock: 'left', view: 'files' })];
    const focusCenter = vi.fn();
    renderSectionNav(tabs, focusCenter);
    document.querySelector<HTMLElement>('#reporting-target')?.focus();

    const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
    document.dispatchEvent(event);

    expect(focusCenter).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(document.querySelector('#reporting-target'));
    expect(document.activeElement).not.toBe(document.querySelector('#files-target'));
  });

  it('is a no-op when center is the only present section', () => {
    document.body.innerHTML = '<div class="app-center"></div>';
    const focusCenter = vi.fn();
    renderSectionNav([makeTab()], focusCenter);

    const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
    document.dispatchEvent(event);

    expect(focusCenter).toHaveBeenCalledTimes(1);
  });
});
