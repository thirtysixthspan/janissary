# Replace stale subplan references in delegation comments

**Complexity: 3/10** — ~10 added comment lines across 5 files, 8 requirements, no new tests or units (p=4.42).

## Goal

Seven comments in `src/harness/delegation/` still explain behavior by pointing at numbered subplans of the completed harness-delegation build plan. The build is over, the subplan numbering is not recorded anywhere a reader can resolve, and the comments now describe a process that no longer exists instead of the code. Rewrite each comment to name the module or behavior that carries the work today. This is comment text only: no shipped behavior changes.

## Requirements

1. `src/harness/delegation/run-pause.ts` names `continuation.ts` as the owner of limit detection and resume scheduling instead of a subplan.
2. `src/harness/delegation/admission.ts` names `run-service.ts` and `run-lifecycle.ts` for the deadline's start, default, and pause behavior.
3. `src/harness/delegation/refusals.ts` names `admitLaunch` and its `LaunchLink` as the remote admission hook that refuses with the disconnected reason.
4. `src/harness/delegation/local-launch.ts` names `local-delivery.ts` as the deliverer of the first prompt.
5. `src/harness/delegation/run-service.ts` names `callerRun` as the caller-identity resolution behind a nested launch.
6. `src/harness/delegation/run-service.ts` states that provisioning, cancellation, and remote projections are hosted by the service.
7. `src/harness/delegation/run-service.ts` names `src/mcp/tools.ts` for the harness schema, `tool.ts` for argument validation, and `refusals.ts` for the refusal factory.
8. No comment in `src/harness/delegation/` mentions a subplan, and no shipped behavior or test changes.

## Design decisions

- Rewrite only the process-reference sentence in each comment; keep the surrounding explanation of what the code does.
- Name the current owner as verified in the code and the feature map rather than guessing from the old subplan number.
- The result comment names `src/mcp/tools.ts` for the schema because `harnessInputSchema` is exported there; `tool.ts` carries `validateHarnessArgs`, and the refusal factory lives in `refusals.ts`. The backlog Proposal grouped the schema under `tool.ts`, but the code is the authority.
- No test is added: comments have no runtime effect, and the repository's tests do not assert comment text.

## Preserved behavior

1. A usage-limit pause keeps delivery blocked until the resume clears. Pinned by `src/harness/delegation/delivery.test.ts` "stays blocked on a usage-limit pause whose screen looks idle until the resume clears"; the regression to guard against is a resume delivering while the run is still paused.
2. A run deadline defaults to 24 hours from receipt and is not extended by input or usage-limit pauses. Pinned by `src/harness/delegation/run.test.ts` "defaults a run deadline to 24 hours from its receipt time" and "keeps the original deadline through input and usage-limit pauses".
3. A disconnected remote launch is refused before any record with `invalid_state` and the exact disconnected reason. Pinned by `src/harness/delegation/run.test.ts` "keeps the exact disconnected reason beside invalid_state".
4. The first prompt is written once through the shared input path. Pinned by `src/harness/delegation/delivery.test.ts` "writes the first prompt once through the shared input path".
5. A nested launch keeps the direct caller link. Pinned by `src/harness/delegation/run.test.ts` "keeps the direct caller link on nested launches and cancels the whole branch".
6. Provisioning installs the cancellation token before the workspace request. Pinned by `src/harness/delegation/run.test.ts` "installs the token before the workspace request and cancels it without spawning the child".
7. An out-of-range result wait is refused without creating a wait timer. Pinned by `src/harness/delegation/run.test.ts` "refuses a negative, fractional, or oversized wait without creating a wait timer".

## Assumptions

1. `src/harness/delegation/run-pause.ts:5` "continuation subplan" refers to what `src/harness/delegation/continuation.ts:37` "The per-run usage-limit continuation." implements; `run-pause.ts` exports only the two status transitions.
2. `src/harness/delegation/admission.ts:7` "deadline subplan" refers to `src/harness/delegation/run-service.ts:59` `function deadlineInstant(receivedAt: string, timeoutMs: number | undefined): string {` and `src/harness/delegation/run-lifecycle.ts:90` `armDeadline(record: RunRecord): void {`, whose comment states that pauses never extend the deadline.
3. `src/harness/delegation/refusals.ts:25` "subplan 23" refers to `src/harness/delegation/admission.ts:156` `export function admitLaunch(request: LaunchRequest, capabilities?: LaunchCapabilities, link?: LaunchLink): LaunchAdmission {`, which refuses a disconnected link at lines 157-158.
4. `src/harness/delegation/local-launch.ts:19` "Later subplans extend it with the first" refers to first-prompt delivery, which `src/harness/delegation/local-launch.ts:161` `this.delivery = startDelivery(this.record, this.managers);` starts from `src/harness/delegation/local-delivery.ts`.
5. `src/harness/delegation/run-service.ts:47` "caller-identity subplans" refers to `src/harness/delegation/run-service.ts:191` `callerRun(caller: RunCaller): RunRecord | undefined {`, which resolves the child run by incarnation.
6. `src/harness/delegation/run-service.ts:68` "later subplans attach provisioning, cancellation, and remote projections here" refers to the methods now on the class: `provision` at line 230 and `cancel` at line 234, plus the projections the remote host serves through the same service (`src/remote/serve-delegation.ts:93` constructs it).
7. `src/harness/delegation/run-service.ts:214` "subplans 8 and 9" refers to `src/mcp/tools.ts:73` `export const harnessInputSchema = z.object({`, `src/harness/delegation/tool.ts:103` `export function validateHarnessArgs(args: Args): HarnessRequest | ArgsRefusal {`, and `src/harness/delegation/refusals.ts:34` `export function refusal(code: RefusalCode, reason?: string): Refusal {`.

## Existing functionality

1. `continuation.ts` already owns the native-wait/fallback state machine; `run-pause.ts` exposes only the status transitions it calls.
2. `RunLifecycle` already owns deadline arming and expiry beside cancellation; `RunService` computes the deadline instant once and arms it at publication.
3. `admitLaunch` already takes the optional `LaunchLink` and returns the disconnected refusal before any validation or record.
4. `LocalLaunch` already consumes `LocalLaunchOptions` and starts delivery through `local-delivery.ts` once the child session is ready.
5. `RunService` already exposes `callerRun`, `provision`, `cancel`, and the bounded result wait that the comments describe.
6. `harnessInputSchema` is already exported from `src/mcp/tools.ts`, `validateHarnessArgs` from `tool.ts`, and `refusal` from `refusals.ts`.

## Implementation steps

1. In `src/harness/delegation/run-pause.ts`, replace "the continuation subplan" in the header comment with "continuation.ts". Build with `$janissary/scripts/run.mjs check-diff`.
2. In `src/harness/delegation/admission.ts`, replace "the deadline subplan" with "run-service.ts and run-lifecycle.ts". Build with `$janissary/scripts/run.mjs check-diff`.
3. In `src/harness/delegation/refusals.ts`, replace "is subplan 23" with "is admitLaunch, through its LaunchLink". Build with `$janissary/scripts/run.mjs check-diff`.
4. In `src/harness/delegation/local-launch.ts`, replace "Later subplans extend it with the first prompt." with "The first prompt is delivered by local-delivery.ts." Build with `$janissary/scripts/run.mjs check-diff`.
5. In `src/harness/delegation/run-service.ts`, replace "The caller-identity subplans resolve it" with "callerRun resolves it". Build with `$janissary/scripts/run.mjs check-diff`.
6. In `src/harness/delegation/run-service.ts`, replace "later subplans attach provisioning, cancellation, and remote projections here." with "provisioning, cancellation, and remote projections are hosted here." Build with `$janissary/scripts/run.mjs check-diff`.
7. In `src/harness/delegation/run-service.ts`, replace "The schema and the refusal factory that expose this are in subplans 8 and 9." with "The schema is in src/mcp/tools.ts; tool.ts validates the arguments and builds refusals with refusals.ts." Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

No new tests. This is a comment-only change with no application behavior to exercise, and no test asserts comment text. The existing delegation tests must pass unchanged, including the representative tests named under Preserved behavior:

- `src/harness/delegation/delivery.test.ts` - usage-limit pause and resume, first-prompt write.
- `src/harness/delegation/run.test.ts` - deadline default and pause behavior, disconnected refusal, nested caller link, provisioning cancellation, result wait bounds.

## Out of scope

- Any change to delegation behavior, types, or tests.
- User and developer documentation under `documentation/`, which is owned by `update-documentation.md`.
- Rewriting comments outside `src/harness/delegation/`.
- Recovering or documenting the old subplan numbering.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the seven comments in `run-pause.ts`, `admission.ts`, `refusals.ts`, `local-launch.ts`, and `run-service.ts` and confirm each names a module or symbol that exists, with no subplan reference left. `git diff` must show only comment lines, and `git diff --stat -- '*.test.ts'` must be empty.
