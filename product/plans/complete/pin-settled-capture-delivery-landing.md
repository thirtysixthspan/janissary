# Pin the settled-capture requirement of the delivery landing check

**Complexity: 1/10** — test-only one-case addition: 0 production lines, 0 production files, ~5 requirements, 2 scenarios, 0 new units (p=3.25)

## Goal

The delivery drain loop clears an in-flight write only when a settled capture taken after the submit shows an empty composer, but every test that reaches a successful landing supplies a settled capture. Nothing fails if the `capture.settled` clause is removed from `writeLanded`, so a later refactor could silently reintroduce merged prompts: two delegated prompts written into one garbled instruction while the caller still holds acknowledgements for both. This repair adds the negative case that pins the clause.

## Requirements

1. The `delivery loop` suite gains a case built on the existing `drain` helper: after the first prompt is written and the injected clock advances past the submit delay, an empty capture timestamped after the submit that is not marked settled leaves `record.delivery.inFlight` true.
2. In that same state, `record.delivery.prompts` still holds the second prompt, and the input spy was not called with it.
3. Marking that same capture settled delivers the second prompt on the next tick.
4. The new case fails when the `capture.settled === true` clause is removed from `writeLanded` in `src/harness/delegation/delivery.ts`.
5. The existing pre-submit and post-submit cases stay unchanged.

## Design decisions

- Reuse the `drain` helper and the `capture(text, capturedAt, settled)` factory in `src/harness/delegation/delivery.test.ts` instead of introducing a new fixture; the helper already exposes the record, the input spy, a mutable terminal, and the clock.
- Build the unsettled state with `capture('❯ ', 1050)`, whose `settled` parameter defaults to false, then replace the very same capture with `capture('❯ ', 1050, true)`; this isolates settledness as the only changed input.
- Assert on `record.delivery?.inFlight`, `record.delivery?.prompts`, and `input` not called with `'second'`, matching the neighboring cases' style.
- Prove the clause's necessity by temporarily deleting `&& capture.settled === true` from `writeLanded`, running the new case to see it fail, and restoring the line; the experiment is manual verification and is never committed.

## Preserved behavior

1. The pre-submit guard: `keeps a write in flight when a settled empty capture predates its submit` in `src/harness/delegation/delivery.test.ts` must keep passing; the regression it guards is clearing the in-flight write on a capture taken before the submit.
2. The post-submit positive path: `writes the next prompt only after a settled empty capture taken after the submit` must keep passing; the regression it guards is never clearing the in-flight write, which would stall the queue forever.

## Assumptions

1. `src/harness/delegation/delivery.test.ts:51` — `function drain(prompts: string[]): Drain` provides `record`, the `input` spy, `terminal`/`setTerminal`, `delivery`, and `advance`.
2. `src/harness/delegation/delivery.test.ts:25` — `function capture(text: string, capturedAt: number, settled = false): ScreenCapture` omits the `settled` field unless asked for it.
3. `src/harness/delegation/delivery.test.ts:69` — `async function tick(times = 1)` advances fake timers by `DELIVERY_RETRY_MS`.
4. `src/harness/delegation/delivery.ts:142` — `private writeLanded(...)` requires `capture.capturedAt >= delivery.writtenAt + ENTER_DELAY_MS`, `capture.settled === true`, and `composerEmpty(capture)`.

## Existing functionality

1. `src/harness/delegation/delivery.test.ts:116` — `keeps a write in flight when a settled empty capture predates its submit` already pins the timestamp half of the landing predicate.
2. `src/harness/delegation/delivery.test.ts:130` — `writes the next prompt only after a settled empty capture taken after the submit` already pins the positive path of the settled clause.
3. `product/specs/harness.md:520` — the `Delegated prompt delivery` spec already states that only a settled capture taken after the submit proves the composer released the write.

## Implementation steps

1. In `src/harness/delegation/delivery.test.ts`, inside the `delivery loop` describe and after the post-submit case, add an `it` case named for the unsettled-after-submit hold. Start `drain(['task', 'second'])`, call `delivery.start()`, `await tick()`, and confirm the first prompt reached `input`. Call `advance(50)`, set `terminal()!.capture = capture('❯ ', 1050)`, and `await tick()`. Assert `record.delivery?.inFlight` is `true`, `record.delivery?.prompts` equals `['second']`, and `input` was not called with `'second'`. Then set `terminal()!.capture = capture('❯ ', 1050, true)`, `await tick()`, and assert `input` was called with `'second'`. Verify with `$janissary/scripts/run.mjs check-diff`.
2. Update `product/specs/harness.md` §Delegated prompt delivery so the sentence about the landing proof also says an unsettled capture taken after the submit never releases the next prompt. Verify with `$janissary/scripts/run.mjs check-diff`.
3. Manually remove `&& capture.settled === true` from `writeLanded` in `src/harness/delegation/delivery.ts`, run the delivery suite to watch the new case fail, restore the clause, and rerun it green. Do not commit the removal.

## Tests

- One new scenario in `src/harness/delegation/delivery.test.ts` (`delivery loop`): an unsettled empty capture taken after the submit keeps the write in flight, and settling the same capture delivers the next prompt. It covers Requirements 1–3.
- The existing pre-submit and post-submit cases are left byte-for-byte unchanged (Requirement 5).
- Requirement 4 is verified by the manual removal experiment in Implementation step 3.

## Out of scope

- Any change to the production landing predicate or its comments; the behavior is already correct.
- Covering a real screen that never settles; the negative case uses a synthetic capture.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then run the delivery suite with the `capture.settled === true` clause removed and confirm the new case fails while the pre-existing cases stay green; restore the clause and confirm the suite passes.
