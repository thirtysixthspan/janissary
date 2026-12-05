# Preserve pull request identity with installed feature playbooks

**Complexity: 3/10** — 2 workflow files, 8 requirements, and 6 verification scenarios (p=4.77).

## Goal

Keep the verified pull request identity usable in a complex build when the project runs the installed playbook and has no local contract to cite.

## Requirements

1. “Keep the checkout-relative contract ref when it resolves.”
2. “Allow an empty refs list when the contract is only in the installation.” An update clears an old invalid list.
3. Preserve a usable identity record “without storing installation paths.”
4. Use the “verified PR number, URL, and base branch as the evidence for this metadata-only fact.” Omit a Git evidence SHA.
5. Preserve the “canonical header” for the record.
6. Preserve the “lowest-eligible-ID rule” for reusing or updating an existing record.
7. “Describe how readers verify such a fact” in the builder and the agent guidance spec. Readers check all three fields against the current build's open pull request, including when the refs list is empty.
8. A missing or mismatched GitHub result leaves the identity unverified. This follows the finding's requirement that the record contain verified identity from GitHub.

## Design decisions

- Reuse the PR metadata verified immediately before the Step 2 write. Treat a local reference as a pointer to the contract. [Assumptions 1–2](#assumptions).
- Send the full verified refs list on either create or update so the installed route can clear an old reference. [Assumption 3](#assumptions).
- Query GitHub for the current build's PR independently of the note when verifying a relevant identity record. Keep the exact title and ownership checks. [Existing functionality](#existing-functionality).

## Preserved behavior

1. Memory updates replace the provided refs list. An explicit empty list must clear stored refs. Keep `replaces the reference list and clears it with an empty list` in `src/memory/actions.test.ts` passing.

## Assumptions

1. `ai/tasks/feature/build-a-complex-feature.md:21` says “Resolve child tasks from this project's `ai/tasks/` first, then `$janissary/ai/tasks/` if absent.” The contract may be missing from the current checkout.
2. `ai/tasks/feature/build-a-complex-feature.md:62` already verifies `number,url,state,headRefName,headRefOid,baseRefName` against the branch and published commit.
3. `src/memory/actions.ts:74` uses `request.refs ?? stored.refs`. Omitting refs on update leaves the old list in place.

## Existing functionality

1. `ai/tasks/feature/build-a-feature.md:60` allows `build-a-complex-feature` as a producer after the exact ownership-header check. Reuse that filter for reads.
2. `ai/tasks/feature/build-a-complex-feature.md:63` already reconciles `feature-map identity pull-request opened-pr` by exact title, plan, producer, and lowest eligible ID. Reuse that path for either refs list.

## Implementation steps

1. Update `ai/tasks/feature/build-a-complex-feature.md` Step 2 and `ai/tasks/feature/build-a-feature.md` Step 2a together. Use a verified local contract ref when it resolves and an empty list for the installed contract. Have the builder verify the fact from the current build's GitHub PR, including when the list is empty. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. Update Shared agent memory in `product/specs/agent-guidance.md` with both reference cases and the builder's identity check. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## Tests

This change edits Markdown playbooks and a spec. Verify them by reading the changed instructions and following their references.

- **Project contract** (1, 3–8). Walk an open PR with a matching checkout-relative contract. Check the anchored ref and metadata, reuse of the lowest matching ID when current, and exclusion of a record with a different plan key or a higher ID. Check a builder's response to matching metadata, a changed base, and a failed lookup.
- **Installed contract** (2–8). Walk a checkout without the playbook. Verify creation with empty refs and correction of an old lowest eligible record with an invalid ref. Verify the same identity fields in the builder with empty refs.

## Out of scope

- Source-plan references after promotion and the PR description examples are separate backlog entries.
- Memory tool changes and generalizing the PR identity lookup to unrelated records.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read and trace the two playbook steps and the agent guidance spec. Both project setups must produce a usable identity record without an installation path. A missing or mismatched GitHub response must leave that fact unused. Check the open PR's identity with a read-only lookup from the checkout.
