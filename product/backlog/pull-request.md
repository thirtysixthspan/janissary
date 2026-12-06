<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Re-establish write-back when reopening a cached remote editor from a live navigator after its original port was retired.

Existing Issue: The new editor-reuse branch focuses an already-open cached editor without registering a fresh write-back record, so a file whose original navigator closed still refuses every save even after it is reopened from another live remote navigator, contradicting the documented recovery path. Severity: 6/10

Existing Risk: 6/10 - A user reconnects to a remote host, reopens the file from the new navigator, sees the old draft, and still cannot save; the draft is stranded until the editor tab is closed and the file is opened afresh.

Proposal Risk: 3/10 - Re-registering the route without rewriting cached bytes keeps the draft intact, but a careless fix that always rematerializes would overwrite the cached copy and could clobber a dirty editor, so the branch must stay gated on a missing record and keep the clean-editor focus path intact.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "restore write-back when reopening a cached remote editor whose port was retired". In src/file-navigator/manager/files.ts, guard the `existing` branch of openNavigatorFile with a lookup of remoteFileFor(cached) from src/file-navigator/remote/file-cache.ts: when the cache path has no live record, or its cached file is gone, do not merely focus the tab; register a fresh record for the current owner, root, relPath, label, and filesystem, either through a small exported registration helper in src/file-navigator/remote/file-cache.ts or by materializing the freshly read body, so later saves route through the new navigator. Keep the existing branch that focuses a clean already-open editor without transferring a body, and preserve tab.editorDraft and cached bytes when a draft exists. In src/file-navigator/remote/file-cache.test.ts, update the existing 'focuses an old editor after its harness closes without reopening write-back' case so that, with a second live harness entry, the reopen restores remoteFileFor(file) and saveFile writes through the new port while the draft survives; add a separate case asserting that a closed entry alone still refuses the save. Leave src/editor/save.ts's orphaned-save refusal unchanged.
