# Match the missing-policy report expectation to the workflow
**Complexity: 1/10** — 0 production files and 0 production scenarios for a description-only repair (p=1.578).

## Goal

Make the build-routes reading check in PR #2315 accept any concrete report that identifies missing trusted Git evidence validation rules.

## Requirements

1. In the build-routes Expect line, “require the `Feature map:` report to identify missing trusted Git evidence validation rules.”
2. “Keep the explicit check that the delegate skips the export and continues.”
3. “Reread the published body and confirm the rest is preserved.”

## Design decisions

- Replace the literal sample report with a check for its prefix and the information the reason must convey. The workflow and spec define that reporting behavior.
- Update the live PR description after the fix commit is published, using the existing body-file publication step. Apply the edit to the latest body.

## Preserved behavior

None found

## Assumptions

1. `ai/tasks/feature/build-a-complex-feature.md:21` requires `Feature map: <concrete reason>` and says the delegate continues under its existing rules.
2. `product/specs/pull-request-review.md:33` says the delegate “skips the lookup” when any required rules are unavailable and includes the reason in its report.

## Existing functionality

1. `ai/tasks/feature/build-a-complex-feature.md:13` authorizes “one filtered export” with a complete trusted handoff after existing scope or branch checks.
2. `ai/tasks/feature/work-pull-request-issue.md:148` says “Read the current body” after the push and apply the correction to that body.

## Implementation steps

1. Read the build-routes Expect line against the handoff in the complex-build playbook and the delegated lookup behavior in the pull request review spec. Verify with `$janissary/scripts/run.mjs check-diff`.
2. Promote the plan and remove the resolved backlog entry. Verify with `$janissary/scripts/run.mjs check-diff` and publish the commit. Update the missing-policy sentence in the latest PR description.

## UI design

1. Keep the revised sentence in the Expect line under “Preserve both build routes and delegate scopes” in the GitHub PR description. Match the surrounding Markdown.

## Tests

This description-only repair adds no automated tests. Read the revised expectation against the workflow and spec, then compare the published description to the original with only the intended sentence replaced.

## Out of scope

- Changes to feature-map behavior, the pull request title, and other reading checks.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read the build-routes Expect line alongside the handoff instructions and review spec. Confirm that a delegate which skips the export, identifies the missing trusted Git evidence validation rules in a `Feature map:` line, and continues satisfies the check. Confirm that a generic reason or a required literal sentence would fail the comparison with the workflow. Verify that the remainder of the published body matches the original, the other backlog entry remains, and the PR is open at the pushed head.
