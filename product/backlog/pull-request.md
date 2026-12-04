<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Update the tell help page's default-role description, which still says thirty-five native commands and excludes only tab.

Existing Issue: help/tell.md still describes the built-in tell role as granting thirty-four of the thirty-five native commands, all except tab, while the native vocabulary now has thirty-six commands and tell also excludes memory export. Severity: 4/10

Existing Risk: 4/10 - A person reading in-application help cannot reconcile it with the Roles tab or `roles list` output and may conclude the role file is broken when memory export is intentionally left ungranted.

Proposal Risk: 1/10 - The work is confined to one in-application help paragraph; no command, grant, or UI behavior changes, and the rewritten text can be checked directly against the default roles and the native vocabulary.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2311 "update the tell help page's default native command count and exclusions". In help/tell.md, rewrite the Notes bullet that describes the built-in tell role: state that the native vocabulary has thirty-six commands, that tell grants thirty-four of them, and that the two exceptions are tab, granted only by the default user-interface role, and memory export, which a role can grant by editing its command list but which no default role grants. Keep the existing enumeration of the commands tell does grant and the note that saved roles files are not migrated. Verify the paragraph against NATIVE_ACP_COMMANDS in src/plugins/roles/shared.ts, DEFAULT_ROLES in src/plugins/roles/default-roles.ts, and the already-updated product/specs/roles.md and product/specs/acp.md, which carry the thirty-six and thirty-four figures and both exclusions. Do not change grant behavior or other help pages; help/ask.md and help/roles.md still describe the defaults correctly.
