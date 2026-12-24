# Accept a running review service's answer that has no request ID

**Complexity: 1/10** — ~2 changed lines, 1 guideline file, 4 requirements (p=3.25)

## Goal

A running review service can send its full report without the `Request:` line that names the request. The feature build ignores that report today. The service has ended its turn and the build may not send another request, so both wait until the service's 24-hour deadline. The build should take the report as the answer to its one open request.

## Requirements

1. A progress event from the service that starts with `Status: complete` and has no `Request:` line answers the open request. Entry: "A service answer that opens with `Status: complete` and holds the whole Step 7 report, but lacks the `Request:` line, is therefore ignored."
2. A blocked answer with no `Request:` line is still handled as a blocked answer. Entry: "accepts an event without the line only when it starts with `Status: blocked`".
3. An event whose `Request:` line names a different ID, and a status note, are still ignored. Caller's guidance: "An event whose `Request:` line names a different ID is still ignored, and so is a status note."
4. A compacted build still finds its service when the service's latest answer has no `Request:` line. Caller's guidance: "check that the two still agree".

## Design decisions

- The existing exception for a blocked answer is widened to cover both envelope statuses, so there is still one exception and not two.
- The match names the two full openings, `Status: complete` and `Status: blocked`, so a note such as "Status: still reviewing" isn't taken as an answer.
- The match is safe without an ID because only one request is ever open ([Assumptions](#assumptions) 1).
- The compaction paragraph points to “Wait for the answer” for how an answer opens and doesn't repeat the openings, so the two can't drift apart.

## Preserved behavior

None found

## Assumptions

1. Only one request is open at a time, at `ai/guidelines/harness-delegation.md:127` "never send another before the last one is answered".
2. The envelope's status is `complete` or `blocked`, at `ai/guidelines/harness-delegation.md:66` "Status: complete | blocked — <reason>".

## Existing functionality

1. The exception to widen, at `ai/guidelines/harness-delegation.md:131` "with one exception".
2. The handling of a blocked answer, which stays as it is, at `ai/guidelines/harness-delegation.md:133` "**A blocked answer** leaves the service running."
3. The lookup to align, at `ai/guidelines/harness-delegation.md:144` "whose `progress` starts with `Request:`".
4. The same report accepted from a run that ended, at `ai/guidelines/harness-delegation.md:137` "even without a `Request:` line".

## Implementation steps

1. In “Run a review service” in `ai/guidelines/harness-delegation.md`, widen the exception in “Wait for the answer”, then point the lookup in “If your conversation was compacted” to it. Run `$janissary/scripts/run.mjs check-diff`.
2. In “Review service” in `product/specs/pull-request-review.md`, say that an answer without a request ID, complete or blocked, answers the one open request, and that one with a different ID is ignored. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

None. The change is guideline and spec text only, and is verified by reading it.

## Out of scope

- A time limit on a single request.
- The service's own rules for its answers and its reviewers' results.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`.
2. Read “Wait for the answer” in `ai/guidelines/harness-delegation.md` for five events: the right ID, a different ID, a complete answer with no ID, a blocked answer with no ID, and a status note. Only the second and the last may be ignored. A complete answer that is still ignored means the edit is incomplete.
3. Read “If your conversation was compacted” in the same section for a service whose latest progress starts with `Status: complete`. The build must find that run and not cancel it.
4. Confirm that no line the pull request description cites in the guideline has moved.
