# Serve memory on the remote host: mint the far-side store id and answer memory calls locally

**Complexity: 5/10** — ~30 added lines, 3 edited files, 12 requirements, 11 scenarios (p=5.68)

## Goal

This is subplan 15 of 21 for the shared orchestration-scoped agent memory feature in `./product/plans/complete/shared-orchestration-scoped-agent-memory.md`. A harness launched on a remote host has to find its memory store on that host, in the remote project's `.janissary/memory/`, and its memory calls have to be answered there, even when the link to the local host is down. This subplan does three things on the far side. It mints the store id when a spawn asks for memory, it answers `memory` calls against the far side's own directory without sending anything over the link, and it keeps relaying `question` exactly as before.

Subplan 9 leaves an interim behavior that this subplan replaces. Until this subplan lands, the far side advertises and validates `memory`, then relays the call over the link with no memory arguments, and the local side refuses it by name. This subplan stops that relay for `memory` and answers the call locally.

Subplan 16 adds the far side's launch sweeps. This subplan only points the far side's memory directory at the right project, with the minimal call `initMemoryDirectory(root)` that subplan 16 later replaces.

## Requirements

1. When `FarSideMcp.launch` is called with `memory` true, it mints a new id with `randomUUID()` and returns the `McpLaunch` with that id on its `memory` field. Source requirement 57 and its design decision: the far side's `FarSideMcp` "mints a store id per memory spawn".
2. When `memory` is true but the endpoint's bind failed, `launch` throws the same error it throws today and mints no id.
3. When `memory` is absent or false, `launch` returns the same launch it returns today, with no `memory` field.
4. The spawn passes `frame.memory === true` as the second argument of the one existing `endpoint.launch(frame.id)` call. Source requirement 57: the spawn frame carries a `memory` decision beside `mcp`.
5. The far-side harness environment gets `JANISSARY_MEMORY` only when the frame has both `mcp: true` and `memory: true`, because the id reaches it only through the MCP launch value. Source requirement 57 and Existing functionality 25.
6. A spawn whose frame has `memory: true` but not `mcp: true` starts no endpoint, mints no id, and sets no `JANISSARY_MEMORY`. Source design decision: "The far side mints the id only when the frame has both `mcp: true` and `memory: true`."
7. The endpoint answers a `memory` call by running `runMemoryAction` against the far side's project directory, with the call's `memory` field as the store id. Source requirement 57: its calls "are never relayed to the local process".
8. The endpoint sends no `mcp-call` frame for a `memory` call, whether the link is up or marked down. Source design decision: "Memory calls do not touch the session link".
9. The endpoint still relays `question` through `this.relay`, with the same arguments and result as today. Source design decision: the far side "relays only `question`".
10. The endpoint routes each call through a name-to-handler map with two entries, `question` and `memory`, and not an `if` on the name. `this.relay` is the `question` entry and nothing else. Source design decision: "dispatch by tool name through a name-to-handler map rather than an `if` on the name".
11. `settleRoot` calls `initMemoryDirectory(root)` after `initWorkspaceDir(root)`, so the far side's memory directory is set before any memory call. Source requirement 57 and subplan 1's `initMemoryDirectory`.
12. The endpoint keeps building its server through `createHandler`, so it carries the same `instructions` text as the local server once subplan 9 adds it. Source requirement 40, far-side half: the `instructions` field "carries the approved memory and question rules".

## Design decisions

- The far side mints the id, not the local side, because the store lives on the far side and the local side has nothing to store (source design decision on remote stores). The local tab shows its flag from its own launch decision, which subplan 14 sets as `tab.memory`.
- `launch` mints the id in the same call that already returns the MCP value, so the id reaches `harnessSpawnEnv` through the path the MCP variables take. That path needs subplan 10's `memory` field on `McpLaunch` and its `JANISSARY_MEMORY` write inside `harnessSpawnEnv`, which is why this subplan depends on subplan 10 (Existing functionality 2).
- `launch` mints only after `await this.ready` returns (Assumption 3). A bind that failed leaves no id behind for a harness that never starts, and the existing `catch` keeps sending the failure output and rethrowing.
- The second parameter defaults to `false`, so every existing call, including tests that call `launch()` with no arguments, stays as it is.
- With memory off, the returned value has the same keys it has today. The `memory` key appears only when an id is minted, so no caller sees `memory: undefined`.
- The memory entry does not validate the call a second time. `createHandler` checks each call with its own definition's `validate` before the executor runs (Assumption 9), so the memory entry receives a checked record and only narrows its type to `MemoryRequest`.
- The dispatch lives in a new module, `src/remote/serve-mcp-executor.ts`, beside `serve-mcp.ts`. The endpoint class keeps the relay and the pending calls, and the module holding the name-to-handler map is separate. The endpoint file is 142 counted lines (Assumption 11), so the map would fit in it, and the split is for one responsibility per file. The name follows the `serve-*` modules beside it.
- The map is a `Map` keyed by tool name, the same shape subplan 8 gives the local executor (Existing functionality 5), and not a plain object, so an inherited name such as `constructor` cannot match. A name with no entry returns `unknownToolError(name)` as an error result (Existing functionality 6).
- The memory directory is module-level. `settleRoot` runs once per process (Assumption 7), so the endpoint's process has exactly one root and the runner needs no project argument. Spawns, and therefore memory calls, come only after the root settles.
- The far side uses the same runner and the same store file layout as the local host. Only the project directory differs.
- `frame.memory` is read only inside `spawnWithMcp`, which runs only in the branch that starts the endpoint (Assumption 5), so a frame with `memory` and no `mcp` never mints an id (requirement 6).
- Dependencies: this subplan depends on subplan 7 (`runMemoryAction`), subplan 9 (the `memory` registry entry, the relay's name check, and the server instructions), subplan 10 (`McpLaunch.memory` and the `JANISSARY_MEMORY` write), subplan 13 (the spawn frame's `memory` field), and subplan 14 (the local side sends the field). Subplans 1 and 5 are earlier still, through those. Nothing here depends on a later subplan.

## Preserved behavior

1. The far-side endpoint still relays `question` through `this.relay` with the same arguments and the same result. Negative assertion: no `question` call is answered locally and no `question` call is dropped. Pinned by `src/remote/serve-mcp.test.ts` "relays a question as mcp-call and settles it when mcp-result arrives".
2. The far-side endpoint still holds a `question` call through a link loss and re-sends it when the link returns. Negative assertion: a `question` call made or in flight during an outage is not failed at once and is not left unsent when the link comes back. Pinned by `src/remote/serve-mcp.test.ts` "holds in-flight and new calls through a link loss and re-sends them when it returns".
3. A spawn's MCP address is still withheld until the endpoint is listening, now with the new launch argument in place. Negative assertion: no launch hands out a URL or token before the bind completes. Pinned by `src/remote/serve-mcp.test.ts` "withholds the MCP address until the endpoint is listening".

## Assumptions

1. The far side makes one endpoint per `remote-serve` process and reuses it: `src/remote/serve-processes.ts:77` `const endpoint = this.mcp ??= new FarSideMcp(this.send, frame.id, this.disconnectedAt);`.
2. The endpoint routes every call through one relay executor today: `src/remote/serve-mcp.ts:58` `this.handler = createHandler(this.relay);`.
3. The launch method takes the spawn's id and waits for the bind before it returns: `src/remote/serve-mcp.ts:75` `async launch(id: string = this.id): Promise<McpLaunch> {`, with `await this.ready;` at `src/remote/serve-mcp.ts:77`.
4. The spawn awaits the launch once per MCP spawn: `src/remote/serve-processes.ts:87` `mcp = await endpoint.launch(frame.id);`.
5. The endpoint starts only when the frame's MCP flag is true: `src/remote/serve-processes.ts:73` `if (frame.mcp !== true) {`.
6. The far side's relay copies only the question fields into the frame it sends: `src/remote/serve-mcp.ts:159` `args: JSON.stringify(questionArguments(args as QuestionArgs)),`, and `src/mcp/question-tool.ts:58` `export function questionArguments(args: QuestionArgs): Record<string, unknown> {` builds its result from `tab`, `kind`, and `question`. A `memory` call therefore carries no memory arguments over the link today, which is the interim behavior subplan 9 describes.
7. `settleRoot` runs once per process: `src/remote/serve.ts:207` `this.workspaces = (this.options.settle ?? settleRoot)(root);`, reached only under the guard `src/remote/serve.ts:179` `if (!this.workspaces) {`.
8. `settleRoot` is the one function that sets up root-relative state on the far side: `src/remote/serve-root-settle.ts:76` `export function settleRoot(root: string): WorkspaceManager {`, whose setup calls include `src/remote/serve-root-settle.ts:80` `initWorkspaceDir(root);`.
9. The handler checks every call as a question today: `src/mcp/handler.ts:22` `const validated = validateQuestionArgs(args as Record<string, unknown>);`. Subplan 8 replaces that with a check by each definition's own `validate` before the executor runs.
10. The process file `src/remote/serve-processes.ts` counts 196 lines against the 200-line limit: `eslint.config.mjs:62` `'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }],`. Its raw length is 259 lines, so the count is the number that matters.
11. The endpoint file `src/remote/serve-mcp.ts` counts 142 lines under the same rule, against its raw length of 170.

## Existing functionality

1. The far-side launch method and the MCP value it returns: `src/remote/serve-mcp.ts:75` `async launch(id: string = this.id): Promise<McpLaunch> {`. This is the method to extend.
2. The MCP launch type: `src/mcp/manager.ts:21` `export type McpLaunch = { url: string; token: string };`. Subplan 10 adds `memory?: string` to it.
3. The handler factory: `src/mcp/handler.ts:14` `export function createHandler(executor: ToolExecutor): McpHttpHandler {`. The endpoint already calls it, so the instructions text reaches the endpoint through it.
4. The far-side relay executor, which stays as the `question` entry: `src/remote/serve-mcp.ts:150` `private relay: ToolExecutor = (tool, args, signal) => new Promise<ToolResult>((resolve, reject) => {`. `src/remote/mcp-relay.ts` is the local side and is not used here.
5. The name-to-handler map precedent: `src/mcp/executor.ts:20` `export function createLocalExecutor(managers: Managers, restoredTab?: RestoredMcpTab): ToolExecutor {`. Subplan 8 gives this executor a `Map` keyed by tool name, and the far-side map copies that shape.
6. The unknown-tool text: `src/mcp/tools.ts:49` `export const unknownToolError = (tool: string): string => \`Unknown MCP tool "${tool}".\`;`.
7. A `Map` already holds per-call state in this endpoint: `src/remote/serve-mcp.ts:45` `private readonly pending = new Map<string, Pending>();`.
8. The memory runner from subplan 7: `runMemoryAction(request)` in `src/memory/actions.ts`, returning `{ text, isError }`. Not in the repo yet.
9. The `MemoryRequest` type from subplan 5, exported by `src/memory/validate.ts`. Not in the repo yet.
10. The memory directory initializer from subplan 1: `initMemoryDirectory(projectDir)` in `src/memory/directory.ts`. Not in the repo yet.

## Implementation steps

1. In `src/remote/serve-mcp.ts`, give `launch` the second parameter `memory`, defaulting to `false`. After `await this.ready` succeeds, if `memory` is true, mint `randomUUID()` (already imported at line 1) and return the launch with it on `memory`. Otherwise return the launch as it is today. The `catch` branch stays as it is. The class stores no minted id. Build with `$janissary/scripts/run.mjs check-diff`.
2. In `src/remote/serve-processes.ts`, pass `frame.memory === true` as the second argument of the one line that awaits `endpoint.launch(frame.id)` (Assumption 4). Change nothing else in the file, and add no line, because it counts 196 of the 200 allowed lines (Assumption 10).
3. Add `src/remote/serve-mcp-executor.ts`. It exports one function that takes the relay executor and returns a `ToolExecutor`. The returned executor looks the tool name up in a `Map` with two entries. The `question` entry is the relay, unchanged. The `memory` entry calls `runMemoryAction` with the record it receives, narrowed to `MemoryRequest` (Existing functionality 8 and 9), and returns the `{ text, isError }` result unchanged. It does not call the relay and does not call `validateMemoryArgs`, because the handler has already checked the call (Assumption 9). A name with no entry returns `{ text: unknownToolError(name), isError: true }`.
4. In `src/remote/serve-mcp.ts`, change the constructor's `createHandler(this.relay)` (Assumption 2) so the handler receives the executor the new module builds from `this.relay`. Import it directly from `./serve-mcp-executor.js`. `this.relay` stays a private field used only by the `question` entry.
5. In `src/remote/serve-root-settle.ts`, import `initMemoryDirectory` from `../memory/directory.js` and call `initMemoryDirectory(root);` directly after `initWorkspaceDir(root);` in `settleRoot`, before `return new WorkspaceManager(root);`. Keep the other calls as they are. Subplan 16 replaces this call with the swept-directory setup.
6. Add a "## Remote" section to `product/specs/agent-memory.md`. Subplan 3 creates that file, and later subplans add their own sections to it. The section states that a remote harness's store lives in the remote project's `.janissary/memory/`, that the far side mints the id at spawn only when the frame carries both `mcp` and `memory`, that memory calls are answered on the far side and never relayed, and that they keep working while the link is down. Also add one clause to the sentence subplan 13 adds to `product/specs/remote-server.md` for the spawn's `memory` field, saying the far side mints the store and answers memory calls on its own host, and link `[[agent-memory]]` there.

   Earlier subplans' repairs left sentences in these specs that describe the interim state (the flag is lit, the far host starts no store, a relayed memory call is refused). This subplan makes the far side honor the flag, so those sentences are stale and are rewritten in the same step: `product/specs/remote-server.md` (the endpoint paragraph that says a `memory` call is relayed and refused), `product/specs/agent-memory.md` (the Tool paragraph that says a remote harness cannot use the tool yet), `product/specs/mcp-server.md` (Remote relay, which says only `question` is served and a remote `memory` call is relayed and refused), `product/specs/harness.md` (Memory store id, which says the far host starts no store and a far `memory` call is refused), `product/specs/tabs.md` (the memory flag paragraph, which says the far host has no store yet), and `product/specs/sessions-tab.md` (the restored tab paragraph, which says the far host has none yet). The local side still refuses a `memory` frame that reaches it by name; that is unchanged and stays described only where it is about the local side's check.
7. Add the tests listed below and run `$janissary/scripts/run.mjs check-diff`. The step is green only with subplans 1 to 14 already on the branch.

## UI design

None. The far side has no UI.

## Tests

- `src/remote/serve-mcp.test.ts`. The file already drives the endpoint through the executor its handler is given, with a fake `send` that records frames. After this subplan that executor is the dispatcher.
  - A `memory` record call, made after the test calls `initMemoryDirectory` on a temporary project directory, creates `<tmp>/.janissary/memory/<id>.sqlite` and sends no `mcp-call` frame (requirements 7 and 8).
  - The same call still works after the link is marked down, creates its file, and sends no frame (requirement 8).
  - A `launch()` with no argument, and a `launch(id, false)`, return a value with no `memory` key (requirement 3).
  - A `launch(id, true)` returns a lowercase UUID on `memory`, and two calls return different ids (requirement 1).
  - A `launch(id, true)` whose bind fails rejects and returns no id, as a new case beside "reports a real port collision without crashing the session" (requirement 2).
  - Requirement 12 gets no test here. Subplan 9's `src/mcp/handler.test.ts` case pins the instructions, and this subplan only has to keep the endpoint on `createHandler`.
  - The question relay and the holds case are pinned by their existing tests (requirement 9; preserved 1 and 2), and the withheld-address case by its existing test (preserved 3).
- `src/remote/serve-processes.test.ts`. The file mocks `harnessSpawnEnv`, so the test reads the `mcp` option the spawn passes to it. That option carries an id only when the frame's `mcp` and `memory` are both true. A frame with `memory` and no `mcp` creates no endpoint and mints no id (requirements 4, 5, and 6). Writing `JANISSARY_MEMORY` from that option is pinned by subplan 10's `src/harness/scratch-dir.test.ts`, not here.
- `src/remote/serve-root-settle.test.ts`. After `settleRoot(root)`, a `memory` record run through `runMemoryAction` creates its store under `<root>/.janissary/memory/` (requirement 11). The existing `settleRoot` cases pass unchanged.

## Out of scope

- The far side's launch sweeps and `initSweptDirectories`, which subplan 16 adds and which replace this subplan's `initMemoryDirectory(root)` call.
- Any change to what the local side sends. Subplan 13 adds the fields and subplan 14 sends them.
- Minting ids on the local side, and any store id on the tab (subplan 10).
- Any frame that tells the local side about a memory call.
- Keeping a record of minted ids.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes at this subplan's commit.
2. Reading check: open `src/remote/serve-processes.ts` and confirm the file gained no line and that the one `endpoint.launch` line now passes `frame.memory === true`. Open `src/remote/serve-mcp-executor.ts` and confirm the `memory` entry calls `runMemoryAction` and never the relay. Open `src/remote/serve-mcp.ts` and confirm its only `Map` is `pending`, so no minted id is kept. A failure looks like a line added to `serve-processes.ts`, a `memory` entry that reaches `this.relay`, or a stored id.
3. Manual check, once subplans 13 and 14 are on the branch: on a reachable remote host, launch `harness claude on <host>`, run `echo $JANISSARY_MEMORY` in the remote harness, and ask it to record a memory. Expect a new file under the remote project's `.janissary/memory/` named with the echoed UUID and no new file under the local project's `.janissary/memory/`. Then disconnect the link and ask it to record another memory. That should still succeed. A failure looks like a file created locally, or a memory call that fails while the link is down.
