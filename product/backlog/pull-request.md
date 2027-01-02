<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No remote test sends edit for a media file to pin the open-only gate.
Severity: 4/10, Risk: 3/10
This misses *Covers boundaries*. In `src/remote/mcp-relay.test.ts` every new remote media case uses `OPEN_TOOL`; no case sends `EDIT_TOOL` for a remote media file, such as `photo.png`, and asserts that no chunk request is made and no image tab opens. The remote gate in `openRemoteFile` in `src/mcp/file/executor.ts` is a second copy of the open-only condition, separate from the local executor branch the local edit cases in `src/mcp/file/tools.test.ts` pin, so dropping the `toolName === OPEN_TOOL` conjunct from the remote gate passes every in-scope case while routing remote edits through the chunk copy and media opener.
An edit request for a remote image would then copy the file and open the image viewer instead of taking the editor route, with the suite staying green.
