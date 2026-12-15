# Exclude whitespace-containing role names from the launch dialog

**Complexity: 2/10** — ~2 added production lines, 2 files, 4 requirements, 3 scenarios, no new units (p=3.94), driven by the requirement count for a one-filter dialog change

## Goal

The New harness dialog currently offers every catalog-enabled role name, including a stored name containing whitespace. The dialog builds its launch as a `harness --role <name>` command string and the server parser reads only the next whitespace-split token as the role, so choosing such a role submits a truncated name that resolves to an unknown-role refusal or, when the first word is itself a role, silently launches the wrong role. This change stops the dialog from offering names its command form cannot carry as one role token, while leaving spaced roles listed in the Roles tab and launchable through structured paths such as the MCP role field. The backlog entry that asks for this reads: "Exclude whitespace-containing role names from the launch dialog, whose built command cannot carry them as one role token."

## Requirements

1. When the launch dialog opens, a role whose stored name contains whitespace is absent from the delivered launchable role names, even when it has at least one catalog-enabled entry.
2. A single-token role name with at least one catalog-enabled entry beside a spaced name stays in the delivered launchable role names, with file order and stored spelling preserved for every name that stays.
3. The dialog's role entries and the Roles tab's listing stay unchanged for spaced roles: a spaced role remains listed there with its entries, and launchable through structured paths such as the MCP role field.
4. No quoting is added to the dialog's built command and no unquoting is added to the server parser; a spaced role typed by hand at the command line keeps today's truncation behavior.

## Design decisions

- Filter at derivation in `openLaunchDialog` in `src/harness/launch-dialog.ts`: skip any role whose stored name contains whitespace when deriving `launchableRoleNames` from `rolesListing`, keeping the existing catalog-enabled-entry condition, file order, and stored spelling for the rest. The server is the single source of truth for what the dialog offers, so the exclusion belongs where the delivered names are built, not in the client selector.
- Update the `launchableRoleNames` field comment in `src/protocol/tab.ts` to say the delivered names are the ones the dialog command form can carry as one role token, so the wire contract states the new inclusion rule where the field is defined.
- Leave `rolesListing` in `src/commands/roles.ts`, the roles file reader in `src/plugins/roles/roles-file.ts`, and the `roleEntries` derivation in the same `openLaunchDialog` unchanged, so spaced roles remain listed in the Roles tab and reachable through structured launches.
- Do not add quoting in `web/src/harness/harness-launch-command.ts`: its builder inserts values verbatim and the server parser in `src/harness/command-parse.ts` splits on whitespace and never unquotes, as that builder's own comment states.

## Preserved behavior

1. Launchable names keep file order and stored spelling and keep only roles with an enabled entry, for single-token names. The regression that must never occur is a qualifying single-token role being dropped, reordered, or respelled by the whitespace exclusion. Representative existing test: `carries launchable role names in file order and stored spelling, keeping only single-token roles with an enabled entry` in `src/harness/manager.test.ts` (renamed for the single-token rule, with its spaced fixture expectation changed under Requirement 1; its absent, empty, and single-token halves must keep passing).
2. When no role qualifies, the dialog carries no launchable role names. The regression that must never occur is the dialog delivering a name for a role with no enabled entry, or failing to deliver an empty list. Representative existing test: `carries no launchable role names when no role qualifies` in `src/harness/manager.test.ts`.
3. Launchable role names are read once per dialog open, so a mid-dialog edit waits for the next open. The regression that must never occur is the exclusion turning the snapshot into a live view or losing the once-per-open capture. Representative existing test: `reads the launchable role names once per open, so a mid-dialog edit waits for the next open` in `src/harness/manager.test.ts`.
4. Role entries are carried for every role in effect when the dialog opens, whatever its name. The regression that must never occur is the whitespace exclusion also dropping a spaced role's entries from `roleEntries`. Representative existing test: `reads the entries once per open, so a mid-dialog edit waits for the next open` in `src/harness/manager.test.ts`.

## Assumptions

1. `openLaunchDialog` derives the delivered names from `rolesListing` with only the enabled-entry condition: `src/harness/launch-dialog.ts:34` — `this.launchableRoleNames = rolesListing(roles, catalog).roles` — followed at line 35 by `.filter((role) => role.models.length > 0).map((role) => role.name);`.
2. The wire field's comment currently promises only the enabled-entry rule: `src/protocol/tab.ts:63` — `// The stored-spelling names, in file order, of roles with at least one catalog-enabled entry` — with the field at line 65, `launchableRoleNames: string[];`.
3. `rolesListing` carries the stored name verbatim: `src/commands/roles.ts:23` — `name: role.name,`.
4. A stored name is the trimmed roles-file key, so internal whitespace survives into the listing: `src/plugins/roles/roles-file.ts:67` — `return { role: { name: trimmed, description, entries: decoded, commands }, dropped };`.
5. The dialog builder inserts the role verbatim after `--role`: `web/src/harness/harness-launch-command.ts:34` — `const parts = fields.role ? ['harness', '--role', fields.role] : ['harness', fields.name];` — and states at lines 28–30 that values are not shell-quoted because the server's whitespace-splitting parser does not unquote.
6. The server parser splits the typed command on whitespace and reads only the next token as the role: `src/harness/command-parse.ts:248` — `const tokens = left.split(/\s+/);` — and `src/harness/command-parse.ts:177` — `const role = tokens[index + 1];` in `parseRoleLaunch`.
7. The current manager fixture delivers a spaced name as launchable: `src/harness/manager.test.ts:922` — `role('First Role', [` — with the expectation `['First Role', 'second']` at line 934.
8. Both production files stay under the counted-line limit after this change, so no extraction is needed: the limit is `max: 200` with blank lines and comments skipped at `eslint.config.mjs:62` — `'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }]`.

## Existing functionality

1. `rolesListing` in `src/commands/roles.ts:20` already builds the catalog-filtered listing the dialog derives its names from; the whitespace exclusion reuses that listing in place at its single dialog derivation site.
2. `readRolesFile` in `src/plugins/roles/roles-file.ts:119` and the `roleEntries` derivation at `src/harness/launch-dialog.ts:29` already carry every role in effect independently of the launchable-names filter, so spaced roles keep their entries without any change there.
3. `buildHarnessLaunchCommand` in `web/src/harness/harness-launch-command.ts:33` already documents verbatim insertion against a parser that never unquotes; that contract is why the exclusion belongs in the delivered names rather than in quoting.
4. `parseRoleLaunch` in `src/harness/command-parse.ts:168` already reads one whitespace-split token as the role, which is the truncation the dialog must not offer a spaced name into.

## Implementation steps

1. Update the launchable-names case in `src/harness/manager.test.ts` first: its spaced fixture name `First Role` is expected absent while the single-token `second` beside it stays, and its title names the single-token rule. Build with `$janissary/scripts/run.mjs check-diff` and confirm the updated case fails against the current derivation because the spaced name is still delivered.
2. In `openLaunchDialog` in `src/harness/launch-dialog.ts`, extend the existing `launchableRoleNames` filter to also skip any role whose stored name contains whitespace, keeping file order and stored spelling for the rest. Update the `launchableRoleNames` field comment in `src/protocol/tab.ts` to say the delivered names are the ones the dialog command form can carry as one role token. Build with `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/harness.md` in the New harness launch dialog section with one factual sentence: a role whose stored name contains whitespace is not offered in the dialog, because the command the dialog builds carries the role name as one token after `--role` and cannot express the full name. Build with `$janissary/scripts/run.mjs check-diff`. No `help/` page describes the dialog's role offering today, so no help page changes in this fix.

## UI design

1. The New harness dialog's Role selector is the only affected surface: a spaced role name no longer appears among its options, while `(none)` and every single-token qualifying role appear as today. When no single-token role qualifies, the selector keeps its existing empty/disabled state. No new control, surface, or key binding is added, and the client still renders exactly the names the server delivers.

## Tests

- `src/harness/manager.test.ts`: the updated launchable-names case expects `['second']` for a file holding the spaced `First Role` with an enabled entry, an `absent` role whose model is missing, an `empty` role, and the single-token `second` with an enabled entry, pinning both halves (Requirements 1 and 2, Preserved behavior 1); it fails before the fix by delivering `First Role`.
- Existing tests that must keep passing unchanged through the diff check: `carries no launchable role names when no role qualifies` and `reads the launchable role names once per open, so a mid-dialog edit waits for the next open` in `src/harness/manager.test.ts` (Preserved behavior 2 and 3), and `reads the entries once per open, so a mid-dialog edit waits for the next open` in the same file (Preserved behavior 4, Requirement 3).

## Out of scope

- Any quoting in `web/src/harness/harness-launch-command.ts` or unquoting in `src/harness/command-parse.ts`, and any change to how a spaced role typed by hand at the command line is truncated (Requirement 4).
- Any change to `rolesListing`, the roles file reader, the Roles tab listing, or structured role launches such as the MCP role field for spaced roles (Requirement 3).
- Documenting the dialog's Role selector as a whole in `product/specs/harness.md` or `help/`; that remains owned by the ready specs-and-help subplan for the accept-role feature, and this fix adds only the whitespace sentence named in step 3.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`; user and developer documentation is owned by `update-documentation.md`, not by a feature PR or plan, and the resolved entry asks for no documentation change, so no documentation-backlog refile is needed.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (run as `npm --silent run check:diff -- --quiet` during development) after each implementation step. Manual check: with a roles file holding a spaced role with an enabled entry beside a single-token role with an enabled entry, open the New harness dialog and confirm the Role selector offers only the single-token name; a visible failure is the spaced name being offered, or the single-token name missing or respelled.
