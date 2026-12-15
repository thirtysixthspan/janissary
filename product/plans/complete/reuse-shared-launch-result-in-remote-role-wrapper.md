# Reuse the shared harness executor's launch-result and identity refusals in the remote role wrapper

**Complexity: 2/10** — ~6 added lines, 2 files, 4 requirements, 5 scenarios (p=4.27), driven by the requirements and scenarios count for a two-file export-and-call refactor with no new units.

## Goal

The remote role launch wrapper in `src/remote/serve-delegation.ts` restates the shared harness executor's launch branch: the unresolvable-caller refusal and the receipt-or-refusal mapping of a service launch outcome. Because the two copies are maintained separately, a change to how launch receipts are projected or to the unavailable-action refusal could land on explicit and local launches while remote role launches keep the old shape. This change deletes the restatement so the wrapper returns the shared executor's own `launchResult` and `identityRefusal` helpers, leaving the relay resolution as the wrapper's only remote-specific logic. The backlog entry that asks for this reads: "Reuse the shared harness executor's launch-result and identity refusals in the remote role wrapper instead of restating them."

## Requirements

1. A remote role launch from an unresolvable caller returns the shared executor's identity refusal and makes no relay read, exactly as the shared executor refuses an unresolvable `launch` caller today.
2. A remote role launch's service launch outcome is returned through the shared launch-result mapping: a receipt carries the same projected `runId` and `status` envelope, and a refusal carries the same refusal text and error flag, as an explicit local launch.
3. The wrapper still resolves the role through the relay before admission, and still passes the per-launch `resolveRole` closure over that one resolution and the caller run's `callerRunId` to the run service exactly as today.
4. Every non-role action and every explicit launch still delegates to the shared executor untouched and never triggers a relay read, and a relay resolution failure still returns the remote-specific `invalid_state` refusal carrying the resolution reason before the run service is entered.

## Design decisions

- Export `launchResult` and `identityRefusal` from `src/harness/delegation/tool.ts`, the file that defines them and already uses them in `createHarnessExecutor`, and import them directly in `src/remote/serve-delegation.ts` under the direct-import rule; no barrel or forwarding module is added, and the helpers are not moved or copied.
- The wrapper keeps only its remote-specific steps in the same order as today: resolve the caller, refuse through `identityRefusal` when the caller is unresolvable, resolve the role through the relay, refuse a relay failure with its reason, look up the caller run, and call `service.launch` with the per-launch resolver and `callerRunId`, returning `launchResult` for that outcome.
- Delete the wrapper's inline receipt projection mapping and every import it leaves unused (`projectLaunchReceipt` and `projection`); `refusalResult` and `refusal` stay for the relay-failure refusal, which is not a shared-executor outcome.

## Preserved behavior

1. A remote role launch from an unresolvable caller is refused before any relay read with the exact unavailable-action text. The regression that must never occur is the wrapper reading the relay, or answering with a different refusal, for a caller that resolves no run identity. Representative existing test: `refuses a remote role launch from an unresolvable caller before any relay read` in `src/remote/serve-mcp.test.ts`.
2. A remote role launch that is admitted returns the launch receipt and walks through the relay as today. The regression that must never occur is the receipt losing its `runId` and `status` shape, or the relay resolution being skipped or repeated. Representative existing test: `walks a remote role launch through the relay, retrying an exact repeat entry` in `src/remote/serve-mcp.test.ts`.
3. A remote role launch the run service refuses — an unknown role or a role with no enabled entries — returns that refusal through the shared mapping and creates no run or clone. The regression that must never occur is a refused role launch surfacing as a receipt, or recording a run. Representative existing test: `refuses an unknown role and an empty role before any run or clone exists` in `src/remote/serve-mcp.test.ts`.
4. A relay failure still refuses the role launch as `invalid_state` carrying the relay's reason, before any run exists, and a later retry under the same `requestId` is admitted once the relay answers. The regression that must never occur is a relay failure being swallowed into a shared launch outcome or poisoning the retry entry. Representative existing test: `refuses a role launch when the relay fails, then admits the same requestId once it answers` in `src/remote/serve-mcp.test.ts`.
5. An explicit launch with a relay bound still goes through the shared executor untouched and triggers no relay read. The regression that must never occur is an explicit launch being resolved as a role or reading the relay. Representative existing test: `launches explicitly with a relay bound without triggering a relay read` in `src/remote/serve-mcp.test.ts`.

## Assumptions

1. The shared executor's launch-result mapping is the `launchResult` helper in `src/harness/delegation/tool.ts:149` — `function launchResult(outcome: LaunchOutcome): ToolResult`, returning `refusalResult(outcome.refusal)` for a refusal and `projection({ ...projectLaunchReceipt(outcome.receipt) })` for a receipt.
2. The shared identity refusal is the `identityRefusal` helper in `src/harness/delegation/tool.ts:156` — `function identityRefusal(action: HarnessAction): ToolResult`, refusing `launch` and `list` as `invalid_state` and every run-addressed action as `run_not_found`.
3. The wrapper's restated identity refusal is the single line `if (caller === undefined) return refusalResult(refusal('invalid_state'));` at `src/remote/serve-delegation.ts:137`, reached only for a `launch` action with a role, so the shared helper returns the same refusal for it.
4. The wrapper's restated launch-result mapping is the ternary at `src/remote/serve-delegation.ts:149` — `'refusal' in outcome ? refusalResult(outcome.refusal) : projection({ ...projectLaunchReceipt(outcome.receipt) })` — over the outcome of the `service.launch` call at `src/remote/serve-delegation.ts:145` with the `resolveRole` closure and conditional `callerRunId`.
5. The wrapper's relay step stays remote-specific and untouched: `resolveRemoteRole` at `src/remote/serve-delegation.ts:138` in `src/remote/serve-delegation-roles.ts`, whose failure outcome already returns `invalid_state` with the resolution reason at `src/remote/serve-delegation.ts:142`.

## Existing functionality

1. `createHarnessExecutor` in `src/harness/delegation/tool.ts:160` already resolves the caller, returns `identityRefusal(request.action)` for an unresolvable caller, and returns `launchResult(service.launch(...))` for a launch, so exporting the two helpers reuses the one implementation both executors share.
2. `projectLaunchReceipt` in `src/harness/delegation/tool.ts:133` projects a launch receipt to `runId` and `status`; it stays private to the shared mapping once the wrapper stops importing it.
3. `RemoteDelegation` in `src/remote/serve-delegation.ts:128` already builds the shared executor as `createHarnessExecutor(this.service, remoteCaller)` and delegates every non-role action and explicit launch to it untouched; only the role-launch branch changes.

## Implementation steps

1. In `src/harness/delegation/tool.ts`, export `launchResult` and `identityRefusal` in place, changing only their declarations; no body, signature, or call site in the shared executor changes. Build with `$janissary/scripts/run.mjs check-diff`.
2. In `src/remote/serve-delegation.ts`, import `identityRefusal` and `launchResult` from `../harness/delegation/tool.js` beside `createHarnessExecutor`, return `identityRefusal(request.action)` for an unresolvable caller, and return `launchResult(outcome)` for the `service.launch` outcome, deleting the inline refusal and receipt projection mapping. Build with `$janissary/scripts/run.mjs check-diff`.
3. In `src/remote/serve-delegation.ts`, remove the imports the deletion leaves unused — `projectLaunchReceipt` from the tool module and `projection` from the tool-result module — keeping `refusalResult` and `refusal` for the relay-failure refusal. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

No new tests: the change is a deduplication with no behavior change, and every mapped outcome is already pinned by the existing tests named under Preserved behavior, which must keep passing unchanged:

- `refuses a remote role launch from an unresolvable caller before any relay read` in `src/remote/serve-mcp.test.ts` — Requirement 1, the identity refusal and no relay read.
- `walks a remote role launch through the relay, retrying an exact repeat entry` and `resolves a remote role launch over the real relay frame bound by the endpoint` in `src/remote/serve-mcp.test.ts` — Requirement 2 receipt branch and Requirement 3 resolver passing.
- `refuses an unknown role and an empty role before any run or clone exists` in `src/remote/serve-mcp.test.ts` — Requirement 2 refusal branch through the shared mapping.
- `refuses a role launch when the relay fails, then admits the same requestId once it answers` in `src/remote/serve-mcp.test.ts` — Requirement 4 relay-failure refusal untouched.
- `launches explicitly with a relay bound without triggering a relay read` in `src/remote/serve-mcp.test.ts` — Requirement 4 non-role delegation untouched.
- The shared executor launch tests in `src/harness/delegation/run.test.ts`, including `links a nested launch to the caller tab run and cancels it as a descendant without a tab close`, pin the same helpers at their original site.

## Out of scope

- Any behavior change to refusals, receipts, relay resolution, admission, or the role walk.
- Moving `launchResult` or `identityRefusal` to a new module, or changing `projectLaunchReceipt` and the tool-result envelope helpers.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`; no documentation-backlog refile is needed because the entry asks for no documentation change.
- Updating the completed feature plan that originally specified the wrapper's replication; completed plans are historical records of that build.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (run as `npm --silent run check:diff -- --quiet` during development) after each implementation step, then confirm the preserved tests named under Tests pass through the diff check's selected related tests. Manual check: issue a remote role launch with a caller identity that carries no incarnation and confirm the reply is the unavailable-action refusal with no relay call recorded, and issue an admitted remote role launch and confirm the reply text and structured content carry exactly `runId` and `status`; a visible failure is any other refusal text, a relay read before the identity refusal, or a receipt missing either field.
