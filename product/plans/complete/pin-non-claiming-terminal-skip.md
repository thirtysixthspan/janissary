# Pin non-claiming terminal skip from the collapsed bar

**Complexity: 1/10** — 0 production lines or files, 1 requirement, 1 scenario (p=2.32)

## Goal

No case checks that a non-claiming terminal in the labelled body is passed over on the way from the collapsed bar to the next section stop. `routeCollapsedBarToTerminal` in `web/src/useSectionNav.ts` focuses a body terminal textarea only when that textarea sits inside a claiming element, which scopes the route to shell tabs; a harness tab's labelled body holds an xterm textarea outside any claiming element. The shell case pins the claiming side and the new section-nav cases have no labelled body with a terminal at all, so dropping the claims filter and taking the first xterm textarea passes every case today. Add the missing case without changing production behavior, so that wrong implementation fails.

## Requirements

1. Shift+Tab from the collapsed bar passes over a non-claiming `.xterm-helper-textarea` in the question tab's labelled body and lands on the next section stop, with a sidebar present resolving to the sidebar stop rather than the terminal. Source: the backlog entry, "No case checks that a non-claiming terminal in the labelled body is passed over on the way from the collapsed bar to the next section stop", and `product/specs/keyboard-navigation.md`, "Section navigation instead stops on the collapsed bar immediately after the usual stop of the section that holds it, then moves on to the following section, wrapping as usual."

## Design decisions

- Add the case in `web/src/useSectionNav.question.test.tsx`, the file that mounts the panel and the app-wide Shift+Tab listener the way the app does. Extend its harness with an optional labelled body for the question tab holding a non-claiming xterm textarea, render it with a left sidebar present, collapse the panel, focus the Roll down button, press Shift+Tab, and assert the sidebar stop has focus and the terminal does not. Dropping the claims filter in `routeCollapsedBarToTerminal` makes that route take the first xterm textarea, so focus lands on the terminal and the sidebar assertion fails.
- Change no production code. The claims filter and the fall-through to the ordinary stop list already exist; this repair only adds the missing case.
- No spec or help change: `product/specs/keyboard-navigation.md` already states the bar stop then moves on to the following section and reserves the terminal/bar cycle to a shell tab, and `product/specs/shell-tab.md` states the same shell-only cycle. No command, flag, or key binding changes.

## Preserved behavior

1. In a shell tab with a collapsed question, Shift+Tab still cycles from the command bar to the collapsed bar and back to the claiming terminal. Pinned by `cycles Shift+Tab from the command bar to a collapsed question bar and back to the terminal` in `web/src/plugins/shell/ShellTab.test.tsx`.
2. Collapsed-bar stops still sit immediately after the holding section's usual stop and wrap to the following section. Pinned by `stops on the collapsed bar right after the centre stop, then wraps to the sidebar` in `web/src/useSectionNav.question.test.tsx`.
3. Shift+Tab from the collapsed bar with no labelled terminal still cycles sections through the centre callback. Pinned by `cycles sections on Shift+Tab from the collapsed bar button instead of staying in the panel` in `web/src/useSectionNav.question.test.tsx`.

## Assumptions

1. The collapsed-bar route focuses a terminal only inside a claiming element, at `web/src/useSectionNav.ts:81`, `[...body.querySelectorAll<HTMLElement>('.xterm-helper-textarea')].find((candidate) => claimsShiftTab(candidate))`.
2. The route returns false when no claiming terminal is found, at `web/src/useSectionNav.ts:83`, `if (!terminal) return false;`, so the ordinary stop list below it runs.
3. The claims check is a closest-ancestor test, at `web/src/useSectionNav.ts:36`, `target.closest('[data-claims-shift-tab]') !== null`, so a textarea with no claiming ancestor is non-claiming.
4. The stop list inserts a collapsed bar after its owning section, at `web/src/useSectionNav.ts:92`, `function sectionStops(present: Section[]): SectionStop[]`, so with left and centre present the stop after a centre bar wraps to the left sidebar.

## Existing functionality

1. The collapsed-bar terminal route and its claims filter, at `web/src/useSectionNav.ts:73`, `function routeCollapsedBarToTerminal(e: KeyboardEvent): boolean`; reuse unchanged as the behavior under test.
2. The section-nav harness mounting panel and listener, at `web/src/useSectionNav.question.test.tsx:23`, `function Harness`; extend it with the labelled non-claiming terminal body.
3. The sidebar-present bar-stop case to mirror for driving Shift+Tab from the bar to the sidebar, at `web/src/useSectionNav.question.test.tsx:206`, `stops on the collapsed bar right after the centre stop, then wraps to the sidebar`.
4. The shell claiming case pinning the other side of the filter, at `web/src/plugins/shell/ShellTab.test.tsx:521`, `cycles Shift+Tab from the command bar to a collapsed question bar and back to the terminal`.

## Implementation steps

1. Extend `Harness` in `web/src/useSectionNav.question.test.tsx` with an optional non-claiming terminal body: a `data-tab-label="build"` element holding a `.xterm-helper-textarea` textarea outside any `[data-claims-shift-tab]` ancestor. Add one case rendering it with a left sidebar and left-docked tab present: collapse the approve panel, focus the Roll down button, press Shift+Tab, and assert the sidebar stop has focus, the terminal does not, and the centre callback was not called. Verify with `$janissary/scripts/run.mjs check-diff`.
2. Confirm the new case rejects the wrong implementation by temporarily dropping the claims filter in `routeCollapsedBarToTerminal` so the first xterm textarea is taken, observing the new case fail with focus on the terminal, and restoring the filter unchanged. Verify with `$janissary/scripts/run.mjs check-diff`.
3. No spec or help change, for the reasons in Design decisions. Verify with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `web/src/useSectionNav.question.test.tsx`: the new case drives Shift+Tab from the focused collapsed bar with a non-claiming terminal in the labelled body and a sidebar present, and asserts the sidebar stop takes focus and the terminal does not (Requirement 1). The shell claiming case and the bar-stop wrap case named in Preserved behavior must keep passing unchanged.

## Out of scope

- Any production behavior change to the claims filter, the collapsed-bar routes, or section stop ordering.
- User and developer documentation: no command, flag, or key binding changes, so no `help/` edit.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then confirm by mutation: drop the claims filter in `routeCollapsedBarToTerminal` and rerun the touched test file, observing the new case fail because the non-claiming terminal takes focus instead of the sidebar stop; restore the filter and observe it pass. The change has failed if the new case passes under the mutation, if the shell claiming cycle stops passing, or if Shift+Tab from the bar reaches the terminal on a harness tab.
