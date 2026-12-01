# Derive the batch splitter's value-flag escape from the single-question grammar

**Complexity: 4/10** — ~22 added production lines, 2 files, 4 requirements, 22 scenarios (p=5.05)

## Goal

The batch splitter decides whether a value flag swallows the next `--id` by reading a hand-written rule, `armsValueEscape`, that restates which kinds take which flags. The single-question dispatcher owns that same grammar, so the two could drift: a value flag added to one kind's parser would not reach the splitter, and a `--id` spelled after it would start a new segment where the single form takes it as a value. This change declares the per-kind value-flag set once, beside the dispatcher in `src/shared/question-single.ts`, and has the splitter read it from there. The user-visible batch grammar does not change.

## Requirements

1. The batch splitter reads the value-taking flags for a segment's kind from the set exported by `src/shared/question-single.ts`, not from a kind check inside `src/question-batch-command.ts` (the escape plan's "one vocabulary" requirement, cited in the backlog entry).
2. The shared per-kind set lists exactly the value-taking flags the dispatcher consumes: `choose` takes `--default`, `--description`, and `--option`; `pick` takes `--default`, `--description`, `--max`, and `--option`; `ask` takes `--default` as its batch prefill; `approve` takes none.
3. For every batch token sequence the parse result is unchanged. The one segmentation difference, a `choose` segment whose `--max` is followed by an unescaped `--id`, now starts the next segment, and the segment it leaves behind is still refused, so the batch still returns the shared usage text.
4. `QUESTION_VALUE_FLAGS` remains the set of all value-taking flags and is now the union of the per-kind sets, so the two cannot disagree.

## Design decisions

- One table, `VALUE_FLAGS_BY_KIND`, keyed by `QuestionKind`, sits beside `dispatchQuestionTokens` in `src/shared/question-single.ts`. The dispatcher and the splitter both live in or import from that module, so the grammar has one home (Assumptions 1 and 2).
- `QUESTION_VALUE_FLAGS` is derived from the table rather than listed separately, so a flag added to a kind enters the shared union automatically (Assumption 3).
- `armsValueEscape` keeps its segment-length guard, `segment.length < 5`, because a question text spelled as a flag must not arm the splitter. It now returns `valueFlagsForKind(segment[3]?.toLowerCase()).has(flag)` (Assumption 4).
- `valueFlagsForKind` looks the kind up with `Object.hasOwn`, so an unknown kind such as `constructor` reads the empty set instead of an inherited object property (Assumption 5).
- `choose` no longer arms `--max`. The dispatcher refuses a `--max` token on `choose` unless it is the label or value of another flag, so a segment carrying a bare `--max` is refused whichever way the splitter cuts it. The parse result is the same usage text either way (Requirement 3). This was checked by a differential fuzz of the old and new splitters, not just by reasoning.
- The dispatcher's own parsers still match flag names directly, as they did. The table is the declared grammar the splitter reads, and the table test ties it to the dispatcher's behavior, so a drift fails a test rather than changing silently.
- No user-visible behavior moves, so `product/specs/agent-questions.md` already describes the result. Its batch paragraph already states that an escaped `--id` stays inside its segment and that a question or approve option may spell a value flag. No help page changes.

## Preserved behavior

1. An escaped `--id` option label stays inside its choose segment. Negative assertion: the `--id` must not start a new segment or appear as a separate question. Test: `keeps an escaped --id option label inside a batch segment`.
2. An escaped `--id` description value stays inside its choose segment. Negative assertion: the `--id` must not start a new segment. Test: `keeps a --id description value inside a batch segment`.
3. An escaped `--id` default label stays inside its choose segment. Negative assertion: the `--id` must not start a new segment. Test: `keeps a --id default label inside a batch segment`.
4. An unescaped `--id` directly after an escaped label starts a new segment. Negative assertion: the `--id` must not be swallowed into the previous segment. Test: `starts a new segment at an unescaped --id next to an escaped label`.
5. An approve option spelled as a value flag is a literal label and does not hold the next `--id`. Negative assertion: the following `--id` must not merge the two questions. Test: `starts the next segment after an approve option labelled %s`.
6. A malformed batch returns the shared usage text and never a batch. Negative assertion: no malformed input may parse to a batch result. Test: `returns the shared usage text for a malformed batch`.

## Assumptions

1. The per-kind flag consumption lives in the dispatcher: `src/shared/question-single.ts:75` declares `parseChooseCommand`, and `src/shared/question-single.ts:92` declares `parsePickCommand`, which read `--default` and `--max` in their loops.
2. Choose and pick options are read in `parseOptionTail`: `src/shared/question-single.ts:54` reads `flag === '--option'` and `src/shared/question-single.ts:60` reads `flag === '--description'`.
3. The shared value-flag set is a single exported constant before this change: `src/shared/question-single.ts:13` declares `export const QUESTION_VALUE_FLAGS: ReadonlySet<string> = new Set([`.
4. The splitter's escape state is a boolean armed by a value flag: `src/question-batch-command.ts:45` sets `isFlagValue = armsValueEscape(current, lower);`, and `src/question-batch-command.ts:27` checks `if (segment.length < 5) return false;`.
5. The ask prefill is consumed by the batch parser, not the single dispatcher: `src/question-batch-command.ts:15` reads `rest[2]?.toLowerCase() === '--default'`, and `src/shared/question-single.ts:127` accepts an `ask` only with `tokens.length === 3`.

## Existing functionality

1. The shared value-flag set `QUESTION_VALUE_FLAGS` at `src/shared/question-single.ts:13` is already imported by the splitter and used by `questionFlag` at `src/shared/question-single.ts:23`, and it keeps its name and type.
2. `dispatchQuestionTokens` at `src/shared/question-single.ts:122` already validates each segment's kind arguments through `parseSegment` at `src/question-batch-command.ts:7`, so no new validation is needed.
3. The segment accumulator `current` in `splitBatchSegments` at `src/question-batch-command.ts:35` already carries the kind at index three, so the helper needs no extra state.

## Implementation steps

1. In `src/shared/question-single.ts`, add a module-private per-kind table beside `QUESTION_VALUE_FLAGS`, keyed by the existing `QuestionKind` type, with the value-taking flags for each kind as listed in Requirement 2. Derive `QUESTION_VALUE_FLAGS` from that table. Add an exported `valueFlagsForKind` that accepts an optional kind string and returns the table's set for a known kind or an empty set otherwise, guarded by `Object.hasOwn`. Run `$janissary/scripts/run.mjs check-diff` after this step.
2. In `src/question-batch-command.ts`, import `valueFlagsForKind` beside the existing imports from `./shared/question-single.js`, and replace the body of `armsValueEscape` with the segment-length guard followed by a lookup of `valueFlagsForKind` on the lowercased kind at index three. Keep the guard and the function name. Remove the hand-written `choose`, `pick`, and `ask` checks. Run `$janissary/scripts/run.mjs check-diff`.
3. Add the tests listed under Tests. Run `$janissary/scripts/run.mjs check-diff`.
4. No spec or help page changes, because no user-visible behavior changes (see Design decisions).

Both production files stay under the 200-line `max-lines` limit; `src/shared/question-single.ts` is 146 lines after the change.

## User interface

None. The change is in the command parser; no panel, layout, focus, or key binding changes.

## Tests

In `src/question-batch-command.test.ts`, a new `value-flag escape per kind` block sits beside the existing batch cases. It has one row per kind and value flag, sixteen rows in all (Requirements 1 and 3). Each row places an unescaped `--id` directly after the flag and asserts the parse result: the value-taking rows keep the `--id` as a label, description, or prefill, the non-value rows start the next question or refuse the batch as the dispatcher does. The existing escape and malformed-batch tests stay unedited.

In `src/shared/question-single.test.ts`, a new `valueFlagsForKind` block covers the per-kind sets for each of the four kinds (Requirement 2), an unknown or missing kind reading the empty set, and `QUESTION_VALUE_FLAGS` being the union of the kinds (Requirement 4).

Deliberately breaking the choose set (dropping `--option`) makes six existing and new cases fail, so the table tests the grammar rather than only the current output.

## Out of scope

- Making the dispatcher's own parsers look flag names up through the table. They still match flag names directly, as before, and the table test is the drift guard.
- Refusing `--max` on `choose` at the splitter. The dispatcher already refuses it, so the outcome is the same usage text.
- Changing `parseSegment`, `validateBatchShape`, or the batch's segment rules.
- Anything under `documentation/user-documentation/` or `documentation/developer-documentation/`.
- The pull request title and description.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it must pass, including the sixteen new table rows and the new helper cases, with every existing escape case in `src/question-batch-command.test.ts` green.

Manual check: in a tab, have the agent end its reply with a `janissary` fenced block containing `question batch --id a --header A approve "Q" --option --id b --header B ask "R"`. The expected result is a two-step batch panel whose first step asks `Q` with the single option `--option`, and whose second step asks `R`. A failure would show one step with the options `--option`, `--id`, `b`, `--header`, `B`, `ask`, and `R`, which means the escape was swallowed.
