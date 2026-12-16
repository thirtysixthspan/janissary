# Drop the harness prefix from delegated child labels

**Complexity: 2/10** — 3 production lines across 3 files, 5 requirements (p=4.33).

## Goal

Give a harness launched through the MCP `harness` tool a tab label that is only the id part of its current name — `0123456789ab` for run ID `3f104f01-327c-4a5b-82dd-0123456789ab` — instead of `claude-0123456789ab`. The backlog entry says current MCP-launched harnesses are named `<harness>-<id>` and asks for `<id>` without the harness prefix, so the tab strip spends its label budget on the identifier that distinguishes the child.

## Requirements

1. A new local delegated child gets a tab label with only the last 12 characters of its run ID, with no harness name in front of it. Source: “Instead use `<id>` without the harness prefix.”
2. A new remote delegated child gets the same id-only label, including the title the far host advertises for projection and inventory replay. Source: “current harnesses launched via MCP” covers launches on either host.
3. The child's `JANISSARY_TAB` value is the same id-only label the tab carries, so the child's own identity matches its tab.
4. A child whose id-only label is already taken keeps the existing numeric-suffix behavior: the new tab appends the first available suffix starting with `-2`.
5. The full run ID from the launch receipt remains the identifier for tool calls; only the tab label changes.

## Design decisions

- Return only `runId.slice(-12)` from the shared label formatter, as described in [Assumptions](#assumptions), and drop its now-unused harness parameter so both call sites pass only the run ID.
- Keep the formatter in its existing module and keep both launch paths using it, so local, remote, and projected titles cannot drift apart.

## Preserved behavior

1. A local collision appends `-2` to the generated base when that suffix is free, instead of duplicating a label. `adds a numeric suffix when the generated child label is already taken` in `src/harness/manager.test.ts` guards against duplicate labels.
2. A remote projection also disambiguates a taken advertised title with `-2`. `uses the advertised label from inventory with a numeric suffix when taken` in `src/remote/attach.test.ts` guards against projecting over an existing tab.
3. A matching launch retry still returns the original full run receipt and starts no second run. `returns the original receipt for a matching retry and publishes no second record` in `src/harness/delegation/run.test.ts` guards against duplicate runs.
4. A remote child keeps its full run ID as its process ID and run-clone key. `launches a child here in a fresh run clone with this host's memory id` in `src/remote/serve-mcp.test.ts` guards against shortening the process ID or clone key to the display label.

## Assumptions

1. `src/harness/delegation/child-label.ts:2` builds the current label as `${harness}-${runId.slice(-12)}`, so the `<id>` in the backlog entry is the last-12 suffix the name already ends with.
2. `src/harness/manager.ts:198` calls `delegatedHarnessLabel(name, invocation.runId)` for a local delegated default label, and `src/remote/serve-delegation-launch.ts:128` calls it for the far-host label and advertised title, so one formatter change covers both hosts.
3. Nothing parses the harness name back out of a delegated child's label; the harness name lives on the tab record, as in `src/harness/delegation/local-delivery.ts:110` reading `harness?.name`.

## Existing functionality

1. `src/harness/delegation/child-label.ts:1` already extracts the suffix with `runId.slice(-12)`; the change removes the `${harness}-` prefix from the same expression.
2. `src/harness/manager.ts:209` passes `suffixOnClash` for a background launch to the existing launch-name resolver, which supplies the `-2` collision suffix reused unchanged.
3. `src/remote/child-tabs.ts` projects the advertised title with `uniqueLabel`, so a remote child whose id-only label is taken gets the same numeric suffix on the near side without new code.

## Implementation steps

1. Update the shared formatter in `src/harness/delegation/child-label.ts` to return only the last 12 characters of the run ID and drop the unused harness parameter; update its two call sites in `src/harness/manager.ts` and `src/remote/serve-delegation-launch.ts`. Update the expected labels in `src/harness/manager.test.ts`, `src/harness/tab-spawn.test.ts`, `src/remote/serve-mcp.test.ts`, and the advertised-title fixture in `src/remote/attach.test.ts`. Run `$janissary/scripts/run.mjs check-diff` using `npm --silent run check:diff -- --quiet`.
2. Update the delegated child label wording in `product/specs/harness.md` and in `documentation/user-documentation/advanced-agents/harness.md` and `documentation/user-documentation/advanced-agents/mcp-server.md`, which both state the `<harness>-<last-12-hex>` form. Run `$janissary/scripts/run.mjs check-diff` using `npm --silent run check:diff -- --quiet`.

## UI design

1. Show the id-only label in the existing tab strip and nested harness strip, with their current truncation, grouping, and focus behavior. A Claude child with run ID `3f104f01-327c-4a5b-82dd-0123456789ab` shows `0123456789ab`; the label `claude-0123456789ab` shows the regression.

## Tests

- `src/harness/manager.test.ts`: the `DELEGATED_CHILD_LABEL` constant becomes `0123456789ab`; the provisioning, startup, and collision-suffix scenarios pin requirements 1 and 4 for a local child.
- `src/harness/tab-spawn.test.ts`: the reported tab and started labels and `JANISSARY_TAB` become `0123456789ab`, pinning requirements 1 and 3.
- `src/remote/serve-mcp.test.ts`: `launches a child here in a fresh run clone with this host's memory id` expects the id-only label in `JANISSARY_TAB`, the process title, and the child-created frame, pinning requirements 2 and 3 while the full run ID stays the process ID and clone key (requirement 5).
- `src/remote/attach.test.ts`: `uses the advertised label from inventory with a numeric suffix when taken` uses the id-only advertised title and still appends `-2` on a clash, pinning requirement 4 for a projected remote child.

## Out of scope

Renaming existing tabs, changing labels for interactive harness launches, changing run IDs or the remote protocol, and changing generic attach fixtures that simulate advertised titles rather than generating them.

## Verification

Run `$janissary/scripts/run.mjs check-diff` using `npm --silent run check:diff -- --quiet`. In a scratch app, call the MCP `harness` tool with `action: launch`, `harness: claude`, and a short task from an MCP-enabled caller. Match the child tab label against only the receipt's last 12 run ID characters, with no `claude-` prefix, and confirm `JANISSARY_TAB` in the child carries the same label. A label containing the harness name shows the regression.
