<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No near-side chunk test forwards a zero offset.
Severity: 4/10, Risk: 4/10
This misses *Covers boundaries*. In the `RemoteFileSystemPort.readFileChunk` describe in `src/file/navigator/remote/port/index.test.ts` every call passes a non-zero offset (12_345 or 999), including the exact-frame case. `remoteReadFileChunk` in `src/file/navigator/remote/port/reads.ts` always sends `{ path, offset }`, and the far-side decoder requires `offset` to be present, but no case calls `readFileChunk` with offset 0 and asserts the sent frame carries `offset: 0`. A version forwarding the offset only when it is truthy passes every in-scope case.
The first chunk of every remote media file is read at offset 0, so dropping that falsy value would make the far side reject every first chunk as invalid arguments instead of returning bytes.
