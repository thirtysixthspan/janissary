# Pin that the first OpenCode prompt waits for session selection

**Complexity: 1/10** — test-only: 0 added production lines, 0 production files, 3 requirements, 2 test scenarios (p=2.96).

## Goal

An OpenCode delegated launch applies its requested model and variant to the child's private session before it delivers the first prompt, but no test tells that ordering apart from delivering at the started edge. The launch case named for applying the model first checks only the applied pair and the run status, and its fake terminal has no input spy, so a prompt written before selection would go unnoticed. Pin the ordering in the delivery tests, where the real delivery loop runs over a fake terminal: nothing reaches the child PTY while selection is pending, the first prompt lands once it resolves, and a refused selection writes nothing and settles the run failed.

## Requirements

1. The local launch helper in `src/harness/delegation/delivery.test.ts` accepts a harness name and an OpenCode session provider, and its existing callers keep their current Claude behavior by default.
2. For an OpenCode launch whose session selection is pending, no input is written to the child PTY; once the selection resolves, the first prompt is written exactly once.
3. For an OpenCode launch whose selection is refused, no input is written and the run settles `failed` with the refusal reason.

## Design decisions

- Extend the existing `localLaunch` helper instead of adding a second fixture, so the case still exercises the real `LocalLaunch`, `startDelivery`, and `Delivery` over fake Managers.
- Defer only the session's first call, `variantsFor`, with `Promise.withResolvers`; `apply` and `measured` run normally once the test allows the selection, which keeps the deferred surface small and lets a refusal be expressed by resolving the supported-variant list.
- Observe ordering through the existing `pty.input` spy on the fake Managers: it is the same object the `Delivery` writes through, so any prompt written early would show up there.
- Drive time with the existing fake timers and `tick` helper, and tick several delivery intervals while selection is pending, so a delivery loop started at the started edge would have written by then.

## Preserved behavior

1. The tab-close and question-panel cases keep working through the default helper arguments. `delivery.test.ts` "discards the queue and leaves no pending write" pins the real delivery stack over this fixture.
2. The existing OpenCode selection cases in `src/harness/delegation/run.test.ts` keep their coverage unchanged.

## Assumptions

1. `src/harness/delegation/local-launch.ts:145` starts delivery only from the `selectSession` continuation: `// Delivery starts only after the OpenCode session selection has applied the model and variant`.
2. `src/harness/delegation/local-delivery.ts:29` `startDelivery(record, managers)` constructs the `Delivery` over `managers.pty`, so the fake `input` spy is the write path.
3. `src/harness/input.ts:19` `typeIntoHarness` writes the prompt with `pty.input(ptyId, ...)`, and OpenCode is not paste-framed, so the first write is the bare prompt text.
4. `src/harness/delegation/local-launch.ts:171` returns before any selection when the harness is not `opencode` or no model was supplied, so the OpenCode cases must pass a model (and effort) to `LocalLaunch.start`.

## Existing functionality

1. `src/harness/delegation/delivery.test.ts:307` `localLaunch` already builds a real `RunService` and `LocalLaunch` over fake Managers with a `pty.input` spy, a running child tab, and synchronous `openDelegated` reports; it needs only the harness name and session provider threaded through.
2. `src/harness/delegation/delivery.test.ts:68` `tick` advances fake time by one delivery interval, the unit the pending-window assertion counts.
3. `src/harness/delegation/run.test.ts:1489` `fakeSession` is the existing session fake; the new deferred fake follows its shape but holds `variantsFor` open.

## Implementation steps

1. In `src/harness/delegation/delivery.test.ts`, give `localLaunch` an optional `{ harness, openCodeSession }` argument. Use the harness name for the fake tab's `harness.name`, for `service.launch`, and for `LocalLaunch.start`, passing the OpenCode model and effort (and the provider) when the harness is `opencode`. Run `$janissary/scripts/run.mjs check-diff`.
2. Add a small `deferredSession` helper beside the new cases: `variantsFor` returns a promise resolved by the test, `apply` succeeds, and `measured` reports the requested model and variant. Run `$janissary/scripts/run.mjs check-diff`.
3. Add two cases under a new describe. First, launch OpenCode with the deferred session, flush the started edge, tick several intervals, assert `input` was never called, then resolve the variants, flush, tick once, and assert the first prompt was written once. Second, launch the same way, resolve the variants to an unsupported list, flush, tick, and assert no write and a `failed` record with the refusal reason. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

`src/harness/delegation/delivery.test.ts`:

- "writes the first OpenCode prompt only after the session selection resolves" (new): a deferred session keeps selection pending; three delivery intervals produce no `pty.input` call; resolving the selection writes `task` once to `pty-1`.
- "writes nothing and settles failed when the OpenCode selection is refused" (new): the deferred session resolves with no supported variant; no `pty.input` call occurs and the record is `failed` with `Unsupported variant "high" for model "opencode-go/deepseek-v4-pro".`

## Out of scope

- Changing production code: the ordering already exists in `LocalLaunch.started`.
- Changing the OpenCode selection cases in `run.test.ts`; the entry says to leave them as they are.
- Editing user or developer documentation under `documentation/`.

## Verification

`$janissary/scripts/run.mjs check-diff`, plus a manual check: temporarily start delivery at the started edge (call `startDelivery` before `selectSession` in `LocalLaunch.started`) and confirm the pending-window assertion fails, then restore it. A regression would appear as a `pty.input` call before the deferred selection resolves.
