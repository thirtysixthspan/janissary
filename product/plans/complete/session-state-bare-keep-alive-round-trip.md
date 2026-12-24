# Pin the bare keep-alive setting on the session-state decoder

**Complexity: 1/10** — 0 production lines added, 0 production files edited, 1 requirement, 1 scenario (p=2.32)

## Goal

Positively pin that a `session-state-result` process carrying a bare keep-alive setting — an interval with no limit — round-trips through the remote frame codec unchanged, so attaching to a remote session whose processes were launched minutes-only cannot be refused whole by a decoder that wrongly requires `limitMinutes`. This resolves the named backlog entry on PR 2725, which the earlier shared-decoder refactor explicitly left as a separate entry.

## Requirements

1. A `session-state-result` frame whose process carries `keepAlive: { minutes: 50 }` with no `limitMinutes` decodes successfully to an equal frame, with the decoded setting holding no `limitMinutes` key and being a fresh object rather than the sent one.

## Design decisions

- Add the case beside the existing with-limit case in `src/remote/protocol.test.ts`, mirroring the spawn bare-setting case ("round-trips a spawn frame carrying a keep-alive setting with no limit") in shape and assertions.
- Change no production code: `decodeKeepAliveSetting` in `src/remote/frame/decode-shared.ts` already rebuilds a valid setting as `{ minutes, ...(limitMinutes when present) }`, and `decode-sessions.ts` already calls it and spreads a defined result, so the bare shape is spec'd and implemented — only its positive session-state coverage is missing.
- Change no spec or help text: `product/specs/remote-server.md` already states the limit is optional and that a malformed setting refuses the whole frame, and no command, flag, or key binding changes.

## Preserved behavior

1. A session-state process carrying a setting with a limit round-trips with a fresh setting object. Pinned by `src/remote/protocol.test.ts` "round-trips a process carrying the keep-alive setting", which must keep passing — it guards the with-limit rebuild the new bare case must not disturb.
2. A session-state answer with one malformed entry (`minutes: 0`) refuses the whole frame even beside a bare entry. Pinned by `src/remote/protocol.test.ts` "refuses the whole answer when one entry carries a malformed keep-alive setting", which must keep passing — it guards whole-answer refusal; the new positive case makes its bare first entry distinguishably valid.
3. A spawn frame carrying a bare setting round-trips with no `limitMinutes` key. Pinned by `src/remote/protocol.test.ts` "round-trips a spawn frame carrying a keep-alive setting with no limit", which must keep passing.

## Assumptions

1. The session-state decoder is the sole gap: `src/remote/protocol.test.ts:1306` `it('round-trips a process carrying the keep-alive setting'` is the only positive session-state keep-alive case and carries `limitMinutes: 240`.
2. The shared rebuild omits an absent limit: `src/remote/frame/decode-shared.ts:34` `...(value.limitMinutes !== undefined && { limitMinutes: value.limitMinutes })`.
3. The session-state caller feeds the shared decoder and refuses on `false`: `src/remote/frame/decode-sessions.ts:33` `const keepAlive = decodeKeepAliveSetting(record.keepAlive);` and `:40` `|| keepAlive === false`.
4. The spec already promises an optional limit: `product/specs/remote-server.md:431` "when a limit is present, a whole-number limit at least the interval".

## Existing functionality

1. `roundTrip` in `src/remote/protocol.test.ts:12` encodes then decodes a frame, the helper every neighboring keep-alive case uses.
2. The spawn bare-setting case at `src/remote/protocol.test.ts:1099` `it('round-trips a spawn frame carrying a keep-alive setting with no limit'` is the template: equal frame plus `Object.hasOwn(...keepAlive, 'limitMinutes')` is false.
3. `isKeepAliveSetting` via `decodeKeepAliveSetting` in `src/remote/frame/decode-shared.ts:29` is the one decoder all three frame families call, so no per-family production change is needed.

## Implementation steps

1. In `src/remote/protocol.test.ts`, in the `session-state frames` describe after "round-trips a process carrying the keep-alive setting", add "round-trips a process carrying a keep-alive setting with no limit": a `session-state-result` frame with one harness process carrying `keepAlive: { minutes: 50 }`, asserted equal after `roundTrip`, with no `limitMinutes` own key on the decoded setting and the decoded setting not the sent object. Run `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`, including a mutation sanity check that temporarily requiring `limitMinutes` in the shared decoder makes the new case fail, then restoring production code byte-identical.
2. Confirm no production, spec, or help file changed. Run `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`.

## Tests

- One new case in `src/remote/protocol.test.ts` (requirement 1): bare session-state setting round-trips, no `limitMinutes` key, fresh object. It rejects a wrong implementation that requires `limitMinutes` (the frame would decode to the malformed error, not the frame) and one that invents a limit (the own-key check fails), satisfying *Covers boundaries* (bare versus with-limit sides) and *Rejects a wrong implementation*.

## Out of scope

- Any production change to the shared decoder or the session-state decoder; the current code already handles the bare shape.
- Bare-setting round-trip cases for child-created frames, which the backlog entry does not name.
- Spec, help, or documentation-tree changes; the behavior is already spec'd as an optional limit.

## Verification

1. Run `npm --silent run check:diff -- --quiet` after implementation and after tests. It must pass, including `src/remote/protocol.test.ts`.
2. Mutation check: temporarily make the shared decoder refuse a setting without `limitMinutes`, confirm the new session-state case fails, restore, and confirm `git diff` shows no production change.
3. Reading check: the final diff touches only `src/remote/protocol.test.ts`, this plan's move to `complete/`, and removal of the resolved backlog entry. Any other file is a failure.
