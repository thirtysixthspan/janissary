<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the pull request description's verification expectation for a non-boolean events field, which omits the refusal wrapper the code returns.

Existing Issue: How to verify step 7 says `admitLaunch` returns `{error:'invalid_request', message:'Invalid harness request.'}`, but admission returns that refusal nested under a `refusal` key, as the description's own behavior example and its pinned test both show. Severity: 2/10

Existing Risk: 2/10 - A reviewer following that step compares the documented flat shape with the real `{refusal: ...}` result and records a false failure, or carries a wrong idea of the admission return shape away from a step whose anchor test asserts the wrapper.

Proposal Risk: 1/10 - The wording then matches the behavior example, the pinned test, and the refusal helpers, and no code, test, or contract behavior changes.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2459 "correct the description's admission-refusal expectation to include the refusal wrapper". In the pull request description's "How to verify" edge-case step for a non-boolean events at the admission boundary, rewrite the Expect line to say that `admitLaunch` returns `{refusal:{error:'invalid_request', message:'Invalid harness request.'}}` with no `reason`, before any record, child, or retry entry. Match it to the earlier Behavior examples transcript for the direct admission caller and to the assertion in `refuses a non-boolean events with a bare invalid_request refusal` in `src/harness/delegation/run.test.ts`. Confirm the shape against `refusal()` and `refusalText()` in `src/harness/delegation/refusals.ts`, which add `reason` only when a call site supplies one. This is a description-only correction: leave admission code, refusal text, and every test untouched. Re-read the corrected step against the behavior example so the two no longer disagree.
