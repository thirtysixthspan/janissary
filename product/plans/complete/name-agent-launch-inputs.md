# Name agent launch inputs and distinguish remote session hosts
**Complexity: 5/10** — About 55 added lines across 5 production files and 15 test scenarios (p=5.257).

## Goal

Make the command, task, model and effort explicit at launch so a caller cannot silently swap neighboring strings. Give ordinary agents and fresh subagents separate entry points with clear return types.

## Requirements

1. “Pass an agent run's launch details as one named object” means the run view shows the exact command, task, model and effort supplied for that run, even when all four values differ.
2. “Give `executeAgentRun` in `src/agent/execute.ts` the same treatment for `model`, `effort` and `parameters`” means the session receives the requested effort and model and the prompt retains the parameter tail verbatim.

## Design decisions

- Replace `LocalAgentRunOptions` with a readonly `LocalAgentLaunch` in `src/agent/workspace-types.ts`. Keep the caller, command, task, model, effort, workspace name, role, inline task flag and ACP caller together.
- Export `startOrdinaryLocalAgentRun` and `startFreshLocalAgentRun` from `src/agent/workspace-execution.ts`. Their return types express the timing each caller needs. Both use `createLocalAgentRun` to publish the same metadata.
- Use a `Pick` of `AgentLaunch` for the three execution inputs. Pass the model captured at run creation. Name the channel, host and offline shape `AgentSessionHost` and retain `RemoteAgentTarget` for the workspace lease.

## Preserved behavior

1. A fresh run publishes its record before cloning. Waiting for provisioning would delay the receipt. Keep “publishes the durable record before any provisioning” passing.
2. A missing named workspace fails without creating a clone. Keep “rejects an unknown named local workspace without cloning a fallback” passing.
3. A creation failure cancels provisioning and releases the lease. Keep “cancels and releases a prepared workspace when run creation fails” passing.
4. A catalog change during provisioning must preserve the recorded model. Keep “captures the automatic model at creation even if the catalog changes during provisioning” passing.
5. A remote session receives the selected channel, host and offline setting and releases its workspace after execution. Keep “resolves remote task snapshots and holds a run-only workspace reference through cleanup” passing.
6. An omitted effort defaults to medium. Keep “captures exact task/skills/parameters, native and host activity (remote: false)” passing.
7. Shutdown must persist the outcome before record disposal. Keep “persists producer outcomes before recorder disposal even on cleanup rejection” passing.

## Assumptions

1. `src/agent/launch.ts:79` uses `run.view().model` because the run already holds the selected model.
2. `src/subagent/launch.ts:144` uses `first.effort ?? 'default'` for the first enabled role entry.
3. `src/agent/remote-target.ts:10` defines `RemoteAgentTarget` with workspace ownership.

## Existing functionality

1. Reuse `prepareAgentWorkspace` in `src/agent/workspace-execution.ts:10` for named and borrowed workspaces and fallback cloning.
2. Reuse `queueMicrotask` in `src/agent/fresh-workspace.ts:130` to defer clone startup.
3. Reuse `AgentLaunch` in `src/agent/types.ts:4` for the execution inputs.

## Implementation steps

1. Replace the overloaded local launcher with the two named functions and the shared launch object. Migrate `src/agent/launch.ts`, `src/subagent/launch.ts` and the direct calls in `src/agent/workspace-execution.test.ts` together. Check with `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`.
2. Update `executeAgentRun` and rename its host type in `src/agent/execute.ts`. Migrate `executeAgentRunSafely` in `src/agent/launch.ts`, the calls in `src/agent/execute.test.ts` and `src/controller/create-managers.test.ts`, and the mock assertions in `src/commands/agent.test.ts`. Check with `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`.
3. Add the regression cases below and check with `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`.
4. Clarify the timing of the subagent receipt in `product/specs/agent-command.md` under local workspace references. Check with `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`.

## Tests

1. In `src/agent/workspace-execution.test.ts`, launch an ordinary run with distinct values and check the view against the original command, task, model and effort (requirement 1). Retain fresh publication, delayed clone, cancellation, role and ACP caller cases.
2. In `src/agent/execute.test.ts`, check an explicit effort and model at the local session boundary and the exact parameter tail in the recorded prompt (requirement 2). Retain default effort, remote readiness and failure cases.
3. Run `src/commands/agent.test.ts`, `src/subagent/launch.test.ts`, `src/agent/remote-target.test.ts` and `src/controller/create-managers.test.ts` for workspace selection, creation failure, model capture, remote lease release, synchronous receipt and shutdown.

## Out of scope

Command syntax, session transport, clone scheduling, model selection and resource ownership.

## Verification

Run `$janissary/scripts/run.mjs check-diff` through `npm --silent run check:diff -- --quiet`. Run `npm run test:server -- src/agent/workspace-execution.test.ts src/agent/execute.test.ts src/controller/create-managers.test.ts src/commands/agent.test.ts src/subagent/launch.test.ts src/agent/remote-target.test.ts`. Inspect the launch calls against the run view and prompt assertions. A promise at the subagent receipt, a clone before publication or a swapped model and effort fails the check.
