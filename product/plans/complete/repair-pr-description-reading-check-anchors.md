# Repair PR description reading-check anchors
**Complexity: 1/10** — 0 production files and 0 production scenarios for the description-only repair (p=1.578).

## Goal

Make the reading checks in PR #2315 reproducible by citing the workflow instructions and report fields at the published head.

## Requirements

1. “Correct stale line citations throughout What, Behavior examples, Screenshots, and the Do and Expect instructions” using the workflow and report text at the published head.
2. “Keep accurate standalone-seeder and ambiguous-ownership anchors and preserve unrelated body text.”
3. “Reread the published body and follow each revised citation to its specific step or report text.”

## Design decisions

- Keep the description's path-and-line citation format. Use narrow ranges for the missing-store behavior, standalone and complex publication checkpoints, and ownership rules, and cite the two standalone report fields directly.
- Use the completed feature plan's report and test sections to substantiate the Screenshots explanation alongside the builder's actual report fields.

## Preserved behavior

None found

## Assumptions

1. `ai/tasks/feature/work-pull-request-issue.md:148`, “Read the current body”, places the body correction after the branch push and requires reading the live body first.
2. The published standalone report defines `Memory records created: <n>` at `ai/tasks/feature/build-a-feature.md:186` and the skipped or failed operation reason at `ai/tasks/feature/build-a-feature.md:190`.

## Existing functionality

1. `ai/tasks/feature/build-a-complex-feature.md:47`, “Save the readable source plan's canonical project-relative path”, describes pre-PR seeding and the original map key.
2. `ai/tasks/feature/build-a-complex-feature.md:104`, “After the push and before focused review”, describes when the orchestrator verifies deferred evidence.
3. `ai/tasks/feature/create-a-feature-map.md:48`, “Ownership header”, defines which records are eligible to reconcile.

## Implementation steps

1. Read the current PR description against the published workflows, completed feature plan, spec, and contract cited by the description. Prepare citation replacements that preserve the surrounding prose, and verify with `$janissary/scripts/run.mjs check-diff`.
2. Publish the completed fix plan and backlog removal. Read the latest PR body, apply only the verified citation changes, and reread the result on GitHub against the published head. Verify the branch changes with `$janissary/scripts/run.mjs check-diff` before publication.

## UI design

1. Keep the citations in their existing GitHub PR description paragraphs and verification steps. Match the existing Markdown citation format.

## Tests

This description-only repair adds no automated tests. Read the revised citations against the published sources and compare the body before and after the edit to verify all other wording.

## Out of scope

- Application and workflow behavior, functional specs, command and key-binding help, and the PR title.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. After publication, compare the GitHub PR body with the intended edit and follow the revised references in the builder, orchestrator, seeder, and feature plan. A citation that misses its named step, report field, or ownership rule leaves the repair incomplete. Confirm the PR is open at the pushed head and the backlog holds only its original comment and heading.
