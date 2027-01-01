# fix(web): resize a hidden-mounted command bar when its tab becomes visible

**Complexity: 2/10** — ~14 added production lines in 1 file, 4 requirements (p=4.19)

### Goal

A command bar that mounts while its tab is hidden must show a usable command line when the tab becomes visible, because a newly opened tab can be left with no visible line to type into. The pull-request backlog entry describes command textareas measuring 0 by 0 in a scratch instance while the underlying tab was running, so a typed command — and the question setup the pull request's verification depends on — never happened.

### Requirements

1. A command bar mounted while hidden, with an empty value, shows its natural one-row height when its tab becomes visible without any value change, instead of staying at the zero height measured while hidden.
2. A command bar mounted while hidden with a multi-line value grows to fit that content when its tab becomes visible, instead of staying collapsed until the next keystroke.
3. Sizing on a value change while visible is unchanged: typing, paste, history recall, and submit-clear still grow and shrink the line to fit the content.
4. Where `ResizeObserver` is unavailable, sizing by value change still works and a hidden measurement never leaves a `0px` inline height behind.

### Design decisions

- The fix lives in `CommandBarShell`, the shared owner of the command bar's chrome and autosize, so every caller (shell, conversation, SQL console, search) gets it without per-tab changes.
- Autosize becomes a single resize routine run on value change and when the bar's root element changes size, rather than on value change alone.
- The resize routine clears the inline height when the measured content height is zero, so the textarea's natural one-row height applies instead of a frozen `0px`.
- Observing the bar root rather than the textarea matters because a textarea with a `0px` inline height does not itself change size when its hidden tab is shown, while the root does.
- No protocol, caller, or command behavior changes; only the bar's own height bookkeeping changes.

### Preserved behavior

1. Typing multi-line content grows the line and deleting back shrinks it, because the value-change sizing path is unchanged — pinned by `grows to fit multi-line content and shrinks back` in `web/src/shared/command-bar/CommandBarShell.test.tsx`.
2. The ghost overlay, above and trailing slots, label, click-to-focus, and owner key handling keep their current rendering, because only the autosize effect changes — pinned by the ghost, slot, label, and focus cases in `web/src/shared/command-bar/CommandBarShell.test.tsx`.
3. The frame's published command-bar height still follows the bar as it resizes, because the existing inset observer is untouched — pinned by `publishes the bar height on the tab frame around it and follows it as it resizes` in `web/src/shared/command-bar/useCommandBarInset.test.tsx`.

### Assumptions

1. Tabs stay mounted while hidden with `display: none`, so a bar can mount and measure zero before its tab is shown — `web/src/shared/tab/MountedTabBody.tsx:31` reads `display: isVisible ? 'flex' : 'none'`.
2. A harness tab has no command bar by design, so this fix targets tabs that render the shared bar; a question on a harness tab is opened by its agent, not typed into a bar that tab does not have — `product/specs/harness.md:955` reads `A harness tab has **no command bar and no transcript**`.
3. This sizing defect predates the collapse-question-panel branch, which does not touch the command bar, so it is repaired here as the recorded entry asks rather than treated as out of scope — `web/src/shared/command-bar/CommandBarShell.tsx:55` reads `useEffect(() => {` with deps `[value, inputRef]` at line 60.

### Existing functionality

1. The current shrink-to-zero-then-grow autosize is reused as the resize routine — `web/src/shared/command-bar/CommandBarShell.tsx:58` reads `element.style.height = '0';` followed by the `scrollHeight` assignment.
2. The guarded `ResizeObserver` construction pattern is reused from the inset hook beside it — `web/src/shared/command-bar/useCommandBarInset.ts:25` reads `typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(publish)`.
3. The `scrollHeight` stubbing pattern for sizing tests is reused — `web/src/shared/command-bar/CommandBarShell.test.tsx:34` reads `Object.defineProperty(input, 'scrollHeight', {`.

### Implementation steps

1. In `web/src/shared/command-bar/CommandBarShell.tsx`, turn the value-only autosize effect into a resize routine that clears the inline height on a zero measurement, runs it on value change, and also runs it from a `ResizeObserver` on the bar root (guarded for environments without one), disconnecting on cleanup; then run `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/shared/command-bar/CommandBarShell.test.tsx`, add the hidden-mounted cases named under Tests, stubbing `scrollHeight` and the observer the way neighboring command-bar tests do, restoring globals afterwards; then run `$janissary/scripts/run.mjs check-diff`.
3. Update the shared command-bar wording in `product/specs/tab-plugins.md` so the spec states a hidden-mounted bar is sized for its content when its tab becomes visible; then run `$janissary/scripts/run.mjs check-diff`.

### UI design

1. The command line at the foot of a shell, conversation, SQL console, or search tab: a tab that was opened while another tab was showing now presents a visible one-row (or content-height) line with the caret able to land in a real box when it is selected, instead of an invisible zero-height line. No new controls, states, or key bindings; focus behavior is unchanged.

### Tests

- `web/src/shared/command-bar/CommandBarShell.test.tsx`: a bar whose `scrollHeight` reads 0 at mount (the hidden measurement) carries no `0px` inline height, and when the measurement becomes available and the observed root reports its new size, the height becomes the one-row measurement — covers Requirement 1 and fails on the old value-only effect, which never re-runs without a value change.
- `web/src/shared/command-bar/CommandBarShell.test.tsx`: a bar mounted hidden with a two-line value grows to the two-line measurement when the observed root reports its new size — covers Requirement 2.
- The existing `grows to fit multi-line content and shrinks back` case covers Requirement 3 unchanged.
- Requirement 4 is covered by the existing value-change cases running in jsdom, which has no `ResizeObserver` global in this file.

### Out of scope

- Giving harness, editor, page, or file-navigator tabs a command bar; the harness spec settles that they have none, and a question on a harness tab is opened by its agent.
- Changing how a collapsed question panel moves focus to the tab behind it; `focusQuestionTab` already skips hidden bodies and prefers a command-bar textarea.
- Any server, protocol, or command-dispatch change.

### Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm the command-bar cases pass. Then, in a scratch instance, open a second shell tab while a different tab is active (or unselect a docked shell in favour of another docked tab, then reselect it): selecting the shell shows a visible command line at its natural height, clicking it places the caret, and Shift+Enter grows it to two lines — before the fix the line stayed invisible at zero height until a character was typed.
