# Show the launch role in a harness tab's metadata bar before model and effort

**Complexity: 6/10** — ~70 added production lines across 21 files and 6 requirements (p=6.15)

## Goal

When a harness tab was launched with a role (`harness --role <name>`, the New harness dialog's Role selector, or a delegated harness-tool launch naming a `role`), its metadata bar should show that role as a chip before the model chip, followed by the effort chip. The model and effort shown are the serving role entry's, so the row reads working directory, role, model, effort, then flags. A harness launched by naming a harness directly shows no role chip and its row is unchanged.

## Requirements

1. An interactively role-launched harness tab (typed `harness --role <name>` or the dialog's role form, including an `on <address>` attempt tab created on this host) shows a role chip ahead of its model and effort chips in the metadata bar, displaying the role value verbatim with a `Role: <value>` tooltip.
2. On a role-launched tab, the model and effort chips show the values of the role entry serving that attempt tab; when a walk advances to a later entry, the new attempt tab shows that entry's model and effort with the same role chip.
3. A locally delegated role launch's child tab (the harness tool's `launch` with a `role`, run on this host) shows the role chip before the model and effort chips on the first attempt and on every advanced attempt.
4. A remotely delegated role launch's projected child tab shows the role chip before the model and effort chips, both when the projection is created from the far side's child-created announcement and when it is rebuilt from the Attach inventory on reconcile.
5. The role shown is the role's stored (canonical) spelling from the resolved snapshot, not the casing or surrounding whitespace of the name as typed or supplied by the caller.
6. A harness launched without a role — an explicit harness/model/effort launch, local or delegated — shows no role chip, and its metadata row is exactly as before.

## Design decisions

- Carry the role beside model and effort through the existing launch plumbing rather than deriving it at render time: `role` joins `model` and `effort` on `HarnessLaunch`, `SpawnTabOptions`, and `HarnessView`, and the tab spawn stamps it onto the harness view exactly as it stamps model and effort.
- Source the role from the resolved snapshot's canonical name at each launch boundary — the interactive walker's `role`, the delegated snapshot's `name`, and the run record's walker role on advances — never from the raw typed or caller-supplied name.
- Extend `buildRoleAttemptLaunch` with the walk's role so each attempt launch carries it beside the entry's model and effort; the manager's ordinary `open` then needs no role-specific branch.
- For a local delegated launch, derive the role in `localLaunchOptionsFor` from the snapshot on the first attempt and from the record's walker role on an advance, where no snapshot travels.
- For a remote delegated launch, carry the role the way model and effort already cross: as an optional field on the child-created frame and on the session-state process description, following the established precedent that such optional fields extend the protocol note without moving the version constant. On the far side the role rides the delegated child's identity beside the spawn, sourced from the record's walker role at spawn time.
- Render the role with the existing `MetaChip` in `HarnessTabMeta`, ahead of the model chip, and pass it from `HarnessTab` only, so shell and ssh tabs keep their current rows.
- Add no environment variable and no identity field for the role: nothing downstream reads it, and the harness process itself does not need it.

## Preserved behavior

1. Explicit launches keep the exact chip order model-then-effort between the working directory and the flags, with no role chip: the representative test is `renders model and effort chips in order between the cwd and the flags` in `web/src/harness/HarnessTab.test.tsx`, which must keep passing unchanged for a role-less harness.
2. The interactive role walk's attempt opening, advancement, commit, and prompt withholding are unchanged; only the attempt launch gains a display field: the representative test is `closes a sign-in attempt with no prompt ever scheduled to it, opens the next entry, and commits on busy after the prompt` in `src/harness/manager.test.ts`.
3. Delegated role admission still snapshots entries beside the launch and keeps the snapshot out of the retry fingerprint: the representative test is `hands the role snapshot to startRun only on the new-record path and never fingerprints it` in `src/harness/delegation/run.test.ts`.
4. A child-created frame carrying no model, effort, or role still decodes exactly as before, since the new field is optional: the representative tests are the child-created round-trip and malformed-frame cases in `src/remote/protocol.test.ts`.
5. Role-walk exhaustion text and attempt ledger entries are unchanged: the representative tests are the `formatRoleExhaustion` cases in `src/harness/delegation/role-walk.test.ts`.

## Assumptions

1. `HarnessView` carries the launch's model and effort and nothing about a role: `src/tab/types.ts:69` — `destination?: string; model?: string; effort?: string;`.
2. An interactive role attempt's launch already merges the serving entry's model and effort: `src/harness/role-tab-attempt.ts:96` — `model: entry.model,`.
3. Role resolution matches case-insensitively and returns the stored spelling: `src/commands/roles.ts:53` — `return { name: matched.name, entries: matched.models };`.
4. The walker holds that canonical name for the life of the walk: `src/harness/delegation/role-walk.ts:63` — `role,`.
5. The delegated snapshot carries the same canonical name beside its entries: `src/harness/delegation/local-service.ts:13` — `const entry = snapshot.entries[0];` under a snapshot whose `name` field is the stored spelling.
6. Optional launch-metadata fields on the child-created frame and the session-state process already cross hosts without a protocol version move: `src/remote/protocol.ts:304` — `The child-created frame and a session-state-result process also carry the delegated`.
7. The metadata row draws model then effort through one chip component: `web/src/harness/HarnessTabMeta.tsx:72` — `{model !== undefined && <MetaChip label="Model" value={model} />}`.
8. Tab creation stamps the view from spawn options in one place: `src/harness/tab-spawn.ts:127` — `if (model !== undefined) harness.model = model;`.

## Existing functionality

1. The model/effort chip pair and its ordering in `HarnessTabMeta` (`web/src/harness/HarnessTabMeta.tsx:72`), reusable unchanged for a role chip placed ahead of the model chip.
2. The launch-to-tab stamping of model and effort in `newTab` (`src/harness/tab-spawn.ts:127`), reusable for the role field on the same view.
3. `buildRoleAttemptLaunch`'s merge of an entry's model and effort into the ordinary launch (`src/harness/role-tab-attempt.ts:93`), reusable for the walk's role.
4. `localLaunchOptionsFor`'s conversion of a snapshot's first entry into local launch options (`src/harness/delegation/local-service.ts:12`), reusable for the snapshot's name.
5. The child-created frame's optional model and effort, decoded in `decodeChildCreated` (`src/remote/frame/decode-child.ts:43`) and announced by the far-side attach bookkeeping (`src/remote/serve-delegation-attach.ts:131`), reusable for an optional role.
6. The projected tab's model/effort refresh and reconcile handling in `RemoteChildTabs` (`src/remote/child-tabs.ts:146` and `src/remote/child-tabs.ts:39`), reusable for the role.

## Implementation steps

Land in order, keeping each step green; run `npm --silent run check:diff -- --quiet` after every step and fix failures before moving on.

1. Add the optional `role` to `HarnessView` in `src/tab/types.ts`, to `HarnessLaunch` in `src/harness/command-parse.ts`, and to `SpawnTabOptions` in `src/harness/spawn-options.ts`, mirroring the model and effort fields and their comments.
2. Stamp it in `src/harness/tab-spawn.ts`'s `newTab` beside model and effort, and thread it through `HarnessManager.open` in `src/harness/manager.ts` from the launch into `spawnTab`, so ordinary, remote-retry, and delegated launches all carry it without new branches.
3. Extend `buildRoleAttemptLaunch` in `src/harness/role-tab-attempt.ts` to accept the walk's role and set it on the returned launch beside the entry's model and effort; pass `walk.walker.role` from `RoleTabWalkDriver.startAttempt` in `src/harness/role-tab-walk.ts`.
4. Add `role` to `LocalLaunchOptions` and `delegatedLaunch` in `src/harness/delegation/local-launch.ts`; derive it in `localLaunchOptionsFor` in `src/harness/delegation/local-service.ts` from the snapshot name on the first attempt and from the record's walker role on an advance; update the existing `localLaunchOptionsFor` expectations.
5. Carry the role across the remote wire following the model/effort precedent: add the optional field to `ChildCreatedFrame` and its decoder in `src/remote/frame/decode-child.ts`, to `RemoteProcessState` in `src/remote/protocol-frames.ts` and its decoder in `src/remote/frame/decode-sessions.ts`, and extend the protocol note in `src/remote/protocol.ts` without moving `REMOTE_PROTOCOL_VERSION`.
6. On the far side, add the role to the delegated child's identity in `src/remote/serve-processes-types.ts`, project it in `processStates` in `src/remote/serve-processes-reads.ts`, announce it from `RemoteChildAttach.announce` in `src/remote/serve-delegation-attach.ts`, and supply it in `RemoteRunLaunch.spawnChild` in `src/remote/serve-delegation-launch.ts` from the record's walker role, so every attempt of a role walk announces the same role.
7. On the near side, retain and refresh the role like model and effort: `RetainedChild` and its conversions in `src/remote/child-parentage.ts`, then `RemoteChildTabs` in `src/remote/child-tabs.ts` — the reconcile frame construction, the refresh that sets or deletes the field, and the spawn options for a new projected tab.
8. Render it: add the `role` property and chip ahead of the model chip in `web/src/harness/HarnessTabMeta.tsx`, and pass `harness.role` from `web/src/harness/HarnessTab.tsx`. No stylesheet change; the chip reuses `.tab-meta-chip` truncation and tooltip behavior.
9. Update `product/specs/harness.md`: the metadata-row chip paragraph gains the role chip ahead of model and effort for role-launched tabs, and the delegated-launch paragraph states that a role launch's child likewise shows the role.
10. Check `help/harness.md`, `help/commands.md`, and `documentation/user-documentation/` for any description of the metadata chips; update in place only where they already describe the changed behavior.

If any touched file crosses the 200-line code limit, extract a cohesive piece into a new focused module per the code guidelines rather than compacting.

## UI design

1. Harness tab metadata bar (`HarnessTabMeta`): the role chip sits immediately after the working directory (and after the remote host chip on a remote tab, which precedes the directory), ahead of the model chip, then effort, then the flag icons. It reuses `MetaChip` verbatim, so it truncates like the model and effort chips and its tooltip reads `Role: <value>` with accessible label `Role`. It appears only when the tab's harness view carries a role; otherwise the row is pixel-identical to today. No new surface, focus behavior, or key binding.

## Tests

- `web/src/harness/HarnessTabMeta.test.tsx`: a role prop renders one chip reading the role with a `Role: <value>` title ahead of the model and effort chips; omitting it renders none (extends the requirement-6 case beside `renders no model/effort chips when those props are omitted`).
- `web/src/harness/HarnessTab.test.tsx`: a harness view with role, model, and effort renders three chips in role-model-effort order between the cwd and the flags.
- `src/harness/role-tab-attempt.test.ts`: `buildRoleAttemptLaunch` carries the supplied role beside the entry's model and effort on the returned launch.
- `src/harness/manager.test.ts` (interactive role walk): the first attempt tab's harness view carries the stored role name and the first entry's model, and after an advance the new attempt tab carries the same role with the next entry's model (requirement 2).
- `src/harness/delegation/local-service.test.ts`: `localLaunchOptionsFor` with a snapshot yields the snapshot's canonical name as the role and ignores the raw supplied spelling; an explicit launch yields no role; an advance-style explicit entry launch with a walker role yields that role.
- `src/remote/protocol.test.ts`: a child-created frame carrying a role round-trips; an empty or non-string role is malformed, beside the existing model/effort cases; a session-state process carrying a role round-trips.
- `src/remote/attach.test.ts`: a projected tab created from a child-created frame with a role carries it on its harness view, a later frame without one clears it (refresh parity with model/effort), and a reconcile from a process state with a role projects the tab with the role.
- `src/remote/serve-mcp.test.ts`: a far-side role launch's announced child-created frame carries the role beside the entry's model and effort (requirement 4's far-side half), following the existing model/effort announcement assertions.

## Out of scope

- ACP and subagent connection tabs and their metadata (the connections tab's model field is unchanged); a subagent is not a harness tab.
- An ordinary remote harness tab rebuilt by a fresh attach from the sessions tab, which already loses its model and effort chips today; the role follows the same existing limitation there. The delegated-child reconcile path is in scope because it already preserves model and effort.
- The agent-monitor view's model-and-effort line and the connections list rows.
- The second ready issue in the backlog (MCP-launched harnesses' flag icons).

## Verification

Run `npm --silent run check:diff -- --quiet` after each implementation step and after the tests, with all selected tests passing. Manual check: type `harness --role planning` in a scratch instance and confirm the new tab's metadata row reads working directory, then the `planning` role chip (tooltip `Role: planning`), then the serving entry's model chip, then its effort chip if the entry names one, then the flags; a plain `harness claude --model <model>` tab shows no role chip. A failure is a missing or misordered chip, a role chip on a directly launched tab, or model/effort from an entry that is not the serving one.
