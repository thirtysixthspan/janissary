<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Style the new local memory button like the row's other controls instead of leaving browser chrome.

Existing Issue: The new MemoryFlag button carries only `tab-flag tab-flag--active` and has no flat-button reset or pointer cursor, while the sibling recording button relies on a dedicated `.tab-recording` rule to sit flat in the metadata row. Severity: 4/10

Existing Risk: 5/10 - The enabled memory flag renders as a raised, bordered default button with a non-pointer cursor beside flat flags, so the new control looks out of place and gives no pointer affordance for its double-click gesture.

Proposal Risk: 2/10 - The button then matches the row and the existing component and theme assertions pin the behavior, with only the ordinary risk that a future flag in the row forgets the same pairing.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "style the new local memory button flat like the other metadata-row controls". In `web/src/shared/MemoryFlag.tsx`, add a stable class such as `tab-memory` to the enabled `<button>` only, leaving the disabled `memoryAbsent` and `memoryDisconnected` spans on the existing `tab-flag` classes. In `web/src/theme.css`, add a `.tab-memory` rule beside `.tab-recording` with `background: transparent`, `border: none`, `font-size: 13px`, `padding: 0 4px` and `line-height: 1`, deliberately with no `color` so `.tab-flag--active` still turns the enabled flag green, plus `button.tab-memory { cursor: pointer; }`. Extend `web/src/theme.test.ts` with the same rule-presence, no-color and no-hover assertions it already makes for `.tab-recording`, and extend `web/src/harness/HarnessTabMeta.test.tsx` so the enabled button is asserted to carry `tab-memory` while the two inert spans do not. Leave the click and double-click handlers untouched: the existing activation tests in that file cover them and must keep passing.


* Correct the new comment that says the server already emits the disconnected memory flag.

Existing Issue: `web/src/shared/tab/flag-display.ts` now states that the server projects `memoryDisconnected`, while `product/specs/tabs.md` and `product/specs/harness.md` changed in the same commit state that no server emits that flag in this version. Severity: 2/10

Existing Risk: 3/10 - A reader using the flag table treats the disconnected path as live and skips the wiring that the remote lifecycle plan still requires, leaving the inert state unreachable and untested.

Proposal Risk: 1/10 - The table and the specs then agree and the remaining remote work stays visible as future work, with only the ordinary risk that a later change forgets to update the comment again.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "correct the comment claiming the server already emits the disconnected memory flag". In `web/src/shared/tab/flag-display.ts`, rewrite the header comment's clause about `memoryAbsent` and `memoryDisconnected` to say the client reserves the muted, inert disconnected display for a state no server emits yet, matching the wording in `product/specs/tabs.md` and `product/specs/harness.md`. Keep the `tabFlagDisplay` entries and `web/src/shared/MemoryFlag.tsx` unchanged: the inert span and its exact tooltip are pinned by `web/src/harness/HarnessTabMeta.test.tsx` and must keep passing. No behavior changes; verify by reading the two specs against the edited comment.
