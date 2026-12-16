# Show model and effort in the metadata bar for harnesses launched via MCP

**Complexity: 6/10** — ~50 added lines across 9 production files, 7 requirements, 10 test scenarios (p=5.77)

## Goal

A harness launched through the MCP `harness` tool should show the model and effort it was launched with as chips in its tab's metadata bar, exactly as a harness launched from the command line with `--model`/`--effort` already does. Today that holds for a child running on the local host but not for a child running on a remote host and shown on the caller's side as a projected tab: the projection identity carries the harness name only, so the projected tab's metadata row has no model or effort to show. The functional spec already promises that a delegated child's metadata shows its model and effort; this fix makes the remote projection keep that promise.

## Requirements

1. A child launched via the MCP `harness` tool with a model and an effort shows both values as the existing Model and Effort chips in its tab's metadata bar, whether the child runs locally or on a remote host as a caller-side projection.
2. A child launched with only a model shows only the Model chip, and a child launched with only an effort shows only the Effort chip.
3. A child launched with neither shows no model or effort chip and its metadata row is unchanged.
4. A remote projected child restored from the Attach inventory after a reconnect shows the same chips as it showed when its projection frame first arrived.
5. A remote role-walk attempt shows the model and effort of the role entry that attempt was launched with.
6. A `child-created` frame or a session-state process entry carrying an empty or non-string model or effort is malformed and refused by its decoder; a frame or entry without those fields is valid and means no chip is shown for that value.
7. A peer that predates this change still connects and projects tabs with no chips, and such a peer ignores the new fields from a newer peer, so the remote protocol version does not move.

## Design decisions

- Carry the model and effort as new optional fields on the existing `child-created` frame and on `RemoteProcessState`, rather than adding a new frame or a new state shape, so absence is a graceful "no chip" in both directions and no protocol version bump is needed.
- Pass the projected values through the existing `SpawnTabOptions.model`/`effort` into the tab's harness view, which the client already renders as chips, so no client code changes.
- Have the one far-side announcement point put the launched model and effort on the frame it already sends, taking them from the launch the child was spawned with.
- Retain the values beside the child's other projection identity while its caller is still being verified, so a projection deferred by verification still creates its tab with the chips.
- Treat a repeated creation frame for an already-projected tab as authoritative for the harness payload's model and effort, setting the values it carries and removing the ones it does not.

## Preserved behavior

1. A harness launched from the command line with `--model` and `--effort` still carries both onto its harness payload, guarded by `carries the launch model and effort onto the harness payload` in `src/harness/manager.test.ts`.
2. A remote harness launched from the command line still passes its model and effort to the remote PTY spawn, guarded by `passes a remote launch's model and effort to the remote PTY` in `src/harness/tab-spawn.test.ts`.
3. A projected delegated child still opens one tab in its caller's group without taking focus, guarded by `adds one tab in the caller group without selecting it` in `src/remote/attach.test.ts`.
4. A `child-created` frame without a model or effort still carries only the projection identity fields and never progress, question, or answer text, guarded by `carries only the projection fields, never progress, question, or answer text` in `src/remote/protocol.test.ts`.
5. A local delegated launch still preserves its harness command and spawn environment, guarded by `skips the Codex update check and preserves the delegated launch arguments` in `src/harness/tab-spawn.test.ts`.

## Assumptions

1. The harness view already carries the launch model and effort and the tab spawner copies them onto it only when given, per `model?: string; effort?: string` in `src/tab/types.ts:69` and `if (model !== undefined) harness.model = model` in `src/harness/tab-spawn.ts:127`.
2. The client metadata row already renders a chip for each of those values when present, per `model={harness.model}` in `web/src/harness/HarnessTab.tsx:70`.
3. The local MCP launch already forwards the validated model and effort into the ordinary launch, per `...(options.model !== undefined && { model: options.model })` in `src/harness/delegation/local-launch.ts:44`, so the local half of Requirement 1 is expected to hold already and only needs a pinning test.
4. The remote spawn frame already carries the launched model and effort to the far side, per `model?: string; effort?: string` in `src/remote/protocol-spawn-frame.ts:14`, and the remote delegated spawn already puts them there from its launch, per `...optionalModelAndEffort(launch.model, launch.effort)` in `src/remote/serve-delegation-launch.ts:151`.
5. The projection frame today carries no model or effort, per `type: 'child-created'; id: string; runId: string; title: string; harness: string; caller: string` in `src/remote/frame/decode-child.ts:21`.
6. The spec already promises the behavior for Claude and Codex children, per `Claude and Codex receive the model and effort as their ordinary launch settings, translated into their own flags, and the child's metadata shows both` in `product/specs/harness.md:603`.

## Existing functionality

1. `optionalModelAndEffort` in `src/harness/identity-env.ts:21` builds an object holding each of model and effort only when given; reuse its include-only-when-present shape for the new frame and state fields.
2. `spawnFrameState` in `src/remote/process-state.ts:9` builds the `RemoteProcessState` description of a spawn frame for both the session record and the Attach inventory answer, leaving out any field the frame left out; extend it rather than adding a second description.
3. The session-state decoder's per-field `optionalNonEmptyString` checks in `src/remote/frame/decode-sessions.ts:36` are the pattern for validating and carrying the new process-state fields.
4. The projection's tab creation chain — `RemoteChildTabs.options` in `src/remote/child-tabs.ts:193` into `attachRemote` in `src/harness/manager.ts:230` into the ordinary spawner — already accepts `SpawnTabOptions.model`/`effort`; only the values need to reach it.

## Implementation steps

First extend the wire shapes and their decoders, keeping the server and client contracts aligned: add optional `model`/`effort` to `ChildCreatedFrame` and decode them as present-only non-empty strings, add optional `model`/`effort` to `RemoteProcessState` and carry them in `spawnFrameState` from the spawn frame, validate and carry them in the session-state decoder, and extend the version-54 note in `src/remote/protocol.ts` without moving the version constant. Build with `$janissary/scripts/run.mjs check-diff`.

Next have the far side announce them: `RemoteChildAttach.announce` in `src/remote/serve-delegation-attach.ts` includes the launched model and effort on the `child-created` frame only when present, and its one caller in `RemoteRunLaunch.spawnChild` passes its launch's model and effort, which also covers role-walk attempts because they spawn through the same method. Build with `$janissary/scripts/run.mjs check-diff`.

Next spend them on the caller's side: retain the fields on `RetainedChild` through `retainedChildOf`, `frameOfRetained`, and the parentage merge in `src/remote/child-parentage.ts`; build the reconciled frame in `RemoteChildTabs.reconcile` from the process state's model and effort; pass them into `SpawnTabOptions` in `RemoteChildTabs.options`; and apply them authoritatively to an existing tab's harness payload in `RemoteChildTabs.refresh`. Build with `$janissary/scripts/run.mjs check-diff`.

Finally update the delegated-launch paragraph of `product/specs/harness.md` so it states that the child's metadata shows whichever of the model and effort were named, for every harness and on local and remote hosts alike. Build with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The only affected surface is the harness tab metadata bar, and it does not change: the existing Model and Effort chips appear between the working directory and the flag icons when the projected tab's harness view carries the values, each chip absent when its value was not named at launch, with the existing truncation and `Model: <value>` / `Effort: <value>` tooltip for long values. No client code changes.

## Tests

- `src/remote/protocol.test.ts`: a `child-created` frame carrying a model and an effort round-trips with both; a frame with an empty model or a non-string effort is refused as malformed (Requirements 1 and 6); a `session-state-result` process carrying a model only round-trips with that field alone (Requirements 2 and 4).
- `src/remote/attach.test.ts`: a `child-created` frame carrying a model and an effort projects a tab whose harness payload carries both (Requirement 1); a session-state inventory entry carrying only a model projects a tab with that model and no effort (Requirements 2 and 4); a repeated creation frame for an existing projected tab replaces its payload's model and effort (Requirement 5's refresh path).
- `src/remote/serve-mcp.test.ts`: the far-side announcement for a delegated child launched with a model and an effort carries both on the `child-created` frame (Requirements 1 and 5).
- `src/remote/serve-processes.test.ts`: the process-state description of a spawn frame carrying a model and an effort carries both, and of a frame naming neither carries neither (Requirements 3 and 4).
- `src/harness/tab-spawn.test.ts`: a local delegated launch naming a model and an effort leaves both on the child tab's harness payload, pinning the local half of Requirement 1 that is expected to pass before this change.

## Out of scope

- Showing the role name before the model and effort on a role-launched child's metadata bar; that stays as its own backlog issue, and this change only makes the role entry's selected model and effort show.
- The sessions-tab reattach path that rebuilds an ordinary remote harness tab after a park; its launch tab already receives model and effort from the typed launch, and this change does not alter that path.
- A remote protocol version bump; the new fields are optional in both directions and their absence is meaningful, following the precedent of optional fields carried on existing frames.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm lint, types, and the affected tests pass. Then manually launch a delegated child with a model and an effort from a harness tab running on a remote host, open the child's projected tab, and confirm the metadata bar shows both chips with the launched values; repeat with a launch naming only a model and confirm only the Model chip shows. The visible failure this guards against is a remote projected child tab whose metadata bar shows neither chip.
