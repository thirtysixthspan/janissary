# Keep a paused review service from answering the resume prompt

**Complexity: 2/10** — 1 changed playbook line, 3 requirements, 5 scenarios (p=3.67)

## Goal

When a usage limit pauses a delegated run, the run host can type a prompt into its terminal to continue it. A review service's rules don't mention that prompt, so the service can answer it as a blocked request. Its caller then counts a healthy review as blocked and sends it again. This fix tells the service to carry on without answering.

## Requirements

1. A prompt that only tells the service to resume or continue its work is never a request and gets no answer. Caller's guidance: "is never a request and never gets an answer".
2. A service that gets one while it works on a request, or on a stop, goes on with that work. Caller's guidance: "the service goes on with the request it is on".
3. An idle service that gets one ends its turn. Caller's guidance: "or ends its turn if it is idle".

## Design decisions

- The rule goes by what the prompt says, not its exact words or its sender, because nothing marks who sent it ([Assumptions](#assumptions) 1 and 2).
- The rule sits beside the two other prompts that aren't requests, in `service.md` alone ([Existing functionality](#existing-functionality) 1). The caller's section of `harness-delegation.md` stays as it is, because this prompt isn't a message between the caller and the service.
- A stop counts as work to go on with, so a service paused between the stop line and its `complete` call still completes.
- The reviewers' rules in `shared.md` don't change ([Assumptions](#assumptions) 3).

## Preserved behavior

None found

## Assumptions

1. The prompt has fixed text with no request ID and no sender, at `src/harness/auto-resume.ts:223` "export const RESUME_PROMPT = 'resume the task you were working on.'".
2. A delegated run gets that prompt too, at `src/harness/delegation/continuation.ts:123` "this.deps.schedule(resumeAt.getTime()" and `src/harness/delegation/local-delivery.ts:120` "resumeEntry(resumeAt)".
3. A service reviewer wouldn't misread the prompt. A request to it always has a request ID, a commit, a branch, and a launch prompt, at `ai/tasks/feature/review-pull-request/shared.md:31` "Each gives a request ID, a `head:` commit, the branch, and a full launch prompt". No rule there has it answer any other prompt, and `ai/tasks/feature/review-pull-request/shared.md:43` says "Send no other progress".

## Existing functionality

1. The rule for prompts that aren't requests, with its two exceptions, at `ai/tasks/feature/review-pull-request/service.md:20` "An event from one of your own reviewers isn't a message from your caller".

## Implementation steps

1. In the last paragraph of “Requests” in `ai/tasks/feature/review-pull-request/service.md`, add the resume prompt as a third exception, and say what the service does when it gets one. Keep it one paragraph, so no line anchor moves. Run `$janissary/scripts/run.mjs check-diff`.
2. In “Review service” in `product/specs/pull-request-review.md`, say the same at the end of the paragraph on blocked answers. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

None. The change is playbook and spec text and is verified by reading it.

## Out of scope

- Any change under `src/`, such as marking the prompt as the host's. The pull request's own plan rules that out.
- Recovering a service's state after its conversation is compacted, which is a separate backlog entry.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`.
2. Read “Requests” in `service.md` for five prompts. "resume the task you were working on." during a request leads back to that request, and its one answer still comes at the end. The same prompt after the stop line leads on to `complete`. The same prompt while idle ends the turn with nothing sent. A request for another pull request, and a stray question from the caller, still get `Status: blocked`. A resume prompt that gets any answer of its own means the fix is incomplete.
