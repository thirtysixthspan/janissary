<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Describe the reattach credential persistence that the pull request adds.

Existing Issue: The description says each MCP-enabled harness gets its own scoped bearer but never says the value is recorded with the harness session and re-registered when a detached harness is reattached. Severity: 3/10

Existing Risk: 4/10 - A reviewer reading only the description cannot tell that file access survives a restart and reattach, so a lifecycle and credential-storage change ships without a stated intent to check against.

Proposal Risk: 1/10 - Adding one sentence to the description changes no code and leaves every existing claim and anchor intact.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "add the reattach scoped-bearer behavior to the pull request description". Append one sentence to the "What" section stating that a harness's scoped MCP value is persisted with its session record and re-registered with the fresh local and far-side servers when the harness is reattached, so its file tools keep working without a relaunch, with anchors to `src/sessions/attach.ts` and `src/remote/serve-adopt.ts`. Leave the title, all behavior-example transcripts, the screenshots paragraph and every How to verify step byte-for-byte unchanged.
