# Define the review service's message format once, in the delegation guideline

**Complexity: 2/10** — ~12 added lines, 2 instruction files, 5 requirements (p=3.87)

## Goal

A feature build and its review service each write out the messages they exchange, and neither says that the other holds a matching copy. The build matches one reason by its exact words, so a rewording on one side would quietly break the exchange. One definition, which the service's file points to, removes the second copy.

## Requirements

1. “Run a review service” in `ai/guidelines/harness-delegation.md` defines the request line with its fields, the stop line, how an answer opens, and the literal unexplained-push reason. Entry: "written out separately on each side, with neither side naming a shared definition".
2. That section says that it is the one definition and that the service's rules point to it. Entry: "Neither text says that the other holds a matching copy."
3. `ai/tasks/feature/review-pull-request/service.md` points to that section for all four, and writes out none of them. Entry: "the service file already links to the guideline and could take the format from there".
4. `service.md` still says what the service does with each field, when to use the unexplained-push reason, and what its stop answer reports. Entry: "the service would answer a valid request as blocked" if it misread one.
5. `service.md` no longer writes out the four envelope lines. Entry: "The service file also repeats the four envelope lines that “Hand the work back” in the guideline already defines".

## Design decisions

- The guideline holds the definition, because a task module may point out to a guideline and a guideline may not point into a module ([Assumptions](#assumptions) 1). It names the service's rules without giving their path.
- The pointer always resolves, because the guideline comes from the installation when `master` has no copy ([Assumptions](#assumptions) 2).
- `service.md` names the guideline by its path in backticks rather than by a link, because linking the guideline can adopt all of its rules ([Assumptions](#assumptions) 3). `shared.md` points to the envelope the same way.
- The general form of the request line, with its three scopes, moves from `service.md` into the guideline and replaces the filled-in example there. The section still has one request line.
- The sample answer goes. It would be another copy of the envelope, and the guideline's sentence already gives the order of the parts.
- **Departure from the feature's plan.** Implementation step 1 of `product/plans/complete/pull-request-review-service-mode.md` asks for `service.md` "with the request line, a sample response, and the stop answer". After this change `service.md` has no request line and no sample response, and gives its stop answer in a sentence. That completed plan stays as it is, and this one records the departure.
- The format doesn't change, so the builds, `task.md`, `shared.md`, and the spec don't either. The answer a reviewer gives the service is a separate exchange, which “Answer a later request” in `shared.md` owns.

## Preserved behavior

None found

## Assumptions

1. A guideline can't send an agent into a module, at `ai/guidelines/task-modules.md:13` "No task or guideline outside the module tells an agent to open or run another file in it."
2. The guideline is one of the three that come from the installation, at `ai/tasks/feature/review-pull-request/shared.md:53` "plus three guidelines: `ai/guidelines/backlog.md`, `ai/guidelines/harness-delegation.md`".
3. Linking the guideline adopts it, at `ai/guidelines/harness-delegation.md:3` "a playbook adopts it by linking it".
4. A service rereads every rule file that changed on `master`, or all of them after a compaction, so it also rereads the guideline, at `ai/tasks/feature/review-pull-request/service.md:44` "Reread each listed file that you have read as a rule".

## Existing functionality

1. The caller's side, at `ai/guidelines/harness-delegation.md:124` "review 232 scope: range 1a2b3c4..5d6e7f8", `:131` "whose text starts with `Request: <ID>`", `:133` "`Status: blocked — unexplained push:`", and `:142` "Send `service: stop run: <the service's run ID>`".
2. The service's side, at `ai/tasks/feature/review-pull-request/service.md:12` "review <PR number> [scope: commit <sha>", `:19` "`service: stop run: <run ID>`", `:88` "The answer is `Request: <ID>`", and `:109` "answer `Status: blocked — unexplained push: <detail>`".
3. The envelope, at `ai/guidelines/harness-delegation.md:63` "The answer starts with these four lines".
4. The pointer to copy, at `ai/tasks/feature/review-pull-request/shared.md:43` "the four envelope lines that “Hand the work back” in `ai/guidelines/harness-delegation.md` gives".

## Implementation steps

1. In `ai/guidelines/harness-delegation.md`, make “Run a review service” the definition: say so in its introduction, give the request line in its general form and say what `head:` holds, link the envelope where the answer is described, and give the unexplained-push reason as the service writes it. Run `$janissary/scripts/run.mjs check-diff`.
2. In `ai/tasks/feature/review-pull-request/service.md`, replace the request line, the stop line, the sample answer, and the literal reason with pointers to that section, and keep what the service does with each. Run `$janissary/scripts/run.mjs check-diff`.
3. After the push, correct the pull request description: each `service.md` line anchor that step 2 moved, and the anchors of the request and answer examples, whose definitions are now in the guideline alone.

## Tests

None. The change is playbook and guideline text only, and is verified by reading it.

## Out of scope

- Any change to the messages themselves.
- The messages between a service and its reviewers.
- The other entries in the pull request backlog.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`.
2. Search `ai/tasks/feature/review-pull-request/` for `review <PR number>`, `service: stop run:`, and `unexplained push:`. Any match means a second copy is left.
3. Read `service.md` with “Run a review service” as a service that gets its first request, a later one, a message with no usable ID, a push it didn't make, and a stop. Each answer's wording must follow from the two texts together. A case that needs a guess means the edit is incomplete.
