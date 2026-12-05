<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Add a test for the partial-write cleanup path of the exclusive first-save helper.

Existing Issue: The new exclusive-create helper deletes a partially written file when the body write fails, but only its success and collision branches have tests. Severity: 3/10

Existing Risk: 3/10 - If that cleanup regresses, a disk-full or write error during a first save leaves a truncated file on disk with no assertion catching it, and the editor later loads the fragment as a complete saved file.

Proposal Risk: 1/10 - The change is test-only and pins behavior the helper already implements, so it alters no production path.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "add a test for the partial-write cleanup path of the exclusive first-save helper". In src/atomic-write.test.ts, extend the createFileExclusively suite with a case that forces the body write to fail after the exclusive open succeeds, for example by mocking writeFileSync to throw a non-EEXIST error once, and assert that the target file does not exist afterwards and that the original error propagates. Leave the two existing tests untouched: they already cover the successful create and the EEXIST collision where a rival file's bytes must survive. Pin the destructive cleanup branch here rather than assuming the ordinary atomicWriteFile tests in the same file cover it, because those exercise a different temporary-file-and-rename flow.
