# Push local catalog changes to ready remote hosts and record one notice per host

**Complexity: 4/10** — ~71 added lines across 2 edited files, 5 requirements, 6 scenarios (p=4.98)

Source plan: `./product/plans/complete/add-roles-as-mcp-resoource.md`. Depends on: `add-roles-as-mcp-resoource-7-catalog-wire-and-opening-frame.md`, `add-roles-as-mcp-resoource-8-far-host-local-catalog-copy.md`.

## Goal

Keep every far host's copy current: one process-wide `models` listener in a new `src/remote/catalog-push.ts` sends the new catalog to each live, attached remote sink whose copy differs, and records one `Model catalog sent to <host>.` notifications-feed line per distinct host that received a change send. Every session that becomes ready also receives one unconditional `models-catalog` frame with the current catalog and no notice, so a change made while it was provisioning, reattaching or disconnected from the channel reaches it on ready. After this subplan the remote-catalog half of the feature is complete.

## Requirements

1. Every time a remote session becomes ready, on `workspace-ready` after a provision and on an accepted `attach-result` after a reattach, the local side sends one `models-catalog` frame with its current catalog to that session's far host, whether or not anything changed, and that send records no notice (source requirement 19a).
2. Whenever the local catalog's content changes (a reload through `models`, a Delete, or a Refresh that changed records) while a remote session is ready and its channel is attached, the local side sends the new catalog to that far host and stores it as the sink's copy; a `models` event with no content change, such as the refreshing-flag toggle, sends nothing, and a sink whose channel is not attached is skipped and caught up by the next ready-send (source requirement 20).
3. The provision frame's catalog is taken from the sink's `opened()` snapshot when its channel attaches, joining the sink as not yet live, so a change made while the session is still provisioning is not sent early (it would be dropped far-side) and is instead carried by the ready-send (source requirements 19 and 20, opening half).
4. After the change sends of requirement 2, the local side records one notifications-feed line per distinct host that received one, in first-sent order, with the exact text `Model catalog sent to <host>.` where `<host>` is the remote address's host; the provision frame's catalog and the requirement 1 ready-send record nothing, even when the catalog changed while that session was provisioning or reattaching (source requirement 22).
5. That line is a `models-refresh` event reported through `ModelCatalogManager.report`, so it uses the `notifications.events.modelsRefresh` toggle and the success cue, bypasses focus suppression, and is attributed to the open Models tab or to `models` when that tab is closed, exactly as a refresh notice is (source requirement 23).

## Design decisions

- Add `src/remote/catalog-push.ts` owning one process-wide set of sinks and at most one `messageBus` `models` subscription. `createCatalogSink(managers, host, channel)` takes the session's `Managers`, the remote address's `host` string, and a structural channel needing only `attached` and `send(frame)` (which `RemoteChannel` satisfies through its `attached` getter at `src/remote/channel/index.ts:43` and `send` at line 94), and returns a sink with `opened()`, `accepted()` and `close()`. The listener subscribes on the first sink's `opened()`, capturing that sink's managers snapshot and report functions for the subscription's lifetime (every entry in one process shares the same managers through the `createRemoteEntry` closure, so the owner is unambiguous in production), and unsubscribes when the last sink closes, so a process with no remote session pays nothing and the subscription lifetime is symmetric with the sinks' (architecture principle 6).
- `opened()` joins the sink to the set marked not live and returns `managers.models.snapshot()` for the outgoing provision frame; an attach ignores the returned snapshot, as `openingFrame` drops the catalog on that branch. `accepted()` marks the sink live, takes a fresh snapshot as both the stored copy and the sent catalog, and always sends one `models-catalog` frame, recording no notice. `close()` leaves the set, drops the stored copy, and unsubscribes the listener if it was the last sink; both `close()` and a repeated `opened()` are idempotent.
- On each `models` `changed` event the single listener takes one snapshot from the managers that owns the subscription, then for every live sink whose channel is attached and whose stored copy differs (`modelCatalogsEqual`), sends `models-catalog` with that snapshot, stores its own copy of it, and collects hosts in first-sent order. After the loop it records one notice per collected host through `managers.models.report(...)`. A sink whose channel is not attached, is not live, or already holds the current copy is skipped silently, and a models event whose snapshot equals a sink's copy (the refreshing toggle) therefore sends and records nothing for that sink.
- In `createRemoteEntry` (`src/remote/entry-factory.ts`), create one sink per entry beside `mcpRelay`, constructed with `managers`, `address.host` and the entry's channel, declared immediately after the `channel` const and before `deferred.channel` is assigned, in the same style the handler closures already use for the later-declared `entry` const at line 211; the handlers run only after construction returns, so no adapter or deferred indirection is needed. Call `opened()` inside `onAttached` and pass its snapshot to `openingFrame` in place of the direct `managers.models.snapshot()` call from `add-roles-as-mcp-resoource-7-catalog-wire-and-opening-frame.md`. Call `accepted()` at the end of the `workspace-ready` case and in the `attach-result` case when `frame.accepted` is true, after the existing case handling, and call `close()` in `onFinalClose` beside `mcpRelay.clear()` at line 181. A refused `attach-result` never calls `accepted()`. The ready-send is safe at those points because the channel marks itself attached before dispatching an accepted `attach-result` to `onFrame` [Assumption 3], and a provision channel is attached from its handshake [Assumption 4], so the sink's `channel.send` is never refused by the channel state guard.
- Make `ModelCatalogManager.report` public by dropping its `private` modifier at `src/models/manager.ts:208`, and have the push call `managers.models.report(message)` rather than extracting or copying the attribution lookup; the method already attributes to the open Models tab's label or `models` and notifies as `models-refresh` [Assumption 2]. No other manager change: the refresh notice keeps its attribution because the same method serves both.
- Counted-line impact: `catalog-push.ts` is a new module estimated at about 65 counted lines; `entry-factory.ts` gains the sink creation, one `opened()` swap on the existing snapshot line, and three call lines (about 5 counted lines over the seventh subplan's total, which the opening-frame extraction had already brought down from 199); `src/models/manager.ts` changes one modifier on an existing line at 188 counted lines today. All stay under the limit, and `src/remote/channel/index.ts` at exactly 200 counted lines is not touched.

## Preserved behavior

1. Refresh notice attribution: the `Models refreshed:` notice is still attributed to the open Models tab. The regression to guard against is the push's reuse of `report` changing which label a refresh notice carries. Keep `attributes a refresh notice to the open models tab label` in `src/models/manager.test.ts` passing.
2. Relayed attach: a reconnect still relays an attach with its session, restore flag and origin into the parked peer and replays its history, and `relayPeer` is unchanged. The regression to guard against is the `models-catalog` frame sent after an accepted `attach-result` being written before the peer's `attach-result` has been consumed or displacing the replay that follows it; the send happens at the end of the local `attach-result` case, after the channel has consumed that frame and marked itself attached. Keep `relays an attach carrying the origin into the peer parked under the home clone` and `restores earlier and detached display and transcript history through the relay exactly once` in `src/remote/serve.test.ts` passing.

## Assumptions

1. Existing remote notices name the host from the entry's address: `src/remote/manager-reports.ts:52` ``notify(managers, 'remote-refused', label, `Remote janus on ${entry.address.host} refused a request: ${message}`);``, and `RemoteEntry` carries that address into `createRemoteEntry` at `src/remote/entry-factory.ts:30` `address: RemoteAddress;`.
2. `ModelCatalogManager` attributes its refresh notice to the open Models tab or `models` and emits `models` `changed` also for a refreshing-flag toggle: `src/models/manager.ts:209` `const label = this.managers.tab.tabs.find((tab) => tab.plugin?.id === 'models')?.label ?? 'models';` and `src/models/manager.ts:201` `this.emitModelsChanged();` inside `setRefreshing`, which is why the push must compare content rather than trust the event.
3. The channel marks an accepted attach-result attached before the entry's `onFrame` runs: `src/remote/channel/index.ts:240` `if (frame.type === 'attach-result' && frame.accepted) this.state = 'attached';` precedes the frame dispatch that reaches `entry-factory.ts`.
4. A provision channel is `attached` right after its handshake while an attach channel stays `attaching` until an accepted attach-result: `src/remote/channel/index.ts:215` `this.state = this.sessionId ? 'attaching' : 'attached';`.
5. `createRemoteEntry` clears the MCP relay on final close, the line the sink's `close()` joins: `src/remote/entry-factory.ts:181` `onFinalClose: () => mcpRelay.clear(),`.
6. `snapshot()` is the catalog source opening frames already use after the seventh subplan: `src/models/manager.ts:57` `snapshot(): ModelCatalog {`.

## Existing functionality

1. `messageBus.on` returning a `Subscription`, the listener lifecycle the push module mirrors: `src/bus.ts:10` `export type Subscription = { unsubscribe: () => void };`, with the `models` channel declared in the same module's `BusChannels`.
2. `modelCatalogsEqual` for the content comparison that suppresses no-change sends: `src/models/manager-catalog.ts:10` `export function modelCatalogsEqual(`.
3. `ModelCatalogManager.report`, made public in this subplan: `src/models/manager.ts:208` `private report(message: string): void {`.
4. `RemoteChannel.attached`, the getter the sink's attached check reads: `src/remote/channel/index.ts:43` `get attached(): boolean { return this.state === 'attached'; }`.
5. The manager test harnesses that feed handshake, `workspace-ready` and `attach-result` frames and capture sent frames: `src/remote/manager.test.ts:712` `expect(sent[0]).toEqual({ type: 'attach', session: RECORDED_SESSION, restore: true });` is the exact-attach shape that must stay byte-identical, while assertions after a ready event now legitimately gain the trailing `models-catalog` frame.

## Implementation steps

1. Add `src/remote/catalog-push.ts` with `createCatalogSink` and the sink lifecycle exactly as designed, and make `report` public in `src/models/manager.ts`. Build: `$janissary/scripts/run.mjs check-diff`.
2. Wire the sink into `createRemoteEntry` in `src/remote/entry-factory.ts`: create it beside `mcpRelay`, swap the provision snapshot to `opened()`, add `accepted()` to the `workspace-ready` case end and the accepted `attach-result` case, and add `close()` beside `mcpRelay.clear()` in `onFinalClose`. Build: `$janissary/scripts/run.mjs check-diff`.
3. Add the `catalog-push.test.ts` cases below, and extend `src/remote/manager.test.ts` with the ready-send case. Where existing exact sent-frame assertions in `manager.test.ts` or `attach.test.ts` now legitimately include the trailing ready `models-catalog` frame, update the expectation to include it at the end of the case that sends it (or filter that one frame where the assertion's purpose is another frame), keeping every exact `attach` assertion unchanged. Build: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. **Notifications feed.** `Model catalog sent to <host>.` appears as an ordinary `models-refresh` line with the same success cue, toast and desktop-alert defaults as `Models refreshed:`, attributed to the open Models tab or `models`. It is not clickable and has no empty, loading or failed state. One host reached by two sessions still gets one line per change; a push that reaches no live attached channel records nothing; a catalog change made while a session is provisioning or reattaching produces no line for that session when it later becomes ready. Source: requirements 4 and 5.

## Tests

In the new `src/remote/catalog-push.test.ts`, with fake managers `{ models: { snapshot, report } }` whose snapshot returns a mutable current catalog, fake channels `{ attached, send }`, and `messageBus.emit('models', { type: 'changed' })` driving events (every sink closed in `afterEach` so the module listener does not leak between cases):

- `sends a changed catalog to every live attached sink and records one notice per host`: two accepted sinks on host `devbox` and one on `laptop` each receive one `models-catalog` frame with the new catalog when the current catalog changes and the event fires; `report` is called exactly twice, `Model catalog sent to devbox.` then `Model catalog sent to laptop.`.
- `sends nothing for a models event with an unchanged catalog`: firing the event without changing the snapshot sends no frame and records no notice, covering the refreshing-toggle case.
- `holds sends until accepted and then always sends the current catalog without a notice`: an opened-but-not-accepted sink receives nothing from a change; `accepted()` then sends the current catalog once with no report, whether or not it changed after `opened()`, and `opened()` returned the snapshot at open time.
- `skips a sink whose channel is not attached`: a live sink with `attached` false receives no frame and no notice from a change, and receives the next change once attached again.
- `stops listening when the last sink closes`: after every sink closes, a further event sends nothing, and closing twice is harmless.

In `src/remote/manager.test.ts`:

- `sends the current catalog after an accepted attach and after workspace-ready`: after an accepted `attach-result` the next sent frame is `models-catalog` carrying the fixture snapshot from `add-roles-as-mcp-resoource-7-catalog-wire-and-opening-frame.md`; a refused `attach-result` sends none; after `workspace-ready` on a provision harness a `models-catalog` frame follows; and no `models-refresh` notice is recorded for either ready-send.

`attributes a refresh notice to the open models tab label` in `src/models/manager.test.ts` and the two `serve.test.ts` relay cases named under Preserved behavior keep passing unchanged.

## Out of scope

- Applying received catalogs and far-side notifications: `add-roles-as-mcp-resoource-8-far-host-local-catalog-copy.md`, already landed before this subplan, is what makes these sends take effect far-side.
- The wire shape and the opening builder: `add-roles-as-mcp-resoource-7-catalog-wire-and-opening-frame.md`; this subplan only swaps the snapshot source at the existing call.
- Spec and help wording for the notice and the ready-send: `add-roles-as-mcp-resoource-10-discovery-specs-and-help.md`.
- Per-session notices, a notice for the provision or ready-send, or a retry queue for detached sinks: excluded by source requirements 19a, 20 and 22; the next ready-send is the catch-up.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it must report lint, typecheck and the related tests passing, including the updated exact-frame assertions.

Then, with one remote session on a host named `devbox`, delete a model in the local Models tab. Expected: the notifications feed shows `Model catalog sent to devbox.` once, and the remote harness's next `models://catalog` read shows the record disabled and admits no launch naming it. Detach the session, delete a second model locally (no new feed line while detached), and attach again: the remote read shows the second model disabled with still no new line. A missing or duplicated notice, a notice for the reattach catch-up, or a far catalog still showing the second model enabled after reattach is a failure.
