# Mark a remote handshake refusal with a flag instead of matching its wording

**Complexity: 4/10** — ~12 added lines, 5 production files, 6 requirements, 8 scenarios (p=5.09)

## Goal

The local side currently decides whether a failed remote handshake deserves a `launch-refused` notification by matching the error text against two sentence prefixes, so a refusal worded any other way silently produces no notification. Thread an explicit `refused` flag from `parseHandshake` through the remote channel to the entry factory's `onError` handler, so any handshake refusal — a protocol-version mismatch or a `refusal` carried in the handshake, in whatever words the remote host chose — notifies, and unrelated failures do not. Nothing on the wire changes.

## Requirements

1. `parseHandshake` returns `{ error, refused: true }` when the handshake's protocol version does not match this build's — backlog item: “Have `parseHandshake` return `{ error, refused: true }` for a version mismatch”.
2. `parseHandshake` returns `{ error, refused: true }` when the handshake carries a `refusal` string, whatever that string says — backlog item: “and for a `refusal` in the handshake” and “Add a case with a refusal in unfamiliar wording”.
3. `parseHandshake` keeps returning plain `{ error }` with no `refused` field for malformed input: an unparsable payload, a non-object payload, and a malformed session id — backlog item: “keep plain `{ error }` for malformed input”.
4. The remote channel passes the handshake flag through its private `fail` method and `failEnding` to `handlers.onError` as a second argument, while its other failure paths (an undecodable or unexpected frame after the handshake) pass no flag — backlog item: “pass the flag from the handshake failure through the private `fail` method” and “widen that callback … to `(message: string, refused?: boolean)`”.
5. The entry factory's `onError` handler sends the `launch-refused` notification when the flag is set instead of matching message prefixes, and the early return for an entry that is already reconnecting stays ahead of that check — backlog item: “The handler in `src/remote/entry-factory.ts` then tests the flag” and “The early return for an entry that is already reconnecting must stay ahead of the check”.
6. Nothing crosses the wire differently: `REMOTE_PROTOCOL_VERSION` stays at 57, the handshake encoding and both refusal sentences stay exactly as they are — backlog item: “Nothing on the wire changes, so `REMOTE_PROTOCOL_VERSION` stays as it is”.

## Design decisions

- Widen `parseHandshake`'s error return to carry an optional `refused` field, set only on the two refusal exits (version mismatch checked first, then a carried `refusal`), so callers that only read `error` are unaffected.
- Carry the flag as data through the channel's existing ending records: an optional `refused` field on `ChannelEnding`, a matching optional parameter on `failEnding`, and the second `onError` argument, rather than a new ending kind or a new callback.
- Test the flag in the entry factory handler behind the existing reconnecting early return, deleting the two `startsWith` prefix checks, so a retry loop on a reconnecting entry still cannot notify repeatedly.
- Leave every other `onError` implementation alone: the widened callback's second parameter is optional, so handlers that ignore it keep compiling and behaving as before.

## Preserved behavior

1. A mismatched remote protocol version still posts a `launch-refused` notification naming both versions to the launching tab. Negative assertion: the notification must still fire, with the same message, now because the flag is set rather than because the text matches. Pinned by `src/remote/manager.test.ts` “notifies when a remote launch rejects a mismatched protocol version”.
2. An old-Node refusal from the remote host still posts a `launch-refused` notification with the refusal text. Negative assertion: the notification must still fire for the refusal the far side sends today. Pinned by `src/remote/manager.test.ts` “notifies when a remote launch refuses an old Node version” and by the codec case `src/remote/protocol.test.ts` “carries a refusal through the handshake codec”.
3. An unrelated failure (an ssh transport that ends before any handshake) still posts no `launch-refused` notification. Negative assertion: no notification appears for a failure the channel did not flag as refused. Pinned by `src/remote/manager.test.ts` “does not notify for an unrelated SSH connection failure”.
4. A malformed handshake still fails with the existing “Malformed remote handshake.” text and no flag. Negative assertion: malformed input must not be marked refused. Pinned by `src/remote/protocol.test.ts` “rejects a malformed handshake payload”.

## Assumptions

1. The version-mismatch sentence is written in `parseHandshake`: `src/remote/protocol.ts:444` `` `Remote janissary speaks protocol version ${version}; this one speaks ${REMOTE_PROTOCOL_VERSION}. ` ``.
2. The Node refusal sentence is written in `src/remote/node-version.ts:8` `` `Remote Node.js is ${installed}. Update it to 24.10.0 or later.` `` and reaches the local side only as the handshake's `refusal` string.
3. The prefix matching to be removed is the handler's two `startsWith` checks: `src/remote/entry-factory.ts:166` `message.startsWith('Remote janissary speaks protocol version ')`.
4. The handshake already decides version before refusal: `src/remote/protocol.ts:448` `if (typeof record.refusal === 'string') return { error: record.refusal };` sits after the version check at line 442, so a mismatched peer that also carries a refusal reports the mismatch — now flagged either way.
5. The channel's only handshake-failure call site is `src/remote/channel/index.ts:194` `if ('error' in handshake) { this.fail(handshake.error); return; }`, and `fail` is also used for post-handshake frame faults at line 219 and `dispatch`'s unexpected-frame fault at line 230, which must stay unflagged.

## Existing functionality

1. `parseHandshake` in `src/remote/protocol.ts:431` — the single place both refusal exits already live; extend its error returns.
2. `RemoteChannel`'s ending records in `src/remote/channel/ending.ts:17` (`ChannelEnding`) and `failEnding` at line 52 — the existing path from a channel failure to `onError`; add the flag beside `reason`.
3. `RemoteChannelHandlers.onError` in `src/remote/channel/types.ts:76` — widen the callback signature once; every other handler keeps working unchanged.
4. The `launch-refused` notification call in `src/remote/entry-factory.ts:164` — keep the call and its arguments, change only its condition.

## Implementation steps

1. In `src/remote/protocol.ts`, widen `parseHandshake`'s return type so the error branch carries an optional `refused` field; return it as `true` on the version-mismatch error and on the carried-`refusal` error, and leave the malformed-payload, non-object, and malformed-session-id errors plain. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `src/remote/channel/ending.ts`, add the optional `refused` field to `ChannelEnding` and the matching optional parameter to `failEnding`, stored on the ending it returns. In `src/remote/channel/types.ts`, widen `onError` to `(message: string, refused?: boolean)`. In `src/remote/channel/index.ts`, pass `ending.refused` to `handlers.onError` in `end`, give the private `fail` the optional flag parameter, and pass `handshake.refused` at the handshake-failure call site only. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `src/remote/entry-factory.ts`, change the handler to test the flag: keep the `entry.attach.active` early return first, then notify `launch-refused` when the flag is set, deleting both `startsWith` prefix checks. Build command: `$janissary/scripts/run.mjs check-diff`.
4. Update the whole-object handshake assertions in `src/remote/protocol.test.ts` and `src/remote/serve-start.test.ts` to expect `refused: true` on the version-mismatch and carried-refusal cases, leaving the malformed and success assertions as they are; add a case with a refusal in unfamiliar wording and a matching manager-level case proving it notifies (see Tests). Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/remote/protocol.test.ts`: update the whole-object `parseHandshake` assertions (version 56 refusal, version 50, mismatched version, carried refusal, version-checked-before-refusal, version 47, and the per-version loop) to expect `refused: true`; the malformed-payload case stays plain `{ error }`. Add a case where the carried refusal is in unfamiliar wording and `parseHandshake` still returns it with `refused: true`.
- `src/remote/serve-start.test.ts`: the old-Node refusal assertion gains `refused: true`; the success assertions are unchanged.
- `src/remote/manager.test.ts`: the existing mismatched-version, old-Node, and unrelated-failure cases keep their assertions unedited and must pass. Add one new case: a handshake carrying a refusal in unfamiliar wording posts the `launch-refused` notification with that text.
- `src/remote/channel/index.test.ts` needs no change: its handlers ignore the second argument, and the widened signature is backward compatible.

## Out of scope

- Any change to the wire contract: `REMOTE_PROTOCOL_VERSION`, `encodeHandshake`, the refusal sentences in `protocol.ts` and `node-version.ts`, and the `refusal` field itself all stay as they are.
- The remote decoder validating or forwarding a `refused` field (there is no such field on the wire to validate).
- Other failures that reach `onError` without the flag — undecodable frames, unexpected frame types, transport loss — which keep their current no-notification behavior.
- The other `RemoteChannel` handlers (capture, tests, relay setups), which keep ignoring the new argument.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` (via `npm --silent run check:diff -- --quiet`). Expect exit 0 with the edited remote files' lint, typecheck, and tests green.
2. Manual check: start a local dev instance only if needed to eyeball a launch refusal is not required here — the behavior is pinned by `src/remote/manager.test.ts`'s three notification cases plus the new unfamiliar-wording case, and by the `parseHandshake` assertions in `src/remote/protocol.test.ts`. Confirm by reading the diff that `REMOTE_PROTOCOL_VERSION` is still 57, both refusal sentences are byte-identical, and no `startsWith` prefix check remains in `src/remote/entry-factory.ts`. The edit is incomplete if a refusal in unfamiliar wording would not notify, if a malformed handshake gained the flag, or if the reconnecting early return moved below the notification check.
