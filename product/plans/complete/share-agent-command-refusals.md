# Share the autonomous agent command refusal rule
**Complexity: 3/10** — 2 production files, 3 requirements and 18 refusal scenarios (p=4.72)

## Goal

Apply one refusal rule at the ACP gate and the caller so a remote request cannot use a file grant to inspect the caller's workspace.

## Requirements

1. Refuse the five missing file commands and the list alias before caller dispatch, “with and without the `file` grant”.
2. Refuse “tts and subagent lines” at the gate regardless of grants.
3. Keep “the same `Agent: command not permitted: <command>.` text” with the original command in the recorded tool step.

## Design decisions

- Export `refusedInAgentRun` from the tool table and call it after normalization at both sites. Use the existing file grammar and exclude read from the unconditional refusal.
- Leave the file grant at the gate and caller grants and the ask-user check in the runner. The caller needs its own decision for forwarded requests ([assumption 1](#assumptions)).

## Preserved behavior

1. Granted reads run on the workspace. “runs a granted agent file read on the workspace” prevents routing to the caller.
2. Ungranted reads return the original refusal. “refuses an ungranted agent file read with no refused key” guards against accidental execution.
3. A database request still reaches the caller. “keeps file read and non-mutation routing beside the mutation refusal” guards against a blanket ban.
4. Near misses retain normal grant checks. “does not treat file globs as a glob line, leaving it to the grant check” guards against prefix matching.

## Assumptions

1. `src/remote/acp-session-run.ts:75` calls `runCaller(frame.command)` directly.

## Existing functionality

1. `src/acp/file-command-line.ts:21` provides `isFileCommandLine` for recognized forms, including the alias.
2. `src/agent/command/tools.ts:29` already normalizes `command.trim()` before testing permissions.

## Implementation steps

1. Replace the separate lists in `gateAgentCommand` and `runGrantedAgentCommand` with the shared predicate. A forwarded `file stat a.md` returns `Agent: command not permitted: file stat a.md.` Run `$janissary/scripts/run.mjs check-diff`.
2. Add refusal and recording cases, then clarify the gate scope in `product/specs/agent-command.md`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- For requirements 1 and 3, exercise list, ls, stat, exists, head and tail with both grant states in `src/agent/command/tools.test.ts`. Verify the refusal and zero dispatches.
- For requirements 2 and 3, exercise tts and subagent with and without grants in `src/acp/tool-table.test.ts`. Check untagged results and no caller request in `src/remote/serve/acp/loop.test.ts`.
- For requirement 2, update `src/agent/execute.test.ts` to check the synchronous gate refusal for local subagent requests. The driver accepts both immediate results and promises. Keep the remote callback test for the caller's independent check.

## Out of scope

Changes to grants, core role commands and the remote protocol.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Inspect the remote loop test output for a refused `tts text hi` command. The expected step has the full refusal and no workspace tag. A caller request or a workspace tag indicates a regression.
