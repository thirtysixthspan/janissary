# Verify project feature-map policy provenance before delegation

**Complexity: 2/10** — One workflow file, seven requirements, and six reading scenarios (p=4.30).

## Goal

Establish who vouches for the project launch revision before its builder and seeder rules can govern pull request delegates. A clean unreviewed checkout can contain different rules, so the optional lookup needs an independently trusted source.

## Requirements

1. Before reading the project lookup policy, require the launch commit to match the exact commit independently established as the project's “known trusted primary-branch revision”.
2. Also accept an exact project launch commit the caller already “explicitly approved as a source of instructions”.
3. Treat “an arbitrary clean launch checkout as insufficient evidence of trust”, even when its branch or local refs are named for the primary branch.
4. Capture both policy files from one verified launch source before workspace preparation. Preserve the “trusted installed-source route” when the orchestrator launches from the installation.
5. On an unverified source or missing rules, use the “existing incomplete-policy path” and skip the delegate's map export.
6. Confirm that “delegates still wait for their scope checks” before a permitted export.
7. Confirm that “a skipped lookup reports why and preserves the delegate's normal work”.

## Design decisions

- Compare the exact launch commit against an independently known commit for the same project. Resolve the authoritative repository and primary branch independently of the launch checkout, or use approval already given for the exact project commit. This gives the primary branch and explicit approval meaningful trust boundaries [Assumption 1](#assumptions).
- Capture policy from both fixed paths at the same verified object ID with Git replacement objects disabled, or from the same trusted installation for an installed launch. Carry the existing unavailable result when the single source is incomplete [Assumptions 1 and 2](#assumptions).

## Preserved behavior

None found

## Assumptions

1. `ai/tasks/feature/build-a-complex-feature.md:47` says “trusted source that supplied this playbook at launch”. The source is the launch revision or installation, and preparation can switch the checkout.
2. `ai/tasks/feature/build-a-complex-feature.md:13` calls the handoff the “sole source of map lookup instructions” for review, testing, and repair and already carries an unavailable reason.
3. `ai/guidelines/testing-practices.md:7` says “Review changes to them by reading the affected files and following their references” for workflow Markdown in `ai/`.

## Existing functionality

1. `ai/tasks/feature/build-a-feature.md:60` defines the filtered export and “Allow `create-a-feature-map`, `build-a-feature`, and `build-a-complex-feature` as producers”.
2. `ai/tasks/feature/create-a-feature-map.md:36` and `:48` own “Validate Git evidence arguments” and the “Ownership header”.
3. `ai/tasks/feature/build-a-complex-feature.md:15`–`:21` define the existing scope checks, read-only lookup, and `Feature map: <concrete reason>` report.

## Implementation steps

1. In Step 0 of `ai/tasks/feature/build-a-complex-feature.md`, establish launch provenance before reading either source as policy. Pin project policy reads to that trusted commit and preserve capture from a complete installed launch. Use the unavailable result if the source cannot be verified or the rules are incomplete. For example, report `Feature map: project launch commit could not be verified as a trusted source` when the project launch has no independently established trust. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. Update “Staged reviews for complex features” in `product/specs/pull-request-review.md` to describe the source requirements and the existing continuation behavior. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Use the existing `Feature map: <concrete reason>` line in the delegate's report when provenance fails. Carry that reason into the final complex-build report as for other skipped lookups.

## Tests

This change edits workflow Markdown and its spec. Use these reading checks.

- **Authoritative primary launch** (1, 4, 6). Trace a launch commit matching the independently established primary commit. Follow both committed policy reads, then the review scope check, the tested checkout, and the repair's selected fix before each permitted export.
- **Explicit approval** (2, 4). Trace a non-primary launch pinned to a commit independently and explicitly approved for instruction use in this project. Check that approval for a branch name, another revision, or another project cannot substitute.
- **Installed launch** (4, 6). Trace a verified installation containing both policies with a project checkout containing conflicting copies. Follow the capture from the installation and the same delegate scope checks.
- **Clean unreviewed launch** (3, 5, 7). Trace a clean checkout with changed sibling rules and no exact match to a trusted commit, including a local primary ref pointing at the same unreviewed commit. Confirm the rules never enter the handoff, the delegate skips its export, and the normal work proceeds with a concrete reason.
- **Missing policy** (4, 5, 7). Trace a verified project or installed launch missing a required rule. Confirm the complete policy is unavailable without substituting the other source or a later checkout.
- **Pinned contents** (1, 4, 5). Trace a primary-branch switch during preparation, an unreadable verified commit, and a local Git replacement for a verified object. Confirm the retained policy comes from the verified launch commit and a failed read triggers the unavailable path.

## Out of scope

- Changes to task resolution for ordinary implementation or seeding, storage, the ownership rules, the export format, or standalone repairs.
- The remaining two findings about the live pull request description.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read complex-build Step 0 and its feature-map handoff against the builder and seeder policy, the review, behavioral test, and repair scope checks, and “Staged reviews for complex features”. Walk all six cases above. A project rule accepted from an unverified revision, rules mixed across sources, lookup before the delegate's scope checks, or a provenance failure blocking normal delegate work means the repair is incomplete.
