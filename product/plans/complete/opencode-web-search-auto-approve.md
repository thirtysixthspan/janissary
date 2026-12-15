# Auto-approve opencode's Web Search question in harness runs

**Complexity: 4/10** — ~50 added lines in 1 production file, 7 requirements, 9 scenarios (p=5.08)

## Goal

An opencode harness run that reaches for web search can stop on opencode's built-in Web Search question instead of proceeding:

```
┃  Web Search
┃
┃  Allow OpenCode to search the web for up-to-date information?
┃
┃  1. Allow search via Exa, Firecrawl, Parallel, Tavily, TinyFish
┃  2. Choose another provider
┃  3. Disable web search
┃
┃  ↑↓ select  enter submit  esc dismiss
```

The issue (`product/backlog/issues.md`, ready section) asks to add auto-approve for opencode harness runs for questions like this one. Today the opencode gate detector recognizes only the `△ Permission required` panel, so this question is never answered: an interactive tab sits on it, and a delegated run stalls with nobody to answer, because a delegated child has no user at its terminal. Recognizing this one question in the same detector makes the existing auto-approver submit its first option — allow search via the listed providers — automatically, while every other opencode question still waits for the user.

## Requirements

1. When auto-approve is active for an opencode tab or run, the Web Search question shown above is answered automatically by submitting the highlighted first option (`Allow search via …`), so the run proceeds with web search allowed through the providers opencode lists.
2. The question is recognized in the shape reported in `product/backlog/issues.md`: a `Web Search` title, the `Allow OpenCode to search the web …` question line, then options `1. Allow search via …`, `2. Choose another provider`, and `3. Disable web search` in that order, then the `↑↓ select  enter submit  esc dismiss` footer.
3. The provider names inside the first option are not part of the match, since which providers opencode lists varies with configuration; the `Allow search via` prefix is.
4. The match survives the renderings the permission panel already survives: opencode's sidebar text sharing the title row, a footer clipped by a narrow panel (whole `enter submit`, clipped `enter subm…`, or clipped back to the leading `↑↓ select`), and a rendering without the `┃` panel border.
5. Anything else is not answered: a different opencode question panel, the Web Search title without the full ordered option set, a footer that arrives before the options, and prose that merely mentions web search or permission.
6. With auto-approve off (`--no-auto-approve`), the question waits for the user exactly as today; the change only widens what the existing approver answers, and an approved question records the same `Auto-approved a permission prompt` notification with its screen capture.
7. The stuck-prompt behaviour is unchanged: a question screen that Enter does not clear is answered at most three times, after which auto-approve stands down with the existing notification.

## Design decisions

- Extend the existing opencode detector instead of adding a second approver or a run-only path: `detectOpencodePermissionGate` gains a second recognized family for this question, so `HarnessAutoApprover`, its loop guard, stand-down, notifications, busy tracking, and the remote far-side pipeline all pick the behaviour up unchanged (Requirements 1, 6, 7).
- Match by structure in order — title, question line, option 1, option 2, option 3, submit footer — with each anchor a trimmed, border-stripped prefix, following the permission panel's own predicates. The provider list, the rest of the question sentence, and any wrapped continuation of the first option stay out of the signature (Requirements 2, 3, 5).
- Submit with the existing `OPENCODE_APPROVAL_KEYSTROKE` (`\r`): the question is a selected-row menu whose first option is the allow choice, so Enter takes it — never `Choose another provider` or `Disable web search` (Requirement 1).
- Scope the family to this one built-in question, not to opencode question panels in general: a model asking the user a substantive question through the same panel shape must still get its answer from the user, and picking a model's first option blindly would answer questions nobody asked the app to answer (Requirement 5).
- Accept the submit footer whole, clipped, or reduced to its leading select hint, mirroring how the permission panel's confirm footer accepts `⇆ select`: opencode clips the right-aligned hint at the panel edge beside its sidebar rather than wrapping it, and the truncated screens for the permission panel already proved the pattern (Requirement 4).
- Gate on the tab's existing auto-approve flag rather than on delegated-run status: delegated opencode runs already launch with auto-approve on (`serve-delegation-launch.ts`), interactive tabs default it on and can opt out with `--no-auto-approve`, and the capture wiring only builds an approver when the flag is set (Requirements 1, 6).
- Keep the exported detector name and the shared notification text: callers (the gate table, busy tracking) read "a prompt the approver answers", and the capture linked from the notification shows exactly what was answered.

## Preserved behavior

1. The `△ Permission required` panel is still recognized in every rendering it matches today (whole or clipped hint, with or without `Allow always`, beside a sidebar, borderless), and opencode's `Always allow` follow-up stage is still never answered — guarded by the existing cases in `src/harness/opencode-permission-gate.test.ts`, notably `matches the reported external-directory prompt`, `matches a prompt whose hint footer is truncated by opencode’s sidebar`, and `does not match the Always allow confirmation stage`.
2. Claude and codex gates still route only to their own detectors, and an opencode prompt still matches neither — guarded by `does not match claude- or codex-shaped gates against opencode` and `does not match an opencode prompt against claude or codex` in `src/harness/auto-approve.test.ts`.
3. The approve/stand-down accounting is unchanged — three approvals of an identical gate, then one stand-down notification, reset by a non-gate capture — guarded by `suppresses re-injection once the identical gate outlasts three approvals, notifying once` in `src/harness/auto-approve.test.ts`.

## Assumptions

1. The reported screen text is the question's stable shape: `src/harness/opencode-permission-gate.ts:23` is where the current title anchor lives (`text.startsWith('△ Permission required')`), and the issue's fixture supplies the second family's anchors verbatim (`Web Search`, `Allow OpenCode to search the web for up-to-date information?`, `1. Allow search via …`, `2. Choose another provider`, `3. Disable web search`, `↑↓ select  enter submit  esc dismiss`).
2. The first option is the highlighted default, as with the permission panel: `'\r'` at `src/harness/opencode-permission-gate.ts:4` (`OPENCODE_APPROVAL_KEYSTROKE`) "confirms the highlighted option", and the approver acts on the first capture of a new prompt before a user could move the selection.
3. The border-stripping and row handling already apply to any panel line: `panelText` at `src/harness/opencode-permission-gate.ts:11` strips "opencode's leading panel border", so the question's `┃` rows and a borderless rendering read the same way.

## Existing functionality

1. The pure per-harness detector to extend: `detectOpencodePermissionGate` at `src/harness/opencode-permission-gate.ts:61`, already structured as title → option row → footer over border-stripped lines.
2. The approver loop that injects, counts repeats, stands down, and notifies: `HarnessAutoApprover` at `src/harness/auto-approve.ts:112`, wired per tab only when auto-approve is on (`buildAutoApprover` behind `autoApprove` in `src/harness/capture/wire.ts:30`), and run identically on the far side for remote harnesses (`src/remote/serve-processes-detect.ts`).
3. Delegated runs already request auto-approve for opencode: `autoApprove: supportsHarnessAutoApprove(launch.harness)` at `src/remote/serve-delegation-launch.ts:132`, so no launch-path change is needed for runs.
4. Busy tracking already treats a recognized gate as idle-and-waiting: `detectPermissionGate(capture.text, harnessName)` at `src/harness/busy-status.ts:55`, so the question badges a `--no-auto-approve` tab as waiting and clears once answered.

## Implementation steps

1. In `src/harness/opencode-permission-gate.ts`, add the Web Search family beside the permission panel's predicates: a title predicate (`Web Search` prefix), the question-line prefix (`Allow OpenCode to search the web`), the three ordered option prefixes (`1. Allow search via`, `2. Choose another provider`, `3. Disable web search`), and a submit-footer predicate accepting `enter submit` whole, the bounded clipped prefix `enter subm` followed by end-of-line or the completing `it`, or the leading `↑↓ select` — mirroring `isConfirmFooter`'s bounded-prefix and select-hint logic. `detectOpencodePermissionGate` then matches when either family matches, keeping the sequential find-after discipline the permission family uses. Comments record that this is opencode's built-in web-search provider question, that Enter takes its first (allow) option, and why generic question panels are left alone. Build command for this and every step: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Surface: the existing opencode harness tab's terminal panel. No layout, focus, or key-binding change; the only visible difference is that this prompt now clears by itself when auto-approve is on (with the existing auto-approve notification and capture link), and that a `--no-auto-approve` tab held at it is badged as waiting for the user through the existing gate signal. The busy/idle states are the existing ones: submitting moves the tab back to work, and a question Enter cannot clear stands down after three identical answers exactly like a permission prompt.

## Tests

Follow [Testing practices](../../ai/guidelines/testing-practices.md#writing-and-placing-tests) (in the project tree: `ai/guidelines/testing-practices.md`).

- `src/harness/opencode-permission-gate.test.ts` — new fixtures and cases:
  - matches the Web Search question exactly as reported in `product/backlog/issues.md` (Requirement 2);
  - matches it beside opencode's sidebar: sidebar text sharing the title row and the footer clipped to `enter subm` (Requirement 4);
  - matches it with the footer clipped back to `↑↓ select` (Requirement 4);
  - matches it rendered without the panel border (Requirement 4);
  - does not match a different question panel with the same shape (different title, question, and options, same footer) (Requirement 5);
  - does not match the Web Search title and question without the third option, or with the footer above the options (Requirement 5);
  - does not match prose mentioning the question (Requirement 5).
- `src/harness/auto-approve.test.ts` — the reported question as a routed fixture:
  - `detectPermissionGate` matches it for `opencode` and not for `claude` or `codex` (Requirements 1, 5; Preserved behavior 2);
  - `HarnessAutoApprover` for `opencode` injects `\r` once and sends the `Auto-approved a permission prompt` notification on it (Requirements 1, 6).
- Existing suites listed under Preserved behavior pass unchanged.

## Out of scope

- Answering opencode question panels in general, including model-asked questions through the same panel shape: those wait for the user, as Janissary's own `question` tool does.
- Choosing a provider deliberately (the `Choose another provider` follow-up screens), disabling web search, or pre-configuring opencode's web-search permission through launch config instead of answering the prompt.
- Claude's and codex's web-search or question prompts; neither harness was reported.
- Quoting the provider list, question sentence tail, or option wording beyond the prefixes named above, so a future opencode wording change fails safe (prompt waits) rather than answering the wrong thing — the same trade the permission panel makes.

## Verification

- `$janissary/scripts/run.mjs check-diff` — lint, typecheck, and the affected tests pass.
- Manual: launch an opencode harness tab with auto-approve on, let it call web search with no provider chosen, and confirm the Web Search question clears on its own with an `Auto-approved a permission prompt` notification linking the screen. Repeat with `--no-auto-approve` and confirm the question stays on screen, the tab is badged waiting, and answering it by hand works. A visible failure is the question still sitting there after the capture settles, or any other opencode question answering itself.
