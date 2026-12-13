# Update specs and help for nested tabs

**Complexity: 1/10** — 0 added production lines, 0 production files, 11 requirements, no new scenarios or units (p=3.33)

## Goal

Record the settled nested-tab behaviour in the product specs and keyboard help, matching the implementation from the preceding subplans. Source plan: `./product/plans/complete/tabs-should-support-nesting.md`. This subplan depends on `tabs-should-support-nesting-1-hierarchy-and-local-parentage.md`, `tabs-should-support-nesting-2-remote-parentage.md`, `tabs-should-support-nesting-3-subtree-close-and-quit.md`, `tabs-should-support-nesting-4-branch-placement.md`, `tabs-should-support-nesting-5-root-only-strip.md`, `tabs-should-support-nesting-6-nested-strip-navigation.md`, `tabs-should-support-nesting-7-sibling-reorder-rpc.md`, and `tabs-should-support-nesting-8-sibling-reorder-interactions.md`, and changes no production code.

## Requirements

1. In `product/specs/tabs.md`, record hierarchy membership and sibling creation order: a delegated harness nests under its immediate launching harness, a new child appends to its parent's direct sibling list, and moving or closing a branch preserves the relative order of surviving siblings. In `product/specs/harness.md`, state the local delegated-launch parentage once by cross-referencing `[[tabs]]` instead of restating the hierarchy rules.
2. In `product/specs/tabs.md`, record the root-only main strip: each hierarchy occupies one main-strip slot labelled by its root, selecting a nested label changes the displayed body in that same pane, selecting a root again opens its own body, and `next`, Shift+Left, Shift+Right, and Cmd+Shift+bracket cycling visit each root slot once and show the root body. Correct the `next` and arrow-cycling wording in `product/specs/tabs.md` and the Shift+Left/Right rows in `product/specs/keyboard-navigation.md` and `help/keys.md` so none of them describes cycling through nested harnesses individually.
3. In `product/specs/harness.md`, record nested-strip navigation inside the displayed harness body, above its metadata bar: the immediate parent first when one exists, then the displayed tab's direct children, each entry showing the display alias when present and otherwise the ordinary label without changing its routing label, the strip omitted when the displayed harness has neither a parent nor children, and a child openable as soon as its tab exists during provisioning or a reconnect. State the selection and close semantics it relies on in `product/specs/tabs.md` and cross-reference them rather than duplicating them.
4. In `product/specs/tabs.md`, record subtree close, nearest-surviving-parent selection, and last-root quit confirmation: closing any harness tab closes all its descendants and leaves siblings outside the subtree open, a close that removes the displayed descendant shows its nearest surviving ancestor (closing the root uses the existing fallback outside the subtree), and closing the last qualifying root or branch on a user action uses the existing quit confirmation, with cancelling it leaving the entire branch and its runs open.
5. In `product/specs/tabs.md`, record branch placement: a group, pane, Split-button, or cross-pane drag placement request for any member moves the root and its descendants together and keeps a displayed descendant selected, with the vacated pane following the existing selection and split-collapse rules stated in the same file.
6. In `product/specs/remote-server.md`, record remote parentage and late attachment: a live projected remote child with no verified same-session caller keeps its own slot in the remote launch tab's group, when its verified immediate caller becomes available in the same remote session the existing child nests under that caller without creating a second tab, a displayed independent child that becomes nested across panes shows its immediate parent in the destination pane while the vacated pane uses the existing fallback, and attaching a background child leaves the displayed harnesses in place.
7. In `product/specs/tab-navigator.md`, record that Ctrl+G and `nav` can select any eligible descendant directly and show it in its root's pane, amending the opening definition in place so a nested descendant counts as eligible even though it has no main-strip entry, while hidden, docked, and reporting tabs stay excluded exactly as that file already states.
8. In `product/specs/websocket-rpc.md`, record the sibling form of the `reorderTabTo` RPC: it names the parent, source child, and destination sibling by their stable public tab identities, the numeric main-strip form is unchanged and operates on root slots, a malformed request is refused at the boundary with `Invalid reorderTabTo params` and is not dispatched, a well-formed but stale, mismatched, cross-parent, or otherwise unresolvable request is acknowledged with no order change, and a valid request moves the source child into the destination sibling's prior position while retaining the current selection by identity.
9. In `product/specs/tabs.md`, record the sibling reorder interactions beside the existing drag and `tab` command rules: a nested-strip drag moves a direct child only among its live siblings with the parent fixed first and never a drag source or destination, Escape cancels a drag and sends no change, a drop against a stale sibling list leaves the order as it was, a press below the drag threshold opens the destination once without reordering, and `tab move <child> <position>` uses the existing 1-based syntax within the direct sibling list with a position beyond the list moving the child last and the root's main-strip position unchanged.
10. Record the scoped nested-strip keys in `product/specs/keyboard-navigation.md` and `help/keys.md`: native traversal goes to the parent button first, then each child's open and close controls in order, with the strip using the existing Shift+Tab opt-out so Shift+Tab traverses natively backward inside it, Enter and Space activate the focused native button, Ctrl+Left and Ctrl+Right act only while focus is on a child control in the nested strip — ahead of the window reorder shortcut, moving that child one sibling position, doing nothing for the parent or past either end, and keeping focus on the moving child — and Escape cancels a drag. Amend the global Ctrl+Left/Ctrl+Right rows and the Shift+Tab rows in both files so they name this scoped exception instead of contradicting it.
11. Verify every example, error wording, and key chord written into the specs and help against the implementation the preceding subplans landed, quoting refusal wording and chord spellings exactly as the landed code and its tests spell them.

## Design decisions

- Give each settled rule one owning spec and cross-reference it from the others with the `[[filename]]` form (no `.md`) that `ai/guidelines/developer-documentation.md` prescribes, instead of duplicating hierarchy, close, or placement rules across files: `tabs.md` owns membership, strip, close, placement, drag, and cycling; `harness.md` owns delegated-launch parentage, the background launch, and the strip inside the harness body; `remote-server.md` owns projected remote parentage and reconciliation; `tab-navigator.md` owns search eligibility; `websocket-rpc.md` owns the sibling RPC form; `keyboard-navigation.md` and `help/keys.md` own the scoped keys.
- Amend the stale sentences in place rather than appending a parallel hierarchy section: the background-child sentence in `harness.md`, the projected-child placement and reconciliation paragraph in `remote-server.md`, the cycling sentences in `tabs.md`, the navigator's opening definition, and the global Ctrl+Left/Ctrl+Right and Shift+Tab rows in both keyboard files. An appended section that leaves those sentences standing would record two contradictory behaviours.
- Record the sibling RPC as a new worked subsection in `websocket-rpc.md` following the `pluginIntent` example under `### Tab-plugin methods`, because that file has no RPC table to extend: state the boundary refusal, the acknowledgement for a stale request, and the valid move in prose around one envelope example in that style, with field names copied from the landed sibling form.
- Place the help keys as a scoped section in `help/keys.md` following the `**Shell tab controls**` pattern (active only while the named control has focus), and in `product/specs/keyboard-navigation.md` as an amended global row plus a scoped-capture paragraph following the focused-file-navigator pattern, so a reader finds the exception where the global binding is defined.
- Name only specs and the help page in this subplan. User and developer documentation pages are owned by the documentation workflow, not by this feature change.

## Preserved behavior

None found

## Assumptions

1. `product/specs/tabs.md:22` — `### Tab grouping` is the section nested membership, root placement, and branch placement extend.
2. `product/specs/tabs.md:121` — `### Dragging tabs to reorder` is the section the nested-strip drag joins.
3. `product/specs/tabs.md:365` — `### close command` is the section subtree close and last-root quit confirmation extend.
4. `product/specs/harness.md:512` — `### Delegated child launch` is the section local parentage and the in-body strip extend.
5. `product/specs/harness.md:518` — "opens as an ordinary harness tab in the tab group of the harness that launched it, but in the background" is the background-launch sentence the nested wording replaces in place.
6. `product/specs/remote-server.md:1117` — "Each projected child appears as a harness tab in its caller's group without taking the active tab or keyboard focus" is the projected-child paragraph late attachment amends.
7. `product/specs/tab-navigator.md:7` — "`Ctrl+G` (or the `nav` command" is the opening definition descendant search amends.
8. `product/specs/websocket-rpc.md:72` — "`Invalid <method> params`" is the boundary refusal wording the sibling form instantiates as `Invalid reorderTabTo params`.
9. `product/specs/websocket-rpc.md:48` — "Acknowledgement methods reply with `"ok"`" is the reply a stale sibling request receives.
10. `product/specs/keyboard-navigation.md:11` — "| Ctrl+← | Move the current tab one position left |" is the global row the scoped nested-strip exception amends.
11. `product/specs/keyboard-navigation.md:60` — "element marked `data-claims-shift-tab`" is the existing Shift+Tab opt-out mechanism the nested strip reuses.
12. `help/keys.md:47` — "**Shell tab controls** (active only while a shell tab is the visible one):" is the scoped-section pattern the nested-strip keys follow.

## Existing functionality

1. `product/specs/tabs.md:22` — `### Tab grouping` already states placement, `tab move`, and Ctrl+Left/Ctrl+Right reorder within a group; the nested rules amend those sentences in place.
2. `product/specs/tabs.md:121` — `### Dragging tabs to reorder` already states threshold, preview, Escape cancellation, and stale-strip behaviour for the main strip; the nested drag is recorded beside it.
3. `product/specs/harness.md:518` — "the caller keeps its active tab and keyboard focus" already pins the background-child rule the nested wording extends.
4. `product/specs/remote-server.md:1117` — "Attaching reconciles the projected set against the live Attach inventory" already states the reconciliation late attachment joins.
5. `product/specs/tab-navigator.md:7` — "Hidden tabs, docked tabs, and reporting tabs are excluded" already states the exclusions descendant search must keep.
6. `product/specs/websocket-rpc.md:102` — "`pluginIntent` sends a client action to the plugin that owns an open tab:" is the worked-example pattern the sibling form follows; that file has sections and examples, not an RPC table.
7. `product/specs/keyboard-navigation.md:46` — "A focused file navigator tab captures arrow keys" is the scoped-capture pattern the nested-strip paragraph follows.
8. `help/keys.md:47` — "**Shell tab controls** (active only while a shell tab is the visible one):" is the scoped help-section pattern the nested-strip keys follow.

## Implementation steps

1. Update `product/specs/tabs.md`, `product/specs/harness.md`, `product/specs/remote-server.md`, and `product/specs/tab-navigator.md` from the settled behaviour of `tabs-should-support-nesting-1-hierarchy-and-local-parentage.md` through `tabs-should-support-nesting-6-nested-strip-navigation.md`, amending the stale sentences named in the design decisions in place and checking each stated rule against the landed code and the tests those subplans name. In the same pass, correct the Shift+Left/Right cycling rows in `product/specs/keyboard-navigation.md` and `help/keys.md` to root-slot wording. Verify with `$janissary/scripts/run.mjs check-diff`.
2. Record the `reorderTabTo` sibling form from `tabs-should-support-nesting-7-sibling-reorder-rpc.md` in `product/specs/websocket-rpc.md`, quoting `Invalid reorderTabTo params` and the landed field names exactly, and record the nested drag and the named `tab move` for a child from `tabs-should-support-nesting-7-sibling-reorder-rpc.md` and `tabs-should-support-nesting-8-sibling-reorder-interactions.md` in `product/specs/tabs.md` beside `### Dragging tabs to reorder` and the `tab` command rules. Verify with `$janissary/scripts/run.mjs check-diff`.
3. Record the scoped keyboard behaviour from `tabs-should-support-nesting-6-nested-strip-navigation.md` and `tabs-should-support-nesting-8-sibling-reorder-interactions.md` in `product/specs/keyboard-navigation.md` and `help/keys.md`, amending the global Ctrl+Left/Ctrl+Right and Shift+Tab rows in both files to name the nested-strip exception and quoting the landed chord spellings exactly. Verify with `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes and no new test files. Verify the documents by reading them against the implementation: every spec claim names behaviour a landed test pins in the owning subplan — for example the strip and scoped-key behaviour pinned by `web/src/harness/NestedHarnessStrip.test.tsx` and `web/src/useWindowKeys.test.ts`, and the sibling-form refusal pinned by `src/client-params/core.test.ts` — and the help chords match the dispatch the strip implements.

## Out of scope

- Any production, test, or behaviour change, and any re-decision of the behaviour settled in `tabs-should-support-nesting-1-hierarchy-and-local-parentage.md` through `tabs-should-support-nesting-8-sibling-reorder-interactions.md`.
- Pages under the documentation site, which the documentation workflow owns as a follow-up.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read `product/specs/tabs.md`, `product/specs/harness.md`, `product/specs/remote-server.md`, `product/specs/tab-navigator.md`, `product/specs/websocket-rpc.md`, `product/specs/keyboard-navigation.md`, and `help/keys.md`, and confirm each nested-tab rule, the sibling RPC form, and each scoped key matches the implementation with no behaviour described that the code does not do. The edit is incomplete if a stated rule traces to no landed behaviour or test, if hierarchy rules are duplicated instead of cross-referenced with `[[filename]]`, if a global Ctrl+Left/Ctrl+Right, Shift+Tab, or cycling row still contradicts the scoped or root-slot wording beside it, or if a quoted refusal, envelope field name, or chord spelling differs from the landed implementation.
