# Add question batch to the command table test's question forms

**Complexity: 1/10** — 0 production lines, 0 files, 3 requirements, 2 scenarios (p=2.96)

## Goal

The command table test in `src/commands.test.ts` checks that each fixed subcommand form has its own row in the commands table, and it keeps a list of the forms each parent command must carry. That list still names only the four single `question` forms. The source plan for batched questions required the inventory to pin `question batch`, and the production table already carries it, so a batch row could disappear from the table with this test still green. This change adds `question batch` to that list so the test covers the batch form, and it changes nothing else.

## Requirements

1. The `question` forms list in the command table test in `src/commands.test.ts` includes `question batch` after `question pick`, so it matches the five forms registered for `question` in `COMMAND_FORMS` (feature text: "Add `question batch` to the question form list that the command table test asserts").
2. With that list in place, removing the `question batch` row from the commands table in `help/commands.md` fails the command table test with `question batch command row is missing` (feature text: "make sure the assertion would fail if the entry were missing").
3. No other assertion in `src/commands.test.ts` changes, and no production file changes, because the production command table already registers the batch form.

## Design decisions

- The test reads rows from the static `help/commands.md` page through `outputText('help commands')`, not from `COMMAND_FORMS`. So the assertion pins the commands table users see, which is the surface the source plan's inventory step named. Assumption 2 and 5 establish this.
- The batch form is appended after `question pick` because that is the order in `COMMAND_FORMS` (assumption 1) and the order the question forms appear in the source plan's inventory.
- No production code changes. The command table is already in agreement with `COMMAND_FORMS`, so a production edit would widen scope without a failing test to justify it.

## Preserved behavior

1. The `question` entry of `COMMAND_FORMS` keeps its five forms in order, with `question batch` last. Negative assertion: the batch form must not be dropped from `COMMAND_FORMS`, and the four single forms must not be reordered. Test: "keeps the four single forms in order and adds the batch form" in `src/commands.test.ts`.
2. The `question` parent row in the commands table keeps its own description and does not list the batch form as one of its backticked forms. Negative assertion: the parent row must not contain `` `question batch `` once the batch row exists as its own row. Test: "gives each fixed subcommand form its own row in the commands table" in `src/commands.test.ts`.

## Assumptions

1. `src/commands/forms.ts:28` registers `question: { name: 'question', forms: ['question ask', 'question approve', 'question choose', 'question pick', 'question batch'] }`.
2. `help/commands.md:104` holds a row whose first cell is `` `question batch` ``, so the table test finds a row for the form.
3. `src/commands.test.ts:303` holds `question: ['question ask', 'question approve', 'question choose', 'question pick'],`, which is the list that lacks the batch form.
4. `src/commands.test.ts:314` throws `` `${form} command row is missing` `` when a listed form has no row, so adding the form to the list makes a missing row fail the test.
5. `src/help-pages.ts:45` reads `regularHelpPagePath(directory, 'commands.md')`, so the rows the test reads come from the static help page.

## Existing functionality

1. The rows map built from `outputText('help commands')` at `src/commands.test.ts:294` ("const rows = new Map(outputText('help commands')").
2. The forms record and its loop at `src/commands.test.ts:297` and `src/commands.test.ts:309`, which already accept any number of forms per parent.
3. The `COMMAND_FORMS` record at `src/commands/forms.ts:3` ("export const COMMAND_FORMS"), which supplies the forms the table test is meant to mirror.

## Implementation steps

1. In `src/commands.test.ts`, edit the `question` line of the forms record at line 303 so it reads `'question ask', 'question approve', 'question choose', 'question pick', 'question batch'`. No other line changes. No production file changes. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Verification step, not a committed change: temporarily remove the `question batch` row from `help/commands.md`, run the command table test, confirm it fails with `question batch command row is missing`, then restore the row with `git checkout -- help/commands.md`. Build command: `$janissary/scripts/run.mjs check-diff` after the restore, which must be clean.

No spec file changes. The change adds no user-visible behavior, and `product/specs/agent-questions.md` already names `question batch` as a form a person can type on the command line. No help page changes, because no command, flag, or key binding changes.

## User interface

None. The change touches only a test assertion.

## Tests

- `src/commands.test.ts`, the existing test "gives each fixed subcommand form its own row in the commands table". It covers Requirement 1, because the list it iterates now includes `question batch`, and Requirement 2 when the row is removed during verification.
- No new test case is added. Requirement 3 is covered by the diff itself: only line 303 of that test changes.

## Out of scope

- Production code in `src/commands/forms.ts`, `src/plugins/roles/`, or `src/question-command.ts`, which already register the batch form.
- The spec and help text for `question batch`, which already describe it.
- Any file under `documentation/user-documentation/` or `documentation/developer-documentation/`.
- The other backlog entries on this branch.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, which must pass. Then check the change by reading: open `src/commands.test.ts` at line 303 and confirm the `question` list ends with `'question pick', 'question batch'`, and open `help/commands.md` at line 104 and confirm the `question batch` row sits between the `question ask` and `question choose` rows. A reader would expect the list to match the five forms in `src/commands/forms.ts:28`. A failure looks like a list still ending at `'question pick'`, or a `question batch` entry missing from the commands table. For the negative case, remove the `question batch` row from `help/commands.md`, run `npx vitest run src/commands.test.ts -t "gives each fixed subcommand form"`, and confirm it fails with `question batch command row is missing`. Restore the row with `git checkout -- help/commands.md` and rerun `$janissary/scripts/run.mjs check-diff`.
