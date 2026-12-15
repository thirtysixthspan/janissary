# Give the remote channel one teardown path for its five endings

**Complexity: 3/10** — ~75 added lines in one edited file plus one new module, 4 requirements, 2 new test scenarios (p=4.41)

## Goal

`RemoteChannel` ends in five places — `close`, `disconnect`, `finish`, `closed`, and `fail` in `src/remote/channel/index.ts` — and each re-lists which listeners (process sessions, navigators, ACP sessions, captures, agent/SQL requests) get settled, notified, or cleared and which transport action follows. The rule for what an ending releases therefore lives in five copies that have already drifted: two of them settle captures twice, and only two of the three endings that kill the transport cancel a pending shutdown drain. This change declares each ending as data in one place and runs every ending through a single private teardown method on the channel, so a new listener kind or a new ending is added once, at the owner (architecture principle 6).

## Requirements

1. Every ending runs through one teardown method on `RemoteChannel`; `close`, `disconnect`, `finish`, `closed`, and `fail` only choose which ending to apply. (Backlog: "one teardown path for its five endings instead of five hand-written settle-and-notify sequences.")
2. What each ending settles requests with, whether it is final, which listeners it releases, what it does to the transport, and which owner callback it fires is declared once, as data, next to the channel. (Backlog: "the rule for what an ending releases lives in five copies rather than at the owner.")
3. An ending that takes the transport down at once (`close`, `disconnect`, `fail`, or the transport's own exit) cancels a pending shutdown drain, so a `disconnect` that arrives while `finish`'s drain is still running kills the transport once, not a second time when the drain fires. (Backlog: the endings disagree on "which transport action follows".)
4. `finish` keeps its observable sequence: pending requests settle with `Remote session ended.` before any frame is written, then a `kill` frame per spawned process, an `acp-close` per ACP session, a `filesystem-close` per navigator, and `shutdown` go out in that order; then every process listener sees exit code 1, every navigator is told it closed, every ACP session gets the fatal error `Remote session ended.`, and the session id is forgotten. A test pins this sequence, since no existing test does.

## Design decisions

- Add `src/remote/channel/ending.ts` holding a `ChannelEnding` type and one constant per ending (`close`, `disconnect`, `finish`, transport lost with a session to reconnect to, transport exited with none) plus a constructor for `fail`'s ending, whose reason is the fault message. Keeping the table out of `index.ts` keeps the class file to the state machine and under the 200-line limit (see [Assumptions](#assumptions) 6).
- `ChannelEnding` has five fields: `reason` (the message requests settle with), `final` (the owner's final cleanup runs and the channel closes, rather than waiting to reconnect), `listeners` (`kept`, `released`, or `ended`), `transport` (`kill`, `shutdown`, or `gone`), and an optional `notify` (`close` or `error`). Each value maps to exactly what the matching ending does today (see [Assumptions](#assumptions) 1–5).
- `kept` detaches ACP sessions only, with the existing transport-loss settlement; process and navigator routing survive (a reconnect or the transport's later exit settles them). `released` also clears process routing and tells and clears navigators. `ended` ends every process listener with exit 1, tells and clears navigators, ends every ACP session with `Remote session ended.`, and forgets the session id. The listener-release step lives in `ending.ts` as one function over the router, navigator map, and ACP map, so the per-scope rule is written once.
- The single teardown method applies the steps in one fixed order: the owner's final cleanup when final; cancel the drain unless the transport action is `shutdown`; settle all requests with the reason; for `shutdown`, write the shutdown frames while still attached; set the state (`closed` or `reconnecting`) and clear the frame buffer; release listeners; fire the owner callback; for `kill`, kill the transport. This is the order four of the five endings already use. `finish` must settle before writing because a throwing shutdown write must not strand a pending request (pinned by an existing test), and the state must change before ACP listeners are told so a listener that sends gets the unavailable answer rather than a write to a dead transport.
- Drop the separate `captures.settleAll()` calls in `finish` and `closed`: `ChannelRequests.settleAll` already settles captures (see [Assumptions](#assumptions) 7), and nothing between the two calls can open a capture that is not settled at once by the unavailable-send path.
- `closed` keeps its notify-once guard and picks the reconnecting or final ending by whether a session id exists; `closeAfterShutdown` and `replaceTransport` are unchanged.

## Preserved behavior

1. `onFinalClose` fires exactly once for each of `close`, `disconnect`, `finish`, `fail`, and a session-less `closed`; a regression would run the owner's MCP relay and catalog cleanup twice or not at all. Test: `calls onFinalClose exactly once on %s` in `src/remote/channel/index.test.ts`.
2. A transport loss with a session id does not run the final cleanup; a regression would close the catalog sink of a session about to reconnect. Test: `does not call onFinalClose when closed with a session id`.
3. A transport loss with a session id keeps process and navigator routing for the reconnect but detaches ACP sessions; a regression would drop a reattached process's output or deliver chunks to a stale ACP session. Test: `preserves process and navigator routing but detaches ACP on a dropped peer transport`.
4. Every ending settles all ACP listeners, including when one listener detaches another during settlement; `finish` reports the fatal ended error rather than transport loss. Test: `settles all ACP listeners on %s`.
5. Pending clone requests reject with the ending's own reason (`Remote session detached.`, `Remote connection lost.`, `Remote session ended.`, or the fault message), and a throwing shutdown write still settles them. Tests: `settles a pending create and release on disconnect`, `settles a pending create on finish even when the shutdown write throws`, `settles pending requests on transport loss with session id: %s`, `fails the channel on a client-only run-clone and settles its pending request`.
6. `finish` followed by `closeAfterShutdown` leaves the transport up for the drain and then kills it once; a transport exit during the drain cancels it. Tests: `keeps the transport briefly after final shutdown frames, then closes it`, `cancels the shutdown fallback when the transport exits`.
7. The owner's `onClose` fires once however often the transport reports its exit, and later bytes are ignored. Tests: `notifies the owner exactly once however many times it is told`, `ignores bytes arriving after the session ended`.
8. A session-less transport exit tells and clears navigators. Test: `notifies and clears attached navigators`.
9. A protocol fault reports the message to the owner and kills the transport without firing `onClose`. Test: `settles pending requests on a malformed clone result without a later closed callback`.

## Assumptions

1. `close` runs `onFinalClose`, cancels the drain, closes, settles ACP transport loss, settles requests with `'Remote connection lost.'`, and kills the transport — `src/remote/channel/index.ts:110` `close(): void {`.
2. `disconnect` is the same with `'Remote session detached.'` and no drain cancel — `src/remote/channel/index.ts:119` `disconnect(): void {`.
3. `finish` settles with `'Remote session ended.'`, sends `kill`, `acp-close`, `filesystem-close`, and `shutdown`, then closes, forgets `sessionId`, runs `this.router.finish()`, tells navigators, and calls `listener.onError('Remote session ended.', true)` on ACP sessions — `src/remote/channel/index.ts:134` `finish(): void {`.
4. `closed` guards on `notifiedClose`; with a `sessionId` it moves to `'reconnecting'` and calls `onClose` without `onFinalClose`, otherwise it closes, runs `onFinalClose`, `this.router.clear()`, tells navigators, and calls `onClose` — `src/remote/channel/index.ts:170` `closed(): void {`.
5. `fail` runs `onFinalClose`, closes, settles ACP transport loss, settles requests with the message, calls `this.handlers.onError(message)`, and kills the transport — `src/remote/channel/index.ts:253` `private fail(message: string): void {`.
6. `src/remote/channel/index.ts` is 261 raw lines, so moving the ending table and listener release out of it is required to stay within the 200-code-line limit as the file grows — `ai/guidelines/code-guidelines.md` "200 lines of code".
7. `ChannelRequests.settleAll` already calls `this.captures.settleAll()` — `src/remote/channel/requests.ts:50` `settleAll(message: string): void {`.
8. `ShutdownDrain.cancel` is idempotent and `schedule` ignores a second call while a timer is pending — `src/remote/shutdown-drain.ts:6` `if (this.timer) return;`.

## Existing functionality

1. `settleAcpTransportLoss` already clears the ACP map before notifying, so a listener that detaches another is safe; reuse it for `kept` and `released` — `src/remote/channel/acp-transport-loss.ts:3` `export function settleAcpTransportLoss`.
2. `SessionRouter.finish` ends every process listener with exit 1 and clears; `SessionRouter.clear` clears without notifying; reuse them for `ended` and `released` — `src/remote/channel/sessions.ts:237` `finish(): void {`, `src/remote/channel/sessions.ts:242` `clear(): void {`.
3. `ChannelRequests.settleAll` settles captures, agent/clone requests, and SQL requests together; the teardown calls it once — `src/remote/channel/requests.ts:50` `settleAll(message: string): void {`.
4. `unavailableSend` answers any send made once the state is no longer attached — `src/remote/channel/unavailable.ts:6` `export function unavailableSend(`.

## Implementation steps

1. Create `src/remote/channel/ending.ts` with the `ChannelEnding` type, the five ending constants and `failEnding(message)`, and `releaseChannelListeners(scope, owners)` taking the `SessionRouter`, the navigator map, and the ACP map. Build: `$janissary/scripts/run.mjs check-diff`.
2. In `src/remote/channel/index.ts`, add a private `end(ending)` that applies the fixed order from Design decisions, with a private `sendShutdownFrames()` for the `shutdown` transport action and the session-id reset for `ended`. Replace the bodies of `close`, `disconnect`, `finish`, `closed` (after its guard), and `fail` with a call to `end` naming their ending. Remove the now-unused `settleAcpTransportLoss` import from the class file. Build: `$janissary/scripts/run.mjs check-diff`.
3. Add the tests below to `src/remote/channel/index.test.ts`. Build: `$janissary/scripts/run.mjs check-diff`.

No outward behavior changes except Requirement 3: before, `finish`, `closeAfterShutdown`, then `disconnect` killed the transport at the `disconnect` and again when the drain fired; after, it kills it once.

## Tests

In `src/remote/channel/index.test.ts`:

- Requirement 3: after `finish` and `closeAfterShutdown`, a `disconnect` kills the transport once, and advancing past `REMOTE_SHUTDOWN_DRAIN_MS` neither kills it again nor runs `onFinalClose` a third time.
- Requirement 4: on an attached channel with a spawned process, an attached process listener, a navigator, and an ACP session, `finish` writes `kill`, `acp-close`, `filesystem-close`, then `shutdown` in that order; the process listener sees exit 1, the navigator's `onClose` runs, the ACP session gets `onError('Remote session ended.', true)`, and `sessionId` is undefined.
- Requirements 1–2 are structural and are covered by every existing ending test listed under Preserved behavior continuing to pass.

## Out of scope

- Making `onFinalClose` fire once across a sequence of endings (for example `finish` then the drain's `close`); each ending still runs it once as today.
- Changing whether `close`, `disconnect`, or `fail` release process and navigator routing; they still leave that to the transport's later exit.
- Any change to the remote protocol, the manager, or the owners' handlers.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the channel tests pass. Then read `src/remote/channel/index.ts` and confirm `close`, `disconnect`, `finish`, `closed`, and `fail` each contain no settle, notify, or clear call of their own — only the ending they apply — and that `ending.ts` is the one place a listener kind's release is written.
