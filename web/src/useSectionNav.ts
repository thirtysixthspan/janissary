import { useEffect } from 'react';
import { useLatestRef } from './shared/useLatestRef';
import type { TabView } from '@shared/protocol';
import { isReportingTab } from '@shared/tab/placement';
import type React from 'react';

export type Section = 'left' | 'center' | 'right' | 'reporting';

const SECTION_ORDER: Section[] = ['left', 'center', 'right', 'reporting'];
const SECTION_SELECTOR = '.sidebar-left, .sidebar-right, .reporting-section, .app-center';

// Which sections currently exist: center always does, the sidebars and reporting section only
// once something is docked/monitoring into them.
export function getPresentSections(tabs: TabView[]): Section[] {
  return SECTION_ORDER.filter((section) => {
    if (section === 'center') return true;
    if (section === 'left') return tabs.some((tab) => !tab.hidden && tab.dock === 'left');
    if (section === 'right') return tabs.some((tab) => !tab.hidden && tab.dock === 'right');
    return tabs.some((tab) => !tab.hidden && isReportingTab(tab));
  });
}

// Which section currently holds keyboard focus, derived from the DOM rather than stored state so
// mouse-driven focus changes are picked up for free. `.reporting-section` must be checked ahead of
// `.app-center` since it renders nested inside it — `closest()` naturally returns the nearer match.
export function resolveCurrentSection(activeElement: Element | null): Section {
  const root = activeElement?.closest(SECTION_SELECTOR);
  if (root?.classList.contains('sidebar-left')) return 'left';
  if (root?.classList.contains('sidebar-right')) return 'right';
  if (root?.classList.contains('reporting-section')) return 'reporting';
  return 'center';
}

// The next present section after `current`, wrapping the last back to the first. Falls back to
// center if `current` isn't one of the present sections (e.g. it dropped out mid-cycle).
export function nextSection(current: Section, present: Section[]): Section {
  const index = present.indexOf(current);
  if (index === -1) return 'center';
  return present[(index + 1) % present.length];
}

function claimsShiftTab(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('[data-claims-shift-tab]') !== null;
}

function focusSection(section: Section, focusCenter: () => void): void {
  if (section === 'center') { focusCenter(); return; }
  const selector = section === 'left' ? '.sidebar-left' : section === 'right' ? '.sidebar-right' : '.reporting-section';
  const root = document.querySelector(selector);
  root?.querySelector<HTMLElement>('[tabindex]')?.focus();
}

// Shift+Tab cycles keyboard focus across the currently-present application sections
// (left sidebar → center → right sidebar → reporting, wrapping), landing on each section's
// currently-visible tab. Runs in the capture phase so it intercepts the chord ahead of xterm
// (which would otherwise consume it inside a focused terminal) and ahead of the browser's own
// focus traversal. It stands down while a modal dialog is open, so the chord cannot pull focus out
// of the dialog, and when the key lands on or inside an element marked `data-claims-shift-tab`, such
// as the editor's text buffer, which binds the chord to outdent, or a pending question panel's
// controls, which bind it to their own backward focus cycle.
export function useSectionNav(
  tabs: TabView[], focusCenter: () => void, keyboardCapturedRef: React.RefObject<boolean>,
): void {
  const tabsRef = useLatestRef(tabs);
  const focusCenterRef = useLatestRef(focusCenter);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.defaultPrevented || keyboardCapturedRef.current || claimsShiftTab(e.target)) return;
      const present = getPresentSections(tabsRef.current);
      const current = resolveCurrentSection(document.activeElement);
      const next = nextSection(current, present);
      e.preventDefault();
      e.stopPropagation();
      focusSection(next, () => focusCenterRef.current());
    };
    globalThis.addEventListener('keydown', onKeyDown, { capture: true });
    return () => globalThis.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [keyboardCapturedRef, focusCenterRef, tabsRef]);
}
