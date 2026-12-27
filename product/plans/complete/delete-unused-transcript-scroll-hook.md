# Delete the unused shared transcript scroll hook

**Complexity: 1/10** — 0 lines added, 1 production file deleted, 1 requirement, 2 scenarios (p=2.77)

## Goal

Remove `useTranscriptScroll` and its test from `web/src/shared/transcript/`, because no production component uses the hook and its passing tests make scroll keys look supported in every transcript while the shell tab actually runs a separate handler. Replace the guideline example that names the deleted hook with an existing hook. Report, without fixing, the difference between the specs' Ctrl+P and Ctrl+N description and the shell handler.

## Requirements

1. `web/src/shared/transcript/useTranscriptScroll.ts` is deleted.
2. `web/src/shared/transcript/useTranscriptScroll.test.ts` is deleted with it.
3. `ai/guidelines/react-code-organization.md` no longer names `useTranscriptScroll` as an example hook; it names an existing hook such as `useTranscriptPin`.
4. `web/src/shared/transcript/useTranscriptPin.ts`, used by `Transcript.tsx` to follow output, is unchanged.
5. `web/src/plugins/shell/shell-scroll-keys.ts`, `useShellScrollKeys.ts`, and `shell-scroll-keys.test.ts` are unchanged.
6. No functional spec, `help/` file, or user-documentation file is changed, because deleting unused code changes no runtime behavior.
7. The final report states that `product/specs/transcript.md`, `product/specs/keyboard-navigation.md`, and `documentation/user-documentation/getting-started/keyboard.md` describe Ctrl+P and Ctrl+N as one-line transcript scrolling, while `shell-scroll-keys.ts` implements no Ctrl+P or Ctrl+N handling.

## Design decisions

- Delete the hook outright rather than moving it, because it has no production consumer and leaving a re-export would keep the shared-with-no-consumer problem the backlog item identifies.
- Replace the guideline example with `useTranscriptPin`, because that hook exists, is used by `Transcript.tsx`, and illustrates a purpose-named hook.
- Leave the specs and documentation untouched, per the backlog item, and report the Ctrl+P and Ctrl+N difference instead of deciding here whether the specs or the shell handler are right.
- Add no new tests, because the only test for the deleted hook is deleted with it and the kept hooks already have colocated tests.

## Preserved behavior

1. Transcript output-following through `useTranscriptPin` continues to work as before; the regression guarded against is a transcript that stops pinning to the bottom or reacting to a search highlight. The representative existing test is `scrolls a highlighted hit with two lines of context instead of pinning to the bottom` in `web/src/shared/transcript/useTranscriptPin.test.tsx`.
2. Shell scroll keys continue to work as before, including half-screen PageUp and PageDown, accelerated Shift or Ctrl arrow scrolling, and Escape jumping to the bottom; the regression guarded against is a shell transcript that stops responding to those keys. The representative existing test is `scrolls by half a screen and returns to the bottom` in `web/src/plugins/shell/shell-scroll-keys.test.ts`.

## Assumptions

1. No production file imports the hook — `web/src/shared/transcript/useTranscriptScroll.ts:16` exports `useTranscriptScroll`, and the only import of it is `web/src/shared/transcript/useTranscriptScroll.test.ts:4`, confirmed by a repository search.
2. `Transcript.tsx` uses the pin hook, not the scroll hook — `web/src/shared/transcript/Transcript.tsx:5` imports `useTranscriptPin` from `./useTranscriptPin`.
3. The shell handler has no Ctrl+P or Ctrl+N branch — `web/src/plugins/shell/shell-scroll-keys.ts:10` handles PageUp, PageDown, Escape, and modified arrows only.

## Existing functionality

1. `useTranscriptPin` in `web/src/shared/transcript/useTranscriptPin.ts:14` is the existing purpose-named hook that replaces `useTranscriptScroll` as the guideline example.
2. `createShellScrollKeyHandlers` in `web/src/plugins/shell/shell-scroll-keys.ts:7` is the scroll-key handler the shell tab actually runs, and it stays untouched.

## Implementation steps

1. Delete `web/src/shared/transcript/useTranscriptScroll.ts` and `web/src/shared/transcript/useTranscriptScroll.test.ts`, then run `$janissary/scripts/run.mjs check-diff` to confirm no production import breaks.
2. Replace `useTranscriptScroll` with `useTranscriptPin` in the hook-naming example in `ai/guidelines/react-code-organization.md`, then run `$janissary/scripts/run.mjs check-diff` again.

## Tests

No new tests. The deleted hook's test file is deleted with the hook. The preserved-behavior tests named above — `useTranscriptPin.test.tsx` and `shell-scroll-keys.test.ts` — must keep passing, verified through `$janissary/scripts/run.mjs check-diff`.

## Out of scope

- Adding Ctrl+P and Ctrl+N to `shell-scroll-keys.ts` or to any other transcript handler.
- Changing `product/specs/transcript.md`, `product/specs/keyboard-navigation.md`, `help/`, or user documentation to match the shell handler.
- Editing historical references in `product/plans/complete/` or `CHANGELOG.md`.
- Moving or renaming `useTranscriptPin` or the shell scroll-key modules.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it passes, which type-checks the client with the hook deleted and runs the related kept tests. Then search for `useTranscriptScroll` and confirm the only remaining matches are historical plans, the changelog, and the backlog entry being removed. Confirm by reading the shell handler and the two specs that the Ctrl+P and Ctrl+N difference is real, and state that difference in the final report.
