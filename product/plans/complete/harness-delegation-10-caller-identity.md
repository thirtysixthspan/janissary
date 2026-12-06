# Harness delegation 10: resolve the caller's live identity at authenticated ingress

**Complexity: 4/10** — ~70 added lines across 3 MCP files, 6 requirements (p=5.21).

Source: `./product/plans/complete/harness-delegation.md`
Depends on: `harness-delegation-8-harness-tool.md`, `harness-delegation-9-tool-refusals.md`.

## Goal

Every `harness` action must know who is calling before it reads or changes a run. The MCP endpoint already authenticates two kinds of bearer: a harness's own scoped bearer, registered against its launch identity, and the server-wide token shared by every harness. This subplan turns a scoped bearer into a live tab incarnation at ingress, refuses everything when only the shared token is present, and makes that identity survive a caller rename while never surviving a label reuse.

## Requirements

1. The authenticated ingress resolves the credential to a live session incarnation before any `harness` action runs. (Source implementation step 3.)
2. A run ID, a label, and the shared server token confer no delegation access by themselves. (Source implementation step 3.)
3. A scoped bearer's identity survives a caller rename: the run remains reachable from the renamed tab.
4. A reused label never acquires an old run: a new tab incarnation with an old label starts with no runs.
5. A revoked scoped bearer is refused before dispatch. (Source preserved behavior 8.)
6. An existing shared-bearer call never acquires a launch identity. (Source preserved behavior 8.)

## Design decisions

- **Identity is the scoped bearer's source, resolved to an incarnation now.** The guard already attaches `sourceId` for a scoped bearer (`src/mcp/guard.ts:40`). At ingress, the delegation layer resolves that label to the live tab and reads its incarnation. The run service compares incarnations, never labels, for ownership.

- **The shared token stays anonymous.** A call authenticated only by the server token has no `sourceId`. It may still use the ordinary tools, but every delegation action is refused because no caller identity exists. This is the existing shared-bearer rule, applied to the new tool.

- **Rename keeps the incarnation.** Renaming a tab changes its label and leaves its `TabRuntime.incarnation` alone, so an owned run stays owned. The record stores the incarnation; the label is display data.

- **Label reuse starts clean.** A new tab that takes an old label has a new incarnation, so lookups by the old label find no run. No run map is keyed by label.

## Preserved behavior

1. A revoked scoped bearer fails before dispatch. Keep `refuses a revoked scoped bearer before dispatch` in `src/mcp/guard.test.ts` passing. An existing shared-bearer call must never acquire a launch identity. Keep `leaves a shared-bearer request without a launch identity` in that file passing. (Source preserved behavior 8.)

## Assumptions

1. A tab incarnation is the host-owned identity that survives renames and is never reused, described by `incarnation?: string` in `TabRuntime` at `src/tab/types.ts:308` (comment: “Host-owned id for this open tab incarnation. Unlike its label, it is never reused”). (Source assumption 5.)

## Existing functionality

1. `src/mcp/guard.ts:25` defines `guard`, which attaches `{ token, clientId, scopes: [], sourceId }` for a scoped bearer and leaves the shared-token request unauthenticated as an identity. Reuse it; do not add a second bearer parser.
2. `src/mcp/manager.ts:126` defines `registerScope`, which associates a launch credential with a label, and `closeTab` at `src/mcp/manager.ts:130` removes it. The delegation ingress uses that same registration.
3. `src/mcp/handler.ts:15` defines `identityOf`, which passes the `sourceId` to the executor. Extend the executor's identity use rather than reading `authInfo` in the tool body.

## Implementation steps

1. Extend the tool identity carried to the delegation handler with the resolved caller incarnation. Resolve it once at ingress from the scoped bearer's `sourceId` and the live tab table. `src/mcp/tools.ts` declares `ToolIdentity`, so it is the file that gains the optional `incarnation` field; without it the resolved incarnation cannot travel from the handler to the delegation handler.
2. Refuse every delegation action when the identity is absent. Return the shared refusal from `refusals.ts`, with no reason that reveals whether a run exists. `src/harness/delegation/tool.ts` is the delegation handler that owns the action switch and is where every action is refused before dispatch.
3. Key the retry index and run ownership on the incarnation. Keep the label only for display and for the child's tab.
4. On tab close, end the caller session's runs and discard its retry entries through the registry's existing dispose hook. The MCP manager's per-tab release in `src/mcp/manager.ts` is where the closing tab's incarnation is still readable and where its scoped bearer is already revoked.
5. Extend `src/mcp/handler.test.ts` and `src/mcp/manager-http.test.ts` with the cases below.
6. Update `product/specs/harness.md` with the caller-identity contract, since the build task requires every feature to be reflected in the functional specs and no other spec owns delegated-run identity.

Each numbered step ends with a green checkpoint: run `$janissary/scripts/run.mjs check-diff` and leave the tree green before the next step.

## Tests

`src/mcp/handler.test.ts` and `src/mcp/manager-http.test.ts`:

- A scoped bearer whose tab is live reaches the delegation handler with that tab's incarnation.
- A shared-token call reaches the ordinary tools but every delegation action is refused.
- A revoked scoped bearer is refused before dispatch, and the other harnesses' bearers keep working.
- After the caller tab is renamed, an action on its run still succeeds.
- After the label is reused by a new tab, an action on the old run fails as `run_not_found`.
- A missing or invalid bearer, and a rejected Host or Origin, behave exactly as they do for the existing tools.

## Out of scope

- Which actions each owner may perform (subplans `harness-delegation-11-run-ownership.md` and `harness-delegation-12-run-resource.md`).
- Question-specific routing (subplans `harness-delegation-13-caller-question-routing.md` and `harness-delegation-14-clarification-answers.md`).
- Remote identity projection (subplan `harness-delegation-22-remote-child-projection.md`).

## Verification

`$janissary/scripts/run.mjs check-diff`

Then rename a caller tab that owns a run, query `status` by the run ID from the renamed tab, and confirm it succeeds; then close the tab, recreate its old label, and confirm the same query returns `Harness run not found.`
