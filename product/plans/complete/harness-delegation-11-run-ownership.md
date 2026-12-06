# Harness delegation 11: enforce caller and child ownership on every run action

**Complexity: 3/10** — ~60 added lines, 4 requirements, 6 scenarios (p=4.82).

Source: `./product/plans/complete/harness-delegation.md`
Depends on: `harness-delegation-10-caller-identity.md`.

## Goal

Possessing a run ID is not authorization. This subplan puts one ownership check in front of every run action: the authenticated caller may read, send to, answer for, and cancel its own runs; the authenticated child may report progress and complete only its own run; and ownership is checked again after any awaited operation before data is returned.

## Requirements

1. The authenticated caller owns read, send, answer, and cancel for its runs. (Source implementation step 3.)
2. The authenticated child owns progress and completion for its own run. (Source implementation step 3.)
3. Session ownership is rechecked after an awaited operation before data is exposed. (Source implementation step 3.)
4. The request's waiter is cancelled on MCP abort. (Source implementation step 3.)

## Design decisions

- **One owner predicate per record.** A record names the caller incarnation and, once launched, the child tab's incarnation. `canAct(record, identity, action)` maps an action to the allowed owner and compares incarnations. A missing or mismatched owner produces the shared `run_not_found` refusal, never a distinct one.

- **Check, await, check again.** Any action that awaits (a result wait, a question settlement, a remote round trip) re-reads the record and rechecks ownership before it returns or streams data. A record that was discarded or whose session ended during the await is no longer exposed.

- **Abort is request-scoped.** The MCP request signal aborts the wait it belongs to. It removes the waiter and settles the tool call; it never cancels the run. That remains the caller's explicit `cancel` action.

- **The child is a first-class identity.** The child tab's scoped bearer is registered like any harness's, so `progress` and `complete` resolve the same way as caller actions. The record's child incarnation is the only identity allowed to complete it.

## Preserved behavior

None found. This subplan adds new modules and changes no existing behavior.

## Assumptions

1. `TabRuntime.incarnation` at `src/tab/types.ts:308` is the never-reused identity that ownership compares. (Source assumption 5.)

## Existing functionality

1. `src/mcp/guard.ts:25` already attaches a `sourceId` for a scoped bearer, and `src/mcp/manager.ts:126` registers it by label. Both the caller and the child use this one mechanism.
2. `src/mcp/handler.ts:21` passes the request's abort signal to the executor. Reuse it rather than creating a second signal.

## Implementation steps

1. Add the owner predicate to the run service, with the action-to-owner table: `launch` needs a caller identity; `list`, `status`, `result`, `send`, `answer`, and `cancel` need the caller owner; `progress` and `complete` need the child owner. It lives in `src/harness/delegation/run-service.ts`, which also gains the owned-record lookup the dispatcher uses and the `progress` and `complete` entry points. To compare the child owner it needs the child tab's incarnation on the record, so this step also reaches:
   - `src/harness/delegation/run-record.ts` — the record and `RunChild` gain the child incarnation beside the existing child label and process id.
   - `src/harness/delegation/run-settlement.ts` — `attachRunChild` stores the incarnation with the other child fields.
   - `src/harness/delegation/local-launch.ts` — the child's started edge records the child tab's incarnation, assigning the tab runtime's lazy incarnation so the record and the child's MCP ingress resolve the same value.
   - `src/harness/delegation/run-registry.ts` — closing the child tab retires the child incarnation with the label and process id, so a reused label cannot be mistaken for it.
   - `src/harness/delegation/run.test.ts` — the fake Managers used by the OpenCode selection tests gains the `byLabel` lookup the started edge now reads, returning no tab.
2. Apply it in the action dispatcher `src/harness/delegation/tool.ts` before any read, and again after every await. The run-addressed half of the dispatcher moves to `src/harness/delegation/run-action.ts`, with the acknowledgement projection it needs, so both files stay under the 200-line production limit; `tool.ts` keeps launch, list, the schema, and the event projection.
3. Register the waiter cleanup on the MCP abort signal in the result wait and the question answer path. The result wait already owns its abort listener in `src/harness/delegation/run-wait.ts`, and this step verifies it with a handler case. The question answer path and its waiter belong to subplan `harness-delegation-14-clarification-answers.md`, which owns the pending clarification this subplan only gates; no waiter exists here yet to clean up.
4. Extend `src/mcp/handler.test.ts` with the cases below.
5. Update `product/specs/harness.md` with the ownership contract, since the build task requires every feature to be reflected in the functional specs and the delegated-run sections there already own caller identity and refusals.

Each numbered step ends with a green checkpoint: run `$janissary/scripts/run.mjs check-diff` and leave the tree green before the next step.

## Tests

`src/mcp/handler.test.ts`:

- The caller can read, send to, answer, and cancel its own run.
- Another caller's run ID returns `run_not_found` for each of those actions.
- The child can report progress and complete its own run.
- The child cannot read or cancel its run as the caller, and the caller cannot complete it.
- A result wait aborted by the MCP request returns without cancelling the run.
- A run discarded during an awaited action is not exposed afterwards.

For `send` and `answer`, ownership is the only behavior this subplan owns: their delivery and matching belong to subplans `harness-delegation-15-delivery.md` and `harness-delegation-14-clarification-answers.md`, so the caller case asserts the owned gate admits the caller while the action keeps its current unavailable refusal.

## Out of scope

- The resource read (subplan `harness-delegation-12-run-resource.md`).
- Question routing and answer matching (subplans `harness-delegation-13-caller-question-routing.md` and `harness-delegation-14-clarification-answers.md`).
- Remote ownership projection (subplan `harness-delegation-22-remote-child-projection.md`).

## Verification

`$janissary/scripts/run.mjs check-diff`

Then from two harness tabs, have the first launch a child and have the second try `status`, `send`, `answer`, and `cancel` with that run ID. Each must return `Harness run not found.` with no status details.
