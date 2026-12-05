# Verify standalone feature-map evidence

**Complexity: 2/10** — One task file, five behavioral requirements, and five reading scenarios (p=4.27).

## Goal

Keep a feature map reproducible when the seeder runs against a readable plan with local changes. Record repository facts that a later reader can verify at the cited commit and leave existing facts intact when local edits are the only evidence for changing them.

## Requirements

1. “Preserve standalone seeding with a readable plan and no PR.” Accept a locally edited or untracked plan that meets the existing readability and path checks.
2. “Check repository evidence at the commit it plans to cite.” Verify each Git-backed fact and its repository references at the supporting commit and include its SHA in the record.
3. “Skip any fact ... supported only by local changes.” Leave existing records for an unsupported candidate untouched, including duplicates.
4. “Skip any ... retirement decision supported only by local changes.” Require committed evidence that the fact is obsolete before removing its record.
5. Preserve “the ability to keep independently verified harness facts.” Record facts supported solely by verified harness or optional GitHub metadata without a SHA.
6. “Walk the standalone reading check against a readable locally edited plan and a committed contract reference.” Check the SHA, skipped candidates, and preserved records in the same run.

## Design decisions

- Use the readable plan and checkout to discover candidates, then verify Git-backed claims and refs against a captured commit. This keeps standalone invocation available without requiring a clean checkout. [Assumption 1](#assumptions)
- Use the captured current commit to establish obsolescence. Keep the existing ownership and matching rules for supported candidates. [Assumption 2](#assumptions)
- Record independently verified metadata separately when repository evidence for another claim is unavailable. [Assumption 3](#assumptions)

## Preserved behavior

1. Feature-map lookup continues to return complete records in one filtered export. It must never truncate results at the search limit. Keep `returns every match with its full content when there are more than 50` passing.
2. A filtered export of a missing store remains read-only. It must never create a store on its own. Keep `does not create the store on an export call for a well-formed id` passing.

## Assumptions

1. `ai/tasks/feature/create-a-feature-map.md:14` requires a “readable plan file inside the checkout”. It imposes no committed-plan or clean-checkout requirement.
2. `ai/tasks/feature/create-a-feature-map.md:40` already says “Preserve a previously recorded fact when its supporting evidence is temporarily unavailable.”
3. `ai/tasks/feature/create-a-feature-map.md:36` already omits the SHA for “facts verified solely from harness or GitHub metadata”.

## Existing functionality

1. `ai/tasks/feature/create-a-feature-map.md:15` uses a read-only `action: export` with the `"feature-map"` filter. Reuse the result to reconcile eligible records.
2. `ai/tasks/feature/create-a-feature-map.md:36` provides the `SHA: <evidence commit>` field. Reuse it for a verified supporting commit.

## Implementation steps

1. Update **Verify the facts** and **Reconcile the map** in `ai/tasks/feature/create-a-feature-map.md` so an existing committed contract remains recordable with a SHA when the selected plan is dirty, and a local-only candidate leaves records untouched. Run `$janissary/scripts/run.mjs check-diff`.
2. Update **Creating a feature map** in `product/specs/task-picker.md` to describe readable plans with local changes, committed provenance, and preservation when the evidence is local only. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

This repair changes an agent task and its spec. Verify both by reading them, without adding automated coverage of the `ai/` tree.

- Follow a standalone invocation with a readable locally edited or untracked plan and no PR through validation and the first filtered export. Confirm the run proceeds. (Requirements 1 and 6)
- Verify a committed contract reference and its SHA even when the checkout has unrelated local changes. (Requirements 2 and 6)
- Walk through a locally changed plan claim and a staged or untracked contract location. Both are skipped when the SHA lacks support, including when an existing record matches. (Requirements 3 and 6)
- Walk through a working-tree removal of a committed contract. Existing records are preserved when only the working tree suggests retirement. (Requirements 4 and 6)
- Verify an independent harness fact without a SHA in the same standalone run. (Requirement 5)

## Out of scope

- Changes to builder, orchestrator, memory storage, or MCP behavior.
- In-app help and user or developer documentation changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read the updated seeder and **Creating a feature map** together. Walk the standalone scenarios above using a readable dirty plan, a committed contract reference, and representative existing records. The revision is incomplete if the run requires a PR or clean checkout, a record points at a commit that lacks its evidence, a local change can remove an existing record, or independent harness evidence is skipped.
