# Pin the draft parser's string-escape branch

**Complexity: 2/10** — 0 production lines added, 0 production files edited, 4 requirements, 11 scenarios (p=3.63)

## Goal

Exercise the DCS, SOS, PM, and APC string-escape branch of the keep-alive draft parser (`src/harness/keep-alive-keys.ts`) with test cases, so a terminal
string escape arriving in the human-input stream can never be mistaken for typed text and leave a phantom draft holding every due keep-alive prompt. The
recorded entry states: "The draft parser's string-escape branch is never exercised by any case." This is a test-only repair; the production parser already
consumes these sequences correctly.

## Requirements

1. For each of ESC P, ESC X, ESC ^, and ESC _, a BEL-terminated string escape whose payload contains printable characters and a carriage return drafts
   nothing, reports no Enter, and leaves no pending escape.
2. For each of ESC P, ESC X, ESC ^, and ESC _, an ESC-backslash-terminated string escape whose payload contains printable characters and a carriage
   return drafts nothing, reports no Enter, and leaves no pending escape.
3. An unterminated string escape at the end of a chunk is carried whole in `pendingEscape` and drafts nothing while pending, whether the pending
   sequence is completed by a BEL in a later chunk or split immediately after an interior ESC that the next chunk's leading backslash completes as
   ESC-backslash; a plain character after that terminator drafts normally.
4. An ESC inside a string escape that is not followed by a backslash ends the string at that ESC, so a following CSI sequence is parsed as its own
   escape and the string payload before it drafts nothing.

## Design decisions

- Make a test-only change in `src/harness/keep-alive.test.ts`: production code already dispatches the four second bytes to `parseStringEscape`, which
  consumes through BEL or ESC-backslash and carries an unterminated sequence in `pendingEscape`, so no production edit is needed unless a new case
  exposes a defect, in which case the plan is updated before any production change.
- Add the cases inside the existing `advanceKeepAliveDraft` describe block, beside "changes nothing for complete escape sequences, including one split
  across chunks", following that case's loop style, rather than a new test file, so each wrong implementation named in the recorded entry fails a case
  in the file it already lives in.
- Loop all four introducers against both terminators with a payload that contains letters and a carriage return, asserting `hasDraft` false,
  `enterOccurred` false, `contentBeforeEnter` false, and `pendingEscape` empty. Treating these introducers as generic two-character escapes would draft
  the payload letters and report the carriage return as an Enter, so every loop iteration rejects that wrong implementation.
- Cover the pending carry with a sequence split across chunks, including a chunk that ends immediately after an ESC inside the string, and assert the
  exact `pendingEscape` text at each step, mirroring the existing split-CSI case ("recognizes paste markers split across chunks").
- Change no spec or help page: the fix changes no user-visible behavior, command, flag, or key binding, and only pins behavior the completed
  subplan `product/plans/complete/harness-keep-alive-4-keep-alive-module.md` already specifies ("Complete escape sequences … change nothing whether
  whole or split across chunks"); the harness spec's keep-alive draft text lands with the later wiring subplans.

## Preserved behavior

1. Complete CSI, SS3, focus, and mouse sequences change nothing, including one split across chunks. Pinned by `src/harness/keep-alive.test.ts`
   "changes nothing for complete escape sequences, including one split across chunks", which must keep passing.
2. A lone trailing escape stays pending and a plain character after an escape is consumed as part of that sequence. Pinned by
   `src/harness/keep-alive.test.ts` "keeps a lone trailing escape pending and consumes a plain character after an escape", which must keep passing.
3. Typed text drafts and an Enter outside a paste releases it, reporting the content before that Enter. Pinned by `src/harness/keep-alive.test.ts`
   "drafts typed text and releases it on Enter, reporting the content before that Enter", which must keep passing, and by the new split case's final
   plain character drafting after a string terminator.
4. Paste markers split across chunks are recognized and paste content drafts. Pinned by `src/harness/keep-alive.test.ts` "recognizes paste markers
   split across chunks", which must keep passing.

## Assumptions

1. The four string introducers dispatch to `parseStringEscape`: `src/harness/keep-alive-keys.ts:58` `if ('PX^_'.includes(second)) return parseStringEscape(text, start);`.
2. A BEL byte terminates a string escape: `src/harness/keep-alive-keys.ts:39` `if (character === '\u{7}') return { next: end + 1 };`.
3. An interior ESC followed by a backslash terminates the string, and an interior ESC followed by anything else ends it at that ESC:
   `src/harness/keep-alive-keys.ts:45` `return text[end + 1] === '\\' ? { next: end + 2 } : { next: end };`.
4. An unterminated string escape, including one ending immediately after an interior ESC, is carried in `pendingEscape`:
   `src/harness/keep-alive-keys.ts:44` `if (end + 1 >= text.length) return { pending: text.slice(start) };` and
   `src/harness/keep-alive-keys.ts:47` `return { pending: text.slice(start) };`.
5. No existing case in `src/harness/keep-alive.test.ts` sends ESC P, ESC X, ESC ^, or ESC _: the complete-sequence case at
   `src/harness/keep-alive.test.ts:125` loops only `'\u{1B}[A'`, `'\u{1B}OA'`, `'\u{1B}[I'`, `'\u{1B}[O'`, and `'\u{1B}[<0;10;5M'`.

## Existing functionality

1. `advanceKeepAliveDraft` in `src/harness/keep-alive-keys.ts:91` is the pure entry point every existing draft case drives directly through the
   `draftState()` helper in `src/harness/keep-alive.test.ts:55`; the new cases reuse both unchanged.
2. The split-across-chunks shape in `src/harness/keep-alive.test.ts:90` "recognizes paste markers split across chunks" asserts exact
   `pendingEscape` text per chunk; the new pending cases mirror it.
3. The loop-over-sequences shape in `src/harness/keep-alive.test.ts:124` "changes nothing for complete escape sequences, including one split across
   chunks" is the neighbor the new terminator loop extends.

## Implementation steps

1. In `src/harness/keep-alive.test.ts`, beside the complete-escape-sequence case, add a case looping ESC P, ESC X, ESC ^, and ESC _ against a BEL
   terminator and an ESC-backslash terminator, each with a printable payload containing a carriage return, asserting no draft, no Enter, no content
   before an Enter, and no pending escape (requirements 1 and 2). Run `npm --silent run check:diff -- --quiet`.
2. Add cases splitting a string escape across chunks: an unterminated first chunk carried in `pendingEscape` and completed by BEL in the next chunk,
   and a chunk ending immediately after an interior ESC whose next chunk starts with a backslash, after which a plain character drafts normally
   (requirement 3). Run `npm --silent run check:diff -- --quiet`.
3. Add a case where an interior ESC not followed by a backslash ends the string and a following CSI is parsed as its own escape, drafting nothing for
   the payload, with a following plain character drafting normally (requirement 4). Run `npm --silent run check:diff -- --quiet`.
4. Confirm no production file, spec, or help page changes: if any new case fails against the current parser, update this plan before changing
   production code, per the design decisions.

## Tests

- `src/harness/keep-alive.test.ts` (new cases in the `advanceKeepAliveDraft` describe block): requirement 1 is covered by four BEL-terminated
  introducer cases and requirement 2 by the same four introducers with ESC-backslash, each asserting `hasDraft` false, `enterOccurred` false,
  `contentBeforeEnter` false, and `pendingEscape` empty for a payload containing a carriage return; requirement 3 by an unterminated chunk completed
  by BEL in a later chunk and by a chunk ending after an interior ESC completed by a leading backslash, asserting exact `pendingEscape` text while
  pending and a draft from a plain character after the terminator; requirement 4 by an interior ESC followed by a CSI, asserting the payload drafted
  nothing and a following plain character drafts.
- Each new case rejects a wrong implementation the current file passes: dispatching the four introducers as generic two-character escapes drafts the
  payload and reports its carriage return (requirements 1 and 2); not carrying an unterminated string in `pendingEscape` drafts its payload on the
  next chunk (requirement 3); consuming through an interior ESC regardless of the following byte swallows the CSI and misstates where parsing resumes
  (requirement 4).

## Out of scope

- Any production change in `src/harness/keep-alive-keys.ts`: the parser already consumes string escapes per requirements 1 to 4, and this plan only
  pins that behavior.
- Spec or help text changes; no command, flag, binding, or user-visible behavior changes.
- Backlog entries other than "The draft parser's string-escape branch is never exercised by any case.", which is removed when this plan completes.

## Verification

1. Run `npm --silent run check:diff -- --quiet`; the changed test file's lint, typecheck, and tests must pass.
2. Fault-detection check: temporarily remove the string-introducer dispatch in `src/harness/keep-alive-keys.ts` so ESC P, ESC X, ESC ^, and ESC _ fall
   through as generic two-character escapes, rerun the diff check, and confirm the new cases fail while the neighboring complete-sequence case still
   passes; then revert the temporary removal and rerun the diff check to green. The shipped diff contains no production change.
3. Reading check: the final diff touches only `src/harness/keep-alive.test.ts`, this plan's move to `complete/`, and the removal of the resolved
   backlog entry. Any production diff is a failure.
