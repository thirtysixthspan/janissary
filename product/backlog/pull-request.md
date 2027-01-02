<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* A cancellation that arrives while a media file is opening is ignored, so the tab still opens and focuses after the caller has cancelled.
Severity: 3/10, Risk: 3/10
In `src/mcp/file/executor.ts` the executor checks `signal.aborted` once on entry, then the new media branch awaits `openMediaFile` in `src/mcp/file/media.ts`, which awaits plugin activation and the opener through the host invoke path with no abort signal threaded through and no aborted check before dispatch or after the await; the remote branch in the same executor does check `signal.aborted` after its async transfer, before opening. The editor route this branch bypasses was synchronous after the entry check, so the async window is new with media opening, and the only cancellation the media path surfaces is the calling tab being gone afterwards. The media cases in `src/mcp/file/tools.test.ts` all pass a never-aborted signal; none aborts during the open.
A harness that times out or disconnects during a first media open still gets the media tab created and focused in its group moments later, and a cancelled call can be answered as a successful open.



