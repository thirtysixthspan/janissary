# Harness delegation 9: stable refusal codes and concise harness messages

**Complexity: 4/10** — ~50 added lines, 7 requirements, 6 scenarios (p=5.25).

Source: `./product/plans/complete/harness-delegation.md`
Depends on: `harness-delegation-8-harness-tool.md`.

## Goal

Every refusal from the `harness` tool uses one of four stable error codes and one short default message, with a separate reason only when it is safe to show. The same refusal covers an unknown run and one the caller may not reach, so a caller cannot probe for run IDs. This subplan defines that contract and the one factory that produces it.

## Requirements

1. Invalid MCP requests report `invalid_request`. (Source requirement 34.)
2. Unknown and inaccessible run IDs share `run_not_found`. (Source requirement 34.)
3. A changed retry reports `request_conflict`. (Source requirement 34.)
4. An action that cannot apply reports `invalid_state`. (Source requirement 34.)
5. The default messages are exactly `Invalid harness request.`, `Harness run not found.`, `Harness launch request conflicts with an earlier request.`, and `Harness action is unavailable in the current state.` for the four codes, in that order. (Source requirement 44.)
6. A separate `reason` is included when it is safe to show. (Source requirement 44.)
7. The specific disconnected message in requirement 40 is preserved, and an inaccessible run ID keeps the shared refusal rather than a distinct one. (Source requirement 44; the disconnected message is owned by subplan `harness-delegation-23-remote-reconnect.md`.)

## Design decisions

- **One refusal factory.** `src/harness/delegation/refusals.ts` maps each code to its fixed message and an optional reason. Callers never build an error string themselves, so a typo cannot create a fifth code or a drifting message.

- **Codes are the contract; messages are defaults.** The code is stable and machine-readable. The message is the documented default, and a caller may show the reason beside it. A refusal never embeds a path, a token, a label, or an internal stack in either field.

- **Inaccessible is indistinguishable from unknown.** The ownership check in subplan `harness-delegation-11-run-ownership.md` reports `run_not_found` for both a missing ID and an ID owned by another session. This is deliberate: a distinct refusal would confirm that the ID exists.

- **`invalid_state` covers a late or inapplicable action.** Answering an already settled question, sending to a terminal run, cancelling after settlement in a way that changes nothing, or acting on a run paused in a state that does not accept the action all use this code. Repeated cancellation is the exception: it returns the existing terminal status as a success, per source requirement 35.

- **The disconnected message is the one documented exception.** During a remote reconnect window a new launch is refused with `invalid_state` and exactly `Remote caller is disconnected.` rather than the default message. The code stays the same and the reason slot carries the specific text.

## Preserved behavior

None found. This subplan adds new modules and changes no existing behavior.

## Assumptions

None found beyond the source's own wording.

## Existing functionality

1. `src/mcp/tools.ts:18` defines `ToolResult` as `{ text: string; isError: boolean }`. A refusal is returned through it with `isError: true`, so every harness refusal reaches the caller exactly like an existing tool error.
2. `src/mcp/handler.ts:11` defines `toolResult`, which wraps text and the error flag into the MCP call result. No new MCP error type is introduced.

## Implementation steps

1. Create `src/harness/delegation/refusals.ts` with the four codes as a union type, the fixed default message table, and a factory that takes a code and an optional safe reason.
2. Use the factory in admission, the retry index, settlement lookups, and the action dispatcher. Replace any ad hoc error string in those paths. This reaches `src/harness/delegation/run-service.ts`, which is where the retry lookup and the result-wait refusal are produced, so the service returns the factory's `request_conflict` and `invalid_request` refusals instead of ad hoc ones.
3. Add the ownership refusal from subplan `harness-delegation-11-run-ownership.md` as `run_not_found`, with no reason that would distinguish it from a missing ID. This subplan delivers only the shared `run_not_found` factory entry point; the ownership check itself stays with subplan 11.
4. Add the disconnected refusal as `invalid_state` with the exact reason. This subplan exports the exact reason from the factory contract; the remote admission hook that uses it stays with subplan 23.
5. Extend `src/mcp/handler.test.ts` and `src/harness/delegation/run.test.ts` with the cases below. Also update the two validator-refusal expectations in `src/mcp/manager-http.test.ts`: they assert the exact malformed-call text, and requirement 1 makes that text the `invalid_request` default message with the field reason beside it.
6. Update `product/specs/harness.md` so the delegated-run spec documents the four stable refusal codes, their exact default messages, the separate safe reason, and the disconnected exception. The build task requires every feature to be reflected in the functional specs, and this file is not otherwise named by the plan.

Each numbered step ends with a green checkpoint: run `$janissary/scripts/run.mjs check-diff` and leave the tree green before the next step.

## Tests

`src/mcp/handler.test.ts` and `src/harness/delegation/run.test.ts`:

- Each code returns its exact default message and the error flag.
- A malformed call returns `invalid_request`; a changed retry returns `request_conflict`; an inapplicable action returns `invalid_state`.
- A missing run ID and a run owned by another session both return `run_not_found` with identical text.
- A safe reason appears beside the message, and an unsafe one (a path or a token) never does.
- A launch during a remote reconnect window returns `invalid_state` with `Remote caller is disconnected.`
- Repeated cancellation returns the terminal status, not `invalid_state`.

## Out of scope

- Identity resolution and the resource read (subplans `harness-delegation-10-caller-identity.md` and `harness-delegation-12-run-resource.md`).
- Question-specific state rules (subplans `harness-delegation-13-caller-question-routing.md` and `harness-delegation-14-clarification-answers.md`).
- The remote reconnect window's timing (subplan `harness-delegation-23-remote-reconnect.md`).

## Verification

`$janissary/scripts/run.mjs check-diff`

Then grep the new delegation modules for error strings and confirm every refusal is produced by the factory: no literal `Invalid harness request.` or sibling message appears outside `refusals.ts`.
