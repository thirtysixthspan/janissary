# Link feature map verification to its source

**Complexity: 1/10** — PR description and backlog only, with zero production-code changes or test scenarios (p=1.578).

## Goal

Help anyone testing PR #2313 find the playbook, picker code, and memory contract behind each verification step.

## Requirements

1. Add source anchors to the PR's "behavior examples, screenshot captions, and verification steps".
2. Keep the existing "reproducible steps and screenshot image links" when adding the references.

## Design decisions

- Cite the playbook for reconciliation and reporting, the memory contract for the tool's behavior, and the picker code for discovery and insertion. This distinction addresses the review finding that readers can mistake instructions for application behavior.
- Verify links against the same published branch that the description covers. Use links that resolve to the cited lines after the feature branch is gone.

## Preserved behavior

None found

## Assumptions

1. `ai/tasks/feature/create-a-feature-map.md:12` defines `Resolve the plan and store`, including the empty-export and blocked cases.
2. `ai/tasks/feature/create-a-feature-map.md:34` defines `Reconcile the map`, including ownership, stable IDs, and partial writes.
3. `src/tasks.ts:11` defines `walk`, which recursively discovers Markdown tasks and retains their paths.
4. `web/src/pickers/useTaskPicker.ts:46` defines `pickTask`, which inserts an `execute` command and closes the picker.

## Existing functionality

1. `src/memory/actions.ts:55` defines `exportMemory`, which reads the selected store and returns whole records.
2. `src/memory/validate.ts:53` defines `readStoreId`, which refuses invalid IDs before the tool opens a store.
3. `product/specs/agent-memory.md:46` defines `Record actions`, including the transaction for each write and the treatment of failures.
4. `src/mcp/handler-schema.test.ts:113` verifies that the MCP export answer contains a single compact JSON array.

## Implementation steps

1. Prepare a corrected copy of the PR body that appends source links to the behavior example, screenshot captions, and each Do/Expect pair. Keep the original steps and images. Use `$janissary/scripts/run.mjs check-diff` to check the fix plan and backlog change.
2. Publish the completed fix plan and the removal of the corresponding backlog entry. Apply the revised description after the push. Confirm the live body and the PR head match the published work. Use `$janissary/scripts/run.mjs check-diff` for the delivery check before committing.

## Tests

This repair changes the PR description. Read the cited lines and check the link additions against the original body.

## Out of scope

- Application behavior, specs, help, images, and the PR title.
- The store-selection guidance finding, which has its own backlog entry.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read the revised body and follow all links. The task picker links must identify recursive discovery, expansion, and insertion. The memory steps must identify which behavior comes from the playbook and which comes from the memory tool. The original steps and screenshots must remain present and unchanged.
