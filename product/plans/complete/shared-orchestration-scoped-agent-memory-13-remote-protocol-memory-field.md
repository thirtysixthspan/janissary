# Add the optional memory flag to the remote spawn frame and process state

**Complexity: 6/10** — ~11 added production lines, 5 edited files, 16 requirements (11 numbered plus 5 preserved), 11 new test scenarios (p=5.80)

## Goal

This is subplan 13 of 21 for the shared orchestration-scoped agent memory feature in `./product/plans/complete/shared-orchestration-scoped-agent-memory.md`. A remote harness launch has to tell the far side whether memory is on, and an attach has to read that back from the session record. The spawn frame and the process state already carry an optional `mcp` boolean. This subplan adds an optional `memory` boolean beside it, through the same decode and state paths, and nothing else. It adds no frame type and does not raise the protocol version, because the protocol treats an optional field on an existing frame as a note, not a version change. The encoder needs no change, since it passes fields it does not know about straight through as JSON.

Nothing sends `memory` yet. The local side starts setting it in `shared-orchestration-scoped-agent-memory-14-remote-spawn-and-attach-memory.md`, and the far side starts reading it in `shared-orchestration-scoped-agent-memory-15-far-side-memory-store.md`.

## Requirements

1. The spawn frame in `src/remote/protocol-frames.ts` has an optional `memory` boolean beside its optional `mcp` boolean, which sits at line 145 as `mcp?: boolean;`. The decision has to cross the wire for the attach to rebuild the Memory flag (source requirement 56 and the design decision on the spawn frame's `memory` field).
2. `RemoteProcessState` in the same file has the same optional `memory` boolean beside its `mcp` field, which sits at line 348.
3. `spawnFrameState` in `src/remote/process-state.ts` copies `memory` into the state when the spawn frame carries it, the way it copies `mcp` at line 17.
4. `spawnFrameState` leaves `memory` out of the state when the spawn frame does not carry it, so the state has no `memory` key at all. The rule is the one stated in the comment at `src/remote/process-state.ts:8`.
5. A spawn frame carrying `memory` round-trips through `encodeFrame` and `decodeFrame` with the same boolean, `false` included.
6. A `session-state-result` process carrying `memory` round-trips through `encodeFrame` and `decodeFrame` with the same boolean, `false` included.
7. A spawn frame or a `session-state-result` process with no `memory` decodes with no `memory` key, so an absent field reads as off everywhere.
8. A spawn frame whose `memory` is not a boolean is refused as malformed, with the error `Malformed remote frame "spawn".`, the same way a non-boolean `mcp` is refused today.
9. A `session-state-result` in which one process has a `memory` that is not a boolean is refused as a whole, the same way a non-boolean `mcp` is refused today.
10. A spawn frame or process that carries `memory` without `mcp: true` decodes with `memory` as given. The decoder does not check the two fields against each other. The far side's gate on both is in `shared-orchestration-scoped-agent-memory-15-far-side-memory-store.md`.
11. The version-49 note in `src/remote/protocol.ts` gains one sentence beside its `mcp` sentence. The sentence says the spawn's optional `memory` flag is carried the same way, as a field on the existing spawn frame and process state, which extends the note without moving the constant.

## Design decisions

- `memory` is a field on two existing shapes, not a new frame. The protocol comment at `src/remote/protocol.ts:262` says that an optional field on an existing request frame extends the note without moving the constant, so this subplan follows that rule (Assumption 6).
- A missing field means memory is off. The decoder never invents a value, so recorded sessions from before this change still decode.
- The decoders treat `memory` the way they treat `mcp`. In each decoder the validation clause goes into the existing `||` chain, right after the `mcp` clause, and the copy goes right after the `mcp` copy (Assumptions 8 and 9). A separate `if` would add a branch to `decodeSpawn` and `decodeProcessState`, and the clause inside the chain adds none.
- A `memory` that is not a boolean is refused, not coerced or dropped. Dropping it would let an attach show the flag off for a launch that asked for memory, so refusing it matches what `mcp` already does.
- There is no cross-field check between `memory` and `mcp` (requirement 10). `shared-orchestration-scoped-agent-memory-15-far-side-memory-store.md` owns the rule that the far side mints a store only when both are true.
- Encoding is unchanged. `encodeFrame` returns `JSON.stringify(toWire(frame))` (Assumption 12), `toWire` rewrites only the fields a frame lists in `BINARY_FIELDS`, and `spawn` lists none (Assumption 13). So `memory` crosses as plain JSON.
- Both far-side process lists come from `spawnFrameState` (Assumption 11), so the one copy in that function covers both.
- The line budget holds. `src/remote/protocol-frames.ts` has 194 counted lines and gains two, to 196, which is under the 200-line limit. Later additions there must first move `RemoteProcessState` and its importers to a new module, and this subplan does not do that. The version note is a comment, so its new sentence adds no counted line to `src/remote/protocol.ts`.
- This subplan has no code dependency on an earlier subplan. None of the ready subplans from 1 to 12 names the remote frame or process-state files. It does not need the launch decision from `shared-orchestration-scoped-agent-memory-10-local-memory-launch.md`, because nothing sets `memory` until `shared-orchestration-scoped-agent-memory-14-remote-spawn-and-attach-memory.md` does. That subplan depends on this one.

## Preserved behavior

1. A spawn frame's `mcp` boolean keeps its value through the codec, `false` included. Negative assertion: `mcp` is not dropped, coerced, or rewritten to match `memory`. Pinned by `src/remote/protocol.test.ts` "round-trips an explicit mcp: false rather than dropping it".
2. A harness spawn's MCP decision is copied into its process state. Negative assertion: `spawnFrameState` adds no field other than the spawn's own `mcp` value and does not alter it. Pinned by `src/remote/process-state.test.ts` "reports the MCP decision a harness spawn was launched with".
3. `REMOTE_PROTOCOL_VERSION` is 49. Negative assertion: the constant does not move, so the exact-version handshake keeps refusing peers on any other version. Pinned by `src/remote/protocol.test.ts` "is 49" in the `protocol version` describe.
4. A process whose `mcp` is not a boolean makes the whole `session-state-result` malformed. Negative assertion: the reply is not accepted with that process dropped. Pinned by the `refuses $what by name` table in `src/remote/protocol.test.ts`, case "a process whose MCP flag is not a boolean", which runs as "refuses a process whose MCP flag is not a boolean by name".
5. The version note stays above the constant in `src/remote/protocol.ts`. Negative assertion: the note is not moved below `REMOTE_PROTOCOL_VERSION` and does not lose its `Version 49` heading. Pinned by `src/remote/protocol.test.ts` "mentions the current version in the source changelog".

## Assumptions

1. The spawn frame carries the MCP decision as a boolean: `src/remote/protocol-frames.ts:145` `mcp?: boolean;`.
2. The far side starts its MCP endpoint only when the spawn frame says so: `src/remote/serve-processes.ts:73` `if (frame.mcp !== true) {`.
3. The process state copies the optional `mcp` field only when it is present: `src/remote/process-state.ts:17` `...(frame.mcp !== undefined && { mcp: frame.mcp }),`.
4. The version constant is 49: `src/remote/protocol.ts:283` `export const REMOTE_PROTOCOL_VERSION = 49;`.
5. The handshake compares the version exactly, so the constant is the only version gate: `src/remote/protocol.ts:376` `if (version !== REMOTE_PROTOCOL_VERSION) {`.
6. An optional field on an existing frame extends the current version's note instead of raising the version: `src/remote/protocol.ts:262`, where the comment says those fields "are fields on existing request frames, not new frames, so they extend this comment without moving the constant".
7. The version-49 note has a sentence about the spawn's recorded `mcp` flag: `src/remote/protocol.ts:281` "A `session-state-result` process also reports its spawn's optional `mcp` flag".
8. The spawn decoder validates `mcp` as absent or a boolean inside its `||` chain: `src/remote/frame/decode-lifecycle.ts:86` `|| !(mcp === undefined || typeof mcp === 'boolean')`.
9. The process decoder validates `mcp` the same way: `src/remote/frame/decode-sessions.ts:21` `|| !(mcp === undefined || typeof mcp === 'boolean')`.
10. The reply decoder refuses the whole answer when one process fails: `src/remote/frame/decode-sessions.ts:48` `const decoded = decodeProcessState(entry);` followed by `:49` `if (!decoded) return malformed('session-state-result');`.
11. Both far-side process lists are built by `spawnFrameState`: `src/remote/serve-processes.ts:102` `return [...this.entries.values()].map(({ frame }) => spawnFrameState(frame));` and `src/remote/channel/sessions.ts:105` `return [...this.spawned.values()].map((frame) => spawnFrameState(frame));`.
12. The encoder passes fields through as JSON: `src/remote/protocol.ts:329` `return JSON.stringify(toWire(frame));`.
13. The spawn frame lists no binary fields: `src/remote/base64-fields.ts:21` `spawn: [],`.
14. `src/remote/protocol-frames.ts` has 194 counted lines under the project's `max-lines` rule, which skips blank and comment lines, and the count includes its spawn frame's field at `src/remote/protocol-frames.ts:145` `mcp?: boolean;`.

## Existing functionality

1. The process state's MCP field, which the `memory` field mirrors: `src/remote/protocol-frames.ts:348` `mcp?: boolean;`.
2. The spawn decoder, where `mcp` is destructured, validated, and copied: `src/remote/frame/decode-lifecycle.ts:72` `export function decodeSpawn(record: Record<string, unknown>): DecodeResult {`.
3. The process decoder, where `mcp` is destructured, validated, and copied: `src/remote/frame/decode-sessions.ts:11` `function decodeProcessState(value: unknown): RemoteProcessState | undefined {`.
4. The shared builder for a process state from a spawn frame: `src/remote/process-state.ts:9` `export function spawnFrameState(frame: SpawnFrame): RemoteProcessState {`.
5. The rule that an absent field stays absent in the process state: `src/remote/process-state.ts:8` "A field the frame left out stays out rather than being written as undefined."
6. The version note and its constant: `src/remote/protocol.ts:262` and `src/remote/protocol.ts:281`, with the constant at `src/remote/protocol.ts:283`.
7. The encode and decode entry points the round-trip tests call: `src/remote/protocol.ts:328` `export function encodeFrame(frame: RemoteFrame): string {` and `src/remote/protocol.ts:341` `export function decodeFrame(line: string)`.
8. The fixture test that fails when a decoder validates a field and forgets to copy it: `src/remote/protocol.test.ts:1127` `const FULLY_POPULATED_FRAMES` (its `'spawn'` fixture at `:1139` and `'session-state-result'` fixture at `:1170`), run by `it.each(Object.values(FULLY_POPULATED_FRAMES))('keeps every optional field of $type', ...)` at `:1222`.

## Implementation steps

Every step below names `$janissary/scripts/run.mjs check-diff` as its build command and as the check that proves it green, and each step leaves the tree green on its own. The steps land in the order listed.

1. **Field types.** In `src/remote/protocol-frames.ts`, add `memory?: boolean;` to the spawn frame beside `mcp?: boolean;` at line 145, and to `RemoteProcessState` beside `mcp?: boolean;` at line 348. Give the spawn field a one-line comment in the same style as the `mcp` comment above it, saying that absence means off. Build with `$janissary/scripts/run.mjs check-diff`.
2. **Spawn decoder.** In `src/remote/frame/decode-lifecycle.ts`, add `memory` to the destructuring in `decodeSpawn`, add `|| !(memory === undefined || typeof memory === 'boolean')` inside the existing chain right after the `mcp` clause, and add `...(memory !== undefined && { memory }),` right after the `mcp` copy. Build with `$janissary/scripts/run.mjs check-diff`.
3. **Process decoder.** In `src/remote/frame/decode-sessions.ts`, make the same three changes to `decodeProcessState`, beside `mcp` at lines 13, 21, and 30. Build with `$janissary/scripts/run.mjs check-diff`.
4. **Process state copy.** In `src/remote/process-state.ts`, add `...(frame.memory !== undefined && { memory: frame.memory }),` right after the `mcp` line at line 17. Build with `$janissary/scripts/run.mjs check-diff`.
5. **Version note and spec.** In `src/remote/protocol.ts`, add one sentence after the `mcp` sentence at line 281 that says the spawn's optional `memory` flag is carried the same way, as a field on the existing spawn frame and process state, and that the field extends the note without moving the constant. Leave `REMOTE_PROTOCOL_VERSION` at 49. In `product/specs/remote-server.md`, add to the version-49 paragraph at line 355 one sentence saying the optional `memory` flag rides on the spawn frame and on a session-state process as a field on existing frames, so the version stays 49. At line 411, where the reply rule says "and so does `mcp`, the MCP decision a harness process was launched with", add that `memory` follows the same rule as the memory decision a harness process was launched with. Build with `$janissary/scripts/run.mjs check-diff`.
6. **Tests.** Add the cases listed under Tests, then run `$janissary/scripts/run.mjs check-diff`. No caller sets `memory` yet, so behavior elsewhere is unchanged.

No step adds an import, so the `.js` extension rule does not come into play. The change is additive, and each file compiles on its own.

## UI design

None. The protocol is internal.

## Tests

`src/remote/protocol.test.ts`, in the `frame codec` describe beside the `mcp` cases at lines 939 to 960:

- Add a round-trip case for a spawn frame carrying `memory: true` and one carrying `memory: false`, and check that both keep the boolean through `encodeFrame` and `decodeFrame` (requirement 5).
- Add a case that decodes a spawn frame without `memory`, and assert with `Object.hasOwn(decoded, 'memory')` being `false`. The `toEqual` matcher treats an undefined property as absent, so it cannot prove the key is missing (requirement 7).
- Add a case that decodes a spawn frame with `memory: true` and no `mcp`, and expects `memory: true` back (requirement 10).
- Add the row "spawn with a non-boolean memory flag" to the malformed-frame table that holds "spawn with a non-boolean offline flag" at line 801 (requirement 8).

`src/remote/protocol.test.ts`, in the `session-state frames` describe at line 1058:

- Add a round-trip case for a process carrying `memory: true` and one carrying `memory: false` (requirement 6).
- Add a case that decodes a process without `memory` and asserts the key is absent with `Object.hasOwn` (requirement 7).
- Add the case "a process whose memory flag is not a boolean" to the `refuses $what by name` table at line 1100, next to the MCP case (requirement 9).

`src/remote/protocol.test.ts`, the fixture table at line 1127: add `memory: true` to the `'spawn'` fixture at line 1139 and to the process in the `'session-state-result'` fixture at line 1170. The existing `keeps every optional field of $type` test then fails if either decoder validates `memory` but does not copy it (requirements 5 and 6).

`src/remote/process-state.test.ts`, in the `spawnFrameState` describe:

- Add a case that a spawn frame with `memory: true` yields a state with `memory: true` (requirement 3).
- Add a case that a spawn frame without `memory` yields a state where `Object.hasOwn(state, 'memory')` is `false` (requirement 4).

Requirements 1 and 2 are type declarations. The typecheck inside `check-diff` proves them, and the round-trip cases above exercise them. Requirement 11 is a documentation sentence, so it is checked by reading and gets no test, per the plan template.

## Out of scope

- Setting `memory` on a local remote spawn and reading it on attach, including the session store's process validator and the attach that rebuilds the tab. That is `shared-orchestration-scoped-agent-memory-14-remote-spawn-and-attach-memory.md`.
- The far side minting the store id and the gate that needs both `mcp` and `memory` to be true. That is `shared-orchestration-scoped-agent-memory-15-far-side-memory-store.md`.
- The far-side launch sweeps and their remote-serve spec sentence. That is `shared-orchestration-scoped-agent-memory-16-far-side-launch-sweeps.md`.
- A new frame type, a version bump, cross-field validation between `memory` and `mcp`, and spec text beyond the two sentences named in step 5.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes after each implementation step, and after the last one.
2. Reading check: open `src/remote/protocol.ts` around line 281 and confirm the new `memory` sentence sits directly after the `mcp` sentence, and that line 283 still reads `export const REMOTE_PROTOCOL_VERSION = 49;`. Open `src/remote/protocol-frames.ts` and confirm `memory?: boolean;` appears twice, beside the spawn frame's `mcp` field and beside `RemoteProcessState`'s `mcp` field, and that `npx eslint src/remote/protocol-frames.ts` reports no `max-lines` error. Open `product/specs/remote-server.md` at lines 355 and 411 and confirm the two new sentences state the same rule as the code. A failure looks like a changed constant, a new member in the frame union, a `memory` sentence placed away from the `mcp` one, or a spec that describes `memory` as a new frame.
3. Concrete manual check: run `npx vitest run src/remote/protocol.test.ts src/remote/process-state.test.ts -t memory` and confirm the memory round-trip, absent-field, and refusal cases pass. Then run the same two files without the filter and confirm the preserved cases ("round-trips an explicit mcp: false rather than dropping it", "is 49", and "reports the MCP decision a harness spawn was launched with") still pass. A failure looks like a `memory` key showing up when the field was absent, which `Object.hasOwn` reports as true, or a decode error on a spawn frame recorded before this change, which has no `memory` field and must decode with no key.
