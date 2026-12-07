# Scope harness waiting statuses and blocked events to caller-routed questions

**Complexity: 1/10** — ~4 added lines, 1 file, 3 requirements (p=3.20)

## Goal

Reconcile `product/specs/harness.md` with the implementation. The spec currently says `waiting_for_input` and `waiting_for_usage_limit` are "reported while a question or a resume is pending" and that a blocked event is queued when a run "starts waiting for an answer", which reads as covering any pending question. The implementation reports those statuses only for a caller-routed question held on the run and for a usage-limit pause: a question opened through the ordinary panel on the child's own tab only blocks prompt delivery through the terminal gate, without changing the run's status. This is a wording-only repair of the spec; no code changes.

## Requirements

1. `product/specs/harness.md` § Delegated prompt delivery states that `waiting_for_input` is reported while a caller-routed question is held on the run, not while any question is pending.
2. The same section states that `waiting_for_usage_limit` is reported while a usage-limit resume is pending, and that a question open on the child's own tab through the ordinary question panel blocks prompt delivery without changing the run's status.
3. `product/specs/harness.md` § Delegated run events scopes the blocked event to the start of waiting for a caller-routed answer or a usage-limit resume.

## Design decisions

- Change wording only. `deliveryBlocked` deliberately treats a panel question as a gate condition while `beginClarification` is the sole producer of `waiting_for_input`, so the spec is what is wrong, not the code.
- Leave the existing sentence in § Delegated prompt delivery that a panel question counts as a pending question for delivery. It already describes the gate correctly; the repair adds only the status consequence beside it.
- Scope the blocked event by naming the two transitions that produce it, since `transitionEvent` emits it only when entering `waiting_for_input` or `waiting_for_usage_limit`.

## Preserved behavior

1. A caller-routed question sets `waiting_for_input`, blocks delivery, and returns the run to `running` when answered. Pinned by `src/harness/delegation/delivery.test.ts:270`; the regression to guard against is the run staying `waiting_for_input` or delivering while held.
2. A usage-limit pause sets `waiting_for_usage_limit`, blocks delivery, and resumes on clear. Pinned by `src/harness/delegation/delivery.test.ts:292`.
3. An ordinary panel question blocks delivery without a status transition and delivers once cleared. Pinned by `src/harness/delegation/delivery.test.ts:320`; the regression to guard against is a spec-driven change that starts transitioning the run for panel questions.
4. Blocked and resumed events follow waiting-status transitions in order. Pinned by `src/harness/delegation/delivery.test.ts:857`.

## Assumptions

1. `src/harness/delegation/caller-question.ts:65` `transitionRun(record, { status: 'waiting_for_input', now: now() });` is the only production producer of `waiting_for_input`; `src/harness/delegation/run-pause.ts:10` `status: 'waiting_for_usage_limit',` is the only producer of the other waiting status.
2. `src/harness/delegation/delivery.ts:37` `deliveryBlocked` returns true for `terminal?.needsInput === true` regardless of the run's status, so a panel question gates delivery on its own.
3. `src/harness/delegation/run-settlement.ts:37` `if ((next === 'waiting_for_input' || next === 'waiting_for_usage_limit') && previous !== next) return 'blocked';` is the only source of blocked events.

## Existing functionality

1. `product/specs/harness.md:522` already says "A question open on the child's own tab counts as a pending question even when it was opened through the ordinary question panel rather than routed to the caller" — the delivery half of the contract is documented; only its status consequence is missing.
2. `product/specs/harness.md:528` § Delegated usage-limit continuation already documents `waiting_for_usage_limit` for a pending limit, so the prompt-delivery sentence should not restate it beyond the caller-question split.

## Implementation steps

1. In `product/specs/harness.md` § Delegated prompt delivery, replace the sentence `` `waiting_for_input` and `waiting_for_usage_limit` are reported while a question or a resume is pending, and the run returns to `running` when either clears.`` with wording that says `waiting_for_input` is reported while a caller-routed question is held on the run and `waiting_for_usage_limit` while a usage-limit resume is pending, that the run returns to `running` when either clears, and that a panel question open on the child's own tab blocks prompt delivery without changing the run's status. Build with `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/harness.md` § Delegated run events, replace "a blocked event when it starts waiting for an answer or a usage-limit resume" with wording that names a caller-routed answer rather than any answer. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan: the change edits a functional spec, not application code, so no new tests are written. The existing tests in `src/harness/delegation/delivery.test.ts` must pass unchanged: `stays blocked on a pending caller question even when the screen looks idle, then delivers once answered` (line 270), `stays blocked on a usage-limit pause whose screen looks idle until the resume clears` (line 292), `writes nothing while an ordinary question is pending on the child tab, then delivers once cleared` (line 320), and `delivers started, blocked, resumed, and terminal events in that order` (line 857).

## Out of scope

- Changing the implementation to transition the run for panel questions; that would be a design change coordinating with the caller-routed hold and the usage-limit pause.
- User and developer documentation under `documentation/`, which is owned by `update-documentation.md`.
- The other two entries in `product/backlog/pull-request.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then read `product/specs/harness.md` § Delegated prompt delivery and § Delegated run events against `beginClarification` in `src/harness/delegation/caller-question.ts`, `deliveryBlocked` in `src/harness/delegation/delivery.ts`, and `transitionEvent` in `src/harness/delegation/run-settlement.ts`. No sentence in either section may claim that `waiting_for_input` or a blocked event covers a question opened through the ordinary panel, and `git diff` on the tests must be empty.
