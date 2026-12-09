# Correct the pull request description's admission-refusal expectation

**Complexity: 1/10** — no production code or tests; one corrected Expect line with 2 acceptance criteria (p=2.35)

## Goal

Pull request #2459 describes a non-boolean `events` value refused at the admission boundary. Its "How to verify" edge-case step 7 says a direct `admitLaunch` caller gets `{error:'invalid_request', message:'Invalid harness request.'}`, but admission returns that refusal under a `refusal` key. The earlier Behavior example and the named unit test both show the wrapper. A reviewer following step 7 would compare a flat shape against the real wrapped result and record a false failure. This plan corrects that one Expect line and nothing else.

## Requirements

1. The "How to verify" edge-case step 7 Expect line says `admitLaunch` returns `{refusal:{error:'invalid_request', message:'Invalid harness request.'}}` with no reason, before any record, child, or retry entry. Source: `product/backlog/pull-request.md:5` and its `Proposal` at `:13`, "rewrite the Expect line to say that `admitLaunch` returns `{refusal:{error:'invalid_request', message:'Invalid harness request.'}}` with no `reason`".
2. Every other paragraph of the live PR description stays byte-for-byte as the author wrote it, the title stays unchanged, and no change-set statistics are added to the corrected paragraph. Source: the `Explicit target required` and `Forbidden` 9 rules in `ai/tasks/feature/work-pull-request-issue.md:19`, `:37`, and its Step 8.5 at `:148`.

## Design decisions

- Correct only the returned-shape fragment inside the single Expect line. The surrounding step text, the anchor sentence, the other steps, and every earlier paragraph are copied unchanged from the live body, because `gh pr edit --body-file` replaces the whole body. Source: Step 8.5 of `ai/tasks/feature/work-pull-request-issue.md`.
- Let the earlier Behavior transcript be the wording authority: `{"refusal":{"error":"invalid_request","message":"Invalid harness request."}}` for a direct `admitLaunch` call with a non-boolean `events`. Source: the "A direct admission caller gets the bare refusal" example in the live PR body.
- Change no source, test, spec, help page, or documentation tree. The wrapper already exists in the code and is already pinned by a test, so the defect is only in the description. Source: `product/backlog/pull-request.md:13`, "This is a description-only correction: leave admission code, refusal text, and every test untouched." See [Assumption 3](#assumptions) and [Assumption 4](#assumptions).
- Apply the description correction only after the plan and backlog commit is pushed, so GitHub is never left describing work absent from the branch. Source: Step 8.5 of `ai/tasks/feature/work-pull-request-issue.md:148`.

## Preserved behavior

1. The named admission test still passes unchanged. `refuses a non-boolean events with a bare invalid_request refusal` in `src/harness/delegation/run.test.ts` asserts `{ refusal: { error: 'invalid_request', message: REFUSAL_MESSAGES.invalid_request } }` for `"false"`, `0`, and `null`. The regression to guard against is a description edit being mistaken for a reason to change the refusal shape or the test.
2. The tool-boundary refusal text stays distinct from the direct admission refusal. `HARNESS_ERROR.launch` still supplies the generic launch sentence through `readLaunch`, while a direct admission caller gets no reason. The regression to guard against is conflating the two texts in the corrected step.

## Assumptions

1. `checkEvents` calls `invalidLaunch()` with no argument for a present non-boolean `events`, and `invalidLaunch` wraps `refusal()`: `src/harness/delegation/admission.ts:102` `function checkEvents(events: boolean | undefined): LaunchRefusal | undefined`, `:105` `invalidLaunch()`, and `:58` `export function invalidLaunch(reason?: string): LaunchRefusal`.
2. A `LaunchAdmission` refusal is a discriminated wrapper: `src/harness/delegation/admission.ts:54` `export type LaunchAdmission = Readonly<{ launch: NormalizedLaunch }> | Readonly<{ refusal: LaunchRefusal }>;`.
3. The refusal adds `reason` only when a call site supplies safe single-line text, and `refusalText` renders the message alone otherwise: `src/harness/delegation/refusals.ts:35` `export function refusal(code: RefusalCode, reason?: string): Refusal`, `:40` `...(safe && { reason })`, and `:44` `export function refusalText(value: Refusal): string`.
4. The wrapper shape is already asserted by the test named in [Preserved behavior](#preserved-behavior) 1: `src/harness/delegation/run.test.ts:678` `refusal: { error: 'invalid_request', message: REFUSAL_MESSAGES.invalid_request }`.
5. The live body of PR #2459 at `https://github.com/thirtysixthspan/janissary/pull/2459` is the source document for the correction. It is a GitHub artifact, not a file in this repository.

## Existing functionality

1. The Behavior example "# A direct admission caller gets the bare refusal" already shows `{"refusal":{"error":"invalid_request","message":"Invalid harness request."}}` in the live PR body. Reuse its wording verbatim in the corrected Expect line.
2. `refusal()` and `refusalText()` in `src/harness/delegation/refusals.ts:35` and `:44` already define the shape and the no-reason rendering. No code change is needed.
3. `refuses a non-boolean events with a bare invalid_request refusal` in `src/harness/delegation/run.test.ts:673` already pins the exact object. No test change is needed.

## Implementation steps

1. Write the complete current body of the PR to `./temp/pr-body.md` from `gh pr view <reference> --json body`, so every paragraph starts as the author wrote it. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Replace only the flat return fragment in the edge-case step 7 Expect line with the wrapped form, leaving "with no reason, before any record, child, or retry entry" and its anchor sentence intact. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Write the fix plan, move it through `ready/` to `complete/`, remove the resolved backlog entry, and restore the pull request backlog's comment-and-heading skeleton because the drained file holds no other entries. Build command: `$janissary/scripts/run.mjs check-diff`.
4. Verify the PR is still `OPEN` on its recorded head branch, commit the plan and bookkeeping with `pr-commit`, and push to that same branch. Build command: `$janissary/scripts/run.mjs check-diff`.
5. Only after the push, apply `gh pr edit <reference> --body-file ./temp/pr-body.md`. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

No new automated tests. This is a description-only correction with no production change, so there is no behavior to cover with a regression test. Verify by reading the live PR body's edge-case step 7 against its "A direct admission caller gets the bare refusal" Behavior example and against `refuses a non-boolean events with a bare invalid_request refusal` in `src/harness/delegation/run.test.ts`. The two must show the same wrapped shape and no `reason`.

## Out of scope

Admission code, refusal helpers, tool validation, all tests and specs, help pages, `documentation/user-documentation/`, `documentation/developer-documentation/`, the PR title, and every PR paragraph other than the edge-case step 7 Expect line. No change-set statistics, commit SHAs, or counts are added to the corrected paragraph. The PR stays open and is never merged, closed, rebased onto another branch, or force-pushed.

## Verification

Run `npm --silent run check:diff -- --quiet` (the local form of `$janissary/scripts/run.mjs check-diff`) after the bookkeeping changes and report any failure. GitHub CI is the verification authority for this description-only fix; do not run `npm run check` or `pr-check-gate --quiet`. Read `./temp/pr-body.md` and confirm the only difference from the live body is the step 7 Expect line, then read the corrected step against the Behavior example and the named test. After `gh pr edit`, re-read the body with `gh pr view <reference> --json body` and confirm the PR remains `OPEN` with `headRefOid` equal to `git rev-parse HEAD`.
