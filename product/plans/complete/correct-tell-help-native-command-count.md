# Correct the tell help page's native command count and exclusions

**Complexity: 2/10** — 5 requirements and 5 read-only verification scenarios, no production code or files edited (p=3.50).

## Goal

The in-application `help tell` page still describes the built-in `tell` role as granting thirty-four of thirty-five native commands, all except `tab`. The native vocabulary now has thirty-six commands and `tell` also leaves out `memory export`. Bring that one Notes bullet in line with the code and the specs so a reader can reconcile help with the Roles tab and `roles list` output. This is a text correction only.

## Requirements

1. The Notes bullet names the native vocabulary as thirty-six commands and the built-in `tell` role as granting thirty-four of them, replacing "thirty-four of the thirty-five native commands".
2. The bullet keeps `tab` as an exception and says only the default `user-interface` role grants it.
3. The bullet names `memory export` as the second exception, says a role can grant it by editing its command list, and says no default role grants it.
4. The bullet keeps the existing enumeration of the commands `tell` does grant and the note that an existing roles file is not migrated.
5. "Do not change grant behavior or other help pages": no source, test, spec, command table, or other `help/` page changes.

## Design decisions

- Rewrite only the lead sentence of the first Notes bullet in `help/tell.md`. The rest of that bullet, including the granted-command enumeration and the saved-roles-file note, and every other bullet on the page stay byte-for-byte as they are. Requirement 4.
- State the figures in prose, with a period between the count sentence and the exception sentence, rather than reintroducing the old em-dash construction. Requirement 1.
- Treat `product/specs/roles.md` and `product/specs/acp.md` as already correct. They carry the thirty-six and thirty-four figures and both exclusions, so they are read for verification, not edited. Requirement 5.
- Add no automated test: there is no code change, and testing practices call for reading documentation-only changes rather than asserting their wording. Requirement 5.

## Preserved behavior

None found.

## Assumptions

1. `src/plugins/roles/shared.ts:3` defines `NATIVE_ACP_COMMANDS` with thirty-six entries, including `memory export` between `memory search` and `memory get`.
2. `src/plugins/roles/default-roles.ts:54` defines the built-in `tell` role with thirty-four grants, omitting `tab` and `memory export`; `user-interface` at line 71 grants only `tab`.
3. `product/specs/roles.md:70` says `tell` grants all native commands except `tab` and `memory export` (thirty-four of the thirty-six) and that no default role grants `memory export`.
4. `product/specs/acp.md:164` says the vocabulary has thirty-six native commands and `tell` grants thirty-four, every native command except `tab` and `memory export`.
5. `help/ask.md:26` and `help/roles.md:17` describe the defaults without a stale count, so they need no change.

## Existing functionality

1. `help/tell.md:26` holds the single stale Notes bullet; `help/commands.md` has a `tell` row that points at this page, and no table text pins the count.
2. `src/plugins/roles/shared.ts:3` (`NATIVE_ACP_COMMANDS`) is the published vocabulary the prose must match.
3. `src/plugins/roles/default-roles.ts:3` (`DEFAULT_ROLES`) is the source of the built-in grants the prose must match.
4. `product/specs/roles.md` and `product/specs/acp.md` already state the correct figures, so no spec edit is needed.

## Implementation steps

1. In `help/tell.md`, replace only the lead sentence of the first Notes bullet. Keep the opening sentences about where the role comes from, then state that the native vocabulary has thirty-six commands, that the built-in `tell` role grants thirty-four of them, and that its two exceptions are `tab`, granted only by the default `user-interface` role, and `memory export`, which a role can grant by editing its command list but which no default role grants. Introduce the unchanged enumeration with a phrase such as "The thirty-four it grants are", and leave the saved-roles-file note and all later bullets untouched. Build with `npm --silent run check:diff -- --quiet` (the `check-diff` runner).

## Tests

Documentation-only plan with no code changes and no new tests. Verify the bullet by reading it against the counts in `NATIVE_ACP_COMMANDS` and `DEFAULT_ROLES` and the wording already in the two specs. Requirements 1 through 4 are covered by that reading; requirement 5 by the diff.

## Out of scope

No change to grant behavior, the native vocabulary, the roles file, the Roles tab, the command table, `help/ask.md`, `help/roles.md`, any spec, or any file under `documentation/user-documentation/` or `documentation/developer-documentation/`. No description, title, or PR-body edit. No test is added for help prose.

## Verification

Run `npm --silent run check:diff -- --quiet`. Then read `help/tell.md` and confirm the bullet says thirty-six native commands and thirty-four `tell` grants, names both exceptions with their ownership details, still enumerates the granted commands and the saved-roles-file note, and contains no "thirty-five" claim. Read `src/plugins/roles/shared.ts`, `src/plugins/roles/default-roles.ts`, `product/specs/roles.md`, and `product/specs/acp.md` and confirm the same figures and exclusions. Confirm the diff touches only `help/tell.md` plus the plan and backlog bookkeeping. In the running app, `help tell` prints the corrected Notes bullet; incomplete work would leave the old count or omit `memory export`.
