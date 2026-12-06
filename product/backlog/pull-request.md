<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Return a copy of a retried receipt so a caller cannot mutate the retry index through it.

Existing Issue: RunRetryIndex.record copies the receipt into the index, but lookup returns the stored entry and RunService.launch hands that same receipt object back on every retry, so mutating a returned receipt silently changes what later retries receive.

Existing Risk: 3/10 - A caller that treats the receipt as its own mutable result corrupts retry responses for the rest of the session, and the damage is invisible until a retry returns the wrong run ID.

Proposal Risk: 1/10 - Copying on lookup removes the aliasing without changing any observable behavior.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "copy retried receipts before returning them". In src/harness/delegation/run-retry.ts make lookup return a fresh entry whose receipt is spread from the stored one (or freeze stored receipts at record time), and add a case to src/harness/delegation/run.test.ts that mutates a returned receipt and asserts the next matching retry still returns the original run ID and status.


* Cover the blank request-id refusal with a test and state the timeout's lower bound in the harness spec.

Existing Issue: Admission refuses a blank request ID and a negative timeout, but no test exercises the request-id branch and the new spec section says only that a timeout must be no greater than 24 hours, omitting the non-negative bound the code enforces.

Existing Risk: 2/10 - The only untested admission branch can regress silently, and a reader implementing a caller from the spec can believe a negative timeout is accepted.

Proposal Risk: 1/10 - Pinning current behavior with a test and one spec sentence changes no code.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "test the request-id rule and document the timeout bound". Add refusal cases for an empty and a whitespace-only requestId (and an acceptance case for a normal one) to the launch admission describe in src/harness/delegation/run.test.ts, and reword the timeout sentence in the "Delegated launch admission and retries" section of product/specs/harness.md to say a supplied timeout is a whole number of milliseconds from 0 to 24 hours. The existing timeout and memory-id tests cover the rest of the range.
