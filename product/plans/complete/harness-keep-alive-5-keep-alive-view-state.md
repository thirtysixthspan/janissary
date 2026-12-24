# Keep-alive setting and state on the harness view

**Complexity: 5/10** — ~85 added lines, 9 files, 3 requirements (p=5.46)

Source plan: `product/plans/complete/harness-keep-alive.md`. This is subplan 5 of that plan. It depends on `harness-keep-alive-1-keep-alive-setting-command.md` (the setting and state types). It stores the setting and its current state on the harness tab view and adds the one setter that writes the state afterwards; no module writes through the setter yet, and no icon reads the field yet.

## Goal

The tab view is the server-owned record the metadata bar, the remote session, and session persistence all project from. Keeping the setting and its state there — in one field, written by one setter — is what lets a later icon, an attach snapshot, and a refresh all show the harness's own values instead of a client's guess.

## Requirements

1. A harness tab launched with a keep-alive setting carries that setting on its harness view from tab creation, with state `waiting`. A tab launched without one carries no keep-alive field. (Enables source requirements 21, 22, and 25.)
2. After creation, the state changes only through the one new setter, modeled on the auto-resume state setter: it sets the state on the tab's harness view and emits the usual state-dirty push, and it does nothing when the tab is missing, has no keep-alive field (it never creates one), or already holds that state. (Enables source requirements 22 and 25.)
3. The setting reaches tab creation through the ordinary launch plumbing: `HarnessManager.open` passes the parsed launch's `keepAlive` into `SpawnTabOptions`, and tab-record creation stores it. Every role attempt and every delegated child launched through `open` — including a remote name-retry relaunch, which re-opens the same launch object — therefore starts at `waiting` with that attempt's own setting. (Source design decision: each attempt carries the caller's setting.)

## Design decisions

- `HarnessView` gains one optional field, `keepAlive`, holding one object with a `setting` and a `state`, so the view never carries an interval without its limit or a state without its setting. The field's type is composed from `KeepAliveSetting` and `KeepAliveState`, imported type-only from `src/harness/keep-alive-setting.ts`.
- `src/tab/types.ts` is at 199 of its 200 code lines (Assumption 2), so the type-only import above plus the field would take it to 201. `HarnessView` therefore moves, verbatim with its comment, into a new `src/tab/harness-view.ts`, following the `HarnessTabRuntimeState` split that file already imports back (Existing functionality 5). `types.ts` imports `HarnessView` type-only from `./harness-view.js` for `Tab.harness` and does not re-export it; its importers — `src/tab/index.ts`, `src/harness/tab-record.ts`, `src/ssh-manager.ts`, `src/mcp/executor.ts`, and `src/protocol/tab.ts` — import it from the defining file instead, and `src/protocol.ts`, which as the wire entry point re-exports it, re-exports it from its new defining file so `@shared/protocol` consumers are untouched. The new module stays a leaf: its only import is the type-only one from the dependency-free setting module, so no runtime import or cycle enters either file.
- `SpawnTabOptions` gains `keepAlive?: KeepAliveSetting` beside `model` and `effort`, since those are the launch facts tab-record creation already stores; `src/harness/spawn-options.ts` imports the type type-only from `./keep-alive-setting.js`.
- `newHarnessTabRecord` stores the field as `{ setting, state: 'waiting' }` when the options carry a setting, copying `minutes` and, when present, `limitMinutes` into a fresh object so later mutation of a launch object cannot rewrite a live tab's setting. The ssh-tab views built in `src/ssh-manager.ts` and `src/sessions/ssh-bridge.ts` are not harness launches and simply never carry the field.
- `src/harness/manager.ts` is at the 200-line limit, so the setting passes by adding the name `keepAlive` to the existing `open` destructuring list and the existing `spawnTab` options list, shorthand beside `model` and `effort` exactly as they are passed today. That adds no lines and needs no new import: the launch type is already imported there, and the destructured name alone carries the value.
- New module `src/harness/keep-alive-state.ts` exports `reportKeepAliveState(managers, label, state)` as the only writer of the state after creation, modeled on `reportAutoResumeScheduled` with one adaptation: where that setter writes its state field even on a tab carrying none, this one no-ops on a fieldless tab, because a state without its setting must never be created. Otherwise it follows the pattern exactly: look up the harness tab, no-op when absent or unchanged, otherwise set the state half only — never the setting — and emit `state: dirty` on the message bus. Two callers will share it — the local wiring in `harness-keep-alive-6-keep-alive-local-wiring.md` and the remote session in `harness-keep-alive-10-remote-keep-alive-state-frame.md` — and neither reaches into the tab directly.

## Preserved behavior

1. A harness view payload for a tab without the setting is forwarded exactly as today, with no property added, dropped, or rebuilt. The regression to avoid is the field (or the extraction) leaking a `keepAlive` key, or any other key, onto ordinary payloads. Pinned by `src/tab/view.test.ts` "leaves an existing harness payload otherwise untouched", which must keep passing.
2. The launch facts `open` already carries onto a child tab keep arriving unchanged when `keepAlive` joins the same lists. The regression to avoid is the added name displacing or reordering `model`, `effort`, or `role` on ordinary and delegated launches. Pinned by `src/harness/tab-spawn.test.ts` "carries a delegated launch's model and effort onto the child tab payload", which must keep passing.

## Assumptions

1. `HarnessView` is defined in `src/tab/types.ts:68` `export type HarnessView = {` and already carries a lifecycle state field in the shape this follows: `src/tab/types.ts:104` `autoResumeState?: 'scheduled' | 'resumed'`.
2. The line limit counts code excluding blanks and comments: `eslint.config.mjs:63` `'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }]`. Measured against that rule at planning time, `src/tab/types.ts` stands at 199 code lines and `src/harness/manager.ts` at exactly 200.
3. Tab creation already builds the harness view in one place: `src/harness/tab-record.ts:11` `export function newHarnessTabRecord(options: SpawnTabOptions, tabCount: number)`, with the view built at `src/harness/tab-record.ts:14` `const harness: HarnessView = {`.
4. The launch options object already carries every per-launch fact tab creation stores on the view, beside the place the new field lands: `src/harness/spawn-options.ts:11` `export interface SpawnTabOptions`, with `src/harness/spawn-options.ts:42` `model?: string;` and `src/harness/spawn-options.ts:43` `effort?: string;`.
5. `open` already destructures the parsed launch in one list: `src/harness/manager.ts:141` `const {`, continuing `src/harness/manager.ts:142` `name, workspace, offline, autoApprove, autoResume, browser, mcp, memory, memoryId, model, effort, prompt, remote, role,`.
6. `open` already lists every field into the spawn options object in one call: `src/harness/manager.ts:169` `this.spawnTab({`.
7. The harness payload is forwarded to the client by spreading the tab's own view rather than rebuilding it field by field: `src/tab/view.ts:139` `const harness = tab.harness && (Object.keys(harnessFacts).length === 0`.

## Existing functionality

1. `reportAutoResumeScheduled` in `src/harness/auto-resume-state.ts:8` is the pattern for the new setter, including the unchanged-value no-op and the `state: dirty` emit at `src/harness/auto-resume-state.ts:12` `messageBus.emit('state', { type: 'dirty' });` — with the fieldless-tab guard adapted as decided above, since that setter writes its field even where none exists yet.
2. `newHarnessTabRecord` in `src/harness/tab-record.ts:11` is the one place a harness-launch view is first built, so the field is stored there and nowhere else at creation.
3. `HarnessView` reaches the client through `src/protocol/tab.ts:191` `harness?: HarnessView`, fed by the spread in `src/tab/view.ts:139`, so the new field rides the existing payload with no protocol or view-projection change in this subplan.
4. Both delegated and role-attempt opens funnel through the one `open`: `src/harness/manager.ts:239` `return this.open(launch, invocation, undefined, background);` in `openDelegated`, and `src/harness/manager.ts:251` `failure = this.open(launch, invocation, undefined, undefined, (message) => { refused = message; });` in `openRoleAttempt`. Plumbing `open` once therefore covers requirement 3's ordinary, delegated, and role paths alike.
5. A tab type already lives in its own module and is imported back type-only: `src/tab/harness-runtime-state.ts:1` `export type HarnessTabRuntimeState = {`, imported at `src/tab/types.ts:12` `import type { HarnessTabRuntimeState } from './harness-runtime-state.js';`. The `HarnessView` extraction follows that precedent; per the imports guideline it leaves no forwarding re-export behind in `types.ts`.

## Implementation steps

Each step ends by running `$janissary/scripts/run.mjs check-diff` and must leave the tree green before the next begins.

1. Extract `HarnessView` from `src/tab/types.ts` into the new `src/tab/harness-view.ts` verbatim with its comment, import it type-only back in `types.ts` for `Tab.harness`, point the importers named in Design decisions 2 at the defining file, and move the `HarnessView` re-export in `src/protocol.ts` to the new file. This step is a pure move with no behavior change. Build and check: `$janissary/scripts/run.mjs check-diff`.
2. In `src/tab/harness-view.ts`, add the optional `keepAlive` field with a comment in the style of its neighbors, importing `KeepAliveSetting` and `KeepAliveState` type-only from `../harness/keep-alive-setting.js`. In `src/harness/spawn-options.ts`, add `keepAlive?: KeepAliveSetting` beside `model` and `effort` with its type-only import. In `src/harness/tab-record.ts`, store the field at creation when present, as the fresh copy decided above. Build and check: `$janissary/scripts/run.mjs check-diff`.
3. In `src/harness/manager.ts`, add the name `keepAlive` to the `open` destructuring list and to the `spawnTab` options list, adding no lines and no import. Build and check: `$janissary/scripts/run.mjs check-diff`.
4. Add `src/harness/keep-alive-state.ts` with `reportKeepAliveState`. Nothing calls it yet; that is intended. Build and check: `$janissary/scripts/run.mjs check-diff`.
5. Add the tests named under Tests. Build and check: `$janissary/scripts/run.mjs check-diff`.
6. Add a `keepAlive` bullet to the harness payload list in `product/specs/harness.md` (the Harness tab data section, beside `autoResumeState`): present only on a keep-alive launch, holding the setting and its state, starting at `waiting`, changed only through the setter. Build and check: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/harness/tab-spawn.test.ts`, driving `HarnessManager` through its existing fake-managers harness: an ordinary launch with `--keep-alive 5 --keep-alive-limit 20` creates a tab whose harness view carries `{ setting: { minutes: 5, limitMinutes: 20 }, state: 'waiting' }`, and a launch without the flag creates one with no `keepAlive` property (requirements 1 and 3); the same present-at-`waiting` assertion for a remote (`on <host>`) launch through the same `open`; the delegated child launched through the test file's existing background-launch helper, extended to pass a setting, carries it at `waiting` (requirement 3); a role attempt opened through `openRoleAttempt` with a launch carrying a setting carries it at `waiting` under the returned label (requirement 3); and a tab built through `attachRemote` from options holding a setting object keeps its own copy when the caller's object is mutated afterwards — equal in value, not the same object (requirement 1's copy rule).
- `src/tab/view.test.ts`: a harness tab whose view carries `keepAlive` projects through `buildTabView` with the nested field intact, including when the context supplies `memoryOpenable` so the spread branch at `src/tab/view.ts:139` is the one taken (requirements 1 and 3, forwarding half).
- `src/harness/keep-alive-state.test.ts` (new), modeled on the fake-managers setup in `src/harness/auto-resume-wire.test.ts` (a stubbed `harnessTab` lookup over a hand-built tab) and the dirty-count subscription pattern in `src/harness/busy-status.test.ts:586` `subscription = messageBus.on('state', 'dirty', () => { dirtyCount += 1; });`: a changed state is written and emits exactly one dirty, with the setting half left equal and untouched; a missing tab, a harness tab without the field, and an unchanged state each write nothing, emit no dirty, and — for the fieldless tab — leave no `keepAlive` property created (requirement 2).

## Out of scope

- Building the keep-alive module, feeding it, or reporting through the setter (`harness-keep-alive-6-keep-alive-local-wiring.md`).
- The metadata icon and tooltip that read the field (`harness-keep-alive-7-keep-alive-icon.md`).
- Carrying the setting over the remote wire or into session records (`harness-keep-alive-8-remote-setting-transport.md`, `harness-keep-alive-9-remote-session-persistence.md`). The other `SpawnTabOptions` construction sites — the projected-child options in `src/remote/child-tab-options.ts` and the attach/restore paths — therefore gain no setting in this subplan; the field is optional, so they compile and behave as today until those subplans supply it, and the projected-child refresh that later replaces the setting half of an existing field (keeping its state) is that subplan's writer, not this one's.
- Changing the setting on a harness that is already running; it is set at launch only.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` after every implementation step. It must pass each time, and after step 5 its selected tests must include the new cases.
2. This subplan has no user-visible surface yet — nothing reads the field and nothing calls the setter — so verify by reading the diff: the only writes of the new field are tab-record creation and `reportKeepAliveState`; `src/harness/manager.ts` gained no lines; both `src/tab/types.ts` and the new `src/tab/harness-view.ts` sit under the 200-code-line limit; and no file still takes `HarnessView` from `src/tab/types.ts` — the only remaining reference there is `Tab.harness`, fed by the type-only import from `./harness-view.js`.
