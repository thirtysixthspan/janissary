<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No test refuses a first chunk that is empty for a non-empty file or longer than the reported size.
Severity: 5/10, Risk: 5/10
This misses *Covers error and empty cases* and *Rejects a wrong implementation*. In `src/mcp/file/remote-media.test.ts` the midway cases "refuses an empty chunk before the end" and "refuses a chunk running past the reported end" cover `chunkDisagrees` for later chunks, and "publishes an empty copy for a size zero file" covers an empty first chunk whose reported size is 0, but no case gives a first reply with empty bytes and size greater than 0, or with more bytes than its reported size, expecting the changed-while-copying refusal after exactly one request with a seeded copy intact. `firstChunkInvalid` in `src/mcp/file/remote-media.ts` is the only guard for those first-chunk shapes, since the loop condition alone does not stop an over-long first chunk reaching `publish` or an empty first chunk looping at offset 0, so deleting `firstChunkInvalid` passes every in-scope case.
Without that guard an over-long first chunk crashes the copy with a range error instead of the refusal text, and an empty first chunk for a non-empty remote file re-requests offset 0 forever, hanging the media open and burning remote requests.


* No test recopies when the cached copy matches the modification time but not the size.
Severity: 4/10, Risk: 4/10
This misses *Covers boundaries* and *Rejects a wrong implementation*. In `src/mcp/file/remote-media.test.ts`, "returns an unchanged seeded copy after exactly one request and writes nothing" seeds a copy matching both size and modification time, while the midway refusal cases seed a copy matching size but carrying an earlier modification time, so the modification-time half of `cachedCopyMatches` in `src/mcp/file/remote-media.ts` is discriminated but the size half is not: no case seeds a copy with the reported modification time and a different size and expects the remote content to be copied and published. A version of `cachedCopyMatches` comparing only modification time passes every in-scope case.
A remote file rewritten at the same modification time with a different size would keep serving the stale cached copy instead of the new bytes, with the suite staying green.
