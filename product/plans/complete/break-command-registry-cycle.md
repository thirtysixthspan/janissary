# Break the command registry import cycle
**Complexity: 4/10** — 6 files, 3 requirements, 7 scenarios (p=5.09)

## Goal

Allow an agent or subagent to load without importing the registry that declares its command.

## Requirements

1. Break the cycle through both launch paths. The backlog says “both have to go”.
2. Keep the “first-match order” for lookup and return no entry for an unknown line. Test both cases.
3. Return “the names” in registry order, including duplicates. Test the returned sequence.

## Design decisions

- Move the snapshot and setting helpers to their own files so the subagent imports only the settings logic.
- Use the command manager for both agent lookups. Keep the Hosts dispatch exemption in dispatch resolution to stay within the line limit.

## Preserved behavior

1. A later settings change must never alter captured rows. Keep “uses captured effective native rows despite later settings changes”.
2. Refused subagent lines must never reach the registry. Keep “refuses every subagent form before the registry or dispatch when %s”.
3. A missing snapshot must still allow both uses. Keep “reports both values enabled without a snapshot”.

## Assumptions

1. src/agent/command/tools.ts:29 uses “candidate.match(input)” without a name fallback.
2. src/command/manager.ts:16 uses “fromHostsTab” only for dispatch policy.

## Existing functionality

1. src/commands/index.ts:104 builds “commands” in priority order. Use that list for both methods.
2. src/acp/run-prompt.ts:27 defines “coreSnapshotRows” for the subagent and core prompt.

## Implementation steps

1. Extract EffectiveCommandSetting and effectiveCommandSetting into src/native-commands/effective-setting.ts and coreSnapshotRows into src/acp/snapshot-rows.ts. Update policy, run-prompt, subagent attempt and test imports. Run $janissary/scripts/run.mjs check-diff.
2. Move fromHostsTab to src/command/dispatch-resolution.ts. Add commandNames and matchCommand to CommandManager, call them from src/commands/agent.ts and src/agent/command/tools.ts, and replace partial test fixtures with a real manager and a dispatch stub. Run $janissary/scripts/run.mjs check-diff.

## Tests

1. Run src/subagent/attempt.test.ts, src/acp/run-prompt.test.ts, src/native-commands/policy.test.ts and src/native-commands/feature.integration.test.ts for captured and missing settings.
2. Exercise first match and unknown input in src/command/manager.test.ts. Keep the dispatch and refusal cases in src/agent/command/tools.test.ts.
3. Compare ordered names with the registry in src/command/manager.test.ts.

## Out of scope

Changes to permissions or registration order.

## Verification

Run $janissary/scripts/run.mjs check-diff. Inspect the imports in agent, tools and attempt. A direct registry import or a path back through run-prompt indicates a remaining cycle.
