# Move the SQL and conversations plugins onto the host's per-tab close notification

**Complexity: 5/10** — ~20 added lines, 6 files, 6 requirements (p=5.38)

## Goal

The host already tells an active plugin when one of its tabs closes, through the optional `tabClosed(instanceKey)` activation hook, and the diff plugin uses it to drop its per-tab state at close time. The SQL and conversations plugins still prune their per-tab state by reconstructing the open-tab set — SQL on every `databases` notification and again before opening a tab, conversations on every notification — so cleanup depends on notification traffic arriving while another tab is still open. Moving both plugins onto `tabClosed` deletes that reconstruction, makes a closed tab's payload, paths, remote target and draft structurally unresurrectable, and completes the migration the hook's own change explicitly deferred for these two plugins.

## Requirements

1. When the host reports a SQL tab closed, the SQL plugin forgets that key's payload, remembered export paths and remote target, so opening the same database, file path or remote store again reads its schema afresh and nothing from the closed tab — its waiting request or its exports — comes back.
2. Forgetting one closed SQL key leaves every other key's payload, paths and remote target untouched, including a second remote tab naming the same store from a different process.
3. When the host reports a conversation tab closed, the conversations plugin forgets that key's retained initial draft and forwarded flag, so reopening the same conversation does not bring its discarded selection back, while another open conversation's draft survives untouched.
4. No SQL or conversations route reconstructs the open-tab set to learn that a tab closed: the notification-time prune, the pre-open prune and the notification-time sweep are deleted, and `SqlTabs.prune` with them.
5. `tabClosed` for a key the plugin never kept state for — including the conversations list tab — is a no-op.
6. Disposing either plugin still clears every key it kept.

## Design decisions

- Add `forget(key)` to `SqlTabs`, deleting the key from `payloads`, `paths` and `remotes`, and to `ConversationTabs`, deleting it from `drafts` and `forwarded`, following `DiffSession.tabClosed` in the diff plugin. Both deletions are unconditional map/set deletes, so an unknown key is a no-op by construction (Requirements 2, 3 and 5).
- Wire `tabClosed(instanceKey)` in `src/plugins/sql/activate.ts` and `src/plugins/conversations/activate.ts` beside `dispose`, closing over the same `tabs` object every other handler uses, exactly as the diff activation wires its session.
- Delete the three pruning sites the proposal names and `SqlTabs.prune` itself, whose only production callers those sites are; leaving the method behind would keep a second, test-only route to the same state. The two test call sites move to `forget`.
- Remove `ownTabKeys` from the SQL manifest's declared capabilities: its sole SQL caller was the deleted pre-open prune, the tab-plugin rules allow declaring only capabilities used, and the capability itself stays published for any plugin that supplies no `tabClosed` handler. The diff manifest's declaration is a different plugin's business and stays untouched.
- Keep `ConversationTabs.update`'s signature and its loop over the notified keys; only the open-set sweep at its top goes. Keep `ConversationTabs.open` deleting any retained draft when its factory runs, so reopening a conversation through the list or a title match still discards an unconsumed draft even on a route that never closed a tab.
- Change no spec or documentation text: `product/specs/sql-database.md` already states that a closed SQL tab starts over and that closing one remote tab leaves the other's untouched, `product/specs/conversations.md` already states that a closed conversation's selection does not come back on reopening, and `product/specs/tab-plugins.md` already states the `tabClosed` contract this migration adopts. This change alters only the mechanism, not any behavior those pages describe.

## Preserved behavior

1. A still-open SQL tab reopened by name or path keeps its payload — filters, page and exports — and reads nothing again; the regression to avoid is a live tab being reset because its key was forgotten. Representative test: `focuses the tab that is already open without re-reading or resetting it` in `src/plugins/sql/activate.test.ts`.
2. Two remote SQL tabs naming one store from different processes keep separate payloads, pending requests and targets when no tab has closed; the regression to avoid is one process's request answering the other's tab. Representative test: `keeps interleaved reads from two processes naming one store on their own tabs` in `src/plugins/sql/open-tab.test.ts`.
3. A conversation's retained selection survives notifications while its tab is open, rides the first send as context exactly once, and stays in the payload afterwards; the regression to avoid is the draft vanishing on an ordinary refresh. Representative test: `carries the pending draft as context on the first send and keeps it afterwards` in `src/plugins/conversations/activate.test.ts`.
4. Opening a conversation whose tab is already open only focuses it and keeps its draft; the regression to avoid is refocusing discarding an unconsumed selection. Representative test: `retains the draft when opening only focuses its existing tab` in `src/plugins/conversations/activate.test.ts`.
5. The host delivers `tabClosed` exactly once per close to an active plugin that supplies the hook, and never activates a plugin to do so; the regression to avoid is either plugin being told about a close that is not its own tab's. Representative test: `receives tabClosed once with the instance key of the tab that closed` in `src/plugins/host.test.ts`.
6. Disposing the conversations plugin releases every retained draft, idempotently; the regression to avoid is a disposed activation republishing a draft on a later notification. Representative test: `releases every pending draft on idempotent plugin disposal` in `src/plugins/conversations/activate.test.ts`.

## Assumptions

1. The host resolves the closing tab's plugin and instance key from the tab record and delivers only to an active activation supplying the hook, at `src/plugins/tab-closed.ts:30` (`plugin.instanceKey`) and `src/plugins/tab-closed.ts:34` (`resolved.state !== 'active'`), so a key the SQL or conversations plugin kept is exactly the key it is handed.
2. Delivery starts the hook synchronously: the guarded call runs the handler inside an async wrapper at `src/plugins/guard.ts:48`, which executes a synchronous body before returning, and both new hooks are synchronous map deletions, so a key is forgotten before the close walk returns and before any reopen of the same key.
3. Every SQL key in the three maps is an instance key: local tabs open under `instanceKeyFor(database)` at `src/plugins/sql/tabs.ts:59`, remote tabs under `remoteInstanceKey(session, process, store)` at `src/plugins/sql/tabs.ts:67`, both passed to `openOrFocusTab` at `src/plugins/sql/open-tab.ts:36`, and intents resolve their key from the answering tab's `instanceKey` at `src/plugins/sql/intents.ts:63`.
4. A remote SQL target is remembered under that same remote key at `src/plugins/sql/open-tab.ts:51`, before the tab opens, so forgetting the key on close also forgets the target a stale entry would otherwise keep answering for.
5. Every conversations draft is keyed by the conversation id the tab was opened under: `create` opens the tab under its minted id and records the draft under it at `src/plugins/conversations/tabs.ts:27`, and `open` deletes draft and forwarded flag under the same id at `src/plugins/conversations/tabs.ts:42`. The list tab's key `conversations` at `src/plugins/conversations/activate.ts:24` never carries a draft.
6. `SqlTabs.prune` at `src/plugins/sql/tabs.ts:131` has exactly two production callers — the notification at `src/plugins/sql/activate.ts:42` and the pre-open prune at `src/plugins/sql/open-tab.ts:39` — plus two test call sites, so deleting the method touches no other route.
7. The diff migration is the settled precedent: `DiffSession.tabClosed` at `src/plugins/diff/session.ts:149` disposes and deletes by key, wired at `src/plugins/diff/activate.ts:209`, and its completed plan at `product/plans/complete/notify-tab-plugins-when-their-tab-closes.md:78` left SQL and conversations as explicit follow-ups to migrate onto the hook.

## Existing functionality

1. `deliverTabClosed` in `src/plugins/tab-closed.ts:22` carries the whole delivery contract — never activate, active-and-hooked only, failures disable only that plugin — so both migrations reuse it unchanged.
2. `DiffSession.tabClosed` in `src/plugins/diff/session.ts:149` and its wiring in `src/plugins/diff/activate.ts:209` are the proven consumer pattern the two `forget` wirings follow.
3. The host delivery cases in `src/plugins/host.test.ts:681` already pin exactly-once delivery, failure containment and the no-activation rule, so no host test changes are needed.
4. `SqlTabs.dispose` at `src/plugins/sql/tabs.ts:145` and `ConversationTabs.dispose` at `src/plugins/conversations/tabs.ts:76` already clear every map; both stay as the plugin-lifetime teardown beside the new per-key `forget`.

## Implementation steps

1. In `src/plugins/sql/tabs.ts`, add `forget(key)` deleting the key from `payloads`, `paths` and `remotes`, delete `prune`, and rewrite the `SqlTabs` class comment that currently explains the notification prune to say the host reports each close through the activation's `tabClosed`. In `src/plugins/conversations/tabs.ts`, add `forget(key)` deleting the key from `drafts` and `forwarded`, and delete the open-set sweep at the top of `update`, keeping its signature and its loop over the notified keys. Build with `$janissary/scripts/run.mjs check-diff`.
2. In `src/plugins/sql/activate.ts`, delete the notification-time `tabs.prune(event.tabs)` and wire `tabClosed(instanceKey)` to `tabs.forget(instanceKey)` beside `dispose`. In `src/plugins/sql/open-tab.ts`, delete the pre-open prune and its resurrection comment. In `src/plugins/sql/manifest.ts`, remove `'ownTabKeys'` from the declared capabilities. In `src/plugins/conversations/activate.ts`, wire `tabClosed(instanceKey)` to `tabs.forget(instanceKey)` beside `dispose`. Build with `$janissary/scripts/run.mjs check-diff`.
3. Update the tests to close tabs the way the host now closes them: in `src/plugins/sql/activate.test.ts` the fake's `close` additionally delivers `activation.tabClosed` for the key and its capabilities fake drops `ownTabKeys`; in `src/plugins/sql/open-tab.test.ts` the remote-close case calls `fixture.tabs.forget(secondKey)` instead of `prune([firstKey])`, asserts the closed key's remembered export path is gone while the survivor's remains, and its fake drops `ownTabKeys`; in `src/plugins/sql/request.test.ts` the after-prune case calls `tabs.forget(second)`; in `src/plugins/conversations/activate.test.ts` the close-then-reopen cases deliver `plugin.tabClosed` for the closed key before removing it from the live set, and the notification-prune case is rewritten to assert the closed tab's draft is gone on reopen while the open tab's survives a notification. Build with `$janissary/scripts/run.mjs check-diff`.
4. Confirm by reading `product/specs/sql-database.md`, `product/specs/conversations.md` and `product/specs/tab-plugins.md` that every behavior above is already stated there and no sentence describes the deleted pruning, so no spec, `help/` or user-documentation edit is made. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/plugins/sql/activate.test.ts` (updated fake, existing case): `starts a closed tab over when its database is opened again` now closes through the fake's `tabClosed` delivery and still asserts a second schema read and a fresh empty payload on reopen. Requirement 1. Against the current code this fails because no `tabClosed` exists to forget the payload, so the reopen would refocus the kept payload and issue no schema read.
- `src/plugins/sql/open-tab.test.ts` (updated case): `releases only the closed tab and leaves the other tab's target intact` forgets the second remote key, asserts the first tab's pending request, payload object and remote target survive, asserts the second key's payload, remote target and remembered export path are gone, and asserts reopening the second store re-reads its schema against its own target. Requirements 1 and 2.
- `src/plugins/sql/request.test.ts` (updated case): the after-close case forgets the second key and still asserts the surviving tab's pending request and remote target, and that a follow-up request targets the survivor's process. Requirement 2.
- `src/plugins/sql/activate.test.ts` and `src/plugins/sql/open-tab.test.ts` otherwise pass unchanged, pinning still-open refocus, path and title handling, relative paths and remote keying. Requirements 1 and 2.
- `src/plugins/conversations/activate.test.ts` (updated cases): `discards an unconsumed draft when a closed tab reopens` delivers `tabClosed` on close for both the list and command routes and still asserts no `draftQuery` returns; the rewritten close case creates two drafts, reports the first tab closed, notifies with only the second open, then reopens the first by notification and asserts its draft is gone while the second's survives. Requirements 3 and 5. Against the current code the rewritten case fails because nothing forgets the draft at close, so the reopened tab would republish it.
- `src/plugins/conversations/activate.test.ts` otherwise passes unchanged, pinning draft survival across notifications, first-send context, focus-without-discard and disposal. Requirements 3, 5 and 6.
- `src/plugins/host.test.ts` passes unchanged, pinning the delivery contract both migrations rely on. Assumption 1.

## Out of scope

- Removing the `ownTabKeys` capability from the published contract, or the diff plugin's unused declaration of it; the capability remains for plugins that supply no `tabClosed` handler.
- Any change to host delivery in `src/plugins/tab-closed.ts`, the close walk, or `dispose` semantics in either plugin.
- Changing `ConversationTabs.update`'s signature, the notification loops in either `activate.ts`, or `ConversationTabs.open`'s delete-on-open.
- Migrating any other plugin that reconstructs open-tab sets; only the SQL and conversations plugins are named here.

## Verification

Run `$janissary/scripts/run.mjs check-diff` after each step and confirm it is clean, then run the pinned suites directly with `npx vitest run src/plugins/sql/activate.test.ts src/plugins/sql/open-tab.test.ts src/plugins/sql/request.test.ts src/plugins/conversations/activate.test.ts src/plugins/host.test.ts` and confirm every suite passes. The concrete check behind the suites: open a SQL tab, close it, open the same database again and confirm the schema is read afresh with no grid, page or export revived; create a conversation from selected text, close its tab unsent, reopen the conversation and confirm the selection is gone while a second open conversation keeps its own. The visible failures this guards against are a closed tab's payload, pending request, export path, remote target or draft resurrected under a reopened key, and a surviving tab losing its state when its neighbour closes.
