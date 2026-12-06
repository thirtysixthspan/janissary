# Harness delegation 6: hand an explicit memory store ID to the child launch

**Complexity: 3/10** — ~60 added lines, 4 requirements, 6 scenarios (p=4.63).

Source: `./product/plans/complete/harness-delegation.md`
Depends on: `harness-delegation-5-local-launch.md`.

## Goal

A delegated child runs on its caller's host and shares that host's memory store. The launch may carry an explicit `memoryId`; when it does, the child must receive exactly that ID through the existing MCP launch environment, and when it does not, the caller's host mints a fresh lowercase UUID. This subplan threads that value through the existing launch decision and spawn environment without changing how ordinary launches mint, keep, or omit memory IDs.

## Requirements

1. The child runs on the caller's host and uses that host's memory store. (Source requirement 9, local case. The remote case is subplan `harness-delegation-20-remote-run-host.md`.)
2. The caller can pass a memory ID, and the child receives exactly that value through the existing MCP launch environment. (Source requirement 11, memory part.)
3. An omitted `memoryId` produces a fresh lowercase UUID on the caller's host. (Source requirement 26, memory part. Admission validates a supplied value in subplan `harness-delegation-2-admission-retries.md`.)
4. A delegated child launches with MCP and memory enabled as source requirement 10 states, so the memory ID is always accompanied by the three MCP variables and never sent alone.

## Design decisions

- **The memory ID travels in `McpLaunch.memory`, not in argv.** `HarnessTabSpawn`'s launch decision already places a minted ID on the scoped launch value, and `harnessSpawnEnv` writes it as `JANISSARY_MEMORY`. A delegated launch sets the same field to the supplied or minted UUID, so the child reads the identical variable an ordinary launch reads and the value never appears in the process list or a transcript.

- **Mint with the existing generator.** A missing ID is minted with `randomUUID()` from `node:crypto`, the same call `src/harness/tab-spawn.ts:46` already uses for ordinary memory IDs. No second ID scheme is introduced.

- **Keep the ID server-side.** The tab keeps the exact ID in `memoryStoreId`; the client view carries only availability. This is the existing rule and the delegated path follows it without a new field.

- **The delegated launch enables MCP and memory explicitly.** It does not inherit an ordinary caller's `--no-mcp` or `--no-memory`, because source requirement 10 fixes the child's environment. The existing decision function still decides how those flags compose, so the ordinary opt-outs remain untouched for ordinary launches.

## Preserved behavior

1. Ordinary memory-enabled launches get distinct IDs and keep them server-side. They must never reuse an earlier launch's ID or send it in the view. Keep `retains a different memory store id on each fresh local launch and keeps it off the view` in `src/harness/tab-spawn.test.ts` passing. (Source preserved behavior 5.)
2. Offline and MCP-disabled ordinary launches omit MCP configuration. They must never inject MCP variables or its launch fragment. Keep `passes no MCP variables or fragment with --offline` and `passes no MCP variables or fragment with --no-mcp` in `src/harness/tab-spawn.test.ts` passing. (Source preserved behavior 6.)
3. Ordinary `--no-memory` leaves MCP enabled and the Memory flag unset. It must never mint a memory ID or turn off MCP. Keep `passes no memory id and leaves the tab flag unset with --no-memory, keeping MCP on` in `src/harness/tab-spawn.test.ts` passing. (Source preserved behavior 7.)

## Assumptions

1. An ordinary MCP launch generates a fresh memory ID when enabled; `product/specs/harness.md:452` documents `Memory store id` as a new random lowercase UUID written with the three MCP variables and never without them. (Source assumption 2.)

## Existing functionality

1. `src/harness/tab-spawn.ts:35` defines `launchDecision`, which mints `randomUUID()` for memory at `src/harness/tab-spawn.ts:46` and a scoped bearer beside it. Extend its inputs with the delegated memory ID rather than adding a second decision.
2. `src/harness/scratch-dir.ts:43` defines `harnessSpawnEnv`, which writes `JANISSARY_MEMORY` from `options.mcp.memory` alongside the MCP variables. It is already shared by local and remote spawns, so the delegated local launch uses it unchanged.
3. `src/harness/tab-spawn.ts:82` stores the exact ID on the tab's `memoryStoreId` and marks readiness false; keep that server-side storage for the delegated child.

## Implementation steps

1. Extend the delegated launch options in `src/harness/delegation/local-launch.ts` from subplan `harness-delegation-5-local-launch.md` with the supplied `memoryId`, and carry it on `HarnessLaunch` in `src/harness/command-parse.ts` beside the fixed MCP and memory flags. Both files are needed because `LocalLaunchOptions` is the delegated launch's input record and `HarnessLaunch` is the named record `openDelegated` accepts; the ordinary parser never sets a `memoryId`.
2. Pass the value into the launch decision so `McpLaunch.memory` carries it. Add the optional `memoryId` to `SpawnTabOptions` in `src/harness/spawn-options.ts`, thread it from the launch through `HarnessManager.open` in `src/harness/manager.ts`, and in `launchDecision` in `src/harness/tab-spawn.ts` use it instead of minting, minting a fresh lowercase UUID with `randomUUID()` only when none is supplied. Those three files are the existing launch path between the delegated options and the MCP decision. Leave the existing scoped-bearer minting unchanged.
3. Keep the tab's `memoryStoreId`/`memoryReady` writes on the existing path, and confirm the client projection still carries no ID.
4. Extend `src/harness/tab-spawn.test.ts` with a delegated case that asserts the exact supplied UUID appears in the child's environment and that a distinct fresh UUID appears when none is supplied. The preserved tests above stay unchanged.
5. Update `product/specs/harness.md` §Delegated child launch with the memory ID handoff: the supplied or freshly minted id reaches the child only through the MCP launch environment, and the tab keeps it server-side. The build workflow requires every feature to be reflected in the functional specs, and that section already owns the delegated child's launch environment.

Each numbered step ends with a green checkpoint: run `$janissary/scripts/run.mjs check-diff` and leave the tree green before the next step.

## Tests

`src/harness/tab-spawn.test.ts`:

- A delegated launch with an explicit memory ID passes that exact lowercase UUID as `JANISSARY_MEMORY` and keeps it on the tab, off the view.
- Two delegated launches without an ID receive two distinct fresh lowercase UUIDs.
- A delegated launch with MCP and memory enabled carries all three MCP variables together with the memory variable.
- The three preserved-behavior tests above still pass unchanged.

## Out of scope

- Validating a supplied memory ID's format (subplan `harness-delegation-2-admission-retries.md`).
- Model, effort, and OpenCode variant selection (subplan `harness-delegation-7-model-selection.md`).
- Minting the memory store on the remote host (subplan `harness-delegation-20-remote-run-host.md`).
- Opening the memory store in the SQL browser (existing behavior, unchanged).

## Verification

`$janissary/scripts/run.mjs check-diff`

Then launch a delegated child with an explicit memory ID in a scratch instance, run `memory search` against that store from the child, and confirm the record lands in the same store the caller named. Repeat without an ID and confirm the child's store ID differs from the caller's.
