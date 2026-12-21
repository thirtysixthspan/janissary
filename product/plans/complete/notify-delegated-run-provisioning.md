# Notify callers when a delegated run enters provisioning
**Complexity: 3/10** — About 22 added production lines across one edited module and one new module, with four behavioral requirements and five test scenarios (p=4.38).

## Goal

Notify outstanding-work subscribers when an accepted delegated run begins provisioning so a delayed child start cannot leave a subscriber relying on stale idle state.

## Requirements

1. For “Notify callers when a delegated run enters provisioning,” emit one caller-only outstanding-work notification for each newly accepted run. The subscriber can read the run as outstanding before workspace or child startup.
2. Publish only after the initial prompt, deadline, and receipt bookkeeping are ready. A matching retry from inside the notification returns the original provisioning receipt and emits no additional notification.
3. A refused launch, including a conflicting retry, emits no provisioning notification.
4. The provisioning notification applies with either value of the launch's events flag. That flag controls prompts written to the caller's terminal.

## Design decisions

- Emit the existing delegation bus event synchronously at the end of the new-record launch path, once child startup is queued. The microtask still runs after the service returns the receipt.
- Identify the caller by incarnation. The child has yet to start.
- Extract the existing deferred startup block into a neighboring module because the run service already has 200 lines of code.

## Preserved behavior

1. Workspace startup must remain deferred until after receipt return. “returns the receipt before starting the run” in `src/harness/delegation/run.test.ts` guards that ordering.
2. A matching request must replay the initial receipt even after a status change. “returns the original receipt for a matching retry and publishes no second record” guards against a new run or a fresh receipt.
3. “refuses a retry whose arguments changed for the same session and request key” guards the conflict response. “refuses an invalid launch before a record exists or a workspace request is made” guards against side effects during admission.
4. “hands the role snapshot to startRun only on the new-record path and never fingerprints it” guards snapshot forwarding and retry semantics.

## Assumptions

1. `src/harness/delegation/run-outstanding.ts:5` uses the caller's incarnation and active run records when answering `isRunOutstanding`. It already counts provisioning.
2. `src/harness/delegation/run-service.ts:130` constructs the `LaunchReceipt` before scheduling startup. The admission refusal and retry exits precede record publication.

## Existing functionality

1. `src/harness/delegation/run-settlement.ts:81` emits `outstanding-changed` after settlement state is readable. Reuse that bus event for acceptance.
2. `src/harness/delegation/run-service.ts:138` defers startup with `queueMicrotask` for both local and far-side run hosts.

## Implementation steps

1. Move deferred startup, child retirement wiring, and role attempt wiring from `RunService.launch` to `run-start.ts`. At the end of `launch`, queue startup and publish the caller-only event before returning the saved receipt. For example, an events-off launch with a slow clone still lets a subscriber read the caller as outstanding during provisioning. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The outstanding-work signal arrives during provisioning. Reuse the existing caller status surface and the existing terminal event behavior. There are no new prompts or controls.

## Tests

- In `src/harness/delegation/run-outstanding.test.ts`, test that a subscriber observes a newly accepted run as outstanding before the queued start runs, with terminal events enabled and disabled.
- Verify that a retry inside the subscriber reads the original receipt after prompt and deadline setup, without another notification or record.
- Verify that admission refusal and conflicting retry emit no provisioning notification.

## Out of scope

Queued progress notifications, terminal delivery rules, badge rendering, and launch option changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and `npm --silent run check:diff -- --quiet`. To verify the timing at the run service boundary, subscribe to outstanding changes, launch an events-off run with deferred startup, and query the caller inside the callback. Expect one sample with outstanding work while startup is pending. An empty sample or one arriving after startup shows the regression.

In `product/specs/harness.md`, document that callers count as outstanding as soon as a new run is accepted, including when terminal events are disabled.
