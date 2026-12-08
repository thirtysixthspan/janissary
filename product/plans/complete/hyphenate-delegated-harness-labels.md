# Hyphenate delegated harness tab labels
**Complexity: 1/10** — One production line in one file, with four verification scenarios (p=3.396).

## Goal

Give harnesses launched through the Janissary MCP `harness` tool a hyphenated tab label such as `claude-822ee915bf3d`.

## Requirements

1. Join the harness name and the last 12 hexadecimal characters of its run ID with a hyphen for a new local delegated child. The work item asks for `claude-822ee915bf3d`.
2. Apply the same label format to new delegated children launched on a remote host. The work item applies to MCP-launched harnesses.

## Design decisions

- Change the separator in the formatter already used by both launch paths, as described in [Assumptions](#assumptions).

## Preserved behavior

1. Local tab collisions append `-2` to the generated base when that suffix is free. `adds a numeric suffix when the generated child label is already taken` guards against duplicate labels.
2. Remote projections also disambiguate a taken title with `-2`. `uses the advertised label from inventory with a numeric suffix when taken` guards against projection over an existing tab.
3. Matching launch retries return the original full run receipt. `returns the original receipt for a matching retry and publishes no second record` guards against duplicate runs.

## Assumptions

1. `src/harness/manager.ts:163` and `src/remote/serve-delegation-launch.ts:108` both call `delegatedHarnessLabel` for new delegated children.

## Existing functionality

1. `src/harness/delegation/child-label.ts:2` already extracts the suffix with `runId.slice(-12)`.
2. `src/harness/manager.ts:173` passes `suffixOnClash` to the existing launch-name resolver.

## Implementation steps

1. Update the separator in `delegatedHarnessLabel` and update the expected labels in the local and remote launch tests and the remote projection collision fixture. Run `$janissary/scripts/run.mjs check-diff` using `npm --silent run check:diff -- --quiet`.
2. Update the delegated label example in `product/specs/harness.md`. Run `$janissary/scripts/run.mjs check-diff` using `npm --silent run check:diff -- --quiet`.

## UI design

1. Show the generated label in the existing harness tab strip, with its current truncation, grouping, and focus behavior.

## Tests

- `src/harness/manager.test.ts` covers the generated local tab label and its collision suffix. `src/harness/tab-spawn.test.ts` covers the local launch reports and `JANISSARY_TAB` value.
- `src/remote/serve-mcp.test.ts` covers the remote child-created title, inventory title, and `JANISSARY_TAB` value. `src/remote/attach.test.ts` covers the collision suffix when projecting that title.

## Out of scope

Renaming existing tabs and changing labels for interactive harness launches.

## Verification

Run `$janissary/scripts/run.mjs check-diff` using `npm --silent run check:diff -- --quiet`. In a scratch app, call the MCP `harness` tool with `action: launch`, `harness: claude`, and a short task from an MCP-enabled caller. Match the child tab label against `claude-` followed by the receipt's last 12 run ID characters. A space after `claude` shows the regression.

The diff checks passed. With a fixture executable in place of Claude, the scratch app reported `claude-d795442441fc` as both the child tab label and the child's `JANISSARY_TAB` value. The caller tab stayed active.
