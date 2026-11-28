# Refresh stale question-command help and harness spec

**Complexity: 1/10** — six prose requirements across four help/spec files, zero production-code lines, files, scenarios or new units (p=2.95)

## Goal

`question choose` is already in the native command vocabulary and granted by both default `ask` and `tell` roles, but four prose surfaces still describe only two question commands and an older command count. A reader of the shipped help gets a wrong count, and a command both default roles grant stays undiscoverable through the pages that describe those roles. This plan brings those four surfaces in line with the code, changing no runtime code and no tests.

## Requirements

1. "In help/tell.md change 'twenty-five of the twenty-six native commands' to 'twenty-six of the twenty-seven native commands'" — the tell help states the default tell role holds twenty-six of the twenty-seven native commands.
2. "extend 'question ask and approve' to 'question ask, approve, and choose'" — the tell help lists `question choose` among the tell grants.
3. "In help/ask.md extend 'ask or approve a question' to cover choosing a described option with a preselected default via `question choose`" — the ask help states the default ask role can choose a described option with an optional preselected default via `question choose`.
4. "In help/roles.md extend 'ask or approve questions' the same way" — the roles help states the default ask role can choose a described option with an optional preselected default via `question choose`.
5. "In product/specs/harness.md extend 'by issuing a `question ask` or `question approve` command' to name `question choose` too" — the harness spec names all three question commands and describes what the third does.
6. "Cross-check the grant sets and counts against src/plugins/roles/shared.ts and src/plugins/roles/default-roles.ts so the four prose updates agree with the code" — every revised number and grant matches the declared vocabulary and default roles.

## Design decisions

- Prose-only edits in exactly the four named files; no source, test, config, or other spec file changes.
- Change only the quoted phrases, preserving surrounding wording, punctuation, list order, and line structure so the diff stays reviewable and no unrelated text drifts.
- Derive the count from `NATIVE_ACP_COMMANDS` (27 entries) and the default tell grants (26, every native command except `tab`); do not introduce a new number from the prose itself (Assumption 1, Assumption 3, Assumption 4).
- Describe `question choose` as choosing one described option with an optional preselected default, matching the wording already used by `help/question.md` and `product/specs/agent-questions.md` (Assumption 5, Assumption 6).
- Leave `product/specs/roles.md`, `help/commands.md`, and `help/question.md` untouched: each already states the current count or lists and describes `question choose` (Assumption 7, Assumption 8).
- Leave the PR description untouched; the work item calls for no description correction.

## Preserved behavior

1. The ordered 27-command native vocabulary stays exactly as declared, and no source or test file changes. It must not gain, lose, or reorder an entry. Pinned by `src/acp/native-commands.test.ts` test "publishes the ordered command vocabulary" (`expect(NATIVE_ACP_COMMANDS).toEqual([...])`).
2. The default ask and tell grants stay as declared, including `question choose` in each and `tab` only in `user-interface`. The prose must not drive a grant change. Pinned by `src/plugins/roles/roles-file.test.ts` test "creates eight default roles with the exact ask, tell, and user-interface entries and grants" (`expect(file['tell'].commands).toHaveLength(26)`).
3. The `question choose` command form and its optional `--default` stay unchanged, so command-form parsing is unaffected by these help edits. Pinned by `src/question-command.test.ts` suite "question choose parsing".

## Assumptions

1. `src/plugins/roles/shared.ts:3` opens `export const NATIVE_ACP_COMMANDS = [`, `:13` holds `'question choose',`, and `:31` closes `] as const;` — 27 entries in all.
2. `src/plugins/roles/default-roles.ts:45` opens the ask role's `commands: [` and `:47` contains `'question ask', 'question approve', 'question choose',`.
3. `src/plugins/roles/default-roles.ts:61` opens the tell role's `commands: [` and `:63` contains `'question ask', 'question approve', 'question choose',`; `tab` appears only in the `user-interface` role at `:78`.
4. `src/plugins/roles/roles-file.test.ts:108` reads `expect(NATIVE_ACP_COMMANDS).toHaveLength(27);` and `:103` reads `expect(file['tell'].commands).toHaveLength(26);`, so the counts the prose must match are pinned by tests.
5. `help/question.md:17` reads "Ask someone to pick one described option, with one preselected as the default.", the established wording for the third question form.
6. `product/specs/agent-questions.md:11` documents `question choose "<question>" [--default <label>] <option> [--description <text>] ...`, so the default is optional and attached to one described option.
7. `product/specs/roles.md:70` already reads "twenty-six of the twenty-seven" and names `question choose`, so that spec needs no edit.
8. `help/commands.md:104` already has a `question choose` row and `help/question.md:11` already has its usage line, so neither help page needs an edit.

## Existing functionality

1. `src/plugins/roles/shared.ts:3` provides `NATIVE_ACP_COMMANDS`, the canonical 27-command vocabulary the prose counts mirror.
2. `src/plugins/roles/default-roles.ts:38` provides the default `ask` role's command grants that the ask and roles help describe.
3. `src/plugins/roles/default-roles.ts:53` provides the default `tell` role's command grants that the tell help describes.
4. `help/question.md:3` provides the existing "free-text question, a one-click approval, or a single choice from described options" phrasing to align the other help pages with.
5. `product/specs/agent-questions.md:11` provides the authoritative command form and optional-default semantics the harness spec should reflect.

## Implementation steps

1. In `help/tell.md`, replace "twenty-five of the twenty-six native commands" with "twenty-six of the twenty-seven native commands" in the first Notes bullet, and replace "question ask and approve" with "question ask, approve, and choose" in that same sentence. Leave the rest of the bullet, including the `tab` and `user-interface` explanation, byte-for-byte unchanged. Build and prove green with `$janissary/scripts/run.mjs check-diff`.
2. In `help/ask.md`, extend "ask or approve a question" in the grants bullet to also name choosing a described option with an optional preselected default via `question choose`, keeping the sentence's existing list shape. Build and prove green with `$janissary/scripts/run.mjs check-diff`.
3. In `help/roles.md`, extend "ask or approve questions" in the grant bullet the same way, so the default ask role's description names `question choose` and its described option and optional default. Build and prove green with `$janissary/scripts/run.mjs check-diff`.
4. In `product/specs/harness.md`, extend the sentence that says an agent asks by issuing "a `question ask` or `question approve` command" to name `question choose` too and state that it picks one described option with an optional preselected default. Keep the following sentence about independence from harness auto-approve unchanged. Build and prove green with `$janissary/scripts/run.mjs check-diff`.

No step touches source or tests, and every step leaves the tree green on its own.

## UI design

1. No application UI changes. The affected surfaces are the rendered `help tell`, `help ask`, and `help roles` pages and the harness functional spec; their layout, controls, and behavior are unchanged, only their prose.

## Tests

- This plan introduces no code, so it adds no tests. Tests of documentation are not introduced.
- The existing command-form suite `src/question-command.test.ts` ("question choose parsing"), native-vocabulary test `src/acp/native-commands.test.ts` ("publishes the ordered command vocabulary"), and role-count test `src/plugins/roles/roles-file.test.ts` ("creates eight default roles with the exact ask, tell, and user-interface entries and grants") must stay green untouched.

## Out of scope

- Runtime code, command parsing, protocol types, role grants, and their tests.
- `documentation/user-documentation/` and `documentation/developer-documentation/`.
- `help/commands.md`, `help/question.md`, `help/keys.md`, and `product/specs/roles.md`, which already describe the current vocabulary.
- Any PR title or description edit.

## Verification

Run `$janissary/scripts/run.mjs check-diff` after each implementation step and once more with the whole change in place; it must be green with no source or test file modified.

Then read the four edited files and confirm: `help/tell.md` says "twenty-six of the twenty-seven native commands" and lists "question ask, approve, and choose"; `help/ask.md` and `help/roles.md` each describe choosing a described option with an optional preselected default via `question choose`; `product/specs/harness.md` names `question ask`, `question approve`, and `question choose`. Cross-check each against `src/plugins/roles/shared.ts` (27 native commands) and `src/plugins/roles/default-roles.ts` (`question choose` in both ask and tell, 26 tell grants, `tab` only in `user-interface`). A stale count, a missing `question choose`, or a changed source or test file is a failure.
