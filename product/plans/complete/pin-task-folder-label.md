# Test that a folder whose name ends in `.md` keeps its full label

**Complexity: 1/10** — 1 requirement, 1 test scenario, no production lines (p=2.32)

## Goal

"The task row label tests never try a plain folder whose name ends in `.md`, so the rule that a folder keeps its full name is unprotected." Someone simplifying the label rule could drop its folder half and every test would still pass. A folder named `notes.md` would then read `notes` in the task picker.

## Requirements

1. A test fails when a plain folder named `notes.md` is labelled anything other than `notes.md` ("The missing case is a row with path `notes.md`, name `notes.md`, and `dir: true`, which should be labeled `notes.md`").

## Design decisions

- **Only a test is added.** The label rule already gives the right answer, so the source stays as it is. See [Assumptions](#assumptions) 1.
- **The case calls the label function directly.** The rule is a plain function, and that is the narrowest layer that shows the behavior.
- **The row carries no `module` flag.** With the flag set, the module half of the rule would keep the name and hide a missing folder half. See [Assumptions](#assumptions) 2.

## Preserved behavior

1. A module's row keeps its full directory name, and must never lose a `.md` ending. Pinned by "keeps the full directory name of a row marked as a module, whatever its entry file is called" in `web/src/pickers/task-picker-keys.test.ts`.
2. A task file's row hides its `.md` ending, and must never start showing it. Pinned by "hides the extension of %s" in `web/src/pickers/task-picker-keys.test.ts`.

## Assumptions

1. The label rule keeps the name of a folder or a module: `web/src/pickers/task-picker-keys.ts:17` `return dir || module ? name`.
2. The module flag is optional on a row, so a plain folder's row omits it: `src/tab/types.ts:287` `module?: true`.

## Existing functionality

1. The helper that builds a plain folder's row for these tests: `web/src/pickers/task-picker-keys.test.ts:10` `function dirRow(`.

## Implementation steps

1. **Add the folder case.** Build command: `$janissary/scripts/run.mjs check-diff`.
   - In the `taskRowLabel` tests in `web/src/pickers/task-picker-keys.test.ts`, add a case that builds a folder row for `notes.md` with `dirRow` and expects the label `notes.md`.

## Tests

In `web/src/pickers/task-picker-keys.test.ts`:

- A plain folder named `notes.md` is labelled `notes.md` (requirement 1).

## Out of scope

- Any change to the label rule or to how the picker draws a row.
- The subagent prompt tests, which are a separate backlog entry.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must report no error.
2. Temporarily remove the folder half of the condition in `taskRowLabel` and run the test file. Only the new case must fail, reporting `notes` where `notes.md` was expected. Restore the source and confirm that the file has no diff.
