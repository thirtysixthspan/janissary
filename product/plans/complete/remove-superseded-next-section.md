# Remove superseded nextSection helper

**Complexity: 1/10** — 0 production lines added, 1 production file, 2 requirements, 4 scenarios (p=3.25)

## Goal

The exported cyclic-advance helper `nextSection` in `web/src/useSectionNav.ts` no longer drives navigation: the production Shift+Tab handler advances through the `nextStop` stop list instead, which re-implements the wrap and the absent-section fallback to centre. Leaving both implementations in place means a later change to wrapping or fallback can be made and tested against `nextSection` while production keeps the old behaviour, or vice versa. Remove the superseded helper so stop cycling has one owner, keep the fallback behaviour it used to document, and pin that fallback through the production handler.

## Requirements

1. No second cyclic-advance implementation remains: `nextSection` is no longer exported or called from production or test code in `web/src/`, and `nextStop` is the sole owner of section and bar stop advance. Source: the backlog entry, "The superseded nextSection cyclic-advance helper is retained beside the new nextStop stop-list logic that replaced its only production call".
2. The absent-section fallback is preserved through the production path: when the section derived from the focused element is not in the present stop list, Shift+Tab lands on the centre section stop rather than the first stop in the list. Source: the backlog entry's evidence, "no case drives the absent-current-section fallback through the production path", and the completed subplan's instruction to keep the fallback to centre when the current section is absent from the present list.

## Design decisions

- Delete `nextSection` rather than refactor `nextStop` to call it. `nextStop` already owns the advance over the combined section-and-bar stop list, including the focused-bar case that a section-only helper cannot express, so routing it back through a section-only helper would preserve the split instead of removing it.
- Remove the direct `nextSection` unit cases and its import from `web/src/useSectionNav.test.ts` with the helper; do not port them as tests of a deleted export. The wrap and advance behaviours they covered stay pinned through the production handler by the existing cases named in Preserved behavior.
- Add one production-path case in `web/src/useSectionNav.test.ts` for the absent-section fallback: focus an element inside the reporting section while the tab list presents the left sidebar and centre but no reporting section, then dispatch Shift+Tab and assert the centre focus callback runs once and the left section's stop is not focused. The left stop exists first in the list, so this case fails if the fallback is replaced by a first-stop return.
- Reword the fallback comment in `nextStop` so it stands on its own and no longer cites the deleted helper as the authority for the behaviour.
- State the fallback in `product/specs/keyboard-navigation.md`, which already promises wrapping and skipping absent sections but does not say where focus goes when the section holding focus is no longer present. No help change: the Shift+Tab binding itself does not change.

## Preserved behavior

1. Shift+Tab advances to the next present section and wraps from the last present section back to the first, landing on that section's visible stop. Pinned by `Shift+Tab focuses the next present section and prevents default` and `focusing a sidebar via section nav does not emit any client RPC` in `web/src/useSectionNav.test.ts`.
2. Collapsed-bar stops keep their order after the holding section's usual stop and wrap to the following section. Pinned by `stops on the collapsed bar right after the centre stop, then wraps to the sidebar` in `web/src/useSectionNav.question.test.tsx`.
3. When centre is the only present section, Shift+Tab still lands on the centre stop. Pinned by `is a no-op when center is the only present section` in `web/src/useSectionNav.test.ts`.

## Assumptions

1. `nextSection` is defined beside the other section helpers, at `web/src/useSectionNav.ts:37`, `export function nextSection(current: Section, present: Section[]): Section {`.
2. The production handler advances through the stop list, not the helper, at `web/src/useSectionNav.ts:155`, `const next = nextStop(sectionStops(getPresentSections(tabsRef.current)));`.
3. `nextStop` already carries the fallback, at `web/src/useSectionNav.ts:121`, `A current section absent from the present list falls back to centre, as nextSection does.`
4. The current section is derived from the DOM alone, at `web/src/useSectionNav.ts:27`, `export function resolveCurrentSection(activeElement: Element | null): Section {`, while the present list comes from the tab records, so the derived section can be absent from the present list.
5. The direct cases being removed are the only test-code callers, at `web/src/useSectionNav.test.ts:58`, `describe('nextSection', () => {`.

## Existing functionality

1. The present-section computation, at `web/src/useSectionNav.ts:15`, `export function getPresentSections(tabs: TabView[]): Section[]`; reuse unchanged as the source of the stop list's sections.
2. The current-section derivation, at `web/src/useSectionNav.ts:27`, `export function resolveCurrentSection(activeElement: Element | null): Section {`; reuse unchanged, including for locating each collapsed bar's owning section.
3. The stop-list advance, at `web/src/useSectionNav.ts:110`, `function nextStop(stops: SectionStop[]): SectionStop {`; reuse unchanged apart from its fallback comment, as the sole cyclic advance.
4. The section landing, at `web/src/useSectionNav.ts:47`, `function focusSection(section: Section, focusCenter: () => void): void {`; reuse unchanged so the centre fallback lands through the caller's centre callback.

## Implementation steps

1. Remove `nextSection` and its leading comment from `web/src/useSectionNav.ts`, and reword the `nextStop` fallback comment to describe the centre fallback without referencing the removed helper. Verify with `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/useSectionNav.test.ts`, drop `nextSection` from the import and delete its `describe` block, then add the absent-section fallback case to the `useSectionNav` block: a left sidebar stop and a reporting stop in the DOM, a tab list presenting only the left dock and centre, focus on the reporting stop, a dispatched Shift+Tab keydown, and assertions that the centre callback ran once and the left stop did not take focus. Verify with `$janissary/scripts/run.mjs check-diff`.
3. Confirm the new case rejects a first-stop fallback by temporarily replacing the centre lookup in `nextStop` with the first stop, observing the new case fail, and restoring the centre lookup unchanged. Verify with `$janissary/scripts/run.mjs check-diff`.
4. Update the Shift+Tab row of `product/specs/keyboard-navigation.md` to state that when the section holding focus is no longer present, Shift+Tab moves focus to the center section. Verify with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `web/src/useSectionNav.test.ts`: the new absent-section case drives Shift+Tab through the mounted `useSectionNav` handler with focus in a section absent from the present list and asserts the centre stop is chosen over the first stop (Requirement 2). The removed direct `nextSection` cases are deleted with the helper (Requirement 1); wrap, advance, and sole-centre behaviour remain covered by the existing handler cases named in Preserved behavior 1 and 3.
- `web/src/useSectionNav.question.test.tsx`: no new cases; its bar-stop ordering and wrap case named in Preserved behavior 2 must keep passing unchanged.

## Out of scope

- Any change to section order, stop ordering, bar insertion, focus landing, or the claiming-tab routes in `useSectionNav`.
- The second pull-request backlog entry, concerning a non-claiming terminal passed over on the way from the collapsed bar to the next section stop; it remains in `product/backlog/pull-request.md` untouched.
- User and developer documentation: no command, flag, or key binding changes, so no `help/` edit.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then confirm by mutation: replace the centre fallback in `nextStop` with the first stop and rerun the touched test file, observing the new absent-section case fail because the left stop takes focus instead of the centre callback; restore the centre lookup and observe it pass. The change has failed if any `nextSection` reference remains in `web/src/` production or test code, if the new case passes under the first-stop mutation, or if the preserved wrap and bar-stop cases stop passing.
