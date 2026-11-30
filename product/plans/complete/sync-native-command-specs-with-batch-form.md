# Bring the roles, application-commands, and harness specs up to the twenty-nine native commands and the question batch form

**Complexity: 1/10** — 0 added production lines, 0 production files, 9 requirements, no tests (p=3.20)

## Goal

The roles, application-commands, and harness specs still describe the pre-batch native vocabulary: twenty-eight native commands, an `ask` grant list without `question batch`, and a human-answer channel that names only four question commands. A reader who checks a role's grants or the native vocabulary against these specs concludes that `ask` cannot run `question batch`, or counts the vocabulary wrongly and stops trusting the inventory. This plan updates only those stale totals and lists so the specs match the implementation the batch form ships with. No behavior changes.

## Requirements

1. `product/specs/roles.md` lists `question batch` among the `ask` role's grants, placed after `question pick`, so the grant list matches `DEFAULT_ROLES` for `ask`.
2. `product/specs/roles.md` gives the `ask` grant count as twenty-one in the `tell` sentence, where the `ask` list is referred to as "those twenty", so the count matches the twenty-one grants the `ask` role carries.
3. `product/specs/roles.md` states that `tell` grants all native commands except `tab` as twenty-eight of the twenty-nine native commands, replacing "twenty-seven of the twenty-eight".
4. `product/specs/roles.md` states that the published native vocabulary has twenty-nine entries, replacing "twenty-eight entries".
5. `product/specs/roles.md` states that the Roles picker's add-command control is hidden when all twenty-nine native commands are present, replacing "twenty-eight native commands".
6. `product/specs/application-commands.md` states that the native vocabulary has twenty-nine commands, replacing "twenty-eight commands".
7. `product/specs/application-commands.md` lists `question batch` among the question forms that each get their own help row, alongside `question ask`, `question approve`, `question choose`, and `question pick`.
8. `product/specs/harness.md` lists `question batch` among the `question` commands that open the human-answer panel, alongside `question ask`, `question approve`, `question choose`, and `question pick`.
9. No other sentence in the three specs changes.

## Design decisions

- The specs state totals and lists that the code already produces; the code is the source of truth and nothing in `src/` or `web/src/` changes.
- The `tell` sentence's "those twenty" refers to the `ask` grant list, so it becomes "those twenty-one" in the same edit that adds `question batch` to that list. Otherwise the sentence would count the `ask` grants wrongly.
- Totals are stated as words in the existing prose style ("twenty-nine"), matching the surrounding sentences rather than introducing digits.
- Spec edits are minimal and factual: the existing sentences are changed in place, and no new paragraph or section is added.

## Preserved behavior

None found

## Assumptions

1. The native vocabulary has twenty-nine entries: `src/plugins/roles/shared.ts:3` opens `export const NATIVE_ACP_COMMANDS = [`, and the list runs through `'notify'` at line 32, with `'question batch'` at line 15. A count over the list returns 29.
2. The `ask` default grant list has twenty-one entries and includes `'question batch'`: `src/plugins/roles/default-roles.ts:45-51` holds the `commands` array for `name: 'ask'`, with `'question batch'` on line 47.
3. The `tell` default grant list has twenty-eight entries and omits only `'tab'`: `src/plugins/roles/default-roles.ts:61-68` holds the `commands` array for `name: 'tell'`, with `'question batch'` on line 63 and no `'tab'` entry.
4. The question command forms are five: `src/commands/forms.ts:28` lists `'question ask'`, `'question approve'`, `'question choose'`, `'question pick'`, and `'question batch'` for `question`.
5. The help command table already has the batch row: `help/commands.md:104` contains the `question batch` row, so the application-commands spec's help-row sentence should match it.

## Existing functionality

1. The roles-file and RolesTab tests pin the native vocabulary and the ask and tell grants: `src/plugins/roles/roles-file.test.ts:109` asserts `expect(NATIVE_ACP_COMMANDS).toContain('question batch')`, and lines 110-111 assert the `ask` and `tell` grants include it. These tests are the existing check the spec totals must agree with.
2. The question help row generator reads the same forms list: `src/commands/forms.ts:28` is the declaration that the bare `help` table renders one row per form.

## Implementation steps

1. In `product/specs/roles.md`, edit the sentence that gives the `ask` role's grants to insert `question batch` after `question pick`. Then, in the `tell` sentence that follows, change "(twenty-seven of the twenty-eight)" to "(twenty-eight of the twenty-nine)" and "those twenty plus" to "those twenty-one plus". Change "The published native vocabulary has twenty-eight entries" to "twenty-nine entries". Change the picker sentence at the add-command paragraph from "all twenty-eight native commands" to "all twenty-nine native commands".
2. In `product/specs/application-commands.md`, change "The native vocabulary has twenty-eight commands" to "twenty-nine commands" in the `subagent`/`notify`/`tab` paragraph, and insert `question batch` into the help-row sentence's question form list after `question pick`.
3. In `product/specs/harness.md`, insert `question batch` into the list of question commands in the human-answer paragraph, after `question pick`, and change the list's connective so it still reads as a list of five commands.
4. Run `$janissary/scripts/run.mjs check-diff`. The change touches only Markdown specs, so the run may report that no checks apply; that is acceptable and is recorded in the report.

Every step's build command is `$janissary/scripts/run.mjs check-diff`. No source, test, help, or documentation file changes.

## User interface

None. The change edits spec prose only and adds no surface, control, or key binding.

## Tests

This plan changes no application behavior and introduces no code, so no tests are added. The existing tests named in Existing functionality (`src/plugins/roles/roles-file.test.ts:109-111`) already pin the totals and grants the specs will state.

## Out of scope

- `product/specs/agent-questions.md` and the batch pick-value shape, which belong to a different backlog entry.
- Any change to `help/`, `documentation/user-documentation/`, or `documentation/developer-documentation/`.
- Any change to `NATIVE_ACP_COMMANDS`, `DEFAULT_ROLES`, `COMMAND_FORMS`, or the help table.
- The pull request description.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it may report that no checks apply because only Markdown specs changed, and that is expected.

Manual reading check: open `product/specs/roles.md` and confirm the `ask` grant sentence contains `question batch` after `question pick`, the `tell` sentence reads "twenty-eight of the twenty-nine" with "those twenty-one plus", the vocabulary sentence reads "twenty-nine entries", and the picker sentence reads "all twenty-nine native commands". Open `product/specs/application-commands.md` and confirm the native vocabulary sentence reads "twenty-nine commands" and the help-row question list includes `question batch`. Open `product/specs/harness.md` and confirm the human-answer paragraph lists `question batch` with the other four question commands. A reader should find those and no other changed sentence. If the `ask` sentence still lacks `question batch`, the `tell` count still says twenty-eight of the twenty-eight, or any other total still says twenty-eight, the change was not made correctly.
