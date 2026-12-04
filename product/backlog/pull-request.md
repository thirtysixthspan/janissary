<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the new comment that says the server already emits the disconnected memory flag.

Existing Issue: `web/src/shared/tab/flag-display.ts` now states that the server projects `memoryDisconnected`, while `product/specs/tabs.md` and `product/specs/harness.md` changed in the same commit state that no server emits that flag in this version. Severity: 2/10

Existing Risk: 3/10 - A reader using the flag table treats the disconnected path as live and skips the wiring that the remote lifecycle plan still requires, leaving the inert state unreachable and untested.

Proposal Risk: 1/10 - The table and the specs then agree and the remaining remote work stays visible as future work, with only the ordinary risk that a later change forgets to update the comment again.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "correct the comment claiming the server already emits the disconnected memory flag". In `web/src/shared/tab/flag-display.ts`, rewrite the header comment's clause about `memoryAbsent` and `memoryDisconnected` to say the client reserves the muted, inert disconnected display for a state no server emits yet, matching the wording in `product/specs/tabs.md` and `product/specs/harness.md`. Keep the `tabFlagDisplay` entries and `web/src/shared/MemoryFlag.tsx` unchanged: the inert span and its exact tooltip are pinned by `web/src/harness/HarnessTabMeta.test.tsx` and must keep passing. No behavior changes; verify by reading the two specs against the edited comment.
