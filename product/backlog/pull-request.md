<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Make the malformed-store-id test for the memory action entry point actually exercise that entry point, or narrow its claim to the request checks it really runs.

Existing Issue: The runMemoryAction test named "is never reached for a malformed store id, and no memory file appears" only calls runMemoryAction inside an `if (!('error' in checked))` branch that the malformed id never enters, so the call never runs and the closing assertion that no memory directory exists is true no matter what runMemoryAction does. Severity: 3/10

Existing Risk: 3/10 - A later change that lets a malformed id reach the entry point, or that makes the entry point create files before checking, would still pass this test, so the spec sentence about no file being created for a malformed id is pinned only by the validator assertion and the dead directory check gives false confidence.

Proposal Risk: 1/10 - The test would assert exactly what it can observe, and the remaining risk is only that the entry point itself is not asked to defend against a malformed id, which the spec says is the request checks' job.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "make the runMemoryAction malformed-store-id test assert only what it runs". In src/memory/actions.test.ts, the test inside the runMemoryAction describe block validates `{ memory: 'ABC', action: 'search', query: 'x' }` with validateMemoryArgs, asserts the `Invalid memory store id "ABC".` error, and then guards the runMemoryAction call behind a branch that is never taken before asserting that the `.janissary/memory` directory under projectDir does not exist. Rename the test so it states that the request checks refuse a malformed store id before any action runs, remove the unreachable conditional call to runMemoryAction, and keep the error assertion; keep the directory assertion only if it follows a step that could create it, such as calling validateMemoryArgs and then the other four actions' validators for the same malformed id, otherwise drop it. The validator's own tests in src/memory/validate.test.ts and the creates-the-store tests in the same describe block must keep passing untouched, and the product/specs/agent-memory.md sentence about a malformed store id needs no change.
