# Fix delegated OpenCode model selection querying the wrong data home

**Complexity: 3/10** — ~8 added lines in 1 production file, 6 requirements, 5 scenarios (p=4.38)

## Goal

A Janissary `harness` launch of an `opencode` child that names a model — with or without an effort — currently settles failed with `The OpenCode session for the child is unavailable.` before any prompt is delivered, while the same launch with no model runs and completes. The goal is to make the model-selection step query the child's own OpenCode server and session store, so the requested model (and the effort as its variant) is applied and the child runs, exactly as `product/specs/harness.md` already describes.

Reproduction, from an OpenCode caller tab (`JANISSARY_MODEL=opencode-go/muse-ember-1.1-free`, `JANISSARY_EFFORT=max`), through the Janissary `harness` MCP tool:

- `{"action":"launch","harness":"opencode","model":"opencode-go/muse-ember-1.1-free","effort":"max","command":"Reply with a single word: ok…"}` → run `failed`, reason `The OpenCode session for the child is unavailable.`
- The same launch with only `model` (no effort) → identical failure.
- The same launch with neither `model` nor `effort` → `completed` with the child's answer.

A direct probe confirmed the mechanism: a session created in a workspace-private OpenCode data home (`<dir>.tmp/opencode-data`) is found by `opencode api --standalone session.list` run with that `XDG_DATA_HOME`, and is invisible when the same command inherits the ambient/global data home — which is what the server process passes today.

## Requirements

1. A delegated OpenCode launch naming a model and an effort is admitted, applies the model with the effort as its variant to the child's private session, and delivers its first prompt (bug report; `product/specs/harness.md` delegated-launch paragraphs).
2. A delegated OpenCode launch naming a model without an effort behaves the same, applying the model with no variant (replication showed this case fails identically today).
3. A delegated OpenCode launch naming neither model nor effort is unchanged: no selection runs and the child runs as today.
4. Selection still fails the run, with the existing reasons, when the child's session genuinely never appears, when OpenCode refuses the model switch, or when the session reports a different model (`product/specs/harness.md`).
5. When the child was spawned with no workspace-private OpenCode data home (no prepared OAuth copy), selection queries the same ambient data home the child itself used, so discovery keeps working there.
6. The remote (far-host) delegated launch gets the same correction as the local one, since both share the one API runner.

## Design decisions

- Fix at the one shared seam, `runOpenCodeApi` in `src/harness/delegation/opencode-api.ts`, through which both the local launch (`src/harness/delegation/local-launch.ts`) and the far-host launch (`src/remote/serve-delegation-launch.ts`) reach the child's private server. No caller changes.
- The runner derives the child's data home from the directory it already receives: `workspaceOpencodeDataHome(cwd)` from `src/sandbox/opencode-data.ts`, the same `<workspace>.tmp/opencode-data` value the child's spawn environment was given (`src/sandbox/environment.ts` `workspaceEnv`). When that lookup answers a home, the runner exports it as `XDG_DATA_HOME`; when it answers undefined, the ambient environment is inherited unchanged, matching what the child spawn itself does in that case (requirement 5).
- The runner also exports `PWD=<cwd>` so the CLI runs as if launched by a shell in the child's directory, matching the `cwd` it already sets for the child process.
- The existing inheritance check in `workspaceOpencodeDataHome` (prepared `auth.json` present, symlink-safe realpath match) is reused rather than reimplemented: it answers a home exactly in the cases where the child spawn set `XDG_DATA_HOME`, and undefined exactly where the spawn left the ambient value in place.

## Preserved behavior

1. A delegated OpenCode launch with no model skips selection entirely and delivers its prompt — pinned by the existing no-model delegation cases in `src/harness/delegation/run.test.ts` ("hands an admitted OpenCode effort…" suite neighbours and the local-launch no-model flow), which must keep passing.
2. A selection that cannot enumerate variants, is refused by OpenCode, or reads back a different model still settles the run failed with the existing reason strings — pinned by "refuses a model when the installed OpenCode cannot enumerate variants", "settles the child as failed with the refused model and effort when OpenCode refuses them", and "settles the child as failed when the session reports a different model back" in `src/harness/delegation/run.test.ts`.
3. Session discovery still waits boundedly, stops on cancel/settlement, and picks only the newest top-level session in the child's directory created since the run started — pinned by "waits for the child session to appear after several probes", "stops waiting when the run is cancelled during the wait", and "ignores an older session and a subagent session when selecting" in `src/harness/delegation/run.test.ts`.

## Assumptions

1. A delegated child's working directory is its workspace clone, and its OpenCode data home is `<clone>.tmp/opencode-data` when one was prepared — `src/sandbox/environment.ts:94` computes `workspaceOpencodeDataHome(workspaceDir)` for the spawn, and `src/workspace/scratch.ts:5` derives the same `<workspaceDir>.tmp` scratch root.
2. The data home exists on disk by selection time whenever the child spawn used it, because `src/workspace/scratch.ts:7` prepares it (`prepareOpencodeData`) before the clone is handed to the spawn.
3. `workspaceOpencodeDataHome` at `src/sandbox/opencode-data.ts:78` returns undefined exactly when the spawn set no `XDG_DATA_HOME` (absent OAuth, failed or unsafe preparation), so inheriting the ambient value in that case matches the child's own store.
4. Both launch hosts default to the same runner — `src/harness/delegation/local-launch.ts:184` passes `runOpenCodeApi`, and `src/remote/serve-delegation-launch.ts:182` falls back to it — so one change covers requirements 1 and 6.

## Existing functionality

1. `workspaceOpencodeDataHome` (`src/sandbox/opencode-data.ts:78`) — resolves a workspace directory to its prepared private OpenCode data home or undefined; reused as-is for the runner's environment.
2. `runOpenCodeApi` (`src/harness/delegation/opencode-api.ts:16`) — the single `opencode api --standalone` runner both hosts use; its `cwd` parameter already names the child's directory, so no new plumbing is needed.
3. The session-discovery and selection logic in `src/harness/delegation/opencode-session.ts` (`openCodeSessionFor`, `selectOpenCodeSession`) — unchanged; it operates correctly once it queries the child's store.

## Implementation steps

1. In `src/harness/delegation/opencode-api.ts`, build the child process environment from the ambient environment plus `PWD: cwd` and, when `workspaceOpencodeDataHome(cwd)` answers a home, `XDG_DATA_HOME` set to it; pass that environment to the existing `execFile` call alongside the `cwd` it already sets. Extend the file's existing comment to say the runner also enters the child's private OpenCode data home, the store its spawn was given. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Add the regression test in a new colocated `src/harness/delegation/opencode-api.test.ts` (see Tests). Run `$janissary/scripts/run.mjs check-diff` and confirm the new test fails on the pre-fix runner and passes with the change.

## Tests

- New `src/harness/delegation/opencode-api.test.ts`: put a fake `opencode` executable (a small shell script that prints its `XDG_DATA_HOME` and `PWD` as JSON) first on `PATH`, point the ambient `XDG_DATA_HOME` at a decoy, and prepare a minimal `<workspace>.tmp/opencode-data/opencode/auth.json` under a temp workspace directory. Calling `runOpenCodeApi(['session.list'], workspaceDir)` must report the private data home and the workspace directory as `PWD` (requirements 1, 2, 6). Without the fix the fake sees the decoy ambient home and fails this test.
- New case in the same file: with no prepared data home under the workspace directory, the fake sees the ambient `XDG_DATA_HOME` inherited unchanged (requirement 5).
- Existing `src/harness/delegation/run.test.ts` selection and discovery cases (listed under Preserved behavior) must keep passing unchanged.

## Out of scope

- Changing which sessions discovery accepts, the variant handling in `selectOpenCodeSession`, or any refusal wording.
- Interactive `harness opencode --model … --effort …` tabs, which already work and do not use this runner.
- The ACP `agent` command's OpenCode effort handling, which configures its session through the ACP protocol rather than this API runner.
- Provisioning or seeding OpenCode credentials in a child's data home.

## Verification

- `$janissary/scripts/run.mjs check-diff` passes, including the new regression test; reverting the runner change makes the new test fail (decoy ambient home reaches the CLI).
- Live check (Step 5 of the fix task): build the fixed checkout, start a scratch Janissary instance with `./temp/fix-a-bug/` as the scratch root through the start task, and exercise a delegated OpenCode launch naming a model and an effort in that instance — the run must leave `provisioning` for `running` and deliver its first prompt instead of settling `failed` with `The OpenCode session for the child is unavailable.` Outcome: the scratch instance built and served `200`, but a full delegated launch could not be driven inside it — the isolated scratch `HOME` holds no credentialed OpenCode provider for a caller or child agent, and the browser driver never opened the harness tab, so this check stands as not possible for that reason rather than passed. As a substitute exercised against the real OpenCode binary, the fixed runner discovered the session recorded in a probe directory's private data home (`openCodeSessionFor` found it and `session.list` through the runner returned it) under a deliberately ambient server environment — the same discovery that found nothing before the fix. Teardown via the stop task reported `no running janus instance` (the app had exited with its last driver client, as expected) and the scratch root was removed.
