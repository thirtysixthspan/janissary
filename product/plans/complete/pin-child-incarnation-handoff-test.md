# Pin the child-incarnation handoff test against a missing incarnation

**Complexity: 1/10** — test-only pin: no production lines or files changed, 6 requirements, 2 scenarios (p=3.36).

## Goal

The delegated-launch case that records the child tab's incarnation compares the run record with `tabRuntime(childTab).incarnation`, but both sides read as `undefined` when the handoff is dropped, so the assertion passes against exactly the regression it was added to catch. Strengthen the case so the child tab's incarnation must be a defined string before the record is compared, while keeping the existing retirement assertions and touching no production code.

## Requirements

1. The test reads the child tab's incarnation into a local exactly once.
2. Before any comparison with the run record, it asserts that local is a string: `expect(incarnation).toEqual(expect.any(String))`.
3. It asserts the run record's `childIncarnation` is that same local: `expect(service.get('run-1')?.childIncarnation).toBe(incarnation)`.
4. The existing close-tab assertions stay unchanged: the run settles `cancelled` with `CHILD_TAB_CLOSED_REASON` and no longer has `childIncarnation`.
5. `product/specs/harness.md` §Delegated run ownership states that with no child incarnation recorded, no identity can report progress or complete the run.
6. No production code changes.

## Design decisions

- Read the incarnation into one local and use it for both the guard and the comparison, so the value that must be defined is the value compared.
- Use `expect.any(String)`, the suite's existing idiom for a defined string (for example `src/questions.test.ts:375` and `src/monitor/manager.test.ts:183`), rather than a bespoke matcher.
- Keep the case in the delegated-launch suite, which drives the real `RunService` and `LocalLaunch` handoff over fake managers; a unit test of the private `childIncarnation` would not pin the record.

## Preserved behavior

1. Closing the child tab still retires the child identity while keeping the record readable: the same case's close assertions at `src/harness/manager.test.ts:1320-1323`. The regression guarded is a retirement change that keeps `childIncarnation` after close or removes the record.
2. The started edge still records the exact child label and PTY identity: `records the exact tab and PTY identities on the run` at `src/harness/manager.test.ts:1301-1309`. The regression guarded is changing the attach payload shape while adding the incarnation guard.
3. A child tab close still settles cancelled with the shared reason: `settles cancelled with Child tab closed. when the child tab closes after startup` at `src/harness/manager.test.ts:1385-1395`. The regression guarded is losing the cancellation path.

## Assumptions

1. `src/harness/manager.test.ts:1317-1318` holds the assertion under repair: `const childTab = tabs.at(-1)!;` followed by `expect(service.get('run-1')?.childIncarnation).toBe(tabRuntime(childTab).incarnation);`.
2. `src/tab/runtime.ts:9-13` `tabIncarnation(tab)` performs `runtime.incarnation ??= randomUUID()` and returns it, so the started handoff mints the child tab's incarnation.
3. `src/harness/delegation/local-launch.ts:132-137` `started` calls `attachRunChild(this.record, { label, processId: ptyId, ...this.childIncarnation(label) }, this.now())`.
4. `src/harness/delegation/local-launch.ts:147-150` `childIncarnation` returns `{ incarnation: tabIncarnation(tab) }`, or `{}` when the tab is gone.
5. `src/harness/delegation/run-settlement.ts:87-94` `attachRunChild` stores `childIncarnation` only when the payload carries one.
6. `src/harness/delegation/run-registry.ts:57-64` `closeChildTab` deletes `childLabel`, `childProcessId` and `childIncarnation` without removing the record.

## Existing functionality

1. `src/tab/runtime.ts:4-7` `tabRuntime(tab)` already creates the tab runtime lazily, and `src/harness/manager.test.ts:19` already imports it, so no import changes are needed.
2. `src/harness/manager.test.ts:1214-1253` `delegatedLaunch` already wires a real `RunService` and `LocalLaunch` over the fake managers with a pending workspace, so the fixture needs no change.

## Implementation steps

1. In the delegated-launch case at `src/harness/manager.test.ts:1311`, read `tabRuntime(childTab).incarnation` into a local, assert the local with `expect.any(String)`, then compare it with `service.get('run-1')?.childIncarnation`. Leave the close-tab block that follows untouched. Run `$janissary/scripts/run.mjs check-diff`.
2. Add one sentence to §Delegated run ownership in `product/specs/harness.md`: with no child incarnation recorded, no identity can report progress or complete the run. Keep every existing sentence.
3. Confirm the diff contains only the test and spec changes. Run `$janissary/scripts/run.mjs check-diff` again if a step needed adjustment.

## Tests

- `src/harness/manager.test.ts`, case `records the child tab incarnation at start and retires it when the child tab closes`: the strengthened case covers Requirements 1-4 through the real handoff. No new case is needed; the existing one becomes the regression test that fails when the handoff is never recorded or when the child tab never mints an incarnation.
- The retirement path is already asserted in the same case and in `settles cancelled with Child tab closed. when the child tab closes after startup`.

## Out of scope

- Production changes to `src/harness/delegation/local-launch.ts`, `run-settlement.ts`, `run-registry.ts`, or `src/tab/runtime.ts`.
- The other delegated-launch cases.
- User and developer documentation under `documentation/user-documentation/` or `documentation/developer-documentation/`, which `update-documentation.md` owns.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it reports no lint, typecheck, or test failure. Then run the single case with vitest and confirm it passes; temporarily make `childIncarnation` in `src/harness/delegation/local-launch.ts` return `{}` to simulate a dropped handoff, rerun the case and confirm it fails on the string assertion, then restore the file and confirm it passes again. That shows the case can no longer pass when the handoff is never recorded.
