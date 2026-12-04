# Remove the unread remote-tab key set from SqlTabs

**Complexity: 2/10** — 0 added lines, 1 production file, 6 requirements and 4 test scenarios (p=3.84).

## Goal

`SqlTabs` records every remote tab's full key twice: once in `remotes`, which `remoteFor` reads, and
once in `remoteKeys`, which nothing reads. The second collection is dead weight that invites a future
reader to treat it as the tab index and reintroduce store-name routing. Remove it so `remotes` is the
only record of remote-tab identity and closing one tab still leaves every other remote tab's target
intact.

## Requirements

1. "delete the `remoteKeys` field and its `add`, `delete` and `clear` calls in `rememberRemote`, `prune` and `dispose`".
2. "leaving `remotes` as the only per-key store".
3. "keeping `prune` scoped to the closing key".
4. "Confirm `remoteFor` still answers the target for a surviving tab".
5. "the interleaved-read and prune tests in `src/plugins/sql/open-tab.test.ts` and `src/plugins/sql/request.test.ts` keep passing unchanged".
6. "no caller of the removed set exists, so no other module needs editing".

## Design decisions

- `remotes` already maps the full session-and-process-and-store key to its target; no second index is
  needed and none is created.
- `prune` keeps its existing loop over `remotes.keys()` and drops only keys absent from the live set;
  removing the `remoteKeys.delete` line changes nothing about which entries survive.
- No test is added or altered: the fix removes an unread field, and the existing collision tests
  already pin the behavior that must continue.
- The behavior is already reflected in `product/specs/sql-database.md`'s "Remote memory store tabs"
  section, so no spec edit follows; this is assumption 4.
- No command, flag, or key binding changes, so no help page is touched.

## Preserved behavior

1. Two remote tabs naming one store keep separate payloads, pending requests, and targets through
   interleaved reads, and each request names its own process. `keeps each tab's payload, pending id and
   remote target through interleaved reads` must keep passing unchanged; a regression would route one
   tab's read to the other.
2. Pruning a closed key leaves the other tab's payload, pending request, and remote target, and a
   follow-up request on the survivor still names its own process. `drops only the closing key and still
   targets the surviving tab after the prune` must keep passing unchanged; a regression would erase a
   live tab's identity.
3. Closing one of two same-store remote tabs leaves the other's pending request and target and allows
   the closed store to be reopened with a fresh target. `releases only the closed tab and leaves the
   other tab's target intact` must keep passing unchanged; a regression would lose the surviving tab.
4. Reopening one remote store from the same harness focuses its one tab and keeps its payload.
   `focuses one tab and keeps its payload for the same session and process` must keep passing
   unchanged; a regression would re-read the schema and discard the user's view.

## Assumptions

1. `src/plugins/sql/tabs.ts:100` (`private readonly remoteKeys = new Set<string>()`) is written in
   `rememberRemote`, `prune`, and `dispose` and read nowhere; the repository-wide search finds no
   other reference.
2. `src/plugins/sql/tabs.ts:131` (`remoteFor(key)`) reads only `this.remotes.get(key)`, and
   `src/plugins/sql/request.ts:139` is its only production caller.
3. `src/plugins/sql/tabs.ts:154` is the current end of the file; removing four lines keeps it well
   under the 200-line `max-lines` limit, so no module extraction is needed.
4. `product/specs/sql-database.md:69` already promises that two same-store remote tabs stay separate
   and that closing one leaves the other untouched; the fix does not alter that promise.

## Existing functionality

1. `src/plugins/sql/tabs.ts:99` `remotes` already maps a full remote key to its target.
2. `src/plugins/sql/tabs.ts:126` `rememberRemote` already records that mapping when a remote tab opens.
3. `src/plugins/sql/tabs.ts:133` `prune` already removes only keys the host no longer reports as open.
4. `src/plugins/sql/tabs.ts:148` `dispose` already clears every stored collection when the plugin ends.
5. `src/plugins/sql/request.ts:139` `dispatch` already binds `remoteFor(key)` into the remote action it
   sends, so no new lookup path is needed.

## Implementation steps

1. In `src/plugins/sql/tabs.ts`, delete the `remoteKeys` field declaration, the `add` in
   `rememberRemote`, the `delete` in the `prune` remote loop, and the `clear` in `dispose`. Leave
   `remotes`, `remoteFor`, and the `open.has(key)` guard in `prune` exactly as they are. Read the file
   again to confirm no `remoteKeys` reference remains and it stays under 200 lines. Run
   `npm --silent run check:diff -- --quiet`.

## User interface

1. No surface changes. Remote Memory tabs keep their usual grid, pager, console, and export controls.
2. Closing one of two same-store remote tabs still leaves the other showing its own view and sends its
   subsequent requests to its own process.

## Tests

- No new tests. The fix removes an unread field and changes no behavior.
- Run `src/plugins/sql/open-tab.test.ts` and `src/plugins/sql/request.test.ts` unchanged; their
  interleaved-read and prune cases tie to requirements 4 and 5 and pin the preserved behaviors above.
- Run `npm --silent run check:diff -- --quiet` after the implementation step; all must pass.

## Out of scope

- Changing which tab is authoritative, how a remote key is composed, or how `prune` decides a tab is
  closed.
- Changing behavior described in `product/specs/sql-database.md`, editing help pages, or writing user
  or developer documentation.
- Removing `remotes`, `rememberRemote`, or `remoteFor`; those remain the single identity path.

## Verification

- Run `npm --silent run check:diff -- --quiet` after the change; every run must be green.
- Read `src/plugins/sql/tabs.ts` and confirm `remoteKeys` appears nowhere, `remotes` is the only
  per-key store, and `prune` still deletes only keys absent from the live set. Open two remote memory
  stores with one store id from different processes, set a different view in each, close one, and
  confirm the survivor keeps its view and its next request names its own process; reopening the closed
  one makes a fresh tab.
