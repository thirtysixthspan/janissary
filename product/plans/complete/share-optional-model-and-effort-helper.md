# Share one helper for the optional model and effort on the harness spawn path

**Complexity: 4/10** — 8 requirements across 5 files, ~8 added lines (p=4.99)

## Goal

Pull request #2464 carries a harness launch's model and effort across the spawn path, and it adds the same "include each key only when given" shape four times: `modelAndEffort` in the local tab spawn, `decodedModelAndEffort` in the spawn-frame decoder, and two inline pairs of conditional spreads in the remote PTY session and in the far run host's delegated-child spawn frame. If the next change to that shape lands in only one copy, the near and far sides quietly disagree about which launches carry a model. This fix defines the shape once, in a dependency-free module the PTY and frame layers can already import, and has all four sites call it. Behavior does not change.

## Requirements

1. One exported helper, `optionalModelAndEffort(model, effort)`, returns an object holding `model` only when a model is given and `effort` only when an effort is given. From the backlog entry: "Export a single helper, for example `optionalModelAndEffort(model, effort)` returning `{ model?: string; effort?: string }` with each key present only when defined".
2. The helper lives in `src/harness/identity-env.ts`. From the backlog entry: "from the dependency-free `src/harness/identity-env.ts`, so the PTY and frame layers can import it without the spawn environment's browser machinery".
3. The local tab spawn's remote PTY options use the helper in place of `modelAndEffort`, which is removed. From the backlog entry: "Replace `modelAndEffort` in `src/harness/tab-spawn.ts`".
4. The spawn-frame decoder uses the helper in place of `decodedModelAndEffort`, which is removed. From the backlog entry: "`decodedModelAndEffort` in `src/remote/frame/decode-lifecycle.ts`".
5. `createRemotePtySession` builds its spawn frame's model and effort with the helper instead of two inline spreads. From the backlog entry: "the inline model and effort spreads in `createRemotePtySession` in `src/remote/pty-session.ts`".
6. The far run host's delegated-child spawn frame takes its model and effort from the helper instead of two inline spreads. From the backlog entry: "in the spawn frame built by `RemoteRunLaunch` in `src/remote/serve-delegation-launch.ts`".
7. Each caller imports the helper directly from `src/harness/identity-env.ts`, with no re-export. From the backlog entry: "importing it directly per `ai/guidelines/imports-and-barrel-files.md`".
8. A unit test pins the helper's shape for both keys given, only a model, only an effort, and neither, where the absent keys are not present at all rather than present as `undefined`. From the backlog entry: "with each key present only when defined".

## Design decisions

- Name the helper `optionalModelAndEffort`, the name the backlog proposal suggests, so the call sites read as what they spread (Requirement 1).
- Test "present" with `!== undefined`, as all four existing copies do, so an empty string keeps its current handling; the frame decoder already refuses empty strings before the helper runs (Assumption 3).
- Place it in `src/harness/identity-env.ts` because that module imports nothing and already holds the harness's model-and-effort identity, so `src/remote/frame/decode-lifecycle.ts` and `src/remote/pty-session.ts` take on no new transitive dependencies (Assumption 1).
- Leave other `effort !== undefined` spreads in the codebase alone. `harnessSpawnEnv` in `src/harness/scratch-dir.ts` writes environment variable names rather than `model`/`effort` keys, and the rest predate this pull request and have different shapes (an `effort` without a model, or a `variant` key), so they are not copies of this helper.

## Preserved behavior

1. A local launch sent to a remote PTY carries its model and effort, and a launch that names neither sends neither key. Regression guarded: the near side drops a model or sends an `undefined` key. Pinned by `src/harness/tab-spawn.test.ts` "passes a remote launch's model and effort to the remote PTY" and "sends a remote PTY no model or effort for a launch that names neither".
2. The remote PTY session's spawn frame carries a given model and effort and omits both when neither is given. Regression guarded: the wire frame loses or gains a key. Pinned by `src/remote/pty-session.test.ts` "sends the harness model and effort on the spawn frame when given" and "sends no model or effort on the spawn frame when neither is given".
3. The spawn-frame decoder keeps a frame's model and effort and yields neither key when the frame carries neither. Regression guarded: the far side decodes a missing model as a present `undefined`. Pinned by `src/remote/protocol.test.ts` "round-trips a spawn frame carrying the harness model and effort" and "decodes a spawn frame without a model or effort with neither key".
4. A far-side delegated child launched with a model and effort spawns with them. Regression guarded: the far run host stops forwarding a delegated child's model. Pinned by `src/remote/serve-processes.test.ts` "puts a delegated child's model and effort on its spawn frame".

## Assumptions

1. `src/harness/identity-env.ts` has no imports; its header says "this module has no dependencies so the PTY layer can strip them without loading the spawn environment's browser machinery" (`src/harness/identity-env.ts:3`).
2. The two named helpers are identical: `src/harness/tab-spawn.ts:53` "function modelAndEffort(model: string | undefined, effort: string | undefined): { model?: string; effort?: string }" and `src/remote/frame/decode-lifecycle.ts:81` "function decodedModelAndEffort(model: string | undefined, effort: string | undefined): { model?: string; effort?: string }", each returning "{ ...(model !== undefined && { model }), ...(effort !== undefined && { effort }) }".
3. The decoder validates first: `src/remote/frame/decode-lifecycle.ts:94` "|| !optionalNonEmptyString(model) || !optionalNonEmptyString(effort)", so by the time it spreads, each value is a non-empty string or `undefined`.
4. The inline copies are `src/remote/pty-session.ts:132` "...(model !== undefined && { model })," with `:133` "...(effort !== undefined && { effort }),", and `src/remote/serve-delegation-launch.ts:122` "...(launch.model !== undefined && { model: launch.model })," with `:123` "...(launch.effort !== undefined && { effort: launch.effort }),".

## Existing functionality

1. `HARNESS_ENV` and `withoutHarnessIdentity` in `src/harness/identity-env.ts:5` and `:13` are the module's existing harness-identity exports, which the new helper sits beside.
2. `modelAndEffort` at `src/harness/tab-spawn.ts:53` is the body the shared helper takes over.

## Implementation steps

1. Add `optionalModelAndEffort` to `src/harness/identity-env.ts`, with a one-line comment saying each key is present only when given, and widen the module's header comment to mention it. Add `src/harness/identity-env.test.ts` covering Requirement 8. Build: `$janissary/scripts/run.mjs check-diff`.
2. Replace `modelAndEffort` in `src/harness/tab-spawn.ts` and `decodedModelAndEffort` in `src/remote/frame/decode-lifecycle.ts` with imports of the helper, deleting both local functions and their comments. Build: `$janissary/scripts/run.mjs check-diff`.
3. Replace the inline model and effort spreads in `createRemotePtySession` in `src/remote/pty-session.ts` and in `RemoteRunLaunch`'s spawn frame in `src/remote/serve-delegation-launch.ts` with a spread of `optionalModelAndEffort(...)`, importing it directly. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

- New `src/harness/identity-env.test.ts`, `optionalModelAndEffort`: both given returns both keys (Requirement 1); a model only returns an object without an `effort` key; an effort only returns an object without a `model` key; neither returns an empty object with no keys (Requirement 8).
- The existing tests listed under Preserved behavior cover Requirements 3 through 6 unchanged.

## Out of scope

- The `effort !== undefined` spreads elsewhere (`src/harness/scratch-dir.ts`, `src/harness/delegation/admission.ts`, `src/harness/delegation/local-launch.ts`, the roles plugin, and the ACP paths), which either predate this pull request or build a different shape.
- Spec changes: the fix alters no user-visible behavior.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the related server tests pass. Then confirm with `grep -rn "modelAndEffort\|decodedModelAndEffort" src` that only `optionalModelAndEffort` and its importers remain, and that `src/remote/pty-session.ts` and `src/remote/serve-delegation-launch.ts` no longer spread `model !== undefined`. A remaining local copy or inline spread shows the fix is incomplete.
