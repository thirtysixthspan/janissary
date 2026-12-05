# Verify source-plan references after promotion

**Complexity: 4/10** — 2 executable task files, 7 behavioral requirements, and 10 verification scenarios (p=4.97).

## Goal

Keep seeded facts usable when the complex-feature workflow publishes the source plan's move to completed plans. Builders can check the original citation against published evidence and confirm the fact still applies before implementation.

## Requirements

1. “Include the verified promoted source-plan path as separate handoff context for builders” after the published move in either complex-build route.
2. Keep “the original path as the map key” for exports, ownership checks, and record writes in both routes.
3. “Verify a relevant ref to the original plan using the published evidence and the recorded move” by checking the cited section and claim at the record's evidence commit and at the current published feature commit.
4. Verify “a legacy record without a SHA” against the original plan immediately before the published move and recheck the fact against the published completed plan.
5. Use “the recorded move” only for a ref to the exact source path on an eligible record. If the move, cited evidence, or current claim cannot be verified, skip the fact and continue with the rest of the map.
6. “Keep the focused and range reviewers' no-plan-ref behavior intact.” Verify both scopes by following their existing map handoff and scope checks.

## Design decisions

- Give builders the verified completed path and the commit that published the original plan's move. Both routes already publish the move before opening the PR. [Assumptions 1–2](#assumptions).
- Resolve refs after the ownership check. Use the original path before promotion and the completed path starting at the promotion commit. Recheck the claim at the currently published feature commit and keep the map key independent of evidence paths. [Assumptions 3–4](#assumptions).
- Give older records the promotion commit's parent as the original evidence checkpoint. This tree contains the source plan used in the published move. [Assumptions 1 and 4](#assumptions).

## Preserved behavior

None found

## Assumptions

1. `ai/tasks/feature/build-a-complex-feature.md:53` says the decomposition task “moves the source plan unchanged”.
2. `ai/tasks/feature/build-a-complex-feature.md:59` says to publish the source plan move in the feature branch's “first commit”. Item 3 confirms the PR head matches that commit.
3. `ai/tasks/feature/build-a-feature.md:60` says to “Apply the seeder's ownership header rule” before using records.
4. `ai/tasks/feature/create-a-feature-map.md:21` says to “verify each Git-backed claim and its repository references against that commit”.

## Existing functionality

1. `ai/tasks/feature/build-a-complex-feature.md:47` saves the original canonical path “as the map key”. Use it for the original side of the verified move.
2. `ai/tasks/feature/build-a-complex-feature.md:62` already passes the “confirmed URL in the trusted handoff”. Use the same handoff for the verified completed path and promotion commit.
3. `ai/tasks/feature/build-a-feature.md:61` already requires builders to “Check relevant refs”. Extend that check for exact source-plan refs.
4. `ai/tasks/feature/build-a-complex-feature.md:15` says commit and range reviewers “Skip plan refs and plan promises”.

## Implementation steps

1. In `ai/tasks/feature/build-a-complex-feature.md` Step 2, verify the exact source-plan move at the published promotion commit for both routes. Hand the verified completed path and promotion commit to each builder alongside the existing map key and PR identity. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. In `ai/tasks/feature/build-a-feature.md` Step 2a, verify an exact ref to the original source plan at the appropriate historical path and at the current published feature commit. Include the legacy case and skip unverifiable facts. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. Describe the reference behavior in “Shared agent memory” in `product/specs/agent-guidance.md`. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## Tests

This repair changes Markdown workflows and a spec. Verify the instructions by reading and following their references, as required by `ai/guidelines/testing-practices.md`.

- **Single-plan route and decomposition** (1–3). Trace a seeded fact citing an original source-plan section through a 4/10 source plan and an 8/10 source plan with two subplans. Confirm both routes give builders the exact completed path and promotion commit, the export still uses the original path, and the same section supports the fact in both published trees.
- **Legacy and later records** (3–4). Walk a seeded record with no SHA and one verified at or after promotion. Confirm the former uses the promotion parent and the latter reads the published completed path at its recorded commit. Both must still be supported at the current published commit.
- **Foreign record and unverified evidence** (2, 5). Walk a record owned by a similarly named plan and an eligible record whose ref points to a different plan. Neither can use the recorded move. Trace a missing or mismatched move and a section whose current text no longer supports the claim. Each unavailable fact leaves other facts usable.
- **Focused and range review** (6). Follow the two scoped review paths and confirm both skip plan refs and plan promises.

## Out of scope

Changing the seeder, memory schema, standalone map selection, review scope, or pull request description.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and walk the four scenarios against the builder, orchestrator, review task, and agent-guidance spec. Inspect this pull request's published source-plan move and a section cited under the original and completed paths. A different map key, a basename-based match, a claim accepted without current published evidence, or a focused reviewer reading plan refs shows the repair is incomplete.
