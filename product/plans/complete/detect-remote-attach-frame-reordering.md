# Detect a busy snapshot applied after a live idle report
**Complexity: 1/10** — 1 requirement and 2 verification scenarios with no production code edits (p=2.47)

## Goal

Make the existing remote attach regression fail if a busy snapshot overwrites the fresh idle badge raised by a later live report.

## Requirements

1. “Verify that the regression fails if the snapshot is applied last.” The held busy snapshot followed by a live conditional idle report must leave the tab idle with an unread badge and a pending escalation.

## Design decisions

- Give the snapshot a busy state so applying it after the live report clears the badge and cancels escalation.
- Keep the existing fake transport, real channel, and fake timers to exercise the normal attach path.

## Preserved behavior

1. In `uses the current badge when applying a live post-delivery report held during attach`, registering the session leaves held status updates deferred. A synchronous update must still fail the test.
2. In the same test, reading the prior badge before the deferred callbacks run lets the live report raise a fresh badge. Resolving the conditional badge request during registration would lose the fresh badge.

## Assumptions

1. `src/harness/busy-status.ts:153` defines `applyBusyTransition`. Its busy branch clears the unread badge and its idle branch arms escalation when a badge is raised.

## Existing functionality

1. `src/remote/pty-session.ts:94` handles `onBusyTransition`. Its deferred callback reads the current badge and applies the report.
2. `src/remote/pty-session.test.ts:64` provides `escalateManagers`, which applies real badge clears and raises while exposing busy-state calls.

## Implementation steps

1. Update the existing attach regression in `src/remote/pty-session.test.ts` to send a busy snapshot before the live idle report. Check that neither busy-state call happens during registration, clear the old badge before the microtask runs, then check the fresh badge, escalation, and busy-to-idle calls. Run `$janissary/scripts/run.mjs check-diff`.
2. State the existing status precedence in `product/specs/remote-server.md` and run `$janissary/scripts/run.mjs check-diff`.

## Tests

Extend the existing case in `src/remote/pty-session.test.ts`. The busy snapshot requests no badge, and the subsequent live idle report requests a badge conditionally. The deferred drain applies both in order and leaves a new badge and pending escalation after the previous badge was read.

## Out of scope

Runtime changes, protocol changes, and command help edits.

## Verification

Run `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`. Temporarily reverse the deferred callbacks in `src/remote/pty-session.ts` and run the focused test. It must fail at the fresh unread badge assertion. Restore the callback order and rerun the test.

The reversed drain failed at the fresh badge assertion. Applying frames during registration failed the pre-drain busy assertion, and reading the badge during registration failed the fresh badge assertion. With the original runtime code restored, the diff check and both remote session suites passed.
