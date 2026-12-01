# Give each MCP-enabled local harness a fresh memory store id, with a --no-memory opt-out

**Complexity: 6/10** — ~28 added lines, 8 edited files, 9 requirements, 12 scenarios (p=5.84)

## Goal

This is subplan 10 of 21 for the shared orchestration-scoped agent memory feature in `./product/plans/complete/shared-orchestration-scoped-agent-memory.md`. It makes a harness launched on this machine receive the store id that every agent in its run will share. The id is a fresh random UUID per launch, passed in a new `JANISSARY_MEMORY` variable, and it is set only when the harness also gets MCP. A `--no-memory` flag turns it off. The tab records only that memory is on, never the id. A remote launch is outside this subplan: subplans 13 and 14 own its spawn frame, its tab decision, and its attach.

Nothing here writes a store file. The file appears on the first memory call that names the id. Subplan 3 makes that possible through the store open, which the runner in subplan 7 reaches and the MCP tool in subplan 9 serves.

## Requirements

1. A local harness launched with MCP config and without `--no-memory` receives a `JANISSARY_MEMORY` whose value is a new random lowercase UUID, the shape that subplan 1's `isMemoryStoreId` accepts (source requirement 1: "initialize a dedicated local SQLite memory store associated with that orchestration run"; user answers "New env var at launch" and "A random UUID").
2. A local harness launched with `--no-memory` receives no `JANISSARY_MEMORY` (user request: "the harness commands gets a --no-memory flag").
3. The `--no-memory` flag is recognized in any letter case, so `harness claude --NO-MEMORY` turns memory off. This is the same case rule `--no-mcp` follows, and it is a separate behavior from requirement 2.
4. A local harness launched with `--no-mcp`, with `--offline`, or while the local MCP server is not running receives no `JANISSARY_MEMORY` and no other MCP variable (user answer: "Memory needs MCP"; source requirement 3).
5. Each fresh local launch mints a new id, so a later launch never reuses an earlier one (source requirement 38: "without automatically carrying its contents into subsequent runs").
6. `JANISSARY_MEMORY` is written only inside the block that writes the three existing MCP variables, so it can never appear without them (source design decision "The store id travels on the MCP launch value itself").
7. An inherited `JANISSARY_MEMORY` in the parent environment is dropped from a local launch's environment, as the three MCP variables are dropped today (source Existing functionality 4).
8. A local launch with memory sets `Tab.memory` to `true`, and no field of the tab holds the id (source Assumption 12 and the design decision on the tab's memory field).
9. An attach that adopts a recorded process (`resumePtyId` set) sets `Tab.memory` to `true` only when its `memory` option is `true`, and it mints no id.
10. The `--no-memory` flag appears in the synopsis of `help/harness.md` and in the `harness` row of `help/commands.md`, and `product/specs/harness.md` describes the `JANISSARY_MEMORY` variable, the flag, and the drop rule. This is documentation, checked by reading under Verification.

## Design decisions

- A fresh local launch has memory exactly when it has MCP and the caller did not turn memory off. That is the MCP decision in `src/harness/tab-spawn.ts` (Assumption 1), with one more condition, `options.memory !== false`. The function that decides it is named `memoryOn` and takes the MCP decision and the `memory` option (Assumption 2).
- `memoryOn` is a pure module-level function in `src/harness/tab-spawn.ts`, not an inline expression in `spawnTab`. `spawnTab` already has several branches, and the complexity rule warns near 15 (`sonarjs/cognitive-complexity` in `AGENTS.md` and `eslint.config.mjs:98`).
- The id rides on the MCP launch value, as an optional `memory` string on `McpLaunch` (Existing functionality 3). The spawn environment writes the variable inside its MCP block (Assumption 4). No separate spawn option carries the id, so both hosts share one path and the variable cannot appear without MCP.
- The id is minted once, in `spawnTab`, before the `remote` branch and before a workspace clone can defer the PTY spawn. A launch that waits on its clone therefore uses the id minted at decision time (Assumption 9).
- The id goes into a copy of the launch value made with a spread. It never goes into the manager's own launch object, which `localLaunch()` returns to every later spawn (Assumption 2).
- The mint is local only. A fresh remote launch sets nothing in this subplan, because the remote branch belongs to subplan 14 (Assumption 9).
- `Tab.memory` is a boolean beside `Tab.mcp`, set in the same place as `tab.mcp` (Assumption 6). It is the launch decision, it never changes, and the tab keeps nothing else. It stays unset when memory is off.
- `--no-memory` is parsed in the same function that parses `--no-mcp` (Assumption 7), so the two cannot drift.
- `HarnessLaunch` gets `memory` as a required boolean, like `mcp`, so every parse result says whether memory is on (Assumption 8).
- Dependencies: this subplan depends on subplan 1 (`isMemoryStoreId`, used by a test) and on subplan 9, because the variable is only useful once the `memory` tool serves the id. Subplans 2 to 8 reach this one through subplan 9. Subplans 11 and 12 read `Tab.memory` and the parsed flag, so they come after.

## Preserved behavior

1. A `--no-mcp` launch still passes no MCP variables or fragment, and it receives no `JANISSARY_MEMORY` either. Negative assertion: no MCP variable, fragment, or memory variable reaches the launch environment. Pinned by `src/harness/tab-spawn.test.ts` "passes no MCP variables or fragment with --no-mcp". That test reads the spawn environment through the `harnessSpawnEnv` mock, so the mock must write `JANISSARY_MEMORY` for the test to see it (Tests).
2. `parseHarnessCommand` still turns MCP off with `--no-mcp` in any case, and `--no-memory` must not set, clear, or reorder the `mcp` value. Pinned by `src/harness/command-parse.test.ts` "turns mcp off with --no-mcp, in any case".

## Assumptions

1. The spawn decides MCP once per spawn, and an attach takes a different branch: `src/harness/tab-spawn.ts:52` `const enabled = options.resumePtyId === undefined`, whose attach branch reads `options.mcp === true` at line 54.
2. The MCP launch value is the manager's own object, and it is absent while the local server is down: `src/mcp/manager.ts:119` `localLaunch(): McpLaunch | undefined {` returns `this.launch`, declared at `src/mcp/manager.ts:99` `private launch?: McpLaunch;`. The spawn reads it at `src/harness/tab-spawn.ts:49` `const launch = this.managers.mcp?.localLaunch();`.
3. The MCP launch value and the spawn environment's option type are the same two-field shape: `src/mcp/manager.ts:21` `export type McpLaunch = { url: string; token: string };` and `src/harness/scratch-dir.ts:46` `mcp?: { url: string; token: string };`.
4. The three MCP variables are written in one block of `harnessSpawnEnv`: `src/harness/scratch-dir.ts:43` `export function harnessSpawnEnv(`, whose block begins at `src/harness/scratch-dir.ts:53` `[MCP_ENV.tab]: options.label,`.
5. The MCP variable names live in one object, and one helper drops every value of that object from an inherited environment: `src/mcp/environment.ts:1` `export const MCP_ENV = {` and `src/mcp/environment.ts:7` `export function withoutMcpEnvironment(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {`.
6. A local harness launch drops inherited MCP variables before the PTY spawn: `src/pty.ts:61` `const inheritedEnv = launch?.harness ? withoutMcpEnvironment(process.env) : undefined;`. The tab's MCP flag is written at `src/harness/tab-spawn.ts:56` `tab.mcp = mcp.enabled;`, and `src/tab/types.ts:446` `mcp?: boolean;` is the field it writes.
7. The `--no-mcp` parse is `src/harness/command-parse.ts:122` `const mcp = tokens.every((t) => t.toLowerCase() !== '--no-mcp');`.
8. The parse result takes the flags by spreading them: `src/harness/command-parse.ts:214` `return { name, ...flags, remote,`. `HarnessLaunch` carries `mcp` as a required boolean at `src/harness/command-parse.ts:15` `autoResume: boolean; mcp: boolean;`, and no test builds a `HarnessLaunch` literal.
9. The same `mcp` decision object reaches the remote branch and the deferred PTY spawn: `src/harness/tab-spawn.ts:66` `startRemoteTab(this.managers, options, remote, (remoteCwd, notice) => this.finishSpawn({ ...options, cwd: remoteCwd }, mcp, notice));` and `src/harness/tab-spawn.ts:81` `() => this.finishSpawn(options, mcp),`.
10. `open` passes the parsed `mcp` into `spawnTab`: `src/harness/manager.ts:129` `name, workspace, offline, autoApprove, autoResume, browser, mcp, label: label_, model, effort, prompt, remote,` and `src/harness/manager.ts:167` `dotColor, autoApprove, autoResume, browser, mcp, model, effort, ready, workspaceCancel, remote,`.
11. An attach reaches `spawnTab` with its whole options object: `src/harness/manager.ts:178` `attachRemote(options: SpawnTabOptions): void { this.spawnTab(options); }`, and only a recorded remote process sets `resumePtyId`: `src/sessions/attach.ts:137` `...(spawnId !== undefined && { resumePtyId: spawnId, mcp }),`.
12. `SpawnTabOptions` documents `mcp` beside its field: `src/harness/spawn-options.ts:30` `mcp?: boolean;`, with the attach meaning in the comment above it at lines 28 and 29.

## Existing functionality

1. The MCP decision type and the block that builds it: `src/harness/tab-spawn.ts:19` `type McpDecision = { enabled: boolean; launch: McpLaunch | undefined };`, built at `src/harness/tab-spawn.ts:55` `const mcp: McpDecision = { enabled, launch };`.
2. The MCP variable block that the memory variable joins: `src/harness/scratch-dir.ts:53` `[MCP_ENV.tab]: options.label,`.
3. The MCP environment names and the drop helper: `src/mcp/environment.ts:1` `MCP_ENV`, and `src/mcp/environment.ts:7` `withoutMcpEnvironment`.
4. The launch value that finishes into the spawn environment: `src/harness/tab-spawn.ts:105` `...(mcp.enabled && mcp.launch !== undefined && { mcp: mcp.launch }),`.
5. The `--no-mcp` parse, which `--no-memory` copies: `src/harness/command-parse.ts:122`.
6. The launch options type: `src/harness/spawn-options.ts:9` `export interface SpawnTabOptions {`.
7. The random id source: `src/monitor/ask.ts:1` `import { randomUUID } from 'node:crypto';`.
8. The one other reader of the MCP names, which reads only two of them: `src/harness/mcp-args.ts:5` `const { url: URL_VAR, token: TOKEN_VAR } = MCP_ENV;`.

## Implementation steps

Each step below names `$janissary/scripts/run.mjs check-diff` as its build command and as the check that proves it green. Each leaves the tree green on its own, and the steps land in this order.

1. **Parse.** In `src/harness/command-parse.ts`, add `memory: boolean` to `HarnessLaunch` beside `mcp: boolean` (line 15), add `memory: boolean` to the return type of `parseHarnessFlags` (line 115), compute `memory` beside the `--no-mcp` line (line 122) with `--no-memory` matched the same way, and include `memory` in both of the function's returns (lines 142 and 145). Add `[--no-memory]` to the synopsis comment at line 162 and a sentence beside the `--no-mcp` paragraph at line 179. In `src/harness/command-parse.test.ts`, add `memory: true` to the five full-object expectations (the two defaults, the all-options case, and the two `with <prompt>` cases), because a parse result now carries the field. Build and check: `$janissary/scripts/run.mjs check-diff`.
2. **Types and pass-through.** In `src/tab/types.ts`, add `memory?: boolean;` to `Tab` beside `mcp?: boolean;` (line 446), with a one-line comment that it is the launch decision and never names the id. In `src/harness/spawn-options.ts`, add `memory?: boolean;` after `mcp?: boolean;` (line 30), documented the same way: it is the `--no-memory` opt-out, and on an attach it is the recorded flag as given. In `src/harness/manager.ts`, add `memory` to the destructuring at line 129 and to the `spawnTab` call at line 167. `attachRemote` already passes its whole options object (Assumption 11), so it needs no edit. Nothing reads `memory` yet, so the tree stays green. Build and check: `$janissary/scripts/run.mjs check-diff`.
3. **Environment.** In `src/mcp/environment.ts`, add `memory: 'JANISSARY_MEMORY',` to `MCP_ENV`. The drop helper reads the same object, so no change to `withoutMcpEnvironment` is needed. `src/harness/mcp-args.ts` reads only `url` and `token` (Existing functionality 8), so it is unchanged. In `src/mcp/manager.ts`, `McpLaunch` gains an optional `memory` string. In `src/harness/scratch-dir.ts`, add `memory?: string` to the `mcp` option type of `harnessSpawnEnv` (line 46). Inside the MCP block (lines 52 to 60), write `JANISSARY_MEMORY` only when the value is present, as a conditional spread, so no `undefined` key ever appears. In `src/harness/tab-spawn.test.ts`, the `harnessSpawnEnv` mock (line 39) gains `memory?: string` in its `mcp` type and writes `JANISSARY_MEMORY` from `options.mcp.memory` when it is set. Add the scratch-dir case from Tests. Build and check: `$janissary/scripts/run.mjs check-diff`.
4. **Decision.** In `src/harness/tab-spawn.ts`, add the pure function `memoryOn` at module level, exported for its test, that returns `mcpEnabled && memory !== false`. In `spawnTab`, after `enabled` is computed (lines 52 to 54), handle three cases. For a fresh local launch (no `resumePtyId`, no `remote`) where `memoryOn` is true, mint `randomUUID()` from `node:crypto` and build the `McpDecision` launch as a copy of `launch` with `memory` set, so `finishSpawn` passes it to `harnessSpawnEnv` at line 105. For a fresh local launch with memory on, set `tab.memory` to `true` after `tab.mcp` at line 56. For an attach (`resumePtyId` set), set `tab.memory` to `true` only when `options.memory === true`, and mint nothing. For a fresh remote launch, do nothing in this step. Keep the mint and the `tab.memory` write before the `if (remote)` branch at line 65, so the decision is made once. Add the `tab-spawn.test.ts` cases from Tests, and add `JANISSARY_MEMORY` to the `inheritedMcp` object at line 166, which drives the drop case. Build and check: `$janissary/scripts/run.mjs check-diff`.
5. **Docs.** In `product/specs/harness.md`, add `[--no-memory]` to the synopsis at line 13, and add a paragraph beside the MCP drop rule near line 441 that describes the `JANISSARY_MEMORY` variable, the flag, and the drop rule. In `help/harness.md`, add `[--no-memory]` to the synopsis at line 9 and a sentence to the MCP paragraph at line 37. In `help/commands.md`, add `--no-memory` to the `harness` row at line 54. Build and check: `$janissary/scripts/run.mjs check-diff`.

The file list is `src/harness/command-parse.ts`, `src/harness/manager.ts`, `src/harness/spawn-options.ts`, `src/mcp/environment.ts`, `src/mcp/manager.ts`, `src/harness/scratch-dir.ts`, `src/harness/tab-spawn.ts`, `src/tab/types.ts`, their tests (`src/harness/command-parse.test.ts`, `src/harness/scratch-dir.test.ts`, `src/harness/tab-spawn.test.ts`), `product/specs/harness.md`, `help/harness.md`, and `help/commands.md`. Every file lies inside this subplan's scope. The largest, `src/harness/command-parse.ts`, is at 127 counted lines, `src/tab/types.ts` at 191, and `src/harness/tab-spawn.ts` at 109, so none crosses the 200-line limit with these additions.

## UI design

None in this subplan. The flag that shows `Tab.memory` is subplan 11, and the dialog checkbox is subplan 12.

## Tests

Each entry names its requirement numbers from the list above.

- `src/harness/command-parse.test.ts`:
  - A new case in the `--no-mcp` describe: `--no-memory` in any case gives `memory: false`, and no flag gives `memory: true` (requirement 3).
  - The five existing full-object expectations gain `memory: true`. They are updates, not new scenarios, and they fail without the change.
  - "turns mcp off with --no-mcp, in any case" passes unchanged (Preserved behavior 2).
- `src/harness/scratch-dir.test.ts`, the describe "harnessSpawnEnv with MCP":
  - A new case: an `mcp` option carrying `memory` adds `JANISSARY_MEMORY` with that value beside the three variables, for `claude` (requirements 1, 6).
  - "adds no MCP variables or claude timeout overrides without the option" passes unchanged and pins that no memory variable appears without MCP (requirements 4, 6).
- `src/harness/tab-spawn.test.ts`, the describe "HarnessTabSpawn MCP environment":
  - Two fresh local launches with MCP receive different ids. Each id is read from the `mcp` option the mocked `harnessSpawnEnv` received (`mocks.spawnEnvCalls`), each passes `isMemoryStoreId`, and `tab.memory` is `true` on both (requirements 1, 5, 8).
  - A launch with `--no-memory` gets no `memory` on its spawn option, and `tab.memory` stays unset (requirements 2, 8).
  - "passes no MCP variables or fragment with --no-mcp", "passes no MCP variables or fragment with --offline", and "passes no MCP variables or fragment while the local server is down" keep their existing `args[6]` assertions. Once the mock writes `JANISSARY_MEMORY`, those assertions pin that no memory variable appears (requirement 4; Preserved behavior 1).
  - A fresh launch with `on <address>` mints no id and leaves `tab.memory` unset, on the local side (requirement 5; subplan 14 sets the remote value).
  - An attach with `resumePtyId` set and `memory: true` sets `tab.memory` and mints no id. An attach with `memory: false` or no `memory` leaves `tab.memory` unset (requirement 9). The test drives the attach the way the existing remote tests do, through `remoteManagers`.
- `src/harness/tab-spawn.test.ts`, the describe "MCP variables in the effective harness PTY environment": `JANISSARY_MEMORY` in `inheritedMcp` (line 166) is dropped from the inherited environment on a local launch, and the existing `expectMcpEnvironment` helper checks it (requirement 7).
- Requirement 10 is documentation and gets no test. It is checked by reading under Verification.

## Out of scope

- The remote branch of the decision, the spawn frame's `memory` field, and the recorded flag on attach (subplans 13 and 14).
- The far-side store, its mint of the store id, and the far-side launch sweeps (subplans 15 and 16). The far-side drop at `src/remote/serve-processes.ts:193` (`withoutMcpEnvironment(frame.env)`) calls the same helper, so it gains the drop from the `MCP_ENV` entry added here. Its test is not in this subplan.
- The flag shown in the tab metadata (subplan 11) and the dialog checkbox (subplan 12).
- Any record of the id on the tab. The tab keeps only the boolean.
- Changing `--no-mcp` behavior or the MCP launch decision itself.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes.
2. Reading check: open `src/harness/tab-spawn.ts` and confirm `randomUUID()` appears only in the fresh local branch, not in the attach branch or the remote branch, and that `tab.memory` is set only to `true`. Open `src/harness/scratch-dir.ts` and confirm `MCP_ENV.memory` is written only inside the MCP block, and open `src/mcp/environment.ts` and confirm `memory` sits in `MCP_ENV` beside `tab`, `url`, and `token`. Open `src/harness/command-parse.ts` and confirm the `--no-memory` line sits beside the `--no-mcp` line at 122. Open `help/harness.md` and `help/commands.md` and confirm `--no-memory` appears in the synopsis and the `harness` row. A failure looks like a `randomUUID` call in the attach or remote branch, a memory variable written outside the MCP block, a `--no-memory` line that parses differently from `--no-mcp`, or a doc page that omits the flag.
3. Concrete manual check: start the app and run `harness claude --no-workspace` in a project. Ask the harness to run `echo $JANISSARY_MEMORY` in its shell tool and read the reply on the tab. Expect a lowercase UUID. Open a second launch with `harness claude --no-workspace` and expect a different UUID. Then run `harness claude --no-workspace --no-memory` and expect an empty value, and run `harness claude --no-workspace --no-mcp` and expect an empty value. A failure looks like a value appearing with `--no-memory` or `--no-mcp`, or the same value across two launches. Janissary shows no memory flag until subplan 11, so this check reads the variable only.
