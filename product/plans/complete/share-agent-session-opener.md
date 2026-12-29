# Share the session opener for agents and subagents
**Complexity: 6/10** — ~150 added lines, 6 requirements and 16 scenarios (p=5.90)

## Goal

Open local and remote sessions in one place so both kinds of run handle early events and shutdown consistently. Tell the caller when a subagent runs without sandboxing.

## Requirements

1. A local subagent reports `Agent: sandboxing is disabled.` when its host cannot confine it, as requested by “Report the confinement answer for subagents too”.
2. A remote subagent uses its host's answer for that notice, as requested by “whether the host confined the process”.
3. A run reports the notice at most once across role entries, as requested by “send it once per run”.
4. A confined run stays silent, following “When a host can't sandbox the process”.
5. A lost transport terminates the agent, as required by “A lost transport terminates an agent run”.
6. A lost transport fails the subagent attempt and allows fallback before a completed turn, as required by “fails a subagent attempt, which lets the subagent try its next entry”.

## Design decisions

- Move the existing opener into the agent namespace. Give each caller control of the remote address, transport loss and prompt timing. The two callers use different identities and readiness rules.
- Use the local workspace check and the remote connection callback for confinement. Share one reporter across a run's attempts so an earlier confined entry leaves the first warning available.
- Use the existing shutdown contract for both transports. The remote adapter already checks the close acknowledgement.

## Preserved behavior

1. Keep the 15 second deadline so a silent remote cannot hang a run. See “fails a remote run whose agent never reports ready within fifteen seconds”.
2. Keep the subagent's immediate prompt so a pending handshake cannot stall it. See “opens the selected remote clone with a unique address and runs before ready resolves”.
3. Keep the caller's selected skill directories local so unrelated installation files stay outside the sandbox. See “passes only selected installed skill directories to local ACP”.
4. Keep the role's permission restrictions so a subagent never inherits autonomous approval. See “confines to the clone offline without approval-enabling options and keeps denial env/meta”.
5. Adopt before replay so no session escapes cleanup after an early failure. See “adopts before replaying an id then an error fired synchronously by the constructor”.
6. Reject early connection errors before prompting. See “fails with the connection's error when the agent fails before the tool loop starts”.
7. Ignore stale callbacks so they cannot change a settled result. See “retains one result while all late callbacks stay inert”.
8. Close only once even during overlapping cleanup. See “closes once across overlapping dispose, finally and termination while cleanup awaits allocation”.
9. Wait for shutdown before deleting the workspace. See “waits for local ACP shutdown before releasing the run workspace”.
10. Retain the remote clone when the host cannot confirm close. See “retains the clone when the close acknowledgement is false”.
11. Keep a top-level agent's warning in notifications so it never enters the transcript. See “reports the local confinement result: %s” and “uses remote readiness confinement state: %s”.

## Assumptions

1. `src/remote/acp-session.ts:116` calls `hooks.onConnect(sandboxed)` when the host reports readiness.
2. `src/agent/run-cleanup.ts:15` awaits `cleanup()` before releasing the workspace.
3. `src/subagent/attempt.ts:134` uses `run.beginAllocation()` to keep the clone alive during an attempt.

## Existing functionality

1. `src/subagent/attempt-session.ts:108` uses `options.adoptSession` before replaying observations.
2. `src/remote/acp-session.ts:180` implements `shutdown` and raises the missing acknowledgement error.
3. `src/agent/execute.ts:105` uses `awaitReady` for a bounded, cancellable wait.
4. `src/subagent/execute.ts:109` calls `runSubagentEntry` once per entry inside the fallback loop.

## Implementation steps

1. Move the opener to `src/agent/session.ts` as `openAgentSession` with `AgentSessionOptions` and `AgentSessionLease`. Accept optional autonomous, effort and installed skill settings. Forward activity, confinement and transport loss through guarded callbacks. Use `shutdown()` for both transports. Update the attempt, execution and session slot imports, keep the subagent target in `src/subagent/attempt.ts` and adapt the existing remote test doubles to the shutdown contract. Run `$janissary/scripts/run.mjs check-diff`.
2. Replace the connection branches in `src/agent/execute.ts` with the shared opener. Register the lease before replay and connect errors directly to the result. Keep the readiness wait and the existing prompt and tool handlers. Run `$janissary/scripts/run.mjs check-diff`.
3. Share the confinement reporter from `src/agent/session.ts` across attempts in `src/subagent/execute.ts` and forward it through `src/subagent/attempt.ts`. Provide deterministic confinement in isolated execution fixtures. Run `$janissary/scripts/run.mjs check-diff`.
4. Add the tests below, then update `product/specs/subagent.md` with the notice. Check help and public documentation for existing descriptions of that notice. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Use the existing notification for the caller tab. Show `Agent: sandboxing is disabled.` once on the first unconfined attempt. Keep the usual feed and toast behavior and leave the caller's reply and monitor activity free of the warning.

## Tests

- In `src/subagent/integration.test.ts`, run a local role with two unconfined entries and a successful fallback. Check the single notification and clean reply. Check silence when confined and a warning when only the second attempt is unconfined (requirements 1, 3, 4).
- In `src/subagent/remote.integration.test.ts`, exercise both remote confinement answers with the opposite local setting. Check the notification and ignore late reports after completion (requirements 2, 4).
- In `src/agent/execute.test.ts`, lose a remote transport during execution and verify termination (requirement 5).
- In `src/subagent/execute-session.test.ts`, lose a remote transport before a turn and verify the next entry can answer (requirement 6).

## Out of scope

Role selection, sandbox policy, provider permissions, workspace provisioning and launch signature changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and the affected server suites. Drive `subagent --role research --task task.md` through the local and remote command fixtures with a failed first entry and a successful retry. Inspect the notification queue and caller replies. A missing warning, a duplicate or a warning in the reply fails the check.
