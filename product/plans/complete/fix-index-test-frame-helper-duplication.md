# Reuse the shared frame helper and drop the dead legacy branch in the socket tests

**Complexity: 1/10** — 0 production lines added, 0 production files edited, 3 requirements, 4 scenarios (p=3.15)

## Goal

Remove the two defects the pull-request backlog entry names in `src/index.test.ts`: the circular-result case's local copy of `frameWithId`, which duplicates the top-level helper this change added, and the `t` pass-through branch in `serverEventOf`, which survives for a legacy reply path this change already deletes. After the fix there is one find-by-id helper for every socket case, and `serverEventOf` normalizes only the JSON-RPC notification frames the server actually sends.

## Requirements

1. The case "answers an unencodable JSON-RPC result and keeps the socket open" defines no local `frameWithId`; every lookup in it uses the top-level `frameWithId(frames, id)`, keeping its assertions unchanged: id 82 answered with error code -32603 naming the circular structure, and id 83 answered with the completion result once the mock is restored.
2. `serverEventOf` has no branch for a frame carrying a string `t`: a frame with no string `method` yields `undefined`, so `collectFrames`' `events()` drops it, and the comment above the helper no longer claims legacy reply frames pass through. Notification normalisation is unchanged: a string `method` with object `params` becomes `{ t: method, ...params }`, and missing or non-object `params` become `{}`.
3. No production file changes: `src/client/connection.ts`, `src/protocol/events.ts`, and every other non-test file stay as they are, because the legacy path this branch exercised is already deleted there.

## Design decisions

- Delete the local helper and call the top-level one with `frames` explicit, matching the converted cases ("replies to a complete request with completion results", "answers invalid requests without making the socket unusable", and the rest), rather than aliasing the top-level helper to a one-argument local name.
- Delete the `t` branch outright instead of keeping it for a frame shape no updated case feeds, because at head the server sends only JSON-RPC frames and the spec already states a frame carrying only the old `t` discriminant is not dispatched as an event.
- Keep the circular case's manual `frames` collection instead of switching it to `collectFrames`, because it needs the raw frames for id replies and the backlog entry scopes the fix to the duplicated helper, not to that case's collection style.

## Preserved behavior

1. The case "answers an unencodable JSON-RPC result and keeps the socket open" must keep passing, pinning that an unencodable result is answered with -32603 naming the circular structure and the socket stays usable for a later call. The regression that must never occur is the case silently keeping its own find-by-id logic while the shared helper changes.
2. The case "accepts a token-gated client and streams transcript state" must keep passing, pinning that `collectFrames`' `events()` normalises JSON-RPC notifications named by their former `t` into the event shape cases assert on. The regression that must never occur is `serverEventOf` losing the method branch while the dead `t` branch is removed.
3. The case "replies to a complete request with completion results" must keep passing, pinning the top-level `frameWithId(frames, 5)` id-reply lookup the circular case now shares.
4. The case "keeps serving when a client reconnects after the last connection closes" must keep passing, pinning that `serverEventOf(frame)?.t === 'state'` still recognises the broadcast state notification by its method branch.

## Assumptions

1. `src/index.test.ts:51` defines the top-level `const frameWithId = (frames: unknown[], id: number) =>` whose find-by-id logic the local copy repeats.
2. `src/index.test.ts:650` defines the local `const frameWithId = (id: number) => frames.find(` inside the circular-result case, used at `src/index.test.ts:657` as `frameWithId(82)`.
3. `src/index.test.ts:47` holds the dead branch `if (typeof f.t === 'string') return frame as ServerEvent;`, under the comment at `src/index.test.ts:36` beginning "Legacy reply frames (until the legacy path is deleted)".
4. `src/client/connection.ts:30` sends events only through `` `const sendEvent = (event: ServerEvent) => { ws.send(encodeServerEventNotification(event)); };` `` and `src/client/connection.ts:40` sends replies as `ws.send(JSON.stringify(response))`, so no `t`-shaped frame reaches a socket at head.
5. `src/protocol/events.ts:68` defines `export type ServerEvent =` with no `RpcReply` member, so a legacy reply frame is not a value any case can receive from this server.

## Existing functionality

1. `src/index.test.ts:51` holds the top-level `frameWithId`, already used by the complete, invalid-request, malformed-params, and params-passthrough cases through `frameWithId(frames, id)`; the circular case joins them.
2. `src/index.test.ts:38` holds `serverEventOf`, whose method branch at `src/index.test.ts:41` (`if (typeof f.method === 'string')`) is the normalisation `collectFrames` at `src/index.test.ts:56` and the reconnect case at `src/index.test.ts:718` rely on; removing the branch below it changes nothing they exercise.

## Implementation steps

1. In `src/index.test.ts`, delete the local `frameWithId` definition inside "answers an unencodable JSON-RPC result and keeps the socket open" and rewrite its four lookups as `frameWithId(frames, 82)` and `frameWithId(frames, 83)`, adjusting the error-message cast to the top-level helper's `Record<string, unknown>` return if the type check requires it. In the same file, delete the `typeof f.t === 'string'` pass-through branch from `serverEventOf` and drop the legacy sentence from its comment, leaving the method branch and the `undefined` fallthrough. Build with `$janissary/scripts/run.mjs check-diff` after the step (`npm --silent run check:diff -- --quiet`).

## Tests

No new test cases: this is a test-only repair of test helpers, and the existing cases named in Requirements and Preserved behavior are the scenarios that must keep passing under `$janissary/scripts/run.mjs check-diff`, which selects `src/index.test.ts` and its lint and typecheck. The fault-detection standard is met by construction rather than by a new case: with one helper definition left, a wrong find-by-id in the shared helper fails the circular case together with the cases already using it, where the duplicate let it pass on stale logic.

## Out of scope

- Any production code change: the deleted legacy path in `src/client/connection.ts` and the removed `RpcReply` in `src/protocol/events.ts` are already gone and stay gone.
- Converting the circular case's manual frame collection to `collectFrames`, or the inline id checks in "drops null and array frames and answers a later JSON-RPC call": the entry names only the duplicated helper and the dead branch.
- Any spec change: no user-visible behavior changes, and `product/specs/websocket-rpc.md` already states that a frame carrying only the old `t` discriminant is not dispatched as an event.
- Any help or documentation change: no command, flag, or key binding changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (`npm --silent run check:diff -- --quiet`) and confirm lint, typecheck, and the related tests pass. Then confirm by search that `src/index.test.ts` holds exactly one `frameWithId` definition and no `f.t` branch or legacy comment remains, and read the circular case to confirm its assertions still name id 82's -32603 circular-structure error and id 83's completion result. A failure would show as a second helper definition, a surviving `t` branch, or a failing diff check.
