# Anchor the deferred-write PR reading check
**Complexity: 1/10** — 0 production files and 0 production scenarios for a description-only repair (p=1.578).

## Goal

Make the deferred-write example in PR #2315 verifiable from the published instructions for standalone retry outcomes, complex publication, and per-work-unit create counts.

## Requirements

1. “Add direct source line or named reading assertion references to both lines of the existing deferred-write example in the live PR description.”
2. “Trace the successful and exhausted standalone pushes” through the builder, PR opener, and push helper.
3. “Anchor the complex rebase checkpoint, builder count handoff, deferred create rule, and final report fields” to the complex-build instructions.
4. “Preserve the named steps and example results.”
5. “Verify that each reference supports the action or expected result at the published head.”

## Design decisions

- Follow the surrounding path-and-line citation format. Cite the builder, opener, push helper, and orchestrator directly so the example can be read from its workflow sources after the fix plans are consolidated.
- Use the latest PR body after pushing the fix commit. Add the citations to the two existing lines under “Defer facts until the evidence is published.”

## Preserved behavior

None found

## Assumptions

1. `ai/tasks/feature/work-pull-request-issue.md:148`, “Read the current body”, places the description edit after the push.
2. `product/specs/agent-guidance.md:29`, “A later screenshot commit leaves the captured implementation commit as the source of evidence”, confirms the example matches the current spec.

## Existing functionality

1. `ai/tasks/feature/build-a-feature.md:138`, “before any screenshot commit”, identifies when standalone Step 7 captures its evidence commit. `ai/tasks/workspace/open-feature-pull-request.md:135`, `pr-push-branch`, identifies the helper invoked by the opener.
2. `scripts/pr-push-branch.sh:19`, `for attempt in 1 2 3`, defines the standalone retry loop.
3. `ai/tasks/feature/build-a-complex-feature.md:102`, “Once the push succeeds”, identifies the post-rebase checkpoint for complex Step 5. Line 106 uses the new published commit and its first parent.
4. `ai/tasks/feature/build-a-complex-feature.md:94`, “Retain the builder's count”, defines the handoff. Line 110 counts confirmed deferred creates and line 190 specifies both final counts and any failure reason.

## Implementation steps

1. Draft the two citation additions from the builder, opener, push helper, and orchestrator. Trace the example's successful transport retry, exhausted retries, complex rebase, and later deferred-write failure against those lines. Verify with `$janissary/scripts/run.mjs check-diff`.
2. Complete the fix plan and remove the sole resolved backlog entry. Verify with `$janissary/scripts/run.mjs check-diff` before publishing. Read the latest body after the push, add the citations, and reread the GitHub result against the published head.

## UI design

1. Place the citations in the existing Do and Expect lines of the GitHub PR reading check. Match the surrounding Markdown.

## Tests

This description-only repair adds no automated tests. Read both revised lines with their sources and compare the published body with the original plus the citation additions.

## Out of scope

- Workflow behavior, functional specs, command help, the PR title, and other reading checks.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. From the published head, follow the citations for the standalone successful retry and exhaustion, the complex retry, and the count report after one successful deferred create and a second failed write. A citation that misses its retry, evidence check, count rule, or report field leaves the repair incomplete. Confirm GitHub shows the intended body, the PR is open at the pushed head, and the backlog matches the empty master skeleton.
