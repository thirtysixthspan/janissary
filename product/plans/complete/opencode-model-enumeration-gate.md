# Fix delegated OpenCode model selection failing before the first prompt

**Complexity: 6/10** — ~70 added production lines in 6 files, 7 requirements, 18 scenarios (p=5.91)

## Goal

A delegated `opencode` child launched through the Janissary `harness` tool with a model, with or without an effort, currently settles failed and its tab closes before any prompt is delivered, while the same launch with neither runs to completion. The goal is to make model selection apply the requested model and variant to the child's private session and read the effective model back, without gating on a variant enumeration the installed OpenCode never answers, exactly as `product/specs/harness.md` already describes for delegated OpenCode launches.

Reproduction, from an OpenCode caller tab (`JANISSARY_MODEL=opencode-go/muse-ember-1.1-free`, `JANISSARY_EFFORT=max`), through the Janissary `harness` MCP tool:

- `{"action":"launch","harness":"opencode","model":"opencode-go/muse-ember-1.1-free","effort":"max","command":"…"}` → run `failed`, child tab closed, before the first prompt.
- The same launch with only `model` (no effort) → identical failure.
- The same launch with neither `model` nor `effort` → `completed` with the child's answer.

Two probes against the installed OpenCode 2.4.1 confirmed the mechanisms, in the order selection meets them. First, discovery can never succeed before the first prompt: a standalone TUI creates its persisted session only when the first prompt is submitted (verified idle for 18 seconds and through typed-but-unsubmitted text: `session.list` stayed empty; one submitted prompt created the session), while selection waits for that session before delivery may submit anything, so the bounded wait always expires with `The OpenCode session for the child is unavailable.` and the child is closed. A live scratch-instance drive of the enumeration fix below showed exactly this: the child tab appeared, then the run settled failed with the unavailable reason. Second, enumeration always refuses: with a live TUI session present, `session.switchModel` and `session.get` work on it while `model.list` (and `provider.list`) return `{"location":{…},"data":[]}` and `provider.get` answers not-found even for a provider the TUI session is actively using, and selection treated that empty enumeration as `The installed OpenCode cannot enumerate variants for "<model>".` The earlier data-home fix (#2499) made discovery reach the child's store; these two gates are the next steps in the same selection and fail the same way. A third probe confirmed the way through discovery: a session pre-created with `opencode api --standalone session.create` accepts `session.switchModel` and reads back through `session.get` before any TUI exists, and a TUI launched with `-s <id>` adopts that session and runs its first prompt in it.

## Requirements

1. A delegated OpenCode launch naming a model and an effort applies the model with the effort as its variant to the child's private session, reads the effective model back from the session, and delivers its first prompt (bug report; `product/specs/harness.md` delegated-launch paragraphs).
2. A delegated OpenCode launch naming a model without an effort behaves the same, applying the model with no variant (replication showed this case fails identically today).
3. A delegated OpenCode launch naming neither model nor effort is unchanged: no selection runs and the child runs as today.
4. An empty or unavailable variant enumeration from the installed OpenCode never settles the run failed; selection is decided by the model switch and the read-back alone, because the variant is neither checked against a variant list nor read back (`product/specs/harness.md`).
5. A refused model switch, or a session that reports a different model or none, still settles the run failed with the existing reason strings, on both the local launch and the far-host launch, which share the one selection adapter.
6. The remote (far-host) delegated launch gets the same correction as the local one, since both reach the child's session through the same `selectOpenCodeSession` decision.
7. The session selection applies to is the child's own session, created for the launch before the child spawns and adopted by the child's TUI, so selection succeeding never depends on a prompt having been submitted first (`product/specs/harness.md` selection-before-delivery paragraphs).

## Design decisions

- Remove the enumeration probe from `src/harness/delegation/opencode-session.ts`: `selectOpenCodeSession` no longer asks the session for the model's variants, `OpenCodeSession` loses its `variantsFor` member, `openCodeSessionFor` stops wiring it, and the `variantsFor` helper with its `model.list` call is deleted. The enumeration result was only ever checked for undefined and then discarded; admission already validates a named model against Janissary's catalog before a run exists, and the switch plus read-back are the evidence that the provider accepted the model.
- Keep the rest of selection unchanged: the switch refusal naming model and effort, the read-back refusal naming only the model, and rejection propagation. Both launch hosts share the adapter, so one change covers requirements 1, 2, and 6.
- Create the child's session before it spawns and launch the TUI attached to it: on the local host, in the workspace-ready step of `src/harness/tab-spawn.ts`, create the session through the shared API runner in the child's directory and add `-s <id>` to the delegated OpenCode command; on the far host, create it in `RemoteRunLaunch.spawnChild` before the spawn frame and add `-s <id>` to that frame's command. Thread the id from the started edge (local) or the spawn step (remote) into selection, which then addresses that session directly instead of discovering one. When creation answers no id, fall back to today's discovery path unchanged.
- Only delegated OpenCode launches naming a model pre-create a session; interactive launches and model-less delegated launches keep today's command and path exactly.

## Preserved behavior

1. A delegated OpenCode launch with no model skips selection entirely and delivers its prompt — pinned by the existing no-model delegation cases in `src/harness/delegation/run.test.ts`, which must keep passing.
2. A refused switch still settles the run failed with `OpenCode refused model "…" with effort "…".` and closes the child — pinned by "settles the child as failed with the refused model and effort when OpenCode refuses them" in `src/harness/delegation/run.test.ts`.
3. A session reporting a different model, or none, still settles failed with `OpenCode did not apply the requested model "…".` — pinned by "settles the child as failed when the session reports a different model back" and "…reports no model back" in `src/harness/delegation/run.test.ts`.
4. A session reporting a different variant than requested still runs and receives its first prompt — pinned by "keeps the child running when the session reports a different variant back" in `src/harness/delegation/run.test.ts`.
5. A selection that rejects still settles failed with the error's text and closes the child, and a rejection arriving after settlement changes nothing — pinned by "settles the child as failed and closes its tab when session selection rejects" and "ignores a selection rejection that arrives after the run was cancelled" in `src/harness/delegation/run.test.ts`.
6. Session discovery still waits boundedly, stops on cancel or settlement, and picks only the newest top-level session in the child's directory created since the run started, for the launches that still discover — pinned by "waits for the child session to appear after several probes", "stops waiting when the run is cancelled during the wait", "ignores an older session and a subagent session when selecting", and "stops at the bounded deadline when no session ever appears" in `src/harness/delegation/run.test.ts`.

## Assumptions

1. The enumeration result is discarded after its undefined check — `src/harness/delegation/opencode-session.ts:37` reads `const variants = await session.variantsFor(model);` and no later line uses `variants`, so removing the probe changes no decision the switch and read-back do not already make.
2. The installed OpenCode 2.4.1 answers `model.list` with an empty `data` list against a live standalone TUI session — `src/harness/delegation/opencode-session.ts:202` issues `run(['model.list'], cwd, signal)`, and a probe of that exact call against a running TUI session returned `{"location":…,"data":[]}` while `session.switchModel` and `session.get` on the same session succeeded.
3. A named model is already validated before a run exists, so selection needs no catalog check of its own — `product/specs/harness.md:531` states "the model must be one the chosen harness knows" and an unknown model is refused before admission.
4. The child TUI already launches with the requested model and variant in its inline config, so the switch the selection performs reapplies the same values the session may already report — `src/harness/index.ts:48` builds the command through `opencodeCommand(model, effort, mcp)`, which writes `model#variant` into `OPENCODE_CONFIG_CONTENT`.

## Existing functionality

1. `selectOpenCodeSession` (`src/harness/delegation/opencode-session.ts:32`) — the one decision both launch hosts share: apply the model and variant, then read the effective model back; reused unchanged apart from dropping its enumeration gate.
2. `openCodeSessionFor` (`src/harness/delegation/opencode-session.ts:77`) — discovery of the child's private session through the API runner; reused unchanged apart from dropping the `variantsFor` wiring.
3. `runOpenCodeApi` (`src/harness/delegation/opencode-api.ts:20`) — the shared `opencode api --standalone` runner entering the child's data home; reused unchanged to create the session.
4. `buildHarnessCommand` (`src/harness/index.ts:59`) — the one command builder for interactive, local delegated, and far-host delegated launches; extended with an optional session id that only the delegated OpenCode path passes.

## Implementation steps

1. In `src/harness/delegation/run.test.ts`, first add the regression case from Tests: a fake API runner whose `model.list` answers the real binary's empty `data` list. Confirm it fails against the current adapter with the cannot-enumerate refusal. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `src/harness/delegation/opencode-session.ts`, remove the enumeration gate: drop `variantsFor` from the `OpenCodeSession` type, the check in `selectOpenCodeSession`, the wiring in `openCodeSessionFor`, and the `variantsFor` helper, and reword the comments that described enumeration as the missing-capability case. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Update the test fakes that implement the session surface (`src/harness/delegation/run.test.ts`, `src/harness/delegation/delivery.test.ts`, `src/remote/serve-mcp.test.ts`, `src/remote/serve-processes.test.ts`): drop `variantsFor` members and `model.list` cases, move deferred gates from enumeration to the model switch, and replace the cannot-enumerate refusal cases with the switch-refusal path. Build command: `$janissary/scripts/run.mjs check-diff`.
4. In `src/harness/delegation/opencode-session.ts`, add session creation through the runner (answering the created session's id or undefined) and let `openCodeSessionFor` address a known session id directly when the wait carries one, skipping discovery while keeping its terminal and directory checks. Build command: `$janissary/scripts/run.mjs check-diff`.
5. Extend `buildHarnessCommand` in `src/harness/index.ts` with an optional session id that the OpenCode command carries as `-s <id>`, and extend the started launch outcome in `src/harness/spawn-options.ts` with the session id when one was created. Build command: `$janissary/scripts/run.mjs check-diff`.
6. On the local host (`src/harness/tab-spawn.ts`), in the workspace-ready step for a delegated OpenCode launch naming a model, create the session in the child's directory through the shared runner and spawn with that id; on creation failure spawn without one and let discovery run as today. The started outcome reports the id, and `src/harness/delegation/local-launch.ts` threads it into selection (the `openCodeSession` test seam receives it as its second argument). Build command: `$janissary/scripts/run.mjs check-diff`.
7. On the far host (`src/remote/serve-delegation-launch.ts`), create the session in the run clone before the spawn frame for a delegated OpenCode launch naming a model, add `-s <id>` to the frame command, and select against that id; on creation failure spawn without one and let discovery run as today. Build command: `$janissary/scripts/run.mjs check-diff`.
8. In `product/specs/harness.md`, remove the cannot-enumerate clause from the selection failure list and state that the child's session is created for the launch and adopted by its TUI before selection, leaving the switch refusal and the read-back refusal as the failures that settle the run. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- New regression case in `src/harness/delegation/run.test.ts` (in the discovery/selection area): a fake API runner answering `session.list` with the child's top-level session, `model.list` with the real binary's empty `data` list, `session.switchModel` with success, and `session.get` reporting the requested model. Selecting `opencode-go/deepseek-v4-pro` with effort `high` through `openCodeSessionFor` and `selectOpenCodeSession` must resolve the selection, and the runner must never be asked for `model.list` (requirements 1, 4). Without the fix the same fake settles a cannot-enumerate refusal.
- Update "discovers the private session through the tab terminal and applies the variant in order" in `src/harness/delegation/run.test.ts` and "applies and measures the OpenCode child model before its first prompt" in `src/remote/serve-mcp.test.ts` to the call order without `model.list`.
- Replace "refuses a model when the installed OpenCode cannot enumerate variants" in `src/harness/delegation/run.test.ts` and the enumeration-refusal case in `src/harness/delegation/delivery.test.ts` (`OpenCode selection ordering`): refusal now comes from the switch being refused, keeping the prompt-withheld and settles-failed assertions; the deferred-session helper defers the switch instead of the enumeration.
- New cases in `src/harness/delegation/run.test.ts`: session creation answers the created id from the real `session.create` shape and undefined on a failed call; `openCodeSessionFor` with a known id never probes `session.list` and applies the switch to that id; a local launch whose started edge carries a session id hands that id to selection (requirement 7).
- New case in `src/harness/index.test.ts`: a delegated OpenCode command built with a session id carries `-s <id>` and no session id appears when none is given (requirement 7).
- New case in `src/harness/tab-spawn.test.ts` with a fake `opencode` executable first on `PATH` answering `session.create`: a delegated OpenCode launch naming a model spawns with `-s <id>` in its command and reports the id on its started edge (requirement 7).
- Existing selection, discovery, and ordering cases listed under Preserved behavior must keep passing, with their fakes updated to the smaller session surface.

## Out of scope

- Session discovery and the child's data home, settled by the earlier fix (#2499); discovery behavior is unchanged.
- Interactive `harness opencode --model … --effort …` tabs, which never used this selection step.
- Admission-time model validation against Janissary's catalog, which already refuses unknown models before a run exists.
- The ACP `agent` command's OpenCode effort handling.
- Provisioning or seeding OpenCode credentials in a child's data home.

## Verification

- `$janissary/scripts/run.mjs check-diff` passes, including the new regression case; the new case fails on the pre-fix adapter with the cannot-enumerate refusal and passes with the gate removed.
- Live check (Step 5 of the fix task): build the fixed checkout, start a scratch Janissary instance with `./temp/fix-a-bug/` as the scratch root through the start task, open a caller OpenCode tab in it on `opencode-go/muse-ember-1.1-free`, and have the caller launch a delegated child on the same model with effort `max` asking it to reply `ok` and call `complete` — the child tab must appear, stay through selection, receive its prompt, and the run must settle `completed` instead of settling failed before the prompt. If the scratch instance cannot drive that credentialed launch, record the observed reason rather than counting it as passed, and substitute the real-binary probes described in the Goal: a pre-created session selected through the fixed adapter steps (create, switch, get) and adopted by a TUI launched with `-s`, with `model.list` answering empty.
