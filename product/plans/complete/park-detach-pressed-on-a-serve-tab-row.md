# Park the session when Detach is pressed on a web server tab's own row

**Complexity: 2/10** — ~22 added lines in 1 file, 3 requirements, 2 test scenarios (p=3.96)

## Goal

Session Detach closes, before parking, every held plugin tab whose terminal Attach cannot bring back, and then parks the session by the label Detach was invoked with.
When Detach is pressed on a remote `serve` tab's own Detach/Attach control, that label is the server tab, so the early close releases it and the park finds no entry under it: the Detach is refused silently and the session stays attached with its server gone.
When only server tabs hold the session, the early closes release every label and end the transport, losing the far-side session instead of parking it.
This fix makes Detach park the session whichever of its tabs it was pressed on, and refuse with a stated reason, before closing anything, a session no restorable tab holds.

## Requirements

1. Detach pressed on a remote web server tab's row of a session a shell tab also holds closes the server tab, parks the session, closes the shell tab, and reports `detached.` ("Detach parks the session whichever tab it was pressed on").
2. Detach of a session whose every holding tab would be closed before parking closes no tab and leaves the session attached ("the change either parks or refuses with a stated reason rather than ending silently").
3. That refused Detach posts one `remote-session` line naming the session, its host, and why it cannot be detached ("refuses with a stated reason").

## Design decisions

- The park label is chosen after the early closes: the invoked label when the entry still holds it, else the entry's launch label when still held, else any label the entry still holds, as the backlog proposal describes. `RemoteManager.detach` resolves the entry by label (see Assumption 1), so any surviving label parks the same entry.
- A session that only unrestorable tabs hold is refused up front, before anything closes, rather than parked first and its server tabs killed another way. The backlog proposal names refusal as the smaller change, and parking first would leave the server processes running with no tab, which is what the early close exists to prevent.
- The refusal line follows the existing `detachRefusal` shape, `<what> on <host> cannot be detached — …`, so the feed reads the same as the provisioning refusal.
- The early-close selection is split out of `closeUnrestorable` into a function that names the unrestorable labels, so the refusal check and the close use one rule.

## Preserved behavior

1. Detach pressed on the shell row still closes the server tab, parks, then closes the shell, in that order, and reports `detached.`; the regression to avoid is the server tab being closed after park, leaving its process running. Pinned by `closes a terminal-owning plugin tab Attach cannot restore before parking, and the shell after` in `src/sessions/actions.test.ts`.
2. A session with no record to detach to still closes nothing. Pinned by `closes nothing early when the session has no record to detach to` in `src/sessions/actions.test.ts`.

## Assumptions

1. `src/remote/manager.ts:186` `detach(label: string)` looks the entry up with `this.entries.get(label)`, and every label in `entry.labels` maps to the same entry (`entryOf` comment at `src/remote/manager.ts:199`).
2. `src/remote/manager.ts:208` `release(label)` deletes the label from both the table and `entry.labels`, and finishes the entry when no label and no run reference remains (`else if (entry.runRefs.size === 0) this.finishUnreferencedEntry(entry)`).
3. `src/sessions/actions.ts:97` `closeUnrestorable` closes each held tab with a plugin other than `REATTACHED_PLUGIN` that `ownsTerminal`.

## Existing functionality

1. `src/sessions/actions.ts:83` `detachRefusal(entry)` and the `report(managers, line(...))` call at `src/sessions/actions.ts:112` are the refusal pattern to match.
2. `src/sessions/actions.ts:71` `park(managers, entry, label)` already takes the label to park by.
3. `src/sessions/actions.test.ts:87` `detachFixture()` models a session held by `claude` (shell) and `serve`, with ordering capture.

## Implementation steps

1. In `src/sessions/actions.ts`, replace `closeUnrestorable` with a function returning the labels of held tabs Attach cannot restore, using the same rule, and close those labels in `detach`. Before closing, when those labels are every label the entry holds, post a refusal line such as `claude on devbox cannot be detached — none of its tabs can be brought back by Attach; close them to end it.` and return refused. After closing, choose the park label as the design decision describes and pass it to `park`. Build with `$janissary/scripts/run.mjs check-diff`.
2. Add the tests below to `src/sessions/actions.test.ts`, letting `detachFixture` take the held labels so a server-only session can be built. Build with `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/remote-server.md` § the deliberate-parking paragraph and `product/specs/serve-web.md` § Detach and Attach to state that Detach parks from either row and is refused when only server tabs hold the session.

## Tests

`src/sessions/actions.test.ts`, `runSessionAction detach`:

1. Detach invoked with `label: 'serve'` records `['close serve', 'park', 'close claude']`, parks by a surviving label, returns `ran: true`, and reports `detached.`.
2. A session held only by `serve` records no closes and no park, returns `ran: false`, and reports one line containing `cannot be detached`.

## Out of scope

- Sharing the restorable-plugin rule with `restoreSessionTabs` (its own backlog entry).
- Parking a server-only session and killing its servers another way.

## Verification

Run `npm --silent run check:diff -- --quiet`; both new tests and the two existing detach tests pass.
Manual: with a remote shell and a `serve web` tab from it, press Detach on the server tab's row; the server tab closes, the shell tab closes, the feed reads `… detached.`, and the sessions list shows the session parked. Close the shell first and press Detach on the server row; the feed reads `… cannot be detached — …` and the server keeps running.
