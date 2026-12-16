# Hide a detached tab's child rows in the sessions tab

**Complexity: 3/10** — ~10 added lines across 2 production files for 8 requirements (p=4.78).

## Goal

When a remote parent tab with delegated child tabs is detached, the sessions tab shows a detached row for the parent and, today, rows for the children too. The children are not sessions of their own: they ride the parent's connection, they come back on their own when the parent is reattached, and while the parent is parked they only clutter the list — currently as extra rows even carrying the parent's name. This plan makes a detached session list its launching tab alone, while a live session keeps showing its child tabs as indented child rows.

## Requirements

1. A detached session whose record holds child harness processes shows no row for any of them while detached. Quoted from the issue: "when a tab is detached the tab's child tabs should not be show as rows in the sessions tab."
2. The launching tab's detached row stays, with the actions it carries today: attach and terminate, plus forget once an attempt has failed. Quoted from the issue's second clause, the parent is the thing that is reattached, so its row is the one that remains pressable while parked.
3. A detached session's joined shell processes keep their rows exactly as today, because a shell tab is restored from the record on attach and its row is how the user sees it will come back.
4. The record written for a live channel names each harness process by its own tab's label — a delegated child's process by the child's label, not by the launching tab's — so a child's identity is not collapsed onto the parent's name.
5. While the session is live, the child tab still appears as an indented child row under the launching row, exactly as joined rows appear today. Quoted from the issue: "When the parent is reattached, the child row should be added as child rows in the session tab."
6. Reattaching a detached parent brings the child tab back through the existing far-side inventory reconciliation, with no change to the attach path needing the child's record process to rebuild the launching tab.
7. A record written before this fix, in which a child harness process carries the launching label a second time, still shows only one harness row while detached rather than a duplicate named for the parent.
8. A grandchild — a child of a child tab — is hidden while detached by the same rule as a child, and likewise returns as a child row on reattach.

## Design decisions

- The server composes the rows and the client only renders them, so the hiding happens in the server's row composition for detached records, never in the web list.
- The record itself stays a faithful description of what the channel spawned, child processes included and now correctly labelled; only the detached list omits them. That keeps `recordForProcess` able to resolve a parked child's label to its session and process for `harness capture <name>`, instead of deleting the child from the record to hide it.
- Only harness processes are hidden while detached. A child tab is a harness tab projected over its caller's channel, while a joined shell is rebuilt from the record on attach, so hiding shells would remove a row the user relies on and that existing behaviour pins.
- Live rows are untouched: a child tab's live row comes from the channel's member tabs, not from the record, so the same child that is hidden while parked reappears as a child row the moment the parent is back.

## Preserved behavior

1. A live channel's joined rows are indented under the launching row with focus and close and never detach — the regression to avoid is the child row losing its joined treatment while live. Representative test: `offers focus and close on a joined row, never detach` in `src/sessions/rows.test.ts`.
2. A detached launching row offers attach and terminate, and earns forget after a failure — the regression to avoid is the parked parent losing the row the issue keeps. Representative test: `offers attach and end on the launching row` in `src/sessions/rows.test.ts`.
3. A detached shell process still lists as a shell row — the regression to avoid is the harness filter taking joined shells with it. Representative test: `lists a detached shell with kind shell` in `src/sessions/rows.test.ts`.
4. A persisted process label still resolves through its record and process entry — the regression to avoid is a child's corrected label breaking the lookup the parked capture path uses. Representative test: `finds the record and process entry naming a persisted process label` in `src/sessions/manager.test.ts`.
5. Children are restored from the attach inventory with no duplicates on a second attach — the regression to avoid is reattach losing or doubling the child tabs whose rows return. Representative test: `restores two children from the Attach inventory and creates no duplicates on a second attach` in `src/remote/attach.test.ts`.

## Assumptions

1. Every harness process in a live channel's record is currently labelled with the launching tab: `src/sessions/snapshot.ts:85` reads `label: launchLabel` in the harness branch of `processOf`, whatever tab the process belongs to.
2. A projected child's spawn state does carry its own tab label: `src/pseudoterminal-manager.ts:122` registers the remote PTY with `agentName: label`, and `src/remote/pty-session.ts:135` sends that `agentName` on the spawn frame the channel records.
3. A child tab rides its caller's entry, so its live row is a channel member: `src/remote/child-tabs.ts:118` calls `managers.remote.attach(label, placement.label)`, and `src/sessions/snapshot.ts:46` builds members from the entry's labels with the launch label first.
4. Reattach re-projects children from the far side's answer, not from the record: `src/remote/entry-factory.ts:149` calls `reconcileChildren` on every `session-state-result`, and `src/remote/child-tabs.ts:58` creates the projected tab for each inventoried run still running.
5. Shells, unlike child harnesses, are rebuilt from the record on attach: `src/sessions/restore-tabs.ts:36` looks each far-side shell process up in `record.processes` by id and kind.
6. Detached rows today come from every non-agent record process: `src/sessions/rows.ts:157` maps `record.processes.filter((process) => process.kind !== 'agent')` with no per-kind distinction beyond the name.

## Existing functionality

1. `detachedRows` in `src/sessions/rows.ts:155` composes one detached group from a record — the filter that omits child harness processes belongs here, beside the existing agent filter.
2. `processOf` and `recordOf` in `src/sessions/snapshot.ts:77` build the record's processes from the channel's spawned processes — the corrected label for a harness process belongs here, where the spawn state's `agentName` is already in hand.
3. `recordForProcess` in `src/sessions/manager.ts:141` resolves a persisted label to its record and process — it reads `process.label`, so naming a child process by its own label makes the parked-child lookup work without touching this code.
4. `harnessNameOf` and `spawnIdOf` in `src/sessions/attach.ts:66` find the launching harness by matching `process.label === record.launchLabel` — the parent's process keeps that label under the correction, so the attach rebuild is unaffected.

## Implementation steps

Step 1 — label harness processes by their own tab. In `processOf` (`src/sessions/snapshot.ts`), the harness branch names the process `state.agentName ?? launchLabel` instead of always `launchLabel`, and the comment above `processOf` is updated to say a harness process is its owning tab — the launching tab for the channel's own harness, the child tab for a projected child riding the channel. Nothing else in `recordOf` changes: the processes still come from the channel's spawned processes in spawn order. Build command: `$janissary/scripts/run.mjs check-diff`.

Step 2 — omit child harness processes from detached rows. In `detachedRows` (`src/sessions/rows.ts`), exclude a harness process that is not the launching row's process: one whose label is not the record's `launchLabel`, and — for records written before Step 1 — a second harness process repeating the `launchLabel` after the first. Shell processes and the existing agent exclusion are unchanged, as are the actions each surviving row carries. If the added lines would carry the file over the 200-line limit, extract the selection into a small helper in the same module rather than compacting. Build command: `$janissary/scripts/run.mjs check-diff`.

Step 3 — pin the behaviour with tests (see Tests), then update the spec and user documentation (see Verification). Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Placement: the sessions list keeps its table and docked renderings and its grouping. A detached session's group shrinks to its launching row, plus any joined shell rows it already had; no child harness row appears between them while parked.
2. Live state: an attached parent keeps its child tabs as indented joined rows directly under the launching row, in the channel's existing member order — the visible change is only that those rows are absent while the parent reads `detached` and present again once it reads `active`.
3. Interaction: pressing attach on the launching row still brings back the whole session, children included, because one connection serves them all; there is no per-child control to lose while detached, since a hidden row offered attach alone.
4. Accessibility and states: no new control, label, or state word is introduced; the detached row's existing plug, state word, actions, and failure text are unchanged.

## Tests

1. `src/sessions/rows.test.ts`, in the detached-records group: a record holding a launching harness process, a child harness process labelled with the child's own label, and a grandchild harness process composes only the launching row — requirements 1 and 8. This fails on the old code, which emits one row per process.
2. Same file: a legacy record holding two harness processes both labelled with the launch label composes one harness row — requirement 7.
3. Same file: the record from case 1 plus a shell process still composes the shell's joined row beside the launching row — requirement 3, the boundary the harness filter must not cross.
4. `src/sessions/snapshot.test.ts`, in the record group: a channel whose spawned processes are the launching harness (`agentName` equal to the launch label) and a child harness (`agentName` equal to the child's label) records them under those two labels respectively — requirement 4. This fails on the old code, which labels both with the launch label.
5. `src/sessions/rows.test.ts`, in the live-channels group: a channel member that is a child harness tab composes as a joined row under the launching row with focus and close — requirement 5, pinning that live child rows survive the detached filter.
6. Existing tests named under Preserved behavior keep passing unchanged: live joined rows, detached launching-row actions, detached shell rows, persisted-label resolution, and child restoration from the attach inventory — requirements 2, 3, 5, and 6.

## Out of scope

- Any client change: the list renders what the server composes, and the fix is complete in the composition.
- Hiding joined shell rows while detached, or changing what a detached row offers: shells keep their rows and every row keeps its actions.
- The attach and restore paths: children already return through the far side's inventory on reattach, and the launching harness is still found by its label.
- Rewriting records already on disk: the legacy duplicate is handled at composition, and the next mirror of a live channel rewrites the labels correctly.
- Terminated rows, which are built from a single process and never carried children.

## Verification

1. `$janissary/scripts/run.mjs check-diff` after each implementation step, and again after the tests: lint, typecheck, and the related tests for the changed paths must pass.
2. Spec: `product/specs/sessions-tab.md` § "What is listed" stops claiming one row per process for a parked session and says a parked session lists its launching tab (and any joined shells) while its child tabs return as indented rows once it is reattached. Reading the section after the edit must show no remaining claim that every still-running process gets a detached row.
3. Documentation: `documentation/user-documentation/tab-types/sessions.md` § "What's in the list" carries the same one-row-per-process claim for detached sessions and gains the same exception for child tabs. Reading it after the edit must match the spec.
4. Manual check: in a scratch instance, launch a remote harness tab, delegate a child tab under it, and confirm the sessions list shows the child as an indented row under the parent. Detach the parent and confirm only the parent's detached row remains. Attach again and confirm the child tab and its indented row are back. The visible failures this guards against are a child row, or a second row named for the parent, while detached, and a missing child row while live.
