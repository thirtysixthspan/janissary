# Test a bare line-feed as an Enter in the draft parser

**Complexity: 1/10** — 0 production lines added, 0 production files edited, 2 requirements, 2 scenarios (p=2.76)

## Goal

Pin the bare line-feed branch of the keep-alive draft parser (`src/harness/keep-alive-keys.ts`) with test cases, so a submission whose Enter arrives as a bare line-feed is counted as an Enter outside a paste and clears the draft, instead of being able to pass every test while never starting the countdown from that turn. The recorded entry states: "A bare line-feed is never tested as an Enter by the draft parser." This is a test-only repair; the production parser already enters on a line-feed outside a paste.

## Requirements

1. Typed text followed by a bare line-feed alone outside a paste reports an Enter, reports content before that Enter, and clears the draft.
2. A bare line-feed alone outside a paste reports an Enter, reports no content before that Enter, and leaves no draft.

## Design decisions

- Make a test-only change in `src/harness/keep-alive.test.ts`: production code already enters on carriage return or line-feed in `advancePlainCharacter`, so no production edit is needed unless a new case exposes a defect, in which case the plan is updated before any production change.
- Add the cases inside the existing `advanceKeepAliveDraft` describe block, beside the carriage-return Enter cases and the carriage-return/line-feed pair case, rather than a new test file, so the wrong implementation named in the recorded entry fails a case in the file it already lives in.
- Mirror the two neighboring carriage-return cases exactly with a line-feed: typed text in one chunk and a bare `'\n'` in the next chunk, and a bare `'\n'` with no preceding text, asserting `enterOccurred`, `contentBeforeEnter`, and `hasDraft` each time. Entering only on carriage return would fail both new cases while passing every existing case, because the pair case consumes its line-feed through the carriage-return skip and the paste case treats its line-feed as content.
- Change no spec or help page: the fix changes no user-visible behavior, command, flag, or key binding, and only pins behavior the completed subplan `product/plans/complete/harness-keep-alive-4-keep-alive-module.md` already specifies for a human Enter outside a paste; no sentence in `product/specs/harness.md` describes the draft parser's Enter variants, and the draft text lands with the later wiring subplans.

## Preserved behavior

1. Typed text drafts and a carriage-return Enter releases it, reporting the content before that Enter. Pinned by `src/harness/keep-alive.test.ts` "drafts typed text and releases it on Enter, reporting the content before that Enter", which must keep passing.
2. A bare carriage-return Enter reports no content before it and ends the draft. Pinned by `src/harness/keep-alive.test.ts` "reports no content before a bare Enter", which must keep passing.
3. A same-chunk carriage-return/line-feed pair counts as one Enter and ends the draft, reporting the content before it. Pinned by `src/harness/keep-alive.test.ts` "counts a same-chunk carriage-return/line-feed pair as one Enter and ends the draft", which must keep passing.
4. A line-feed inside a paste is content, reports no Enter, and does not end the draft. Pinned by `src/harness/keep-alive.test.ts` "holds a paste containing line breaks and does not release it on an Enter inside the paste", which must keep passing.

## Assumptions

1. A plain character outside a paste enters on carriage return or line-feed: `src/harness/keep-alive-keys.ts:75` `if (character === '\r' || character === '\n') {`.
2. Only a carriage return skips a following line-feed, so a bare line-feed consumes itself alone: `src/harness/keep-alive-keys.ts:82` `return character === '\r' && text[next] === '\n' ? next + 1 : next;`.
3. The paste branch runs before the Enter check, so a line-feed inside a paste stays content: `src/harness/keep-alive-keys.ts:70` `if (progress.inPaste) {`.
4. No existing case in `src/harness/keep-alive.test.ts` sends a bare line-feed outside a paste: the Enter cases at `src/harness/keep-alive.test.ts:60` and `src/harness/keep-alive.test.ts:70` send `'\r'`, the paste case at `src/harness/keep-alive.test.ts:77` sends its line-feed inside a paste, and the pair case at `src/harness/keep-alive.test.ts:182` consumes its line-feed through the carriage-return skip.

## Existing functionality

1. `advanceKeepAliveDraft` in `src/harness/keep-alive-keys.ts:91` is the pure entry point every existing draft case drives directly through the `draftState()` helper in `src/harness/keep-alive.test.ts:55`; the new cases reuse both unchanged.
2. The typed-text-then-Enter shape in `src/harness/keep-alive.test.ts:60` "drafts typed text and releases it on Enter, reporting the content before that Enter" and the bare-Enter shape in `src/harness/keep-alive.test.ts:70` "reports no content before a bare Enter" are the neighbors the new line-feed cases mirror.

## Implementation steps

1. In `src/harness/keep-alive.test.ts`, beside the carriage-return cases, add a case that drafts typed text in one chunk and releases it with a bare `'\n'` in the next chunk, asserting the Enter, the content before it, and the cleared draft (requirement 1). Run `npm --silent run check:diff -- --quiet`.
2. Add a case sending a bare `'\n'` with no preceding text, asserting the Enter, no content before it, and no draft (requirement 2). Run `npm --silent run check:diff -- --quiet`.
3. Confirm no production file, spec, or help page changes: if any new case fails against the current parser, update this plan before changing production code, per the design decisions.

## Tests

- `src/harness/keep-alive.test.ts` (new cases in the `advanceKeepAliveDraft` describe block): requirement 1 is covered by typed text followed by a bare line-feed in a later chunk, asserting `enterOccurred` true, `contentBeforeEnter` true, and `hasDraft` false; requirement 2 by a bare line-feed alone, asserting `enterOccurred` true, `contentBeforeEnter` false, and `hasDraft` false.
- Each new case rejects a wrong implementation the current file passes: entering only on carriage return fails both new cases while the pair case still passes through its carriage-return skip and the paste case still treats its line-feed as content; entering on a line-feed only after content fails requirement 2.

## Out of scope

- Any production change in `src/harness/keep-alive-keys.ts`: the parser already enters on a bare line-feed per requirements 1 and 2, and this plan only pins that behavior.
- Spec or help text changes; no command, flag, binding, or user-visible behavior changes.
- Backlog entries other than "A bare line-feed is never tested as an Enter by the draft parser.", which is removed when this plan completes.

## Verification

1. Run `npm --silent run check:diff -- --quiet`; the changed test file's lint, typecheck, and tests must pass.
2. Fault-detection check: temporarily narrow `advancePlainCharacter` in `src/harness/keep-alive-keys.ts` so it enters only on carriage return, rerun the diff check, and confirm the new line-feed cases fail while the neighboring carriage-return, pair, and paste cases still pass; then revert the temporary narrowing and rerun the diff check to green. The shipped diff contains no production change.
3. Reading check: the final diff touches only `src/harness/keep-alive.test.ts`, this plan's move to `complete/`, and the removal of the resolved backlog entry. Any production diff is a failure.
