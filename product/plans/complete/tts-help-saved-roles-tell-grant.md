# State that a saved roles file keeps its old tell grants in the tts help and How to verify step

**Complexity: 1/10** — no production lines or files, 6 requirements, 0 test scenarios (p=2.95)

## Goal

The built-in `tell` role now grants `tts text` and `tts file`, but a roles file Janissary already saved is not migrated, so on an install that ran `tell` before this change the tell role has no tts grant. The tts help page says only that the built-in `tell` role grants both, the tell help page's note on what a saved tell role needs an explicit grant for leaves out the tts commands, and the pull request's How to verify step 5 runs `tell` without granting `tts text` first. A reader with an existing home `roles.json` then gets an agent that cannot speak and no hint why. Stating the precondition in both help pages and in How to verify step 5 lets that reader add the grant instead of debugging a feature that works as designed.

## Requirements

1. `help/tts.md`'s **Agent tool** section says, after the sentence naming the built-in `tell` and `ask` grants, that a saved roles file is not migrated, so a saved role keeps the grants it lists, from the proposal "add that a saved roles file is not migrated ... match the wording `product/specs/tts.md` already uses in its Agent tool section".
2. The same addition says that a tell role saved before this change, including the home `roles.json` Janissary writes with the defaults on first use, needs `tts text` or `tts file` added to its commands, from the proposal "a tell role saved before this change, including the home `roles.json` that Janissary writes with the defaults on first use ..., needs `tts text` or `tts file` added to its commands".
3. `help/tell.md`'s Notes clause "needs an explicit `subagent`, `notify`, or memory grant to use any of them" also names `tts text` and `tts file`, from the proposal "extend the clause ... to name `tts text` and `tts file` as well".
4. How to verify step 5 of the pull request description first grants `tts text` to the tell role, or names a fresh home roles file, before running `tell`, matching the plan's Verification step 5 "Grant `tts text` to a role", from the proposal "correct the pull request description's How to verify step 5 ... so it first grants `tts text` to the tell role (or names a fresh home roles file) before running `tell`".
5. Every other byte of the pull request description is unchanged, and the title is unchanged, from the proposal "leave every other byte of the body unchanged".
6. The bold section headings of `help/tts.md` stay exactly as they are, from the proposal "keep the bold section headings of `help/tts.md` exactly as they are".

## Design decisions

- Change no code: the missing migration is deliberate, per requirement 39 and the Out of scope entry of the canonical plan (see Assumptions 1 and 2).
- Phrase the `help/tts.md` addition with the spec's own clause "a saved roles file is not migrated, so a saved role keeps the grants it lists" (see Assumption 3), then add one sentence naming the home `roles.json` written on first use and the grant to add (see Assumption 4).
- Keep the `help/tell.md` edit to the existing closing clause of its first note, adding the two tts commands to its list, since that sentence already carries the not-migrated rule.
- Rewrite only How to verify step 5's first sentence, so it grants `tts text` to the tell role in the roles file, or starts from a fresh home roles file, before running `tell`; keep the step's second sentence and its anchors as written (see Assumption 5).
- Apply the description edit after the push, as the task's publication step requires.

## Preserved behavior

1. `help tts` prints the tts page with both usage lines and an **Agent tool** section before **Examples**. Regression to prevent: the prose edit renaming or moving a bold heading. Test: `src/commands.test.ts` "prints the tts command page with its usage lines".

## Assumptions

1. `product/plans/complete/tts-command-with-elevenlabs-provider.md:69` requirement 39: "the built-in `ask` role grants neither; a saved roles file is not migrated."
2. `product/plans/complete/tts-command-with-elevenlabs-provider.md:252` Out of scope: "Granting `tts` to the built-in `ask` role or migrating saved roles files."
3. `product/specs/tts.md:83` "The built-in `tell` role grants both, the built-in `ask` role grants neither, and a saved roles file is not migrated, so a saved role keeps the grants it lists."
4. `src/plugins/roles/roles-file.ts:108` writes the defaults to the home file on first use: "return writeRolesFile(homePath, DEFAULT_ROLES);", inside `readRolesFile` at `src/plugins/roles/roles-file.ts:119`.
5. The live How to verify step 5 reads "Run `tell` with a request to narrate one sentence and expect a `Wrote …` tool result.", and the plan's Verification step 5 reads "Grant `tts text` to a role, run `tell` with a request to narrate one sentence" (`product/plans/complete/tts-command-with-elevenlabs-provider.md:263`).

## Existing functionality

1. `help/tell.md:26` already states "An existing roles file is not migrated, so a saved tell role keeps the grants it lists and needs an explicit `subagent`, `notify`, or memory grant to use any of them.", the clause this plan extends.
2. `ai/tasks/feature/work-pull-request-issue.md:148` gives the description-correction procedure: write the full revised body to `./temp/pr-body.md` and apply it with "gh pr edit <reference> --body-file ./temp/pr-body.md".

## Implementation steps

1. Edit `help/tts.md`'s **Agent tool** paragraph: after "The built-in `tell` role grants both, and the built-in `ask` role grants neither.", add that a saved roles file is not migrated, so a saved role keeps the grants it lists, and that a tell role saved before tts existed, including the home `roles.json` Janissary writes with the defaults on first use, needs `tts text` or `tts file` added to its commands. Edit `help/tell.md`'s first note so its closing clause reads "needs an explicit `subagent`, `notify`, `tts text`, `tts file`, or memory grant to use any of them". Build: `$janissary/scripts/run.mjs check-diff`.
2. After the push, read the body with `gh pr view <PR URL> --json body`, rewrite only How to verify step 5's first sentence to "Add `tts text` to the `tell` role's commands in your roles file, or start from a fresh home roles file, then run `tell` with a request to narrate one sentence and expect a `Wrote …` tool result.", write the whole body to `./temp/pr-body.md`, diff it against the original to confirm that sentence is the only change, and apply it with `gh pr edit <PR URL> --body-file ./temp/pr-body.md`. Build: `$janissary/scripts/run.mjs check-diff`; no source file changes.

## Tests

This is a documentation-only change to help prose and pull request text with no code changes, so it adds no tests. The existing `src/commands.test.ts` case "prints the tts command page with its usage lines" must keep passing. Verify by reading both help pages and the applied body back.

## Out of scope

- Migrating saved roles files or changing any default role.
- `documentation/user-documentation/` and `documentation/developer-documentation/`.
- The other two entries in `product/backlog/pull-request.md`, including the How to verify step 4 anchors.
- The pull request title and every other section of the description.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read `help/tts.md` and confirm its **Agent tool** section states the not-migrated rule and the grant a saved tell role needs, with its bold headings unchanged; read `help/tell.md` and confirm the closing clause of its first note names `tts text` and `tts file`. Run `gh pr view <PR URL> --json body` and confirm How to verify step 5 grants `tts text` or names a fresh home roles file before running `tell`, and that a diff against the original body shows no other change. A missing clause, a changed heading, or any other changed line of the body shows the edit is incomplete.
