# Apply and measure the OpenCode model for a far-side delegated child before its first prompt

**Complexity: 5/10** — ~81 added lines across 4 production files, 8 requirements (p=5.34)

## Goal

Only the local launch path currently selects the OpenCode child's private session, applies the requested model, and verifies the measured result before the first prompt; the far-side launch spawns the child and starts delivery immediately. This change gives the host that launches a remote child the same selection: it discovers the child's own session through the far-side process table and the run clone directory, applies and measures the model, and withholds the first prompt until that succeeds, so a remote OpenCode child can never run a model the caller never requested while its run still reads as running.

## Requirements

1. `openCodeSessionFor` asks a small host adapter for the child's live terminal id and working directory instead of requiring `managers.pty` and `managers.tab`; the local launch keeps its behavior unchanged.
2. The far-side adapter reports the child terminal live exactly while `RemoteProcesses.states()` holds the child's process id, and reports the run clone directory recorded for the run as its working directory.
3. When a far-side launch is for `opencode` and names a model, the first delivery start happens only after `selectOpenCodeSession` has applied the model and read it back as measured.
4. A far-side selection that refuses, finds no session, or rejects settles the run failed with the refusal or error text and kills the child process; a result that arrives after the run settled changes nothing.
5. The detached selection promise always carries a rejection handler.
6. The OpenCode API runner is injectable in the far-side launch so tests drive selection without starting OpenCode.
7. Tests prove the applied-and-measured-before-first-prompt order, the measured-mismatch failure, and the late-rejection no-op on the far host.
8. The harness spec describes the selection as host-independent (local or far), and the remote-server spec notes that the far host owns it.

## Design decisions

- Introduce `OpenCodeSessionHost` in `opencode-session.ts` with `terminalIdFor(label)` and `cwdOf(label)`, and type `openCodeSessionFor` against it. `LocalLaunch` supplies the adapter from `managers.pty.terminalIdFor` and `managers.tab.cwdOf`, so its behavior is unchanged.
- Keep discovery, the bounded wait, and the selection decision untouched; only the source of the two host facts changes.
- Build the far adapter per run inside `RemoteRunLaunch`: liveness from `this.options.processes.states()`, directory from `this.directories`. The adapter ignores the label because a run has exactly one child process, whose id is the run id.
- Thread an optional `openCodeApi?: OpenCodeApiRunner` through `RemoteDelegationOptions` and `RemoteRunLaunchOptions`, defaulting to `runOpenCodeApi` where the selection is made. Production passes nothing; the test fixture injects a fake.
- Mirror `LocalLaunch.started`: fire the selection as a detached promise (`void ... .then(start delivery).catch(fail selection)`), check `record.terminalStatus` after each await, and start delivery only from the success branch.
- `failSelection` settles first through the latched `settleRun`, then calls `processes.kill(processId)` only when that settlement won, so the ordinary exit path releases the clone lease and discards the child session.
- Move the `Delivery` construction into a private helper so the selection success path and the no-model path share one start.

## Preserved behavior

1. A local OpenCode child still withholds delivery until selection and settles failed on a measured mismatch. Existing test: `src/harness/delegation/run.test.ts` "settles the child as failed when the measured effort disagrees with the request". The regression to prevent: starting delivery before selection or accepting an unmeasured model.
2. A far-side launch of a non-OpenCode harness, or of OpenCode without a model, still spawns the child and starts delivery exactly as before. Existing test: `src/remote/serve-mcp.test.ts` "launches a child here in a fresh run clone with this host's memory id". The regression to prevent: delaying or skipping delivery when there is nothing to select.
3. A child that exits before completing still settles its run failed and releases its lease, and a cancellation still releases the clone. Existing test: `src/remote/serve-mcp.test.ts` "cancels the outstanding run and releases its workspace when the window expires". The regression to prevent: the selection path leaving a lease held or a run running after the child is killed.
4. Far-side admission refusals are unchanged. Existing test: `src/remote/serve-mcp.test.ts` "checks a delegated model against this host's catalog". The regression to prevent: validating the model a second time or against the near-side catalog.

## Assumptions

1. `src/harness/delegation/opencode-session.ts:32` `export async function selectOpenCodeSession(` is the one model decision, and `:71` `export async function openCodeSessionFor(` is the only discovery entry; `:77` `managers.pty.terminalIdFor(label)` and `:78` `managers.tab.cwdOf(label)` are the two host facts to abstract.
2. `src/remote/serve-delegation-launch.ts:98` `private async spawnChild(` is the only far-side child start; `:141` `transitionRun(record, { status: 'running'` and `:144` `new Delivery(record, {` bound the place the selection belongs.
3. `src/remote/serve-processes.ts:100` `states(): RemoteProcessState[]` lists one entry per running process, and `:114` `kill(id: string): void` is the child stop handle already recorded at `src/remote/serve-delegation-launch.ts:122` `record.stopChild = () => { this.options.processes.kill(processId); };`.
4. `src/remote/serve-delegation.ts:105` `this.launch = new RemoteRunLaunch(this.service, options);` forwards the same options object, so one added option field reaches the launch.
5. `src/harness/delegation/local-launch.ts:197` `private failSelection(label: string, reason: string): void` settles first and closes the tab only when settlement was accepted; the far-side equivalent settles and kills under the same guard.
6. `src/harness/delegation/run-settlement.ts:51` `export function settleRun(record: RunRecord, settlement: RunSettlement): boolean` latches the first terminal outcome and returns whether this report won.
7. `product/specs/harness.md:516` already promises the bounded search and measured read-back "For an OpenCode child", and `product/specs/remote-server.md:1101` states that the host that launches the child checks its own catalog; neither limits selection to the local host.

## Existing functionality

1. `src/harness/delegation/opencode-session.ts:32` `selectOpenCodeSession` already performs the capability check, variant check, apply, and measured read-back; reuse it whole.
2. `src/harness/delegation/opencode-session.ts:58` `OpenCodeSessionWait` already carries the abort signal, settlement predicate, and start instant; reuse it.
3. `src/remote/serve-delegation-launch.ts:144` the existing `new Delivery(...).start()` is the code to move behind the selection.
4. `src/remote/serve-mcp.test.ts:1191` the `fixture(...)` helper builds the far-side service with injected clones and a fixed clock; extend it with the runner injection.
5. `src/harness/delegation/run.test.ts:1636` `openCodeLocalLaunch` shows the fake-session style, and `src/harness/delegation/run.test.ts:1709` "discovers the private session through the tab terminal and applies the variant in order" shows the API-runner style the far-side tests reuse.

## Implementation steps

Land in this order, running `$janissary/scripts/run.mjs check-diff` after each step:

1. Generalize `opencode-session.ts`: add `OpenCodeSessionHost`, retype `openCodeSessionFor`'s first parameter, and pass the host's `terminalIdFor` into `discoverSessionId`. Update the doc comments, build the adapter in `LocalLaunch.selectSession`, and update the direct discovery calls in `run.test.ts` to pass the adapter shape. The local launch tests must pass unchanged.
2. Add `openCodeApi?: OpenCodeApiRunner` to `RemoteRunLaunchOptions` and `RemoteDelegationOptions`, default to `runOpenCodeApi` at the selection call, and forward the field through the `RemoteDelegation` constructor.
3. In `RemoteRunLaunch.spawnChild`, replace the direct `new Delivery(...).start()` with `this.startDeliveryAfterSelection(record, processId, launch)`. Implement the per-run host adapter, `selectSession`, `failSelection`, and a `deliver` helper that starts the same `Delivery` as today, with the terminal-status guard after each await and the `.catch` on the detached promise.
4. Extend the `serve-mcp.test.ts` fixture with the optional runner and add the far-side cases described under Tests.
5. Update the specs: in `product/specs/harness.md` §Delegated child launch, say the selection runs for an OpenCode child on whichever host launches it, local or far; in `product/specs/remote-server.md` §Delegated runs on the far side, note that the far host performs the private-session selection before the child's first prompt.

## Tests

`src/remote/serve-mcp.test.ts`, in the "delegation on the far host" describe, with the runner injected through `fixture`:

- "applies and measures the OpenCode child model before its first prompt": the runner records call order and returns a pending promise from `session.get`. After the launch, assert `session.list → model.list → session.switchModel → session.get` ran and the child PTY write never received the task. Resolve the measurement, advance the delivery timer, and assert the prompt was written. Covers requirements 2, 3, 6, 7.
- "settles an OpenCode child failed when the measured model disagrees": the runner reports a different model from `session.get`. Assert the run status is `failed` with `OpenCode did not apply the requested model and effort.`, the child PTY was killed, and the prompt was never written. Covers requirements 4, 7.
- "changes nothing when an OpenCode selection rejects after the run was cancelled": `model.list` returns a pending promise, the caller cancels the run, then the promise rejects. Assert the run stays `cancelled` with `Caller cancelled.` and no prompt was written; the detached promise's handler keeps the rejection from escaping. Covers requirements 4, 5, 7.

Existing suites that must keep passing: `src/harness/delegation/run.test.ts` (local selection, preserved behavior 1) and the rest of `src/remote/serve-mcp.test.ts` (preserved behaviors 2–4).

## Out of scope

- Supplying a variant list on the far host; an OpenCode effort stays refused at admission there.
- Changing the OpenCode API request shape, the discovery bounds, or the local launch behavior.
- Documentation under `documentation/user-documentation/` or `documentation/developer-documentation/`.
- Reworking the far-side continuation, question routing, or child projection.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the new spec sentences in `product/specs/harness.md` §Delegated child launch and `product/specs/remote-server.md` §Delegated runs on the far side and confirm they say the selection runs on whichever host launches the child and that the far host owns it. Against the old code, the first new test's `expect(child write).not.toHaveBeenCalled()` while `session.get` is pending fails because delivery started immediately, so the test pins the fix rather than only exercising it.
