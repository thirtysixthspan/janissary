<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No chunk test pins rounding of the modified timestamp to whole milliseconds.
Severity: 3/10, Risk: 3/10
This misses *Covers boundaries*. In `src/remote/filesystem/read-file-chunk-operation.test.ts` every metadata assertion expects `MODIFIED_MS`, derived from the whole-second `STAMP` that the workspace fixture and `makeBinaryFile` pass to `utimesSync`, so fractional millisecond timestamps never occur. `readFileChunk` in `src/remote/filesystem/read-file-chunk-operation.ts` returns `Math.round(stats.mtimeMs)`, the same rounding `fileStamp` in `src/plugins/files.ts` applies to a stamp's `modifiedMs`, but no case sets a fractional modification time, such as a utime 0.6 ms past the stamp expecting the next whole millisecond. A version returning the raw or floored `mtimeMs` passes every in-scope case.
For a remote file whose modification time falls between whole milliseconds, the reported `modified` would disagree with the rounded stamp recorded for the same file, so an unchanged file would compare as changed instead of matching.
