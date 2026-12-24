# Correct nine minor points in the review service's text

**Complexity: 3/10** — ~30 added lines, 3 guideline and playbook files, 10 requirements (p=4.61)

## Goal

The review service works as planned, but a long build can hit gaps in its text: a compacted agent that lost facts, a review memory that can't be filled, and rules written in two places or in the wrong one. The pull request description also leaves out part of what the files say. This fix closes each gap, gives each rule one home, and makes the description match.

## Requirements

1. The description says that a run that ended with a full report has answered its review, that a run that ended blocked is a blocked answer, and that a blocked answer without an ID still counts. Entry: "the description omits how ended runs and answers without an ID count".
2. The description says that a review that ran in the wrong scope isn't repeated and ends the complex build. Entry: "omits the wrong-scope review that isn't repeated".
3. Each behavior example, the screenshots claim, and each verification item in the description names a file and line. Entry: "anchors its examples and steps to sections without lines".
4. A reviewer whose conversation was compacted can find its checkout steps and the envelope again from the request it receives. Entry: "a compacted reviewer isn't given its checkout steps and envelope again".
5. When a compacted service no longer knows how old its reviewers' rules are, it has them reread all of their rules. Caller: "have the reviewers reread all their rules".
6. When a compacted service has lost its feature-map facts, it goes on without them, says so in its answer, and doesn't export the map again. Caller: "go on without it and say so in the answer rather than exporting again".
7. When a later request's review memory can't be filled, the message to each reviewer carries the facts and the list of changed rule files. Caller: "the later request carries the facts and the changed rule files in the message itself".
8. The reviewer's checkout, answer format, and waiting rules are stated only in `shared.md`, and `service.md` points there. Entry: "the reviewer's answering protocol is written in two files".
9. The delegation guideline names `task.md`, never `service.md`, as the owner of the rules for a service's reviewers. Entry: "the delegation guideline points into the module's private service file".
10. The spec states what a caller does with a blocked answer, an unexplained commit, and a dead service in "Review service", and both build sections refer to it. Entry: "the spec puts the caller's blocked and dead-service policy in the single-feature review cycle".

## Design decisions

- `shared.md` is the home for the reviewer's protocol, because a reviewer reads it at every fresh start and again after a compaction. This narrows Requirement 2 of `product/plans/complete/review-service-minor-text.md`: the rules for the agent that runs the reviewers stay in "Run the reviewers" of `service.md`.
- "Answer a later request" keeps its name, which other files and the description use, and says that it covers the first request too. It stays marked as a section for service reviewers only, because all eight analysis tasks read the file.
- The launch and each later request point to that section, so a reviewer reads its checkout steps before it opens its task.
- The guideline keeps its short pointers, because implementation step 4 of `product/plans/complete/pull-request-review-service-mode.md` asks for them. `task.md` already sends a service to the right file.
- The description is corrected after the push, so its line numbers match the published text.

## Preserved behavior

None found

## Assumptions

1. The module's other files are private to it, at `ai/guidelines/task-modules.md:13` "`task.md` is the only entry point, and the rest of the module is private to it".
2. `task.md` sends a service to its reviewer rules, at `ai/tasks/feature/review-pull-request/task.md:200` "A service follows “Run the reviewers”".
3. The envelope has one definition, at `ai/guidelines/harness-delegation.md:63` "The answer starts with these four lines".
4. A one-time review already puts the facts in the launch prompt, at `ai/tasks/feature/review-pull-request/task.md:186` "When the store can't be filled".

## Existing functionality

1. The reviewer's side of a request, at `ai/tasks/feature/review-pull-request/shared.md:29` "## Answer a later request".
2. The caller's policy, at `ai/guidelines/harness-delegation.md:133` "**A blocked answer** leaves the service running."

## Implementation steps

Run `$janissary/scripts/run.mjs check-diff` after each step.

1. In `ai/tasks/feature/review-pull-request/shared.md`, move the checkout steps into "Answer a later request", point to the guideline's envelope, and cover a request that names no memory.
2. In `ai/tasks/feature/review-pull-request/service.md`, replace the moved rules with pointers and add the fallbacks for a lost baseline, a lost feature map, and an unfilled memory.
3. In `ai/guidelines/harness-delegation.md`, name `task.md` as the owner in the three passages that point to `service.md`.
4. In `product/specs/pull-request-review.md`, move the caller's policy into "Review service", refer to it from both build sections, and describe the new fallbacks.
5. After the push, correct the description. This step changes no file, but `$janissary/scripts/run.mjs check-diff` must already be green.

## Tests

None. The change is playbook, guideline, and spec text and a description, and is verified by reading it.

## Out of scope

- Any change to a one-time review, and any edit to `task.md`.
- The caller's policy itself, which only moves within the spec.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`.
2. Read `service.md` and `shared.md` as a reviewer at its launch, then as one whose conversation was compacted before a later request. Each must reach the checkout steps and the envelope from the message it gets. A checkout step or an answer format still written out in `service.md` means a rule has two homes.
3. Search `ai/guidelines/` for `review-pull-request/service.md`. Any hit means the guideline still sends an agent into the module.
4. Compare the spec's "Review service" section with the text removed from "Review cycle after building a feature". A rule missing from both means the move lost it.
5. Open every file and line the description cites on the pushed branch. A line that doesn't show the claim means the anchor is wrong.
