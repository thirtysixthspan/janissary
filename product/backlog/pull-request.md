<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Exclude whitespace-containing role names from the launch dialog, whose built command cannot carry them as one role token.

Existing Issue: The server delivers every catalog-enabled role name including whitespace names, the dialog builder joins that name verbatim after the role flag, and the command parser reads only the next whitespace-split token as the role, so choosing such a role submits a truncated name that resolves to an unknown-role refusal or, when the first word is itself a role, silently launches the wrong role. Severity: 6/10

Existing Risk: 5/10 - A spaced role name is a normal setup through the Roles tab or a hand-edited roles file, and the dialog presents that name as launchable until Create launches the wrong walk or refuses under a name the user never picked.

Proposal Risk: 2/10 - The dialog stops offering names its command form cannot express, and the risk that remains is the same truncation for a spaced role typed by hand at the command line, which this change does not touch.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2550 "exclude whitespace role names from the launch dialog's launchable role names". In src/harness/launch-dialog.ts, when openLaunchDialog derives launchableRoleNames from rolesListing, skip any role whose stored name contains whitespace, keeping file order and stored spelling for the rest; roleEntries and the roles file reader in src/plugins/roles/roles-file.ts stay unchanged, so spaced roles remain listed in the Roles tab and launchable through structured paths such as the MCP role field. Update the launchableRoleNames field comment in src/protocol/tab.ts to say the delivered names are the ones the dialog command form can carry. In src/harness/manager.test.ts update the launchable-names case so its spaced fixture name is expected absent while a single-token name beside it stays, pinning both halves, and confirm the no-qualifying-role and once-per-open cases still pass. Do not add quoting in web/src/harness/harness-launch-command.ts: the server parser in src/harness/command-parse.ts splits on whitespace and never unquotes, as that builder's own comment states. Verify with $janissary/scripts/run.mjs check-diff.
