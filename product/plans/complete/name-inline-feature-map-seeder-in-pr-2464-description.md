# Name the inline feature-map seeder beside workspace preparation in PR 2464's description

**Complexity: 1/10** — no production code lines or files, 3 requirements, 0 test scenarios (p=2.56)

## Goal

The "What" section of pull request #2464's description says each step that runs another Janissary task is now a harness launch, and names only `prepare-workspace.md` as the task the orchestrator still runs itself. The branch's guideline and playbook keep `create-a-feature-map.md` inline too, under a general exception for a task whose purpose is the caller's own workspace, and the description's summary of what the guideline covers never mentions that exception. A reviewer or later editor reading the description could take the inline seeder for an oversight and move it into a harness child, which would record the child's throwaway clone in the feature map every later delegate trusts. This fix edits only the pull request body so it names both inline tasks, their shared reason, and the guideline exception that covers them.

## Requirements

1. The "What" sentence about the task the orchestrator still runs itself names both `prepare-workspace.md` and `create-a-feature-map.md`, and gives their shared reason: both act on the orchestrator's own checkout. From the backlog entry: "Replace the 'What' sentence … with one naming both `prepare-workspace.md` and `create-a-feature-map.md`, which the orchestrator runs itself because both act on its own checkout".
2. The second "What" paragraph's list of what `ai/guidelines/harness-delegation.md` covers includes the exception for a Janissary task whose purpose is the caller's own workspace, which the caller runs itself. From the backlog entry: "add the exception for a task whose purpose is the caller's own workspace to the second paragraph's list of what the guideline covers".
3. Every other paragraph of the body, and the title, stay exactly as written. From the backlog entry: "Verify by diffing the applied body against the original and confirming only those two sentences changed."

## Design decisions

- Edit the pull request body only and change no code, test, spec, or playbook, as the backlog entry's proposal says ("Change no code, test, spec, or playbook").
- Take the wording of the shared reason from the guideline rather than inventing one: a child would act on its own fresh clone instead of the caller's checkout (Assumption 1, Assumption 2, Assumption 3).
- Put the exception first in the second paragraph's list, since the guideline states it in the same rule that makes every Janissary task a harness child (Assumption 1), and leave the rest of that list untouched.
- Leave the first sentence of the "What" paragraph, which lists the delegated steps, unchanged: it already says "each step that runs another Janissary task", and the corrected final sentence names the exceptions right after it.

## Preserved behavior

None found

## Assumptions

1. The guideline makes running a Janissary task a harness launch with one exception for the caller's own workspace. `ai/guidelines/harness-delegation.md:7` "A Janissary task runs as a harness child, unless its purpose is the caller's own workspace or session." and "The one exception is a task that acts on the caller's own checkout, such as `prepare-workspace.md` preparing it or `create-a-feature-map.md` recording facts about it."
2. The playbook runs workspace preparation itself. `ai/tasks/feature/build-a-complex-feature.md:50` "Execute `ai/tasks/workspace/prepare-workspace.md` yourself, in full. It prepares your own workspace, so it is never delegated".
3. The playbook runs the feature-map seeder itself. `ai/tasks/feature/build-a-complex-feature.md:51` "execute it yourself, once, in the workspace item 5 prepared. It is never delegated: its identity and environment facts describe the checkout it runs in, so a child would record its own clone instead of yours."
4. The playbook's delegation paragraph names both exceptions. `ai/tasks/feature/build-a-complex-feature.md:9` "Two Step 0 tasks are the exceptions, because they act on your own workspace: you execute workspace preparation and the feature-map seeder yourself, never as a child."
5. The current description's sentence to replace is "The orchestrator still runs `prepare-workspace.md` itself, because that task prepares its own workspace.", and the second paragraph begins "The rules live once in a new guideline, `ai/guidelines/harness-delegation.md`: when a native subagent is still fine".

## Existing functionality

1. `gh pr edit --body-file` with a body written to `./temp/pr-body.md`, as `ai/tasks/feature/work-pull-request-issue.md` Step 8 item 5 prescribes, replaces the body wholesale, so the revised body is built from the current one read with `gh pr view --json body`.

## Implementation steps

No repository file other than this plan and the branch backlog changes; build command: `$janissary/scripts/run.mjs check-diff`.

1. After the fix commit is pushed, read the current body with `gh pr view 2464 --json body`.
2. Replace the final sentence of the first "What" paragraph with one naming `prepare-workspace.md` and `create-a-feature-map.md` as the tasks the orchestrator still runs itself, because both act on its own checkout and a child would prepare, or record facts about, its own fresh clone instead.
3. In the second "What" paragraph, add the exception for a Janissary task whose purpose is the caller's own workspace, which the caller runs itself, as the first item after the colon.
4. Write the full body to `./temp/pr-body.md`, apply it with `gh pr edit 2464 --body-file ./temp/pr-body.md`, and diff the applied body against the original to confirm only those two sentences changed.

## Tests

Description-only plan with no code changes: no automated tests apply. Verify by reading the applied body against `ai/guidelines/harness-delegation.md` "Choose the delegate" and `ai/tasks/feature/build-a-complex-feature.md` Step 0 items 5 and 6.

## Out of scope

- The other branch-backlog entries, including the verification step 5 proof correction.
- Any code, test, spec, playbook, help, or documentation change.
- Every other section of the description, including "Behavior examples" and "How to verify".

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the PR body with `gh pr view 2464 --json body` and confirm: the first "What" paragraph ends by naming both `prepare-workspace.md` and `create-a-feature-map.md` with their shared reason; the second paragraph's list includes the own-workspace exception; and a diff against the original body shows no other changed line. A body that still names only `prepare-workspace.md`, omits the exception, or changes any other line shows the edit is incomplete.
