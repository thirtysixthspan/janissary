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

1. Add the owner predicate to the run service, with the action-to-owner table: `launch` needs a caller identity; `list`, `status`, `result`, `send`, `answer`, and `cancel` need the caller owner; `progress` and `complete` need the child owner.
2. Apply it in the action dispatcher before any read, and again after every await.
3. Register the waiter cleanup on the MCP abort signal in the result wait and the question answer path.
4. Extend `src/mcp/handler.test.ts` with the cases below.

Each numbered step ends with a green checkpoint: run `$janissary/scripts/run.mjs check-diff` and leave the tree green before the next step.

## Tests

`src/mcp/handler.test.ts`:

- The caller can read, send to, answer, and cancel its own run.
- Another caller's run ID returns `run_not_found` for each of those actions.
- The child can report progress and complete its own run.
- The child cannot read or cancel its run as the caller, and the caller cannot complete it.
- A result wait aborted by the MCP request returns without cancelling the run.
- A run discarded during an awaited action is not exposed afterwards.

## Out of scope

- The resource read (subplan `harness-delegation-12-run-resource.md`).
- Question routing and answer matching (subplans `harness-delegation-13-caller-question-routing.md` and `harness-delegation-14-clarification-answers.md`).
- Remote ownership projection (subplan `harness-delegation-22-remote-child-projection.md`).

## Verification

`$janissary/scripts/run.mjs check-diff`

Then from two harness tabs, have the first launch a child and have the second try `status`, `send`, `answer`, and `cancel` with that run ID. Each must return `Harness run not found.` with no status details.
