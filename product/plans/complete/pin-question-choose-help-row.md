# Pin the question choose help row in the commands-table test

**Complexity: 1/10** — one line added to a single test fixture, 3 requirements (p=2.81).

## Goal

The commands-table test asserts that every fixed subcommand form has its own row in the table printed by `help commands` and that the parent row does not enumerate the form. Its `question` entry lists only `question ask` and `question approve`, so the new `question choose` form is never checked for a dedicated help row. Pin that row in the existing fixture so a later change cannot drop the `question choose` help entry without the test noticing.

## Requirements

1. "add question choose to the question entry of the fixed-subcommand-forms map": the `question` entry of the `forms` map in the commands-table test includes `question choose`.
2. "Confirm the assertion still passes against the help table in help/commands.md": the commands table contains a row named `question choose` whose cell contains `\`question choose`.
3. "confirm that the parent question row still does not enumerate the new form": the `question` parent row does not contain the text `\`question choose`.

## Design decisions

- Add exactly one string to the existing `question` array in the `forms` map. The finding records that "Adding one entry to an existing fixture cannot change runtime behavior and only widens what the test checks", so no new map, helper, or test case is introduced.
- Leave every other parent's list unchanged, as the Proposal directs.
- The change is test-only. The help row and the behavior it reflects already exist and are already covered by the functional spec, so no production code, help page, or spec file changes.

## Preserved behavior

1. Every other parent's fixed-form list stays unchanged; only the `question` array gains one element. Pinned by the existing test `gives each fixed subcommand form its own row in the commands table` in `src/commands.test.ts`, which loops over the whole `forms` map.
2. A parent row that enumerates one of its forms still fails the assertion. The `expect(parentRow).not.toContain(...)` check is retained, pinned by the same test.

## Assumptions

1. The `question choose` help row already exists: `help/commands.md:104` `| \`question choose\` | \`question choose "<question>" [--default <label>] <option> [--description <text>] ...\` opens a single-select panel ... |`.
2. The `question` parent row does not enumerate its forms: `help/commands.md:101` `| \`question\` | Ask the user a question through an answer panel |`.
3. The fixture is a single map entry: `src/commands.test.ts:288` `question: ['question ask', 'question approve'],`.

## Existing functionality

1. The test `gives each fixed subcommand form its own row in the commands table` at `src/commands.test.ts:278` builds a map of help-table rows from `outputText('help commands')` and iterates `forms`.
2. The assertions `expect(formRow).toContain(\`\\\`\${form}\`)` and `expect(parentRow).not.toContain(\`\\\`\${form}\`)` at `src/commands.test.ts:300` and `src/commands.test.ts:301` are the checks the new entry exercises.
3. `product/specs/application-commands.md:70` already names `question ask`, `question approve`, and `question choose` as rows of the command table, so the spec needs no edit.

## Implementation steps

1. In `src/commands.test.ts`, extend the `question` entry of the `forms` map in the commands-table test from `['question ask', 'question approve']` to `['question ask', 'question approve', 'question choose']`. Do not edit any other entry of the map, any source file, or any help page. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

None. The change adds a check to a test fixture only; the help table and the question panel behave as before.

## Tests

The fix is itself a test-fixture change in `src/commands.test.ts`; no new test file or separate test case is added. Requirements 1–3 are covered by the existing `gives each fixed subcommand form its own row in the commands table` test, whose loop now includes `question choose`: the `question choose` row must exist and contain `\`question choose`, while the `question` parent row must not contain it.

## Out of scope

- Any other parent's fixed-form list.
- Production code, help pages, and functional specs: the help row and its spec coverage already exist.
- User and developer documentation.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes.
2. Manual: read `src/commands.test.ts:288` and confirm the `question` entry is `['question ask', 'question approve', 'question choose']` with every other parent's list unchanged. Read `help/commands.md` lines 101–104 and confirm a `| \`question choose\` |` row exists and that the `question` parent row reads `Ask the user a question through an answer panel` with no form names. Then run `npx vitest run src/commands.test.ts -t "gives each fixed subcommand form its own row"` and confirm it passes; a failure naming `question choose command row is missing` would show the help row was dropped and the fixture no longer pins it.
