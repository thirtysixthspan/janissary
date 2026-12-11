# fix(agent-lint): do not open a backtick fence when its info string contains a backtick

**Complexity: 3/10** — ~3 added production lines, 1 edited production file, 6 requirements, 15 scenarios (p=4.57)

## Goal

Stop `maskCode` in agent-lint from treating a line that opens with a run of backticks and then carries another backtick in the rest of the line as a fenced code block opening. Today that line and everything up to the next closing fence line or the end of the file are blanked, so later links are silently missed; the line must instead be treated as ordinary text for the code-span pass, so links after it stay checkable and a one-line triple-backtick example is masked only as a code span.

## Requirements

1. A backtick fence is not opened when the remainder of the opening line after the backtick run contains another backtick character.
2. A line rejected under requirement 1 is left unblanked by the fence pass, so the existing code-span pass handles it as ordinary text or inline code and a link on a following line stays visible.
3. A one-line example that opens and closes with three backticks around a link is blanked as a code span, while a link on the next line stays visible.
4. Tilde fences behave as today, including opening a tilde fence whose rest of line contains a backtick.
5. Lines indented up to three spaces behave as today apart from requirement 1: an indented valid backtick fence still opens, and a fence-like line indented four spaces is still not a fence.
6. Every existing fence and code-span test keeps passing untouched, including the longer-fence, tilde, indented, trailing-space, extra-text, and unclosed cases.

## Design decisions

- Narrow backtick fence recognition only: in the fence-run recognition used to open a fence, reject the run when the marker is a backtick and the remainder of the line after the run contains a backtick.
- Leave tilde fence recognition unchanged, so a tilde fence may carry a backtick in its info string as today.
- Leave the up-to-three-space indent handling unchanged, so requirement 5 follows from the existing indent check plus the new rejection.
- Do not enter fence state for a rejected line and do not blank it in the fence pass, so the existing code-span pass decides the line's masking, which gives requirement 3 for a one-line triple-backtick example.

## Preserved behavior

1. A backtick fence with a plain info string is masked whole. Pinned by `agent-lint/src/markdown/mask-code.test.ts` "masks a backtick fence with an info string whole".
2. A tilde fence is masked whole. Pinned by "masks a tilde fence".
3. A longer fence is not closed by a shorter fence line. Pinned by "does not close a 4-backtick fence on a 3-backtick line".
4. A closing fence followed only by trailing spaces closes the fence. Pinned by "closes on a closing fence followed only by trailing spaces".
5. A closing line with extra text does not close the fence. Pinned by "does not close on a closing line with extra text".
6. An unclosed fence masks to the end of the file. Pinned by "masks to end of file for an unclosed fence".
7. A fence-like line indented four spaces is not a fence. Pinned by "does not treat a fence-like line indented 4 spaces as a fence".
8. A fence indented three spaces opens. Pinned by "opens a fence indented 3 spaces".
9. Code spans are masked by matching run length, including a length-2 span containing a single backtick, an unmatched run beside a later matched pair, and a span crossing a newline. Pinned by "masks a length-2 code span containing a single backtick", "leaves an unmatched run unmasked and masks a later matched pair", and "masks a code span crossing a newline and keeps the newline".
10. A link whose text is a code span stays checkable, and masking preserves length and line and column positions while turning a tab inside code into one space. Pinned by "keeps a link whose text is a code span checkable" and "preserves length and line positions and turns a tab inside code into one space".

## Assumptions

1. `agent-lint/src/markdown/mask-code.ts:126` "`export function maskCode`" masks fenced blocks first and then code spans outside them, preserving length, newlines and line and column positions.
2. `agent-lint/src/markdown/mask-code.ts:14` "`function fenceRun`" returns a fence for a run of at least three backticks or tildes after at most three spaces, and is the recognition point shared by the opening path and the closing check.
3. `agent-lint/src/markdown/mask-code.ts:56` "`function applyFenceLine`" blanks a line and enters fence state exactly when the opening recognition returns a fence, so returning no fence for a rejected backtick line leaves that line for the code-span pass.

## Existing functionality

1. `agent-lint/src/markdown/mask-code.ts:14` "`function fenceRun`" recognizes the opening run and its marker and length; the new rejection belongs here or in the opening path that consumes it, reusing its indent and run handling unchanged.
2. `agent-lint/src/markdown/mask-code.ts:37` "`function isClosingFence`" reuses `fenceRun` and then requires only trailing spaces after the run, so a closing candidate carrying another backtick already does not close and must keep not closing.
3. `agent-lint/src/markdown/mask-code.ts:105` "`function maskCodeSpans`" and `agent-lint/src/markdown/mask-code.ts:86` "`function findClosingRun`" blank matched backtick runs in the text the fence pass leaves behind, which is what masks a rejected one-line triple-backtick example as a code span.

## Implementation steps

1. In `agent-lint/src/markdown/mask-code.ts`, change backtick fence recognition so a backtick run of three or more is rejected as a fence opening when the remainder of the line after the run contains another backtick, leaving tilde fences and the up-to-three-space indent handling unchanged and leaving a rejected line unblanked for the code-span pass. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --silent run check:diff -- --quiet` and `npm --prefix agent-lint run typecheck` and `npm --prefix agent-lint run lint`.
2. Add the two tests named in the Tests section to `agent-lint/src/markdown/mask-code.test.ts`, keeping every existing test untouched. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --silent run check:diff -- --quiet` and `npm --prefix agent-lint run test`.
3. Create `product/specs/agent-lint.md` recording the user-visible masking behavior for fenced code and code spans, including that a backtick fence whose info string contains a backtick does not open a fence. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --silent run check:diff -- --quiet`.

## Tests

- `agent-lint/src/markdown/mask-code.test.ts`: a backtick-opening line whose remaining text contains a backtick, followed by a link, leaves that link intact (requirements 1 and 2).
- `agent-lint/src/markdown/mask-code.test.ts`: a one-line example opening and closing with three backticks around a link is blanked as a code span while a link on the next line stays visible (requirement 3).
- Every existing test in `agent-lint/src/markdown/mask-code.test.ts` keeps passing untouched (requirements 4, 5, and 6, and the Preserved behavior entries).

## Out of scope

- Rejecting a backtick in a tilde fence's info string.
- Indented code blocks, HTML blocks, and any change to link destination parsing, including the separate blank-line destination backlog entry.
- Adding the case-exact path outside-config-directory test from the separate backlog entry.
- Any change under `documentation/user-documentation/` or `documentation/developer-documentation/`, any help page, the pull request title or description, and any other backlog entry.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes after each step, and `npm --silent run check:diff -- --quiet` passes before publication.
2. `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint run test` all pass; the two new mask-code tests pass and no existing mask-code test changes.
3. Manual check: call `maskCode` on a backtick-opening line whose remainder contains a backtick followed by a link line and on a one-line triple-backtick example around a link followed by a link line; expect the following links to remain visible in both cases and the one-line example itself to be blanked, and expect a plain backtick fence with a ts info string to still mask whole.
