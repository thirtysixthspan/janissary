# Hold each tab's core ACP session holder on the tab

**Complexity: 5/10** — about 45 added lines across 2 production files carrying 7 requirements and 14 test scenarios (p=5.37)

## Goal

Move each tab's live core ACP session holder from the label-keyed map in `AcpSessionManager` onto the tab's own role runtime, beside the prompt and record state that already lives there. Today the holder, its session, its launch entry and its provider id stay in sync only through repeated runtime-identity comparisons re-derived in `current()`, `providerSessionId()`, `entryOf()` and `isCurrent()`, so a reader added without the identity check can answer for a recycled label using the previous incarnation's session. Storing the holder on the tab makes that class of mistake structural instead of conventional, and removes the map the architecture principles forbid adding more of.

## Requirements

1. The holder carrying session, identity, entry, model, providerId and closing lives on the tab's role runtime (`AcpRoleRuntime` in `src/tab/types.ts` reached through `TabRuntime.acpRoles`), and `AcpSessionManager` no longer keeps a `Map<label, Map<role, holder>>`.
2. Every label-addressed read (`has`, `label`, `sessionIdentity`, `providerSessionId`, `currentSession`, `entryOf`, `isCurrent`) resolves the holder from the runtime of the tab found by that label, so a tab removed or replaced under the same label yields no holder, no identity and no provider id from the earlier incarnation.
3. `session()` reuses the session of a holder already installed on that runtime, and otherwise installs a new holder on the captured runtime before connecting, so the synchronous handedness of today's connect callbacks is unchanged.
4. The connect callbacks' `current()` check passes only while that same holder is still installed on the captured runtime and neither the runtime nor the holder is closing, so callbacks from a closed, replaced or removed session cannot publish, report a provider id, or settle hooks.
5. `providerSessionId()` returns the holder's provider id only while its runtime is not closing, preserving today's answers for a closing runtime that later reopens in tests.
6. `close()`, `closeTab()`, `closeAll()` and `dispose()` keep their signatures and settle each role exactly once: `closeTab()` closes the roles with holders on the tab's runtime, `closeAll()` walks the tab manager's tabs, and clearing a holder happens only when the installed holder is still that same holder.
7. No shape change to `TabRuntime` is needed, and the new holder type reaches the role runtime module through type-only imports that are erased at runtime.

## Design decisions

- Define `AcpSessionHolder` beside `AcpRoleRuntime` in `src/acp/role-state.ts`, with type-only imports of `AcpSession`, `RemoteAcpSession` and `RoleEntry`, and add one optional `sessionHolder` field to `AcpRoleRuntime`. The holder deliberately carries no runtime back-reference: its home is the runtime that stores it.
- Keep the manager's public and protected entry points label-addressed (`session`, `close`, `closeTab`, `has`, `label`, `sessionIdentity`, `providerSessionId`, plus the protected `currentSession`, `entryOf` and `isCurrent` that `AcpManager` uses), and resolve the holder at that boundary through `tabRuntime(tab)` for writes and `existingAcpRoleRuntime` for reads.
- Resolve the closing target in `close()` from the same tab lookup as the holder, and clear the holder field on the captured runtime recorded at install time, so a session replaced during settlement is never cleared by its predecessor's close.
- Keep every runtime-identity outcome that existing tests pin, deleting only the comparisons that the new home makes redundant: `providerSessionId()` keeps its not-closing check, `entryOf()` keeps its live-session and not-holder-closing checks, and `isCurrent()` keeps its session-match and not-holder-closing checks.
- Update the one test fake whose tab manager stub has no `tabs` array (`src/acp/session-manager.test.ts` `setup()`) to expose the array it already closes over, since `closeAll()` now legitimately walks it like the other managers do.

## Preserved behavior

1. A prompt's handshake publishes its record and settles its hooks exactly once, and callbacks arriving after the runtime starts closing are ignored. The regression to avoid is a double settle or a late publish. Representative test: `publishes once and settles once when an early error is followed by a connect` in `src/acp/session-manager.test.ts`.
2. The provider session id is undefined before the handshake hook fires, exact afterwards, independent per role, cleared on close, ignored from a replaced holder's late callback, rejected for a replaced or removed tab and for a closing runtime, and captured when it fires synchronously during connect. Representative test: `captures a synchronous callback fired before the session handle is assigned` in `src/acp/session-manager.test.ts`.
3. The internal session identity stays distinct from the provider id and unchanged by it, and a closed session's replacement starts with a fresh identity. Representative test: `keeps the internal session identity distinct and unchanged by the provider id` in `src/acp/session-manager.test.ts`.
4. Role prompts, model fallback and record feeds keep working across shallow tab copies and label reuse, with the closed generation's late callbacks ignored. Representative test: `retains runtime ownership across shallow copies and ignores a closed generation after label reuse` in `src/acp/record-feed.test.ts`.
5. The tool-less policy recorded on the tab survives a session close and is forgotten when the tab is recreated. Representative test: `keeps the tool-less rule across a closed session, and forgets it when the tab is recreated` in `src/acp/manager.test.ts`.
6. The connections panel rows for a tab's open ACP sessions keep naming and closing the right role. Representative test: the suites in `src/acp/manager.test.ts`, `src/acp/manager-fallback.test.ts` and `src/plugins/connections-topic-rows.test.ts` pass unchanged.

## Assumptions

1. `acp` is disposed before `tab`, so the tabs are still present when `closeAll()` walks them at shutdown: `src/managers.ts:115` lists `'acp'` and `src/managers.ts:133` lists `'tab'` in `MANAGER_DISPOSE_ORDER`.
2. The tab-close walk sets `runtime.closing` before calling each manager's `closeTab(label)`, and `acp` is in that walk: `src/tab/cleanup.ts:25` sets `runtime.closing = true` and `src/tab/cleanup.ts:55` calls `managers[name].closeTab(label)`, with `'acp'` named at `src/managers.ts:164`.
3. `tabRuntime(tab)` creates the runtime once and reuses it, so a holder installed on it survives shallow tab copies: `src/tab/runtime.ts:4` (`tab.runtime ??= { busy: false, context: [], queue: [] }`).
4. Prompt settlement runs its after-settlement callback synchronously, which is where today's close deletes the holder and kills the session: `src/acp/response.ts:89` and `src/acp/response.ts:96` call `afterSettlement?.()`.
5. Role prompt and record state already lives on `TabRuntime.acpRoles`, keyed by role: `src/tab/types.ts:314` declares `acpRoles?: Partial<Record<AcpRole, AcpRoleRuntime>>`.

## Existing functionality

1. `acpRoleRuntime(runtime, role)` creates and returns a role's runtime state, and `existingAcpRoleRuntime(runtime, role)` reads it without creating it; both are reused at the new resolution boundary: `src/acp/role-state.ts:15` and `src/acp/role-state.ts:20`.
2. The label-addressed API being preserved, including the protected readers `AcpManager` calls: `src/acp/session-manager.ts:31` declares `has`, and `src/acp/manager.ts:177`, `src/acp/manager.ts:191` and `src/acp/manager.ts:194` call `entryOf`, `currentSession` and `isCurrent`.
3. `closeSubagentSession` and `settleAcpPrompt` already take the label and role and settle against the tab found by label, so the close path keeps reusing them unchanged: `src/acp/session-manager.ts:147` and `src/acp/session-manager.ts:148`.

## Implementation steps

1. Add `AcpSessionHolder` and the `sessionHolder` field to `AcpRoleRuntime` in `src/acp/role-state.ts`, using type-only imports for `AcpSession`, `RemoteAcpSession` and `RoleEntry` so no runtime import is added. Build with `$janissary/scripts/run.mjs check-diff`.
2. Rewrite `src/acp/session-manager.ts` around the holder's new home: delete the `sessions` map, `RoleSessions` and `sessionsFor`; resolve the holder from the tab's runtime in every label-addressed reader; install the holder on the role runtime in `session()` before connecting and make `current()` check the holder is still installed on the captured runtime; make `closeTab()` close the roles with holders on the tab's runtime, `closeAll()` walk `managers.tab.tabs`, and holder clearing remove the field only when it still holds that same holder on the captured runtime. Keep `session()`, `close()` and `closeTab()` signatures unchanged. Build with `$janissary/scripts/run.mjs check-diff`.
3. Give the `setup()` fake in `src/acp/session-manager.test.ts` the `tabs` array its tab stub already closes over, so `dispose()` can walk it. Build with `$janissary/scripts/run.mjs check-diff`.
4. Add the new cases named in Tests to `src/acp/session-manager.test.ts`: the holder is installed on the tab's role runtime and cleared by close, and a tab replaced under the same label inherits no identity, provider id or holder from its predecessor. Build with `$janissary/scripts/run.mjs check-diff`.
5. Record the recycled-label rule in `product/specs/acp.md` beside the existing provider id paragraph, since a later tab reusing a label starting clean is observable behavior. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/acp/session-manager.test.ts` (new cases): after `session()` starts, the tab's role runtime holds a holder whose identity matches `sessionIdentity('owner')`, and `close('owner')` clears it so `has('owner')` is false. Requirement 1 and 6.
- `src/acp/session-manager.test.ts` (new case): after a session reports a provider id, replacing the tab object under the same label leaves `sessionIdentity('owner')`, `providerSessionId('owner')` and `has('owner')` all empty, where the old map answered with the predecessor's identity. Requirement 2. This case fails against the old implementation on the identity assertion.
- `src/acp/session-manager.test.ts` (existing suites, unchanged assertions): handshake publish and settle-once, the full local and remote provider id lifecycle including replaced, removed and closing runtimes, and synchronous callback capture. Requirements 3, 4 and 5.
- `src/acp/manager.test.ts`, `src/acp/manager-fallback.test.ts`, `src/acp/record-feed.test.ts` and `src/plugins/connections-topic-rows.test.ts` pass unchanged, pinning prompt flow, fallback, record ownership across shallow copies and label reuse, and connection rows. Requirements 4 and 6.

## Out of scope

- Simplifying the connect and handshake state machine inside `session()`; the in-flight guard stays until that lifecycle is simplified separately.
- Moving the role prompt, record or subagent-delivery state that already lives on the role runtime.
- Any other label-keyed manager map; the schedule manager's maps are a separate backlog item.
- Changing plugin ACP capabilities, the wire contract, or any command behavior.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it is clean. Then run the five pinned suites directly with `npx vitest run src/acp/session-manager.test.ts src/acp/manager.test.ts src/acp/manager-fallback.test.ts src/acp/record-feed.test.ts src/plugins/connections-topic-rows.test.ts` and confirm every suite passes; a failure in the provider id or handshake cases means a reader lost its runtime-identity outcome in the move.
