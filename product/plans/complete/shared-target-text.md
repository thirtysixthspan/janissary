# Share target parsing for send and queue
**Complexity: 4/10** — ~15 added lines, 3 existing files, 17 scenarios (p=5.01)

## Goal

Read the target once and keep the rest of the input as text. Long prompts should require only one token.

## Requirements

1. “Keep each optional verb” covers a bare argument list and a mixed-case command prefix in both parsers.
2. “Read just the first token” preserves unmatched quotes in the payload.
3. “Collapse whitespace in the remaining text” turns runs of spaces, tabs and newlines into single spaces.
4. “Malformed targets” return each command's usage message for an unterminated name.

## Design decisions

- Pass the trimmed argument list to a pure parser. Return undefined for a malformed target and retain empty text for the caller to diagnose.
- Keep the existing verb expressions and delivery paths in their command modules.

## Preserved behavior

1. A quoted alias stays intact in send. The “parses a quoted multi-word label” test in `src/commands/send.test.ts` guards against splitting it.
2. A quoted alias stays intact in queue. The same test name in `src/commands/queue.test.ts` guards against splitting it.
3. “errors with no text” in `src/commands/send.test.ts` requires the specific missing-text error.
4. “errors with no command text” in `src/commands/queue.test.ts` requires usage.
5. “bare "queue" is a no-op on the server (the interactive picker is client-side)” prevents accidental enqueueing.
6. “frames the text as a bracketed paste for %s” in `src/commands/send.test.ts` protects harness delivery.
7. “queues for a plugin tab with an owned terminal using the core queue” in `src/commands/queue.test.ts` protects shell delivery.

## Assumptions

1. `src/commands/parse/tab.ts:93` uses “readWords(input)” for the full tab grammar. Only send and queue import it.

## Existing functionality

1. `src/command/quoted-token.ts:22` provides “readToken” with a source offset for slicing the payload.

## Implementation steps

1. Add `parseTargetText` in `src/commands/parse/target-text.ts`. Call it from `parseSendCommand` and `parseQueueCommand` in `src/commands/send.ts` and `src/commands/queue.ts`. Make `readWords` private in `src/commands/parse/tab.ts`. Check with `$janissary/scripts/run.mjs check-diff`.
2. Add the parser cases below. Check with `$janissary/scripts/run.mjs check-diff`.
3. Clarify text handling in `product/specs/send.md` and `product/specs/command-queue.md`. Check with `$janissary/scripts/run.mjs check-diff`.

## Tests

Exercise requirements 1–4 in `src/commands/send.test.ts` and `src/commands/queue.test.ts` with omitted verbs, mixed case, unmatched payload quotes, repeated whitespace and unterminated targets. Run `src/commands/parse/tab.test.ts` for full command validation.

## Out of scope

Changes to queue eligibility, harness input and completion.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Inspect both parsers with a quoted alias followed by `echo "one  two`. Expect the complete alias and `echo "one two`. A usage error or missing quote indicates a regression.
