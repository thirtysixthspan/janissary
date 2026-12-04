# Keep same-store remote SQL tabs on their own keys

**Complexity: 5/10** — ~35 added lines, 5 production files, 7 requirements and 6 test scenarios (p=5.33).

## Goal

Two remote memory tabs opened from different processes can name the same store id. Today the plugin
keeps one store-to-key mapping and `apply` derives the tab key from the store name, so the second tab
overwrites the first mapping: later reads, writes and updates go to whichever tab was recorded last,
and closing that tab erases the mapping the other tab still needs. Each remote tab must keep its own
payload, pending request, and remote target, addressed by the full session-and-process-and-store key
it was opened with.

## Requirements

1. "replace the single `remoteKeys` store-to-key entry with a lookup that retains every remote tab keyed by the full `remoteInstanceKey` triple".
2. "make `prune` drop only the entry for the key actually closing rather than every tab sharing that store".
3. "carry the owning tab key into `apply` from the tab the intent was invoked on".
4. "so `apply` and `dispatch` never derive a remote tab key from the store name alone".
5. "keep `remoteInstanceKey` in `src/plugins/sql/open-tab.ts` as the single identity source".
6. "Add tests in `src/plugins/sql/open-tab.test.ts` and `src/plugins/sql/request.test.ts` where two tabs with the same store but different processes issue interleaved reads and one is closed, asserting each tab keeps its own payload, request id and remote target".
7. "The path-backed key and one-tab reopen tests in `src/plugins/sql/open-tab.test.ts` must keep passing unchanged".

## Design decisions

- `SqlTabs` keeps the full remote key for every remembered remote tab and drops exactly one on prune;
  the store name is no longer an index for a tab at all.
- The owning key reaches `apply` as an explicit argument. The host resolves the answering tab for an
  intent, so `capabilities.originTab()` is the source; `TabPluginIntent.tab` cannot be used because it
  is the display label (`sql`, `sql-2`) while `updateTab` is addressed by instance key.
- `TabPluginOriginTab` gains an optional `instanceKey` copied from the answering tab's plugin record,
  so a plugin whose host named an answering tab can address that tab without a new capability.
- `apply` keeps a `instanceKeyFor(database)` fallback only for a local tab or a fixture with no
  answering tab; a remote tab's key always comes from the host-resolved tab identity.
- `remoteInstanceKey` stays the only place a remote key is composed, in the opener that already uses
  it; no key is rebuilt from a target object elsewhere.
- The spec gains one sentence about two same-store remote tabs staying separate; no command, flag, or
  key binding changes, so no help page is touched.

## Preserved behavior

1. A path-backed tab is still keyed by its absolute path and a second open of the same path focuses
   the one tab with its payload intact. `focuses one tab for the same path twice and keeps the payload it had` must keep passing unchanged; a regression would reset the user's view.
2. Reopening one remote store from the same harness focuses its one tab and keeps its payload.
   `focuses one tab and keeps its payload for the same session and process` must keep passing unchanged; a regression would lose filters or re-read the schema.
3. Two different processes on one host naming the same store still get two distinct tabs.
   `keeps two different processes on one host in separate tabs` must keep passing; a regression would
   merge two live stores into one view.
4. A local tab's request is still recorded under `sqlite:<name>` and sent without a remote target.
   `records the pending request in the mirror before sending it` must keep passing; a regression
   would change every local SQL tab's request order.

## Assumptions

1. `src/plugins/sql/tabs.ts:67` (`remoteInstanceKey`) is the only composer of a remote tab key, and
   `src/plugins/sql/open-tab.ts:36` uses it for every remote tab it opens.
2. `src/plugins/sql/tabs.ts:128` (`this.remoteKeys.set(target.store, key)`) is the single store-name
   index; `src/plugins/sql/request.ts:32` (`tabs.keyFor(change.payload.database)`) is its only reader.
3. `src/plugins/api.ts:383` (`type TabPluginIntent = { tab: string; … }`) carries the tab label, which
   `web/src/plugins/plugin-client-capabilities.ts:58` sends as `tab: label`.
4. `src/tab/creators.ts:31` (`uniquePluginLabel(tabs, labelPrefix)`) mints labels such as `sql-2`, so
   the label is not the instance key `updateTab` addresses.
5. `src/plugins/requests.ts:70` passes the intent's tab label as `answeringLabel`, and
   `src/plugins/line-capabilities.ts:42` resolves `originTab()` against that answering tab.
6. `src/plugins/sql/manifest.ts:32` already declares `originTab`, so no capability declaration needs
   to change.
7. `src/plugins/sql/request.ts:135` (`tabs.remoteFor(key)`) already binds the full target into a
   remote action from the tab key, so no remote target has to be threaded separately.

## Existing functionality

1. `src/plugins/sql/tabs.ts:67` `remoteInstanceKey` already produces the full session/process/store
   key; the fix keeps it as the identity source.
2. `src/plugins/sql/tabs.ts:126` `rememberRemote` and `remoteFor` already pair a key with its target.
3. `src/plugins/sql/request.ts:124` `dispatch` already turns the key's remote target into a bound
   action with a correlation id.
4. `src/plugins/sql/open-tab.ts:39` `tabs.prune(capabilities.ownTabKeys())` already supplies the live
   key set on every open and notification.
5. `src/plugins/define-intents.ts:32` `defineIntents` already guards every intent before its handler
   runs, so the key change needs no new validation.

## Implementation steps

1. In `src/plugins/api-origin-tab.ts`, add an optional `instanceKey` field to `TabPluginOriginTab`,
   and in `src/plugins/line-capabilities.ts` populate it from `tab.plugin.instanceKey` when the
   answering tab is one of this plugin's tabs. Leave every other field and resolution rule as they
   are. Run `npm --silent run check:diff -- --quiet`.
2. In `src/plugins/sql/request.ts`, give `apply` an explicit tab key argument and use it for the
   mirror write, `updateTab`, and `dispatch` instead of consulting the store-name index. In
   `src/plugins/sql/intents.ts`, add one helper that reads the key from `capabilities.originTab()?.instanceKey`
   with the local `instanceKeyFor` fallback, and pass that key from every intent that calls `apply`.
   Keep `keyFor` in place for this checkpoint so the tree stays green. Run
   `npm --silent run check:diff -- --quiet`.
3. In `src/plugins/sql/tabs.ts`, replace the `remoteKeys` store-to-key map with a set of full remote
   keys, add a key to it in `rememberRemote`, remove only the closing key in `prune`, remove the
   unused `keyFor`, and clear the set in `dispose`. Keep `remotes` itself keyed by the full key. Run
   `npm --silent run check:diff -- --quiet`.
4. Read the four changed source files and the two capability-contract files, confirm none crosses the
   200-line `max-lines` limit, and extract a focused module instead of compacting any file that does.
   Run `npm --silent run check:diff -- --quiet`.

## User interface

1. No new surface or control. Two remote Memory tabs for one store id on different processes show
   their own grids and keep their own filters, pages, and pending requests.
2. Closing one of those tabs leaves the other tab's view and requests untouched; the closed tab's
   pending work is released.
3. A single remote tab and a path-backed tab keep exactly the appearance and reopen behavior they
   have today.

## Tests

- Extend `src/plugins/sql/open-tab.test.ts` with interleaved opens of the same store from two
  processes: open both, apply a change to each through its own key, assert each tab's payload and
  pending request id stay with it and each topic action carries that tab's process; then prune one
  key and assert the other tab's payload, pending request and remote target survive.
- Extend `src/plugins/sql/request.test.ts` with the same collision at the `apply` layer: two remote
  tabs keyed by `remoteInstanceKey`, interleaved `apply` calls, assertions on each mirror payload,
  request id, and `topicAction`'s `remote` field, and a prune of one key. Pass the explicit key at
  every existing `apply` call so the local cases keep their original assertions.
- Add one case in `src/plugins/sql/request.test.ts` that invokes an intent through `intentsFor` with
  an `originTab()` answer carrying a full instance key, and asserts that `updateTab` receives that
  key rather than one derived from the store name. This ties to requirement 3.
- Preserved behavior is pinned by the four tests named in `Preserved behavior`; run them unchanged.
- Run `npm --silent run check:diff -- --quiet` after writing the tests; all must pass.

## Out of scope

- Transferring remote export artifacts or result files, and adding per-request deadlines; subplan 6
  owns those.
- Changing the remote protocol, the `sql-request` frame shapes, or the store identity minted at launch.
- Changing how a path-backed tab is keyed, or how reopening one remote store focuses its one tab.
- Adding help or user/developer documentation pages; no command, flag, or key binding changes.

## Verification

- Run `npm --silent run check:diff -- --quiet` after each implementation step and after the tests;
  every run must be green.
- With two remote harnesses on one host whose memory stores share an id, open both SQL tabs, set a
  different filter in each, close the first, and confirm the second still shows its own filter and
  its next page request names the second process. Reopening the first makes a fresh tab.
