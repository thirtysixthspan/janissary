# Derive the keep-alive state decoder list from the shared state definition

**Complexity: 3/10** — ~6 production lines added, 2 files edited, 4 requirements, 9 scenarios (p=4.49)

## Goal

Single-source the keep-alive state vocabulary so the remote frame decoder cannot drift from the `KeepAliveState` union: define the states once as a runtime tuple in `src/harness/keep-alive-setting.ts`, derive the type from that tuple, and have `decodeKeepAliveState` validate against the tuple instead of four inline string literals. This is a pure refactor with no behavior change for the current four states, resolving the first entry in `product/backlog/pull-request.md` on PR 2725.

## Requirements

1. One runtime definition owns the vocabulary: `src/harness/keep-alive-setting.ts` exports an as-const tuple of the four states and `KeepAliveState` is derived from it, so adding a state to the tuple changes the type everywhere the type is used.
2. `decodeKeepAliveState` in `src/remote/frame/decode-detect.ts` accepts a frame whose non-empty `id` is paired with a state in that shared tuple, and returns the same `{ type: 'keep-alive-state', id, state }` frame it returns today for each of waiting, active, paused, and ended.
3. A fifth state added to the shared tuple is accepted by the decoder with no change to the decoder's own list, so there is no second list to remember.
4. Malformed behavior is unchanged: a missing, empty, or non-string `id`, or a missing, unknown, or non-string `state`, still refuses the whole frame through the same malformed `keep-alive-state` outcome.

## Design decisions

- Add `KEEP_ALIVE_STATES` as an as-const tuple in `src/harness/keep-alive-setting.ts` where `KeepAliveState` is defined today, and derive `KeepAliveState` from it, mirroring `EFFORT_LEVELS` in `src/harness/effort-levels.ts`.
- Import the tuple and the type into `src/remote/frame/decode-detect.ts` with the `.js` NodeNext extension the neighboring imports use, and validate with a small type-guard helper modeled on `isTerminalStatus` in `src/remote/frame/decode-child.ts`, which checks membership in its as-const tuple.
- Change no other production file: every other consumer already names the `KeepAliveState` type, which now derives from the tuple, so no call site, frame shape, or protocol version changes.
- Change no spec or help page: `product/specs/remote-server.md` already states that a missing, unknown, or non-string state makes the report malformed, and no command, flag, or key binding changes.

## Preserved behavior

1. A fully populated keep-alive-state frame carrying `active` round-trips through encode and decode unchanged. Pinned by `src/remote/protocol.test.ts` "keeps every optional field of $type" over the fully populated keep-alive-state frame, which must keep passing — the regression it guards against is the refactor refusing the one state the wire fixture exercises.
2. Keep-alive-state frames with a missing, empty, or non-string id, or with a missing or unknown state, are refused as malformed. Pinned by the `src/remote/protocol.test.ts` rows labeled "keep-alive-state without an id", "keep-alive-state with an empty id", "keep-alive-state with a non-string id", "keep-alive-state without a state", "keep-alive-state with an unknown state", and "keep-alive-state with a non-string state" in the "refuses %s as a malformed frame" case, which must keep passing — the regression each guards against is the membership check silently accepting a value outside the vocabulary, or refusing through a different outcome.
3. The keep-alive setting rules and guard are untouched by deriving the state type from a tuple in the same module. Pinned by `src/harness/keep-alive-setting.test.ts` "accepts no setting, a bare interval, a limit, and a limit equal to the interval" and "accepts a setting with and without a limit, and one carrying an extra key", which must keep passing.

## Assumptions

1. The type-only union and the decoder's inline list are the same four values today: `src/harness/keep-alive-setting.ts:13` `export type KeepAliveState = 'waiting' | 'active' | 'paused' | 'ended';` and `src/remote/frame/decode-detect.ts:89` `(state !== 'waiting' && state !== 'active' && state !== 'paused' && state !== 'ended')`.
2. The tuple-and-derive precedent is `src/harness/effort-levels.ts:6` `export const EFFORT_LEVELS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;` with `src/harness/effort-levels.ts:8` `export type EffortLevel = (typeof EFFORT_LEVELS)[number];`.
3. The decoder membership precedent is `src/remote/frame/decode-child.ts:17` `export const CHILD_TERMINAL_STATUSES = ['completed', 'failed', 'cancelled', 'timed_out'] as const;` checked at `src/remote/frame/decode-child.ts:43` `(CHILD_TERMINAL_STATUSES as readonly string[]).includes(value)`.
4. An exhaustive consumer already forces a new state to be labeled: `web/src/harness/keep-alive-label.ts:11` `const heads: Record<KeepAliveField['state'], string> = {`.
5. The spec already promises the preserved malformed behavior: `product/specs/remote-server.md:770` `missing, empty, or non-string process id, or a missing, unknown, or non-string state, makes the`.

## Existing functionality

1. `EFFORT_LEVELS` in `src/harness/effort-levels.ts:6` is the as-const tuple the effort type derives from, so the keep-alive tuple follows the same shape in its sibling module.
2. `isTerminalStatus` in `src/remote/frame/decode-child.ts:42` is the type-guard over an as-const tuple that a decoder in the same frame family already uses, so the keep-alive guard reuses that pattern rather than inventing one.
3. `decodeKeepAliveState` in `src/remote/frame/decode-detect.ts:87` is the only decoder for the frame, reached from the dispatch case in `src/remote/frame/decode.ts`, so replacing its inline list is the whole decoder change.

## Implementation steps

1. In `src/harness/keep-alive-setting.ts`, replace the `KeepAliveState` union line with the `KEEP_ALIVE_STATES` as-const tuple holding waiting, active, paused, and ended in today's order, and derive `KeepAliveState` from the tuple. Run `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`.
2. In `src/remote/frame/decode-detect.ts`, import `KEEP_ALIVE_STATES` and the `KeepAliveState` type from `../../harness/keep-alive-setting.js`, add the membership type guard beside `decodeKeepAliveState`, and replace the four-literal condition with the guard so a non-empty id with a tuple state decodes as today. Run `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`.
3. Add the tests named below, then confirm no other file changed and no spec or help page needs a change, since the spec already states the malformed promise and no command, flag, or binding changes. Run `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`.

## Tests

- `src/harness/keep-alive-setting.test.ts`: a new case asserts `KEEP_ALIVE_STATES` is exactly waiting, active, paused, and ended, written out by hand from the requirement, so dropping or reordering a state in the shared tuple fails a test even though every consumer type-checks against the shorter tuple (requirement 1).
- `src/remote/protocol.test.ts`: a new parameterized case round-trips a keep-alive-state frame for each member of `KEEP_ALIVE_STATES`, so a decoder that admits only some of the shared tuple fails for the omitted state, including a state a future tuple entry adds (requirements 2 and 3). The hand-written tuple case above pins which values the tuple holds today, so the parameterized case cannot pass by iterating a shortened tuple.
- Preserved behavior stays pinned by the existing cases named in that section: the fully populated active round-trip, the malformed id and state rows, and the keep-alive setting acceptance cases in `src/harness/keep-alive-setting.test.ts`.

## Out of scope

- Adding, removing, or renaming any keep-alive state, or changing the frame shape or protocol version.
- Any change to the other backlog entry in `product/backlog/pull-request.md` beyond removing the resolved state-list entry when this plan completes.
- Spec or help text changes; no command, flag, binding, or user-visible behavior changes.
- `documentation/user-documentation/` and `documentation/developer-documentation/` edits, which `update-documentation.md` owns.

## Verification

1. Run `npm --silent run check:diff -- --quiet` after each implementation step. It must pass, including `src/remote/protocol.test.ts` and `src/harness/keep-alive-setting.test.ts`.
2. Search the frame decoder for the four state literals: the only remaining occurrences in `src/remote/frame/decode-detect.ts` are none, and `KEEP_ALIVE_STATES` is imported there from the shared module. A surviving inline list is a failure.
3. Reading check: confirm the final diff touches only `src/harness/keep-alive-setting.ts`, `src/remote/frame/decode-detect.ts`, the two test files named above, this plan's move to `complete/`, and the removal of the resolved backlog entry. Any other file is a failure.
