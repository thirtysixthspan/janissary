# Style the local memory button flat like the other metadata-row controls

**Complexity: 3/10** — ~11 added lines across 2 production files, 6 behavioral requirements and 7 test scenarios (p=4.73).

## Goal

The new local memory control in a harness tab's metadata row is a native button with the browser's raised, bordered chrome, so it reads as out of place beside the row's flat flags and action buttons and gives no pointer affordance for its double-click gesture. Give it the same flat reset the recording flag already uses, scoped to the pressable button, without changing what the flag does or what it says.

## Requirements

1. "Style the new local memory button like the row's other controls instead of leaving browser chrome": the enabled memory flag is a flat icon with a transparent background, no border, 13px font, `0 4px` padding and `line-height: 1`.
2. "add a stable class such as `tab-memory` to the enabled `<button>` only": the enabled flag is the only element carrying the new class.
3. "leaving the disabled `memoryAbsent` and `memoryDisconnected` spans on the existing `tab-flag` classes": the two inert states keep their current classes, tooltips and lack of a tab stop.
4. "deliberately with no `color` so `.tab-flag--active` still turns the enabled flag green": the flat rule declares no `color`, so the lit flag stays green and the muted states stay muted.
5. "plus `button.tab-memory { cursor: pointer; }`": the pressable button shows a pointer cursor and the inert spans do not.
6. "Extend `web/src/theme.test.ts` with the same rule-presence, no-color and no-hover assertions it already makes for `.tab-recording`": the stylesheet rules are pinned by tests.
7. "extend `web/src/harness/HarnessTabMeta.test.tsx` so the enabled button is asserted to carry `tab-memory` while the two inert spans do not": the class pairing is pinned by a component test.
8. "Leave the click and double-click handlers untouched": the existing activation and tooltip tests keep passing unchanged.
9. The functional spec describing the metadata row's memory button reflects its flat appearance.

## Design decisions

- Mirror `.tab-recording` rather than the muted action buttons: the memory flag's color is a state, not a chrome choice, so the reset carries no `color` and no `:hover` (Assumptions 3 and 4).
- Add the class in `MemoryFlag` at the button branch, not in `tabFlagDisplay`, so only the pressable element gets it and the shared flag table stays unchanged (Assumptions 1 and 2).
- Place the new CSS rule immediately after `.tab-recording`, which is already after `.tab-flag--active`, so the cascade that keeps the green is preserved (Assumption 3).
- Scope the pointer to `button.tab-memory`, matching `button.tab-recording`, because a hand cursor over an inert span would promise an action that is not there (Assumption 3).
- Add stylesheet assertions alongside the recording assertions and class assertions inside the existing enabled-button and inert-span tests, leaving every activation and tooltip assertion as it is (Assumption 5).
- Update only the memory-button sentence in `product/specs/tabs.md`; the change adds no command, flag or key binding, so no help page needs an edit (Assumption 6).

## Preserved behavior

1. The enabled memory button stays green and named "Open memory store" while the store is ready. It must not go grey under the new class rule. Pinned by `names and tooltips the enabled button, keeping the lit glyph and row wrapping` in `web/src/harness/HarnessTabMeta.test.tsx`.
2. The `memoryAbsent` and `memoryDisconnected` spans stay muted and inert with their exact tooltips and no tab stop. They must not become buttons or gain a pointer cursor. Pinned by `draws %s as a muted, inert span with its exact tooltip` in `web/src/harness/HarnessTabMeta.test.tsx`.
3. A pointer double-click still opens the store exactly once, and a single pointer click still only focuses the button. The new class must not change either handler or add a second activation. Pinned by `sends one open action on a pointer double-click` in `web/src/harness/HarnessTabMeta.test.tsx`.
4. The recording flag keeps its own flat reset, green state and pointer cursor. The new rule must not be merged into `.tab-recording` in a way that changes it. Pinned by `leaves the recording flag's green to the active-flag rule` in `web/src/theme.test.ts`.

## Assumptions

1. `web/src/shared/tab/flag-display.ts:35` declares `memoryOpen: { icon: memoryIcon, label: 'Open memory store', className: 'tab-flag--active' }`, so the enabled button's existing class comes from the shared table and the new class must be added outside it.
2. `web/src/shared/MemoryFlag.tsx:9-12` selects `tabFlagDisplay.memoryOpen` when the flag is `memory` and `onOpen` is given, and `:14-20` returns a `<span className={className}>` in every other case; `:21-32` is the only `<button>` branch.
3. `web/src/theme.css:260` has `.tab-flag--active { color: var(--success); }`, and `:278-281` has `.tab-recording { background: transparent; border: none; font-size: 13px; padding: 0 4px; line-height: 1; }` plus `button.tab-recording { cursor: pointer; }`, with no `color` and no `:hover` rule.
4. `web/src/theme.test.ts:117-137` pins the recording rule's presence, lack of `color`, later position than `.tab-flag--active`, absence of `:hover` and button-scoped pointer cursor.
5. `web/src/harness/HarnessTabMeta.test.tsx:279-329` asserts the enabled button's classes and the two inert spans' classes, tooltips and tab stops.
6. `product/specs/tabs.md:229-231` describes the local memory flag as a native button with the green brain treatment and says nothing about its chrome.

## Existing functionality

1. The flat reset for a pressable flag — `web/src/theme.css:278-281` `.tab-recording` and `button.tab-recording`, including the why-comment at `:263-277`.
2. The shared flag display table — `web/src/shared/tab/flag-display.ts:18-37` `tabFlagDisplay`, whose `className` field feeds both the span and button branches.
3. The component's two render branches — `web/src/shared/MemoryFlag.tsx:14-32`, with the click and double-click handlers on the button only.
4. The stylesheet assertion style — `web/src/theme.test.ts:117-137` matches rules with `/^\.tab-recording \{[^}]+\}/m` and checks cascade order by `indexOf`.
5. The metadata-row spec — `product/specs/tabs.md:229-237` describes the memory button and its inert states.

## Implementation steps

1. In `web/src/shared/MemoryFlag.tsx`, append `tab-memory` to the enabled button's `className` only, leaving the inert span's class expression, the icon, the labels and both activation handlers exactly as they are. Build command: `npm --silent run check:diff -- --quiet`.
2. In `web/src/theme.css`, add a `.tab-memory` rule beside `.tab-recording` with the same reset declarations and no `color`, with a short why-comment pointing at the recording flag's reasoning, plus `button.tab-memory { cursor: pointer; }`. Add no `:hover` rule. Build command: `npm --silent run check:diff -- --quiet`.
3. In `product/specs/tabs.md`, add one sentence to the local memory button paragraph saying it is drawn flat like the recording flag, with a pointer cursor and no hover color change, so its green still reports readiness. Build command: `npm --silent run check:diff -- --quiet`.
4. Add the tests described below and rerun `npm --silent run check:diff -- --quiet` until every lint, typecheck and test is green.

## UI design

1. The enabled local memory flag in a harness tab's metadata row keeps its place directly after the MCP flag and its green lit brain icon, tooltip "Open memory store" and native-button focus behavior.
2. It loses the browser's raised border and background: transparent background, no border, 13px font, `0 4px` padding and `line-height: 1`, matching the recording flag and the row's other controls.
3. It shows a pointer cursor on hover but no hover color change, so the green keeps reporting store readiness rather than becoming a chrome choice.
4. The `memoryAbsent` and `memoryDisconnected` states remain plain muted icons with their current tooltips, no tab stop and no pointer cursor.

## Tests

1. Requirement 4 and 5 / `web/src/theme.test.ts`: a new test mirrors `leaves the recording flag's green to the active-flag rule`, asserting the `.tab-memory` rule is present, has no `color`, and comes after `.tab-flag--active`.
2. Requirement 5 / `web/src/theme.test.ts`: a new test mirrors `keeps the recording flag's green through a hover`, asserting no `.tab-memory` `:hover` rule and a `button.tab-memory` pointer rule with no `cursor` in the flat rule.
3. Requirement 2 and 3 / `web/src/harness/HarnessTabMeta.test.tsx`: add a `tab-memory` class assertion to the existing enabled-button test and a `not.toHaveClass('tab-memory')` assertion to each case of the existing inert-span test, leaving their tooltip and activation assertions untouched.
4. Preserved behavior / `npm --silent run check:diff -- --quiet` runs the existing activation, tooltip and recording-style tests and confirms they still pass.

## Out of scope

- Changing the click, keyboard or double-click handlers, or any existing activation and tooltip assertion.
- Editing `web/src/shared/tab/flag-display.ts` or changing any other flag's classes, labels or icons.
- Adding a hover rule, a disabled state, or a tooltip change to the memory button.
- Restyling `.tab-recording` or any other metadata-row control.
- Help pages, user and developer documentation, and any spec other than `product/specs/tabs.md`.
- The remote and disconnected memory-store lifecycle described in the PR's subplans.

## Verification

1. `npm --silent run check:diff -- --quiet` passes with the component, stylesheet and spec changes in the tree.
2. Manual: launch a local harness with a ready memory store and look at its metadata row. The "Open memory store" brain is a flat green icon with no raised border or background beside the other flat flags, shows a pointer cursor, and does not brighten on hover; double-clicking it still opens the SQL tab once. A harness whose store is absent or disconnected still shows the plain muted brain without a pointer cursor. A visible raised/bordered button or a grey lit brain means the class and rule were not paired.
