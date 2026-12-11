# Extract the shell command bar's keyboard precedence chain into a plain decision module

**Complexity: 4/10** — about 85 added production lines across 1 edited file carrying 6 requirements and 13 scenarios (p=5.22)

## Goal

`onBarKeyDown` in `web/src/plugins/shell/ShellTab.tsx` interleaves about ten precedence decisions inside the component, so the rule order can only be exercised by rendering the whole tab and a branch reordered during an unrelated edit can silently change who owns a key. Moving that chain verbatim into a plain module that takes its collaborators as a deps object lets each branch and each short-circuit be unit-tested with fake deps, while the component keeps only supplying collaborators and executing through a one-line `useCallback` delegation, with no observable behavior change.

## Requirements

1. A new plain module `web/src/plugins/shell/shell-bar-keys.ts` exports `handleShellBarKeyDown(deps, event)` holding the current `onBarKeyDown` body, in the current order: blocking overlay, Shift+Tab focus, queue key, overlay-owns-bar, history popup, completion picker, bare Escape, terminal copy, shell control keys, Tab completion, then the baseline handler.
2. `ShellTab.tsx` keeps its `useCallback` as a one-line delegation to `handleShellBarKeyDown` with the same dependency array as today, and no precedence branch remains in the component.
3. The deps type carries the collaborators the body already closes over: the `appBar` fields and callbacks it reads (`blockingOverlayOpen`, `overlayOwnsCommandBar`, `onDeleteQueued`), `bar.onKeyDown`, `completion`, the `queueOpen`/`draft`/`historyOpen` state, `handleQueueKey`, `handleTerminalCopyKey`, `handleShellControlKey`, `focusTerminal`, `setDraft`, `setMatches`, `inputReference`, `terminalSelection`, `write`, and `capabilities.copyText`.
4. `web/src/plugins/shell/shell-bar-keys.test.ts` drives the function with fake deps and fake events, with one case per precedence branch plus short-circuit cases asserting later probes are not called once an earlier branch returns (history popup open ⇒ completion and baseline untouched; bare Escape with empty draft falls through).
5. `web/src/plugins/shell/ShellTab.test.tsx` passes unchanged, pinning that no branch's visible effect moved.
6. No observable behavior changes: the same collaborators are invoked in the same short-circuit order with the same arguments and the same `preventDefault`/`stopPropagation` calls in every branch.

## Design decisions

- Keep the extracted body verbatim and in order, substituting only `deps.` reads for the closure variables, so the precedence itself cannot change during the move; the backlog proposal names this verbatim move explicitly.
- Pass the three `command-bar-keys` handlers through deps rather than importing them in the new module, so a test can fake each probe and assert that later probes were never called, which is the short-circuit evidence the backlog asks for.
- Type deps structurally and narrowly (the `completion` subset the body calls, the `appBar` fields it reads, plain callback signatures for the setters and handlers) instead of importing the whole hook return types, so the module stays a plain decision module with no React hook objects beyond the event and ref types it already uses, matching the `createShellScrollKeyHandlers` target-object precedent in the same feature.
- Keep the `useCallback` in `ShellTab.tsx` and its dependency array exactly as they are, building the deps object inline in the delegation; every value the deps object reads is already in that array or is a stable import or ref, so no collaborator can be captured staler than it is today.

## Preserved behavior

1. A blocking overlay swallows every bar key, and an overlay that owns the command bar leaves its keys to the window handler. The regression to avoid is a popup-open key reaching the bar, or a bar key reaching the shell, while an overlay is up. Representative tests: `leaves application overlay keys to the window handler` and `disables shell input while Quick Open is visible` in `web/src/plugins/shell/ShellTab.test.tsx`.
2. Shift+Tab in the bar moves focus to the terminal, prevented and stopped, before the queue probe runs. The regression to avoid is Shift+Tab being taken by the queue surface or by section cycling. Representative test: `moves focus between the command bar and terminal with Shift+Tab` in `web/src/plugins/shell/ShellTab.test.tsx`.
3. While the queue popup is open over this tab, Return is not submitted and Backspace on an empty line deletes the selected queue entry. The regression to avoid is a queued line being submitted, or an empty-line Backspace editing the draft instead of the queue. Representative tests: `does not submit the selected queue line when Return is pressed` and `deletes the selected queue entry when Backspace is pressed on an empty line` in `web/src/plugins/shell/ShellTab.test.tsx`.
4. While the history popup is open, its window listener owns Up, Down, Return and Escape, so the bar does not also recall or submit. The regression to avoid is one ArrowUp both moving the popup selection and rewriting the bar. Representative test: `keeps the keyboard in the command bar while its history popup is open` in `web/src/plugins/shell/ShellTab.test.tsx`.
5. The completion picker owns its keys while open, and Tab otherwise requests completion at the draft and caret. The regression to avoid is Escape clearing the draft beneath an open picker, or Tab falling through to the baseline keymap. Representative tests: `dismisses completion choices on Escape without changing the command line` and `completes from the application and shows a picker when there is a choice` in `web/src/plugins/shell/ShellTab.test.tsx`.
6. A bare Escape with a nonempty draft clears the draft and the matches without scrolling or submitting. The regression to avoid is Escape also reaching the baseline handler or the scroll keys. Representative test: `clears a nonempty command line on Escape without scrolling or submitting` in `web/src/plugins/shell/ShellTab.test.tsx`.
7. The terminal copy chord copies the terminal selection when the bar holds no selection of its own, and the shell control keys reach zsh ahead of the baseline keymap. The regression to avoid is a copy chord lost to the baseline return, or Ctrl+C reaching the window handler instead of the shell. Representative tests: `copies a dragged terminal selection on Ctrl+Shift+C after the click returns the keyboard to the bar` and `sends Ctrl+C to the shell when the bar holds no selection` in `web/src/plugins/shell/ShellTab.test.tsx`.
8. An ordinary key reaches the baseline handler last. The regression to avoid is history recall or ghost acceptance being shadowed by a shell branch. Representative test: `shows and accepts a ghost suggestion from the application global history` in `web/src/plugins/shell/ShellTab.test.tsx`.

## Assumptions

1. The chain to move is `onBarKeyDown` at `web/src/plugins/shell/ShellTab.tsx:115`, with branches at lines 116 (blocking overlay), 117 (Shift+Tab), 123 (queue key), 124 (overlay owns bar), 129 (history open), 130 (completion picker), 131 (bare Escape), 138 (terminal copy), 141 (shell control keys), 142 (Tab completion) and 147 (baseline), and its dependency array at line 148.
2. `handleQueueKey` (`web/src/plugins/shell/command-bar-keys.ts:4`), `handleShellControlKey` (line 20) and `handleTerminalCopyKey` (line 42) are already plain functions taking an event and plain arguments, so each can be carried in deps and faked in tests without changing its signature.
3. `completion.onPickerKey` (`web/src/plugins/shell/useShellCompletion.ts:51`) returns whether the picker took the key, and `completion.request` (line 30) takes `(line, cursor)`, so the deps `completion` subset needs only those two members.
4. `bar.onKeyDown` is typed `(event: React.KeyboardEvent<HTMLTextAreaElement>) => void` in `web/src/shared/command-bar/useCommandBarKeys.ts:25`, so the extracted function's event parameter keeps that type and tests fake it with a cast, following `web/src/editor/handleSuggestKeyDown.test.ts:55`.
5. The `appBar` fields the body reads are `blockingOverlayOpen`, `overlayOwnsCommandBar` and the optional `onDeleteQueued` in `web/src/shared/command-bar/app-command-bar-scope.ts:39`, so deps needs only those three rather than the whole `AppCommandBar`.
6. `ShellTab.test.tsx` exercises every branch through the rendered tab today, so requiring it to pass unchanged pins the move, as the backlog proposal states.

## Existing functionality

1. `handleQueueKey`, `handleTerminalCopyKey` and `handleShellControlKey` in `web/src/plugins/shell/command-bar-keys.ts:4` already own the queue, copy and control decisions; the new module calls them through deps and their behavior is unchanged.
2. `useShellCompletion` in `web/src/plugins/shell/useShellCompletion.ts:17` returns `onPickerKey` (line 51) and `request` (line 30); the new module receives that object through deps and calls the same two members in the same places.
3. `useCommandBarKeys` in `web/src/shared/command-bar/useCommandBarKeys.ts:73` owns the baseline keymap behind `bar.onKeyDown`; the new module calls it last exactly as the component does today.
4. `createShellScrollKeyHandlers` in `web/src/plugins/shell/shell-scroll-keys.ts:7` is the feature's precedent for a plain module taking a narrow target object of collaborators and returning key handling that tests drive with fakes (`shell-scroll-keys.test.ts:5`).

## Implementation steps

1. Create `web/src/plugins/shell/shell-bar-keys.ts` exporting the deps type and `handleShellBarKeyDown(deps, event)` with the `onBarKeyDown` body moved verbatim in order, reading collaborators from deps, and rewire `ShellTab.tsx` so its existing `useCallback` is a one-line delegation building the deps object from the values it already closes over, with the dependency array unchanged. Build with `$janissary/scripts/run.mjs check-diff`.
2. Add `web/src/plugins/shell/shell-bar-keys.test.ts` with fake deps and fake events covering every branch and short-circuit named in Tests. Build with `$janissary/scripts/run.mjs check-diff`.
3. Confirm `web/src/plugins/shell/ShellTab.test.tsx` passes unchanged under check-diff, which selects it for the changed ShellTab. Build with `$janissary/scripts/run.mjs check-diff`.
4. Confirm no spec or documentation text needs a change: `product/specs/shell-tab.md` already describes the keyboard behavior this preserves (Shift+Tab at line 41, the history popup and completion picker rules), and no key binding, command or flag changes, so `help/` and `documentation/user-documentation/` are untouched. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `web/src/plugins/shell/shell-bar-keys.test.ts` (new): one case per branch — blocking overlay returns with no probe called; Shift+Tab prevents, stops and focuses the terminal with the queue probe uncalled; a handled queue key returns before the overlay, history, picker and baseline probes; overlay-owns-bar returns after the queue probe; history open returns with completion and baseline uncalled; a handled picker key returns before Escape handling, copy, control and baseline; bare Escape with a draft prevents, stops, clears draft and matches, and leaves copy, control and baseline uncalled; bare Escape with an empty draft falls through to copy, control and baseline; a handled copy key returns before control and baseline; a handled control key returns before Tab completion and baseline; Tab requests completion with the draft and the input's selection start (and the draft length when there is no input element) and does not reach baseline; an ordinary key reaches baseline only after every probe declines. Requirements 1, 3 and 4.
- `web/src/plugins/shell/ShellTab.test.tsx` passes unchanged, pinning every branch's visible effect through the rendered tab. Requirement 5.

## Out of scope

- Changing the precedence order, any branch's condition, or any `preventDefault`/`stopPropagation` call.
- Changing `command-bar-keys.ts`, the completion picker logic in `useShellCompletion.ts`, or the baseline keymap in `useCommandBarKeys.ts`.
- Extracting any other `ShellTab` logic (the terminal-surface Shift+Tab capture, chord claims, submit/queue hooks) into the new module.
- Any spec, `help/` or user-documentation change; no observable behavior changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it is clean. Then run `npx vitest run web/src/plugins/shell/shell-bar-keys.test.ts web/src/plugins/shell/ShellTab.test.tsx` and confirm both suites pass. The visible failure this guards against is a key reaching the wrong owner in the shell tab — ArrowUp recalling in the bar while the history popup also moves, or Escape clearing the draft beneath an open completion picker — which the unchanged tab suite and the new per-branch probes would each show.
