# Cover the delegated run lifecycle's failure paths

**Complexity: 2/10** - 0 production lines, 0 production files, 6 requirements, 6 test scenarios (p=3.67).

## Goal

The delegated run lifecycle added cancellation, provisioning, and child teardown, but its test suite exercises only the happy paths. A throwing workspace request, a clone that rejects readiness, a child spawn that rejects, a child stop that rejects, a descendant cascade, and an unknown run id each take a branch of `RunLifecycle` that no test reaches, so an error-path regression would ship unseen. This repair pins each branch with a focused test and records the resulting behavior in the delegated-run spec; it changes no production behavior.

## Requirements

1. A `requestWorkspace` that throws settles the run `failed`, records the thrown error's message as its reason, leaves no workspace request on the record, and returns the settled status from `provision`.
2. A workspace whose `ready` rejects settles the run `failed`, clears the record's workspace request, never spawns the child, and returns the settled status.
3. A `spawnChild` that rejects settles the run `failed` and stops the child handle it registered before rejecting, exactly once.
4. A `stopChild` whose promise rejects does not escape `cancelRun`: the call returns the latched `cancelled` status and the rejection is handled rather than left unhandled.
5. `cancelDescendants` on a parent returns only its descendants' statuses, in direct-child order, and leaves the parent live and unaborted.
6. `cancelRun` on an unknown run id returns `undefined` and publishes nothing.

## Design decisions

- Test the lifecycle directly through `lifecycleFixture` and extend the existing `fakeWorkspace` with a `reject` for its `ready` promise instead of adding a second workspace double; the suite already shares one shape.
- Assert the settled record state (status, terminal latch, reason, cleared workspace request) as well as the returned status, because the return value and the record are the two observable outcomes of `provision`.
- Pin child-stop containment by rejecting the stop promise and letting the suite's unhandled-rejection detection be the failure signal; no production change is needed to make it observable.
- Assert `cancelDescendants` statuses with `toEqual` so both the count and the order are pinned, and assert the parent's status, latch, and abort signal stay untouched.
- Keep the spec edit to one sentence in `### Delegated run records` for provisioning failure and one clause in `### Delegated run cancellation` for teardown containment, describing outcomes only.

## Preserved behavior

1. Cancelling a provisioning run still settles it `cancelled`, cancels the pending workspace, and never spawns the child. Representative existing test: `installs the token before the workspace request and cancels it without spawning the child` in `src/harness/delegation/run.test.ts:465`. Regression to guard: a fake-workspace change that no longer resolves `ready` or no longer exposes the same handle would break it.
2. A child spawn that finishes after the run settled is still stopped when it appears. Representative existing test: `stops a child whose spawn finishes after the run was cancelled` in `src/harness/delegation/run.test.ts:546`. Regression to guard: changing the `stopChild` lookup or clearing the handle early would leave a late child unstoppable.
3. Every existing case in `run cancellation lifecycle` keeps passing; the change is additive only. Representative existing test: `cancels only the run it names and leaves a sibling run live in the same registry` in `src/harness/delegation/run.test.ts:710`.

## Assumptions

1. `provision` returns `record.status` on every failure path (`src/harness/delegation/run-lifecycle.ts:89` `async provision(record: RunRecord, hooks: ProvisioningHooks): Promise<RunStatus>`), so a settled failure is observable both from the promise and from the record.
2. `requestWorkspace` contains a throwing hook (`src/harness/delegation/run-lifecycle.ts:141` `private requestWorkspace(record: RunRecord, hooks: ProvisioningHooks): WorkspaceRequest | undefined` with `try { return hooks.requestWorkspace(record); } catch (error) { this.fail(record, error); return undefined; }`), so the throwing case never rejects `provision`.
3. `fail` stops the child after a successful settlement (`src/harness/delegation/run-lifecycle.ts:150` `private fail(record: RunRecord, error: unknown): void`), so a handle registered before a rejected spawn is stopped by the failure path itself.
4. `stopChild` clears the handle first and swallows both a synchronous throw and a rejected promise (`src/harness/delegation/run-lifecycle.ts:156` `const stop = record.stopChild; record.stopChild = undefined;` then `void result.catch(() => {});`), so a rejecting stop is contained and runs once.
5. `fakeWorkspace` already builds its readiness promise with `Promise.withResolvers<void>()` (`src/harness/delegation/run.test.ts:441`), so exposing its existing `reject` needs no new fixture.
6. `lifecycleFixture` supplies a registry and a lifecycle over one clock (`src/harness/delegation/run.test.ts:459`), so each new case gets isolated records.

## Existing functionality

1. `src/harness/delegation/run.test.ts:441` `function fakeWorkspace(): { handle: WorkspaceRequest; state: { cancelled: number; released: number }; resolve: () => void; }` - the shared workspace double with cancel and release counters and a resolvable `ready`; extend its returned object with `reject`.
2. `src/harness/delegation/run.test.ts:459` `function lifecycleFixture(): { registry: RunRegistry; lifecycle: RunLifecycle }` - the registry and lifecycle pair every cancellation case uses.
3. `src/harness/delegation/run.test.ts:464` `describe('run cancellation lifecycle', ...)` - the suite the new cases join.
4. `src/harness/delegation/run-lifecycle.ts:127` `private cascade(parentId, reason, visited, statuses = [])` - the descendant walk whose returned statuses `cancelDescendants` exposes.

## Implementation steps

1. Extend `fakeWorkspace` in `src/harness/delegation/run.test.ts` to return the existing `reject` beside `resolve`, updating its return type and keeping every current call site unchanged.
2. Add the six cases to the `run cancellation lifecycle` suite: the throwing request, the rejecting readiness, the rejecting spawn with a registered handle, the rejecting stop, the descendant-only cascade, and the unknown run id. Put them before the suite's trailing caller-prompt comment so that comment stays last.
3. Record the pinned outcomes in `product/specs/harness.md`: a provisioning-failure sentence in `### Delegated run records` and a teardown-containment clause in `### Delegated run cancellation`.

Every step ends with `$janissary/scripts/run.mjs check-diff` green before the next one.

## Tests

`src/harness/delegation/run.test.ts`, in `run cancellation lifecycle`, each mapped to its requirement:

- `settles failed with the error reason when the workspace request throws` (requirement 1): `requestWorkspace` throws `new Error('clone refused')`; expect `provision` to resolve `failed`, the record to latch `failed` with reason `clone refused`, and `workspaceRequest` to stay undefined.
- `settles failed and clears the workspace request when readiness rejects` (requirement 2): `fakeWorkspace`, reject its `ready` with `new Error('clone failed')`; expect `provision` to resolve `failed`, the record to latch `failed` with reason `clone failed`, `workspaceRequest` to be cleared, and the spawn counter to stay 0.
- `settles failed and stops a registered child when the spawn rejects` (requirement 3): `spawnChild` sets `run.stopChild` to a recording handle and throws `new Error('spawn failed')`; expect `provision` to resolve `failed` and the handle to be recorded exactly once.
- `contains a rejecting child stop during cancellation` (requirement 4): `record.stopChild` returns a deferred promise; `cancelRun` returns `cancelled`; reject the deferred; expect the record to stay `cancelled` and the suite to report no unhandled rejection.
- `cancels only the descendants and leaves the parent live` (requirement 5): parent, child, and grandchild in one registry; expect `cancelDescendants('parent')` to equal `['cancelled', 'cancelled']`, both descendants cancelled, and the parent still `provisioning` with an unaborted signal.
- `returns undefined for an unknown run id` (requirement 6): `cancelRun('missing')` is `undefined`.

## Out of scope

- Any change to `src/harness/delegation/run-lifecycle.ts` behavior; the entry explicitly forbids it.
- A workspace release that fails after settlement, and a readiness rejection racing a cancellation; neither branch is named by the entry.
- Coverage of the remote projections and the MCP cancel action, which other subplans own.

## Verification

`$janissary/scripts/run.mjs check-diff`

Then run the delegation suite directly and confirm all six new cases and every existing case pass:

```bash
npx vitest run --project server src/harness/delegation/run.test.ts
```

Finally read the new spec paragraphs against the test names to confirm each sentence has a pinning case.
