# Apply every non-active keep-alive state through the remote channel

**Complexity: 1/10** — 0 production lines added, 0 production files edited, 3 requirements, 3 scenarios (p=3.07)

## Goal

Close the remaining part of the backlog entry "Only the active state is ever decoded positively for a keep-alive-state frame" on PR 2725. The prior repair at `45bdecb38cc4a8a5beff9c874e687f0b7829e1aa` added a parameterized round-trip for every shared keep-alive state in `src/remote/protocol.test.ts` and single-sourced the decoder list, so the decoder's four states are now pinned. What remains, verified against current code, is the real-channel path in `src/remote/pty-session.test.ts`: only an `active` frame is ever sent through `encodeFrame` and `channel.receive`, so a `waiting`, `paused`, or `ended` frame that decoded correctly but was then dropped or misapplied before the tab's keep-alive setter would still pass every case and leave the local flag stuck. This plan adds that channel coverage only; no production behavior changes.

## Requirements

1. Extending the backlog entry's evidence, an encoded `keep-alive-state` frame carrying `paused` for a tab whose keep-alive state is `waiting` is decoded through the real channel and applied: the tab's state becomes `paused`, its setting is unchanged, and exactly one state-dirty push is emitted.
2. An encoded `keep-alive-state` frame carrying `ended` next is likewise decoded through the real channel and applied: the state becomes `ended`, the setting is unchanged, and exactly one further state-dirty push is emitted.
3. An encoded `keep-alive-state` frame carrying `waiting` next is likewise decoded through the real channel and applied: the state returns to `waiting`, the setting is unchanged, and exactly one further state-dirty push is emitted. Each step's state differs from the state before it, so a refused decode at any step leaves both the state and the dirty count observably wrong.

## Design decisions

- Add one new test case beside the existing keep-alive cases in `src/remote/pty-session.test.ts`, reusing the `keepAliveTab(true)` helper, the dirty-subscription pattern, and the `encodeFrame` into `channel.receive` shape the neighboring `active` case uses. The test walks `paused`, then `ended`, then `waiting` in that order and asserts the full `keepAlive` value and the cumulative dirty count after each frame.
- Change no production file. The delivery, session handler, and setter are already state-agnostic, and the decoder already validates against the shared tuple, so the missing coverage is the only defect this entry still names.
- Change no other test file. The dispatch, pending, and session-router cases hand frames in as objects to pin routing, holding, and delivery in isolation; the protocol case added by the prior repair now pins decoding for every state, and the new channel case pins decoding composed with dispatch, routing, and the setter. Encoding frames into those unit cases would duplicate decoding without adding a failure they could catch.
- Change no spec or help page: `product/specs/remote-server.md` already states that a live keep-alive state report updates the tab's indicator when it changes and that a missing, unknown, or non-string state makes the report malformed, and no command, flag, or key binding changes.

## Preserved behavior

1. An encoded `active` frame through the real channel still applies the state with one dirty push, and repeating it emits no further push. Pinned by `src/remote/pty-session.test.ts` "applies a keep-alive-state frame through the setter with a state-dirty push", which must keep passing — the regression it guards against is the new sequence case somehow replacing the duplicate-suppression pin.
2. A keep-alive-state frame for a tab with no keep-alive setting still changes nothing and emits no dirty push. Pinned by `src/remote/pty-session.test.ts` "is a no-op for a tab with no keep-alive setting", which must keep passing.
3. Every shared state still round-trips through encode and decode, and frames with a missing, empty, or non-string id, or a missing, unknown, or non-string state, are still refused as malformed. Pinned by `src/remote/protocol.test.ts` "round-trips a keep-alive-state frame in the %s state" and the "keep-alive-state" rows of "refuses %s as a malformed frame", which must keep passing — the regressions they guard against are a decoder that admits only some states composed with the channel, and a membership check that silently widens or narrows.
4. The detached-peer drop still discards a keep-alive-state report rather than queuing it. Pinned by `src/remote/serve.test.ts` "drops a keep-alive-state frame emitted while detached rather than queuing it", which must keep passing.

## Assumptions

1. The protocol decode the prior repair pinned is current: `src/remote/protocol.test.ts:1561` `it.each(KEEP_ALIVE_STATES)('round-trips a keep-alive-state frame in the %s state', (state) => {`.
2. The real-channel gap is current: `src/remote/pty-session.test.ts:497` `channel.receive(\`${encodeFrame({ type: 'keep-alive-state', id: 'r1', state: 'active' })}\\n\`);` is the only state the channel cases encode, and the tab starts at `waiting` per `src/remote/pty-session.test.ts:484` `...(withSetting && { keepAlive: { setting: { minutes: 5 }, state: 'waiting' as const } }),` — so `paused`, `ended`, and `waiting` after `ended` are each distinct from the preceding state in the planned sequence.
3. The channel decodes before dispatch: `src/remote/channel/index.ts:213` `const frame = decodeFrame(line);`, and delivery to the listener is the single state-agnostic table entry `src/remote/channel/sessions.ts:69` `'keep-alive-state': (listener, frame) => { listener.onKeepAliveState?.(frame.state); },`.
4. The session handler and setter apply any changed state: `src/remote/pty-session.ts:106` `onKeepAliveState: (state) => deliver(() => {` calling `reportKeepAliveState` at `src/remote/pty-session.ts:108`, and `src/harness/keep-alive-state.ts:12` `if (!tab || tab.harness.keepAlive === undefined || tab.harness.keepAlive.state === state) return;`.
5. The spec already promises the preserved behavior: `product/specs/remote-server.md:766` `A live keep-alive state report likewise carries the harness's current keep-alive state and updates`.
6. The trusted feature-map notes for this scope were verified at their evidence commits with `git --literal-pathspecs grep -F`: `feature-map location remote keep-alive-state-frame` at `0e6a811a5109a06192ae11565e3f10bdbfaf709d` for `decodeKeepAliveState`, `onKeepAliveState`, and the subplan-10 plan ref; `feature-map spec remote-server keep-alive-state` at the same SHA for the spec paragraph; and `feature-map location harness keep-alive-state` at `2bdc188c3e33eeb8d64830bef73083b60bb1ba86` for `reportKeepAliveState`.

## Existing functionality

1. `keepAliveTab` in `src/remote/pty-session.test.ts:479` builds the attached channel and a tab carrying `{ minutes: 5 }` at `waiting`, so the new case reuses it instead of building a second fixture.
2. `decodeKeepAliveState` in `src/remote/frame/decode-detect.ts:92` is the only decoder for the frame, validating through the shared tuple at `src/remote/frame/decode-detect.ts:88` `function isKeepAliveState(value: unknown): value is KeepAliveState {`.
3. `reportKeepAliveState` in `src/harness/keep-alive-state.ts:10` is the only writer of the state after creation, so asserting the tab's `keepAlive` value after each channel frame observes the composed behavior the entry is about.
4. The detached drop in `src/remote/serve-detach.ts:82` `if (frame.type === 'busy-transition' || frame.type === 'keep-alive-state') return;` is by frame type, not state, so the existing `ended` emission already represents it and no change is needed there.

## Implementation steps

1. In `src/remote/pty-session.test.ts`, add the new test case named in the Tests section inside the existing keep-alive describe block, after the `active` case. It subscribes to state-dirty pushes, sends the encoded `paused`, `ended`, and `waiting` frames in order through `channel.receive`, and asserts the full keep-alive value and cumulative dirty count after each. Run `npm --silent run check:diff -- --quiet` after the edit.
2. Confirm no production file, other test file, spec, or help page changed, since the spec already states the live-report promise and no command, flag, or binding changes. Run `npm --silent run check:diff -- --quiet` again before promoting the plan.

## Tests

- `src/remote/pty-session.test.ts`: one new case, "applies paused, ended, and waiting keep-alive-state frames decoded from the wire", sends each state as an encoded frame through the real channel in the order `paused`, `ended`, `waiting`, asserting after each that the tab's keep-alive value is `{ setting: { minutes: 5 }, state: <that state> }` and that the dirty count has risen by exactly one (requirements 1–3). Because each state differs from the one the tab held before it, a decoder or channel that refuses or drops any one of them fails that step's assertions, which the object-based dispatch, pending, and session-router cases cannot do.
- Preserved behavior stays pinned by the existing cases named in that section: the `active` channel case and its duplicate, the no-setting no-op, the protocol round-trips and malformed rows, and the detached drop.

## Out of scope

- Any production change to the decoder, delivery table, session handler, setter, or detached drop; current code already handles every state and this entry is a coverage finding.
- Rewriting the dispatch, pending, or session-router cases to encode frames; they pin their own layers with object frames by design, and the protocol and channel cases now pin decoding at the wire boundary.
- Adding, removing, or renaming any keep-alive state, or changing the frame shape or protocol version.
- Spec or help text changes; no command, flag, binding, or user-visible behavior changes.
- `documentation/user-documentation/` and `documentation/developer-documentation/` edits, which `update-documentation.md` owns.

## Verification

1. Run `npm --silent run check:diff -- --quiet` after the implementation step. It must pass, including `src/remote/pty-session.test.ts` and `src/remote/protocol.test.ts`.
2. Mutation check, not committed: temporarily exclude `paused` from the decoder's membership check in `src/remote/frame/decode-detect.ts` and run the remote session tests; the new channel case must fail at its `paused` step while the existing `active` channel case still passes. Restore the decoder byte-for-byte and re-run to green. A new case that passes under that mutation is a failure.
3. Reading check: confirm the final diff touches only `src/remote/pty-session.test.ts`, this plan's move to `complete/`, and the removal of the resolved backlog entry. Any other file is a failure.
