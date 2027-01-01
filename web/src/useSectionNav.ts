import { useEffect } from 'react';
import { enclosingTabLabel } from './shared/tab-label-lookup';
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

function collapsedBars(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('[data-collapsed-question]')];
}

function focusCollapsedBar(bar: Element): boolean {
  const button = bar.querySelector<HTMLElement>('button');
  if (!button) return false;
  button.focus();
  return true;
}

// The shell tab's command bar sits inside a claiming body, so the claim stand-down below would
// hand Shift+Tab straight to the shell's own command-bar-to-terminal handler. When that tab has a
// collapsed question bar, this narrow route runs ahead of the stand-down and stops on the bar
// instead; with no matching bar it falls through untouched.
function routeCommandBarToCollapsedBar(e: KeyboardEvent): boolean {
  if (!(e.target instanceof Element)) return false;
  if (!e.target.closest('[data-command-bar]') || !claimsShiftTab(e.target)) return false;
  const label = enclosingTabLabel(e.target);
  const bar = collapsedBars().find((candidate) => candidate.dataset.collapsedQuestion === label);
  return bar ? focusCollapsedBar(bar) : false;
}

// From a collapsed bar, the same narrow route returns focus to that tab's own terminal textarea
// when the labelled body has one inside a claiming element (a shell tab). The label comes from the
// bar itself, since a centre panel renders outside the tab bodies; other tabs fall through to the
// ordinary stop list below.
function routeCollapsedBarToTerminal(e: KeyboardEvent): boolean {
  if (!(e.target instanceof Element)) return false;
  const bar = e.target.closest<HTMLElement>('[data-collapsed-question]');
  const label = bar?.dataset.collapsedQuestion;
  if (!bar || !label) return false;
  const body = [...document.querySelectorAll<HTMLElement>('[data-tab-label]')]
    .find((candidate) => candidate.dataset.tabLabel === label);
  const terminal = body
    ? [...body.querySelectorAll<HTMLElement>('.xterm-helper-textarea')].find((candidate) => claimsShiftTab(candidate))
    : undefined;
  if (!terminal) return false;
  terminal.focus();
  return true;
}

type SectionStop = { kind: 'section'; section: Section } | { kind: 'bar'; bar: HTMLElement };

// The stops Shift+Tab cycles through: each present section's usual stop, with a collapsed bar
// inserted immediately after the section that holds it.
function sectionStops(present: Section[]): SectionStop[] {
  const bars = collapsedBars();
  return present.flatMap((section) => [
    { kind: 'section' as const, section },
    ...bars
      .filter((bar) => resolveCurrentSection(bar) === section)
      .map((bar) => ({ kind: 'bar' as const, bar })),
  ]);
}

function nextStop(stops: SectionStop[]): SectionStop {
  const active = document.activeElement;
  const focusedBar = active instanceof Element ? active.closest<HTMLElement>('[data-collapsed-question]') : null;
  let index = focusedBar
    ? stops.findIndex((stop) => stop.kind === 'bar' && stop.bar === focusedBar)
    : -1;
  if (index === -1) {
    const current = resolveCurrentSection(active);
    index = stops.findIndex((stop) => stop.kind === 'section' && stop.section === current);
  }
  if (index === -1) {
    // A current section absent from the present list falls back to centre, as nextSection does.
    const center = stops.findIndex((stop) => stop.kind === 'section' && stop.section === 'center');
    return stops[center === -1 ? 0 : center];
  }
  return stops[(index + 1) % stops.length];
}

// Shift+Tab cycles keyboard focus across the currently-present application sections
// (left sidebar → center → right sidebar → reporting, wrapping), landing on each section's
// currently-visible tab. Runs in the capture phase so it intercepts the chord ahead of xterm
// (which would otherwise consume it inside a focused terminal) and ahead of the browser's own
// focus traversal. It stands down while a modal dialog is open, so the chord cannot pull focus out
// of the dialog, and when the key lands on or inside an element marked `data-claims-shift-tab`, such
// as the editor's text buffer, which binds the chord to outdent, or a pending question panel's
// controls, which bind it to their own backward focus cycle. A collapsed question bar is an added
// stop immediately after its owning section's usual stop, cycling together with the sections. The
// one narrow exception ahead of the claim stand-down is a claiming shell tab with a collapsed bar:
// its command bar moves to that tab's bar button, and the bar moves on to that tab's terminal.
export function useSectionNav(
  tabs: TabView[], focusCenter: () => void, keyboardCapturedRef: React.RefObject<boolean>,
): void {
  const tabsRef = useLatestRef(tabs);
  const focusCenterRef = useLatestRef(focusCenter);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.defaultPrevented || keyboardCapturedRef.current) return;
      if (routeCommandBarToCollapsedBar(e) || routeCollapsedBarToTerminal(e)) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (claimsShiftTab(e.target)) return;
      const next = nextStop(sectionStops(getPresentSections(tabsRef.current)));
      e.preventDefault();
      e.stopPropagation();
      if (next.kind === 'bar') focusCollapsedBar(next.bar);
      else focusSection(next.section, () => focusCenterRef.current());
    };
    globalThis.addEventListener('keydown', onKeyDown, { capture: true });
    return () => globalThis.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [keyboardCapturedRef, focusCenterRef, tabsRef]);
}
