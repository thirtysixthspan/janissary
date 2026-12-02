# Carry the memory decision through a remote launch and a session attach

**Complexity: 5/10** — ~12 added production lines, 5 edited files, 12 requirements, 14 scenarios (p=5.71)

## Goal

This is subplan 14 of 21 for the shared orchestration-scoped agent memory feature in `./product/plans/complete/shared-orchestration-scoped-agent-memory.md`. A harness launched on a remote host keeps its store on that host, but the local tab has to show the Memory flag lit from the moment it launches, and again after the session is detached and attached. This subplan sets the spawn frame's `memory` field from the local launch decision, keeps the local side from minting or creating any store, and carries the recorded decision through the session store, the snapshot, and attach the way `mcp` is carried. It also writes the attach sentence in `product/specs/tabs.md` that subplan 11 left for this subplan.

The far side that receives the field is subplan 15, which mints the store id and serves `memory` on the remote host. This subplan only sends and records the flag. Until subplan 15 lands, the far side ignores `memory` and creates no file.

## Requirements

1. A remote launch with MCP on and a memory option that is not `false` sends `memory: true` on its spawn frame. Source requirement 57 puts the store on the remote host, so the flag is all the local side sends.
2. The same remote launch sets `tab.memory` to `true` before the far side answers, so the Memory flag is lit from launch (source requirement 56, and UI design item 4: "from its launch decision").
3. A remote launch under `--no-memory` sends no `memory` on its spawn frame and leaves `tab.memory` unset (user request: "the harness commands gets a --no-memory flag").
4. A remote launch with MCP off sends no `memory` on its spawn frame and leaves `tab.memory` unset, as a local launch with MCP off does (subplan 10).
5. A remote launch mints no store id (design decision: "A remote harness's store lives on the remote host").
6. A remote launch sets no `JANISSARY_MEMORY` in any local environment (source requirement 57).
7. A remote launch creates no file under the local project's `.janissary/memory/` (source requirement 57: "its calls are never relayed to the local process").
8. An attach to a recorded remote harness sets `tab.memory` to `true` when the recorded process has `memory: true` (source requirement 56: "rebuilt from the recorded launch decision on attach").
9. An attach whose recorded process has no `memory` field leaves `tab.memory` unset, because a record written before this change must read as off.
10. The session store's process record carries an optional `memory` boolean beside its `mcp` field.
11. The session store's validator accepts a process whose `memory` is absent or a boolean, and refuses one whose `memory` is any other type, as it already does for `mcp`.
12. The snapshot's process record copies `memory` from the process state when the state has it, and leaves the key out when it does not, as it does for `mcp`.
13. The remote-attach paragraph of `product/specs/tabs.md` says that a rebuilt remote harness tab shows the Memory flag, lit, when the far harness was launched with memory, and shows no Memory flag otherwise (source UI design item 4: "after an attach, from the recorded decision").

## Design decisions

- The local launch sends `memory` as a flag, never as a store id. The far side mints the id in subplan 15, so the local side has nothing to store (source design decision "A remote harness's store lives on the remote host").
- One decision per launch. `McpDecision` in `src/harness/tab-spawn.ts` gains a `memory` boolean, filled once in `spawnTab`: for a fresh launch from subplan 10's `memoryOn` applied to the MCP decision and the `memory` option, and for an attach from `options.memory === true` (Assumption 2). The local mint and tab write in subplan 10, the remote registration, and the tab flag all read that field, so the tab and the far side cannot disagree.
- `tab.memory` is set for remote launches at the same place `tab.mcp` is set, before the remote branch (Assumption 3). Subplan 10 writes `tab.memory` for local launches only. This subplan widens that write to remote launches, so subplan 10's remote expectation that `tab.memory` stays unset changes to `true` in this subplan.
- The spawn frame carries `memory` only when it is `true`. Absent and `false` both mean off on the far side (subplan 13 decodes an absent field as off), so a launch without memory sends the same frame it sends today.
- A remote launch passes no local environment to `harnessSpawnEnv`, because `finishSpawn` skips it for a channel (Assumption 4). That is the structural reason no local `JANISSARY_MEMORY` can appear for a remote launch.
- The attach reads the recorded flag the way it reads `mcp`: `recorded?.memory ?? false` beside the `mcp` line in `src/sessions/attach.ts` (Assumption 6). The recorded flag is the launch decision and never changes, so nothing else stores it.
- The validator refuses a non-boolean `memory` rather than dropping it. Dropping it would show the flag off for a launch that asked for memory, which is what the `mcp` clause already refuses.
- Depends on subplan 10 (`memoryOn`, `SpawnTabOptions.memory`, `Tab.memory`, and the local mint) and subplan 13 (the `memory` field on the spawn frame type and on `RemoteProcessState`). The `channel.send` object in `src/remote/pty-session.ts` cannot typecheck with a `memory` key until subplan 13 adds it to the frame type. This subplan needs nothing from subplan 15.

## Preserved behavior

1. An attach recorded with MCP still shows the MCP flag while the local server is down, and recording `memory` beside it must not change that. Negative assertion: the MCP flag is not dropped, reordered, or replaced by the Memory flag when `memory` is recorded. Pinned by `src/harness/tab-spawn.test.ts` "shows the MCP flag for an attach recorded with MCP while the local server is down".
2. An attach to a harness recorded without MCP keeps its MCP flag off through detach and attach cycles, and the recorded memory flag does not turn it on. Negative assertion: the memory line in `attach.ts` does not set `tab.mcp` or `mcpPtyId`. Pinned by `src/sessions/harness-roundtrip.test.ts` "keeps a harness launched without MCP flagged off through an attach once the local server runs".

## Assumptions

1. A fresh launch decides MCP from the local launch value, and an attach takes the recorded flag instead: `src/harness/tab-spawn.ts:52` `const enabled = options.resumePtyId === undefined`, with the attach branch `options.mcp === true` at line 54.
2. The MCP decision is one object built before the remote branch and passed to every finish path: `src/harness/tab-spawn.ts:19` `type McpDecision = { enabled: boolean; launch: McpLaunch | undefined };`, built at `src/harness/tab-spawn.ts:55` `const mcp: McpDecision = { enabled, launch };`.
3. `tab.mcp` is written before the remote branch, so the tab decision already covers remote launches: `src/harness/tab-spawn.ts:56` `tab.mcp = mcp.enabled;`, with the remote branch starting at `src/harness/tab-spawn.ts:65` `if (remote) {`.
4. A remote launch builds no local spawn environment: `src/harness/tab-spawn.ts:101` `const spawnEnv = channel`, whose remote case at line 102 is `? { env: undefined, handle: undefined }`.
5. The spawn frame is built in one place from the options the remote registration passes: `src/remote/pty-session.ts:124` `type: 'spawn', id, program, command, mode: 'pty', harness, cwd, shell, launch, env, cols, rows, offline, browser, autoApprove, autoResume, mcp,`.
6. An attach passes the recorded MCP flag in its options object, and `attachRemote` forwards the whole object: `src/sessions/attach.ts:137` `...(spawnId !== undefined && { resumePtyId: spawnId, mcp }),`, and `src/harness/manager.ts:178` `attachRemote(options: SpawnTabOptions): void { this.spawnTab(options); }`.
7. The session store's process record and validator carry `mcp` and no other launch flag for the Memory decision: `src/sessions/store.ts:41` `mcp?: boolean;` and the validator clause `src/sessions/store.ts:94` `&& (value.mcp === undefined || typeof value.mcp === 'boolean')`.
8. The snapshot builds each process record through `processOf`, which copies `mcp` only when it is present: `src/sessions/snapshot.ts:127` `.map((state) => processOf(managers, state, launchLabel))`, and `src/sessions/snapshot.ts:90` `...(state.mcp !== undefined && { mcp: state.mcp }),`.
9. The process state that `processOf` receives comes from the shared spawn-frame builder: `src/remote/process-state.ts:17` `...(frame.mcp !== undefined && { mcp: frame.mcp }),`.

## Existing functionality

1. The remote spawn options type, which already carries the MCP flag: `src/remote/pty-session.ts:39` `mcp?: boolean;`.
2. The option destructuring that sends the spawn frame: `src/remote/pty-session.ts:56` `const { id, program, command, harness, cwd, shell, launch, env, offline, browser, cols, rows, agentName, autoApprove, autoResume, mcp } = options;`.
3. The remote registration call from the local launch: `src/harness/tab-spawn.ts:113` `? this.managers.pty.registerRemotePty(label, channel, {`, with `mcp: mcp.enabled,` at line 114.
4. The registration method, whose option type is `Omit<RemotePtyOptions, 'id' | 'cols' | 'rows'>`, so a new option field needs no change there: `src/pseudoterminal-manager.ts:105` `registerRemotePty(`.
5. The attach decision: `src/sessions/attach.ts:125` `const mcp = recorded?.mcp ?? false;`.
6. The process type and validator for the session record: `src/sessions/store.ts:41` `mcp?: boolean;` and `src/sessions/store.ts:94` `typeof value.mcp === 'boolean'`.
7. The snapshot's process mapper: `src/sessions/snapshot.ts:90` `...(state.mcp !== undefined && { mcp: state.mcp }),`.
8. The tab's launch decision field: `src/tab/types.ts:446` `mcp?: boolean;`, beside which subplan 10 adds `memory`.
9. The Sessions-tab attach paragraph in the spec: `product/specs/tabs.md:221` "A remote harness tab rebuilt by attaching from the Sessions tab reports the far harness's own".

## Implementation steps

Every step names `$janissary/scripts/run.mjs check-diff` as its build command and as the check that proves it green, and each leaves the tree green on its own. The steps land in this order.

1. **Remote spawn option.** In `src/remote/pty-session.ts`, add `memory?: boolean` to `RemotePtyOptions` beside `mcp` (Existing functionality 1), destructure it in the line at `:56`, and add it to the spawn object at `:124` only when it is `true`. This step needs subplan 13's `memory` field on the spawn frame type. Build with `$janissary/scripts/run.mjs check-diff`.
2. **Decision and remote tab.** In `src/harness/tab-spawn.ts`, add `memory: boolean` to `McpDecision` (Assumption 2). In `spawnTab`, after `enabled` is set at lines 52 to 54, fill it once: subplan 10's `memoryOn` applied to `enabled` and `options.memory` for a fresh launch, and `options.memory === true` for an attach. Set `tab.memory` to `true` after `tab.mcp = mcp.enabled` at line 56 when the decision is on, so the write covers remote launches too. Subplan 10's local mint and its local tab write read `mcp.memory` from this one field. Pass `memory: mcp.memory` in the `registerRemotePty` options at line 114, beside `mcp: mcp.enabled`. The remote branch already receives the same `McpDecision` object, so nothing else changes there. Mint nothing on the remote branch. Build with `$janissary/scripts/run.mjs check-diff`.
3. **Session store.** In `src/sessions/store.ts`, add `memory?: boolean` to the process type beside `mcp` (line 41), with a comment in the style of the `mcp` comment saying that an attach shows the Memory flag from this field. Add the validator clause `(value.memory === undefined || typeof value.memory === 'boolean')` beside the `mcp` clause at line 94. Build with `$janissary/scripts/run.mjs check-diff`.
4. **Snapshot.** In `src/sessions/snapshot.ts`, add `memory?: boolean` to the state type of `processOf` at line 81, and copy it beside the `mcp` copy at line 90 with the same conditional spread. Build with `$janissary/scripts/run.mjs check-diff`.
5. **Attach.** In `src/sessions/attach.ts`, add `const memory = recorded?.memory ?? false;` directly after the `mcp` line at line 125, and add `memory` to the spread at line 137 beside `mcp`, so it reaches `attachRemote` with the `resumePtyId` it belongs to. Subplan 10 reads it from `SpawnTabOptions`. Build with `$janissary/scripts/run.mjs check-diff`.
6. **Spec.** In `product/specs/tabs.md`, add one sentence to the attach paragraph of the Metadata row, after the MCP sentence: a rebuilt remote harness tab shows the Memory flag lit when the far harness was launched with memory, and no Memory flag otherwise. Subplan 11 edits the same paragraph ("turns green on its next call" becomes "turns green on its next question"), so find the paragraph by its opening words, not by line number. Build with `$janissary/scripts/run.mjs check-diff`.

No step adds an import, so the `.js` extension rule does not come into play. The files are `src/remote/pty-session.ts`, `src/harness/tab-spawn.ts`, `src/sessions/store.ts`, `src/sessions/snapshot.ts`, `src/sessions/attach.ts`, their tests, and `product/specs/tabs.md`. Each is well under the 200-line limit (counted lines: `pty-session.ts` 104, `tab-spawn.ts` 109, `store.ts` 150, `snapshot.ts` 131, `attach.ts` 117).

## UI design

None in this subplan. Subplan 11 draws the flag from `tab.memory` (source UI design item 4 is met by that flag and by requirements 2 and 8 here).

## Tests

Each entry names the requirements it covers.

- `src/harness/tab-spawn.test.ts`, the describe "HarnessTabSpawn MCP environment":
  - Beside "forwards mcp true for a remote launch when the local MCP server is up": a remote launch with MCP up passes `memory: true` in the `registerRemotePty` options and sets `tab.memory` to `true` (requirements 1, 2).
  - A remote launch with `--no-memory` passes no `memory` and leaves `tab.memory` unset (requirement 3). Model it on "forwards mcp false for a remote launch with --offline".
  - A remote launch with `--no-mcp` passes no `memory` and leaves `tab.memory` unset (requirement 4).
  - "builds no local MCP variables for a remote launch" passes unchanged and already checks that `mocks.spawnEnvCalls` is empty (requirement 6). The new remote memory case also checks that empty list.
  - A remote launch against a temporary project directory leaves no `.sqlite` file under `.janissary/memory/`, if the directory exists at all (requirement 7). This is the one test that touches the disk.
  - Subplan 10's case "a fresh launch with `on <address>` mints no id and leaves `tab.memory` unset" changes its last expectation to `true`, since this subplan sets the flag for remote launches (requirement 2).
  - "shows the MCP flag for an attach recorded with MCP while the local server is down" passes unchanged (preserved behavior 1).
- `src/remote/pty-session.test.ts`, beside the spawn-frame test at line 102: the spawn frame carries `memory: true` when the option is `true`, and carries no `memory` key when the option is absent or `false` (requirements 1, 3).
- `src/sessions/attach.test.ts`, beside the cases at lines 137 to 149: a recorded process with `memory: true` makes the attach options carry `memory: true` (requirement 8), and a record with no `memory` field makes them carry `memory: false` (requirement 9). If those assertions use exact equality, the expected objects gain the `memory` key.
- `src/sessions/store.test.ts`, beside the record at line 90: the validator accepts a process with `memory: true` and one with no `memory` field, and refuses a process whose `memory` is a string (requirements 10, 11).
- `src/sessions/snapshot.test.ts`, beside the case at lines 163 to 165: `processOf` carries `memory: true` into the record, and a state with no `memory` produces a record with no `memory` key, checked with `Object.hasOwn` because `toEqual` treats undefined as absent (requirement 12).
- `src/sessions/harness-roundtrip.test.ts`: a remote harness launched with memory keeps `tab.memory` set through two detach and attach cycles, modeled on "keeps a harness launched without MCP flagged off through an attach once the local server runs" (requirements 2, 8). This is the end-to-end check that the record carries the flag through the store and snapshot.
- Requirement 13 is documentation and gets no test. It is checked by reading under Verification.

## Out of scope

- The far side's mint of the store id, its endpoint, and the far-side gate that needs both `mcp` and `memory` to be true (subplan 15).
- The far-side launch sweep and its spec sentence (subplan 16).
- The spawn frame's `memory` sentence in `product/specs/remote-server.md`, and the version-49 note. Subplan 13 step 5 writes both, so this subplan adds no `remote-server.md` text.
- The local attach's write of `tab.memory` in `src/harness/tab-spawn.ts`. Subplan 10 owns it, and this subplan only supplies the value.
- Drawing the flag (subplan 11) and the dialog checkbox (subplan 12).
- Any frame that reports memory use back to the local side. The flag never changes, so no such frame exists.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes after each of the six steps, and after the last one.
2. Reading check: open `src/harness/tab-spawn.ts` and confirm that `tab.memory` is set beside `tab.mcp` at line 56, before the `if (remote)` branch, and that `randomUUID` appears only in subplan 10's fresh local branch, not on the remote branch. Open `src/sessions/attach.ts` and confirm the `memory` line sits beside the `mcp` line with the same `?? false` default. Open `product/specs/tabs.md` and confirm the attach paragraph carries the memory sentence. A failure looks like a `randomUUID` call on the remote branch, a `tab.memory` write that happens only for local launches, a memory default other than off, or a spec sentence that describes the flag as lit on a remote tab with no recorded launch behind it.
3. Concrete manual check: start the app and run `harness claude on <host>` against a reachable remote host from a local tab. The metadata row should show a green Memory flag right after the MCP flag from launch. Detach the session from the Sessions tab, then attach it again. The Memory flag should still be lit, and the MCP flag should be plain if the harness has asked no question. Then run `harness claude on <host> --no-memory` and expect no Memory flag. List the local project's `.janissary/memory/` directory after these launches and expect no `.sqlite` file. A failure looks like an unlit or missing Memory flag after attach, or a `.sqlite` file in the local directory. The remote-side store file appears only once subplan 15 lands, so check it there, not here.
