# Carrying the MCP keep-alive setting to delegated children

**Complexity: 4/10** — ~15 added lines, 6 files, 4 requirements (p=4.92)

Source plan: `product/plans/complete/harness-keep-alive.md`. This is subplan 13 of that plan. It depends on `harness-keep-alive-12-mcp-keep-alive-validation.md` (the normalized setting), `harness-keep-alive-6-keep-alive-local-wiring.md` (a local delegated child with a setting gets a module), `harness-keep-alive-8-remote-setting-transport.md` (the spawn and `child-created` fields), and `harness-keep-alive-11-remote-keep-alive-sending.md` (a remote delegated child sends far-side). After it, an MCP launch's setting actually keeps the child's cache warm.

## Goal

Copy the normalized setting from an admitted launch into every attempt's local launch options and into a remote child's spawn announcement, so every attempt of a role run keeps the caller's setting, first and later attempts alike. The setting travels under the one field name `keepAlive` on every carrier below, present only when the caller supplied one.

## Requirements

1. Every attempt of a role run keeps the caller's setting, first and later attempts alike, on the local and the remote path; a launch without a setting carries no `keepAlive` field on any attempt. (Source design decision.)
2. A local delegated child launched with a setting opens with that setting on its `HarnessLaunch`, so the local wiring builds its keep-alive module. (Source step 6, local half.)
3. A remote delegated child launched with a setting is announced with that setting on its spawn and `child-created` frames, so the far-side detection builds its keep-alive module. (Source step 6, remote half.)
4. A remote role attempt launched with a setting spawns rather than being refused at startup, and carries the setting on both frames of requirement 3. (Source requirement 1, remote role instance.)

## Design decisions

- The field is `keepAlive` of type `KeepAliveSetting` everywhere this subplan touches: on `NormalizedLaunch` (added by `harness-keep-alive-12-mcp-keep-alive-validation.md`), on `LocalLaunchOptions`, on `HarnessLaunch` (added by `harness-keep-alive-1-keep-alive-setting-command.md`), and on the spawn and `child-created` frames (added by `harness-keep-alive-8-remote-setting-transport.md`). Each carrier adds it only when the source launch carries it, following the conditional-spread style of `model` and `effort`, and passes the object itself unchanged.
- `roleEntryLaunch` in `src/harness/delegation/run-advance.ts` copies the setting conditionally from the retained normalized launch beside `context` and `memoryId`, because a role run builds each later attempt's launch field by field and a field it does not copy is lost (source assumption 8); the receipt-level fields stay absent exactly as today. This one point covers every remote attempt, first included, because the remote driver builds each attempt's launch through it, and every later local attempt, because the local advance handler also builds through it.
- The first local attempt never passes through `roleEntryLaunch`: it is started from the admitted launch and its snapshot directly. So both branches of `localLaunchOptionsFor` in `src/harness/delegation/local-service.ts` copy the setting from the launch — in the snapshot branch beside `memoryId`, since that branch takes harness, model, and effort from the snapshot entry, and in the plain branch beside `model`, `effort`, and `memoryId` — into `LocalLaunchOptions` in `src/harness/delegation/local-launch.ts`, and `delegatedLaunch` there puts it on the `HarnessLaunch` the manager opens, beside the fields it already builds by hand.
- The remote spawn paths set the setting on the frame `spawnChild` builds in `src/remote/serve-delegation-launch.ts`, beside the `optionalModelAndEffort` spread it already makes from the launch, and pass it to `announce` in `src/remote/serve-delegation-attach.ts` as a new positional beside `model` and `effort`, so the `child-created` frame carries it beside theirs; `ChildLaunchFlags` stays the five booleans it is today. No new far-side code: the module is built by `harness-keep-alive-11-remote-keep-alive-sending.md` from the spawn frame's process state, and the projection of the announcement into the caller's tab is `harness-keep-alive-9-remote-session-persistence.md`.
- The remote role driver's per-entry far admission receives the entry launch through `remoteEntryAdmissionRefusal` in `src/remote/serve-delegation-roles.ts`, which re-admits it to check the entry's model against the far catalog. As settled by `harness-keep-alive-12-mcp-keep-alive-validation.md`, that function converts the normalized setting object back to the raw pair (`minutes` to `keepAlive`, `limitMinutes` to `keepAliveLimit`) when it re-admits, changing no other field and keeping its fragment-only error rendering (the bare reason fragment, with no `Invalid harness request.` prefix); that conversion and its pinned cases in `src/remote/serve-delegation-roles.test.ts` are owned by subplan 12 and are not re-decided here. The entry launch's setting therefore reaches far admission as the raw pair, while the spawn that follows still receives the entry launch itself with its normalized setting, untouched by the admission check.
- Nothing here re-validates, and nothing here persists: admission already refused a bad pair before any record existed, and the retained launch stays host-local in-memory state for the life of the run, never projected, so no run-record or session-record shape changes in this subplan. The remote process-state carry that survives a restart is `harness-keep-alive-8-remote-setting-transport.md`'s and `harness-keep-alive-9-remote-session-persistence.md`'s, through the spawn frame set above.
- `src/remote/serve-delegation-launch.ts` sits at the 200-line limit, so the setting joins the existing frame literal and the existing `announce` call on their current lines; no helper is added there.

## Preserved behavior

1. A delegated child still receives its task first and then follow-ups in the order sent. Pinned by `src/harness/delegation/delivery.test.ts` "queues follow-ups sent during provisioning behind the first prompt and delivers them in order". (Owned by `harness-keep-alive-6-keep-alive-local-wiring.md`; this subplan adds cases in the run suites below and does not edit the delivery suite.)
2. A later attempt's launch still omits the receipt-level fields — timeout, request ID, events opt-out, and role. Pinned by `src/harness/delegation/run-advance.test.ts` "carries the entry and retained command fields and omits the receipt-level fields".
3. A child launched without a setting announces exactly the frames it announces today, with no `keepAlive` key. Pinned by `src/remote/serve-mcp.test.ts` "announces a delegated child with its five launch flags" and "announces a delegated child with its launch model and effort".

## Assumptions

1. A role run builds each later attempt's launch field by field: `src/harness/delegation/run-advance.ts:114` `export function roleEntryLaunch`, with the retained fields copied at lines 119-121 (`command`, `context`, `memoryId`).
2. A delegated child gets a fixed set of launch flags rather than parsed ones: `src/harness/delegation/local-launch.ts:35` `function delegatedLaunch(options: LocalLaunchOptions): HarnessLaunch`, and `LocalLaunchOptions` itself is the type at `src/harness/delegation/local-launch.ts:14`.
3. Local launch options conversion is the one local carrying point, with the snapshot branch taking harness/model/effort from the entry and `memoryId` from the launch: `src/harness/delegation/local-service.ts:15` `export function localLaunchOptionsFor(launch: NormalizedLaunch, snapshot?: RoleSnapshot, roleName?: string): LocalLaunchOptions`.
4. The first local attempt starts from the admitted launch and snapshot, not through `roleEntryLaunch`: `src/harness/delegation/run-start.ts:18` `start(record, launch, retireChild, snapshot, reporter, advance)`.
5. Every remote attempt, first included, is built through `roleEntryLaunch` by the far driver: `src/remote/serve-delegation-role-walk.ts:101` `const launch = roleEntryLaunch(retained, entry);`, and the far per-entry admission reads that same launch at line 102.
6. Remote delegated launches already announce through one launch path and one attach path: the spawn frame literal at `src/remote/serve-delegation-launch.ts:148` `const frame: SpawnFrame` and its `announce` call at line 185, and `announce` itself at `src/remote/serve-delegation-attach.ts:138` with `model` and `effort` as positionals.
7. The normalized launch type the setting lands on is `src/harness/delegation/admission.ts:29` `export type NormalizedLaunch`, and the retained copy a role run keeps is the admitted launch itself: `src/harness/delegation/run-service.ts:126` `record.retainedLaunch = launch;`.
8. The retained launch is host-local run state, absent on explicit records and never projected, so it rides no persistence: `src/harness/delegation/run-record.ts:120` `retainedLaunch?: NormalizedLaunch;`.
9. The per-entry far admission re-admits the entry launch against the far catalog: `src/remote/serve-delegation-roles.ts:83` `const outcome = admitLaunch(launch, isKnownModel === undefined ? undefined : { isKnownModel });`.

## Existing functionality

1. `roleEntryLaunch` in `src/harness/delegation/run-advance.ts:114` is the established field-by-field copying point for retained launch fields across attempts.
2. `localLaunchOptionsFor` in `src/harness/delegation/local-service.ts:15` already converts every retained field into the child's opening options, in both its branches.
3. `delegatedLaunch` in `src/harness/delegation/local-launch.ts:35` is the one place a local child's `HarnessLaunch` is assembled.
4. `optionalModelAndEffort` in `src/harness/identity-env.ts:21` is the conditional-spread shape the spawn frame already uses for launch facts, and the spawn frame's `model`/`effort` fields in `src/remote/protocol-spawn-frame.ts:14` are the neighbors the setting field joins there.
5. `announce`'s positional `model` and `effort` in `src/remote/serve-delegation-attach.ts:139` are the precedent for carrying a launch fact onto `child-created` outside `ChildLaunchFlags`.

## Implementation steps

1. Copy the setting in `roleEntryLaunch` beside `context` and `memoryId`. Copy it from the launch in both branches of `localLaunchOptionsFor` — snapshot branch beside `memoryId`, plain branch beside `model`/`effort`/`memoryId` — through the new `LocalLaunchOptions.keepAlive` field, and into `delegatedLaunch`'s `HarnessLaunch` beside `model`/`effort`/`role`. Build and check: `$janissary/scripts/run.mjs check-diff`, and leave the tree green.
2. On the remote path, set the setting on the spawn frame in `spawnChild` from its `launch` argument, add the positional to `announce` in `src/remote/serve-delegation-attach.ts` with its conditional spread on the `child-created` frame beside `model` and `effort`, and pass the launch's setting at the `announce` call site in `src/remote/serve-delegation-launch.ts`. For `remoteEntryAdmissionRefusal` (`src/remote/serve-delegation-roles.ts`), leave subplan 12's settled conversion intact: it converts the normalized setting back to the raw pair (`minutes` to `keepAlive`, `limitMinutes` to `keepAliveLimit`) when it re-admits, changing no other field and keeping its fragment-only error rendering, so the entry launch's setting reaches far admission as the raw pair while the spawn still receives the entry launch with its normalized setting. Build and check: `$janissary/scripts/run.mjs check-diff`, and leave the tree green.
3. Update the delegated child launch text in `product/specs/harness.md` (the "Delegated child launch" section): a child launched with a keep-alive setting opens locally with it, and a remote child carries it on its spawn and announcement frames so the far host builds its module, on every attempt of a role run. Build and check: `$janissary/scripts/run.mjs check-diff`, and leave the tree green.

## Tests

- `src/harness/delegation/local-service.test.ts`: the setting converts into local launch options in the snapshot branch, in the plain branch with a walker role name, and in an explicit launch, and is absent when the launch has none (requirements 1, 2).
- `src/harness/delegation/run-advance.test.ts`: a retained setting survives `roleEntryLaunch` onto the entry launch, an absent one adds no field, and the receipt-level fields are still omitted (requirements 1, 2; preserved behavior 2).
- `src/harness/delegation/run.test.ts`: extend the role-walk fixture's `openDelegated` fake to record the launched setting, launch a two-attempt role run with one, and assert both attempts open with the same setting (requirements 1, 2).
- `src/remote/serve-mcp.test.ts`, beside the existing announce cases: an explicit child launched with a setting shows it in its process state and on its `child-created` frame, and a role-launched child launched with a setting spawns and shows it on both frames (requirements 3, 4); a child launched without one shows no `keepAlive` key on either (requirement 1, preserved behavior 3). This integration coverage does not re-decide `remoteEntryAdmissionRefusal`'s convert-back-to-raw-pair behavior or its fragment-only rendering, which subplan 12 pins in `src/remote/serve-delegation-roles.test.ts`.

## Out of scope

- Validating or normalizing the setting (`harness-keep-alive-12-mcp-keep-alive-validation.md`), which this subplan trusts.
- The spawn and `child-created` field definitions, their decoders, and their process-state carry (`harness-keep-alive-8-remote-setting-transport.md`), and the projection of an announcement into the caller's tab, including the reconnect reconcile that synthesizes one from process state (`harness-keep-alive-9-remote-session-persistence.md`).
- Persisting the retained launch or any run record across a restart; run records are discarded with the service, and the setting's durable remote carry rides the spawn frame's process state under the subplans above.
- The command flags and the dialog fields (subplans 1 and 14), which reach a child only through an ordinary launch.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must pass.
2. Launch a delegated child through the MCP `harness` tool with `keepAlive: 1` and confirm its first real turn starts the countdown and a quiet prompt follows about a minute after the turn ends, with no badge raised on the child for that reply; repeat through a two-attempt role run and confirm the second attempt's tab carries the same setting.
