<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request


* Avoid the synchronous whole-file text recheck added to every /open serve.

Existing Issue: serveOpenFile in src/open/route.ts now calls the synchronous classifyTextFile on every text response, which reads and UTF-8 decodes the entire registered file through src/file-write/bounded-read.ts in addition to the route's own async stat and readFile. Severity: 4/10

Existing Risk: 4/10 - Each fetch of a large registered text file, up to the 16 MiB editor ceiling, blocks the event loop and roughly triples the bytes read and decoded, so concurrent requests and the tab UI stall while an editor reloads a big file.

Proposal Risk: 2/10 - An awaited size-first classifier that refuses on stat size before reading removes the blocking duplicate read while preserving the refusal texts; the residual risk is the two classifiers drifting apart in their reasons.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "avoid the synchronous whole-file text recheck on every /open serve". Add an awaited, size-first variant of the text classifier beside classifyTextFile in src/mcp/file-target.ts that applies the same 16 MiB ceiling and UTF-8, NUL and regular-file rules through src/file-write/bounded-read.ts without a synchronous full-body read, and call it with await from serveOpenFile in src/open/route.ts before any body is written. Keep the stat 404 guard ahead of the recheck and keep the existing refusal reasons. Coordinate with the editor-reference signal change so text editor references such as .json and .xml are still rechecked and binary video and image references stay exempt. In src/open/route.test.ts keep the case that a valid text reference serves 200 and an invalid-UTF-8 one answers 403 with 'Not a text file', and add a case that a just-over-ceiling text reference is refused before its body is read.
