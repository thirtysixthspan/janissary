# Keep the session up while a replacement page is still loading

**Complexity: 3/10** — ~30 added production lines in 1 file, 6 requirements, 5 scenarios (p=4.668)

## Goal

Fix the intermittent startup failure where the browser opens on a white screen and the command line never gets focus. The server arms a one-second shutdown grace when its last WebSocket client disconnects, and that timer fires even when a replacement page is already loading from the same server: it has served the new page's HTML and assets, but the replacement has not opened its WebSocket yet. On a busy system a cold page load takes longer than one second, so the server exits mid-load, the half-loaded page is left white with nothing recovering it, and the launch shell's command bar is never there to focus. The fix keeps the session up while a replacement load is in flight, for a bounded window, so a slow load completes instead of being cut off.

## Requirements

1. After the last WebSocket client disconnects, HTTP requests arriving at the server restart the pending shutdown countdown with a bounded page-load window, so shutdown does not fire one second after the disconnect while the replacement page is still loading.
2. If no WebSocket client connects within the page-load window after the last HTTP activity, shutdown proceeds exactly as it does today when the brief grace expires.
3. A plain window close still exits after the brief one-second grace: with no HTTP activity after the disconnect, nothing extends the countdown.
4. Time spent asleep during either window does not consume it: a resume re-arms the countdown at the length that was pending, as today.
5. HTTP activity alone never arms a shutdown countdown. A first page load before any client has connected is unaffected, so a bare readiness request cannot schedule an exit.
6. A WebSocket client connecting at any point during the brief grace or the page-load window cancels the pending shutdown, as today.

## Design decisions

- Parameterize the existing shutdown timer with its delay, remembering which delay is pending so a resume re-arms the same length instead of resetting a page-load window to the brief grace.
- Extend the countdown only when one is already armed. The armed state means a client existed and disconnected, so HTTP activity then is a replacement page arriving; HTTP activity with no countdown pending (the first load, or a load while clients are connected) changes nothing.
- Note page-load activity where the static handler is wired into the HTTP server, at request arrival and before the asset is served, so a slow asset read counts as loading from the first request.
- Use a thirty-second page-load window: generous enough for a cold load plus script execution on a loaded machine, bounded so an abandoned load still ends in shutdown.

## Preserved behavior

1. The brief one-second grace after the last disconnect, with no HTTP activity, still ends in shutdown. The regression this guards against is the server lingering after the user closes the window. Representative existing test: `applies the disconnect grace after idle` in `src/index.test.ts`.
2. Sleep and wall-clock jumps during the grace do not consume it. The regression this guards against is the timer expiring while the machine was asleep. Representative existing test: `applies the disconnect grace after resume` and `applies the disconnect grace after wall-clock jump` in `src/index.test.ts`.
3. A client that reconnects after the last connection closes keeps the session serving. The regression this guards against is a reconnecting client losing its session. Representative existing test: `keeps serving when a client reconnects after the last connection closes` in `src/index.test.ts`.

## Assumptions

1. `src/index.ts:14` — `CLIENT_RECONNECT_GRACE_MS = 1000` is the brief grace the disconnect path uses.
2. `src/client-connection.ts:38` — `clients.size === 0` is the moment the countdown is armed.
3. `src/index.ts:80` — `guardRequest(serveStatic)` is the one HTTP entry point, so noting activity at that wrap sees every page-load request.
4. `product/specs/websocket-rpc.md:25` — the grace exists so a replacement connection can arrive; a replacement page load already under way is the same arrival, one step earlier.

## Existing functionality

1. The armed shutdown timer and its cancel on connect: `armExit` and `cancelExit` in `src/index.ts:26`, cancel wired at `src/index.ts:88`.
2. The resume re-arm that keeps asleep time out of the grace: the `resumed` subscription in `src/index.ts:34` and `ResumeWatch.check()` in the timer callback.
3. The static file serving the replacement page loads through: `staticFileServer` in `src/serve-static.ts:52`.

## Implementation steps

1. In `src/index.ts`, give the shutdown timer a remembered delay: `armExit` accepts an optional delay defaulting to the brief grace, stores it, and the `resumed` subscription re-arms with the stored delay. Add the page-load window constant and a note-activity action that re-arms with that window only when a countdown is already armed and the server is not closing. Wrap the static handler so each HTTP request notes activity before the asset is served while a countdown is pending. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
2. Add the regression test to `src/index.test.ts`: connect a client, disconnect it so the brief grace arms, make an HTTP request to the server, advance past the brief grace and confirm no exit was requested, then advance past the page-load window and confirm exit is requested. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/websocket-rpc.md` (the reconnection section), `product/specs/cli.md` (the shutdown trigger and sequence), and `product/specs/sleep-and-resume.md` where each states the one-second grace, to say the countdown restarts at the page-load window while a replacement page is loading from this server. Checkpoint: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Success state: a slow reload or reopen completes after the load delay, the tab strip and launch shell appear, and the shell command bar holds keyboard focus, so the first typing lands there. This is the state the shell tab spec already promises for launch.
2. Failure state being removed: the server exits mid-load, leaving a blank white page (empty application root) that never recovers and a refused connection in the console.
3. No new surface, key binding, or loading indicator is added; the existing loading and connecting states are unchanged.

## Tests

- `src/index.test.ts`: new case extending `applies the disconnect grace after idle` — after the last client disconnects and an HTTP request arrives, advancing past the brief grace requests no exit, and advancing past the page-load window requests exit once. This fails without the fix because exit is requested at the brief grace.
- Preserved behavior cases already in `src/index.test.ts`: `applies the disconnect grace after idle`, `applies the disconnect grace after resume`, `applies the disconnect grace after wall-clock jump`, and `keeps serving when a client reconnects after the last connection closes` must keep passing.

## Out of scope

- The five-second client plugin activation budget and its disable-on-timeout failure are settled in `product/specs/tab-plugins.md`; a chunk that loads slowly but within budget already leaves the command bar focused, and this fix does not change that budget.
- Arming any shutdown countdown on HTTP activity before a first client connects.
- Changing the one-second brief grace itself.

## Verification

- `$janissary/scripts/run.mjs check-diff` passes, including the new regression test and the preserved grace tests.
- Manual live check: with a scratch instance running, reload the page through the e2e driver while holding the main script response for several seconds. Expected with the fix: the server stays up, the reload completes, the launch shell renders, and the shell command bar is the focused element. The visible failure without the fix is a blank page with an empty root and a refused connection, because the server exits during the held load.
