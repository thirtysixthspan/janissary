# Share the file command order across typed and ACP requests
**Complexity: 5/10** — about 84 added lines, 5 existing production files and 18 scenarios (p=5.42)

## Goal

Give the command bar and both ACP routes one ordered list of file predicates so new commands cannot silently end up at the read fallback.

## Requirements

1. Each native file form must match “exactly one table entry” in each runner, including the list alias.
2. A command recognized on a tab must use the same runner from “the two sites that run against a tab”.
3. The predicate list “loads no managers” so the ACP gate can check the same grammar on either host.

## Design decisions

- Move the existing file predicate module to the shared file command namespace. Give each predicate a key and use the ordered definitions to build both tables from complete sets of handlers.
- Keep tab and directory adapters separate. Only the tab glob adapter takes a signal. Use the original tab input for execution and the normalized directory input for directory parsing ([assumption 1](#assumptions)).
- Keep read as the explicit fallback for unknown commands. The fallback does not widen the grammar accepted by the gate.

## Preserved behavior

1. A bare file command or near miss still prints read usage. “keeps the read usage line for bare file and file globs” prevents a false glob match.
2. A cancelled prompt stops its glob. “aborts the signal handed to a pending glob when the prompt is cancelled” prevents losing the signal.
3. Directory grep does not take a signal. “does not forward the signal to grep” guards against passing every argument to every service.
4. A directory command accepts a leading slash. “normalizes a tts line and forwards the signal, dependencies, and the tts reporter” guards the speech path before file dispatch.
5. The directory fallback returns the read usage line. “still falls through to file read for an unrecognized line” guards against an empty result.

## Assumptions

1. `src/acp/workspace-runner.ts:49` prepares `normalized` before directory parsing. `src/acp/run-prompt.ts:115` prepares the match text and sends the original input to the tab.
2. `src/file-list/tab-list.ts:20` and `src/file-stat/tab-stat.ts:20` take a `port` as the fourth argument, so their adapters must pass three arguments.

## Existing functionality

1. `src/acp/file-command-line.ts:10` defines `FILE_PREDICATES` for the eight kinds. Reuse their order and the existing `isFileCommandLine` gate.
2. `src/commands/file.ts:20` provides the existing `fileOutput` tab dispatch. Use the same tab services in the new runner.
3. `src/acp/workspace-runner.ts:46` exposes `runWorkspaceCommandIn` for remote prompts and subagents. Keep its string or promise return type.

## Implementation steps

1. Move the predicate list to `src/file-commands/predicates.ts` and point `src/acp/tool-table.ts` at it. Add `runFileCommandInTab` in `src/file-commands/in-tab.ts` and replace the chains in `src/commands/file.ts` and `src/acp/run-prompt.ts`. A typed or granted `file ls .` should list entries. Run `$janissary/scripts/run.mjs check-diff`.
2. Build the directory table in `src/acp/workspace-runner.ts` after the web and speech checks. Keep the original parse errors, including the usage line for bare `file head`. Run `$janissary/scripts/run.mjs check-diff`.
3. Check both tables against the vocabulary and verify tab input handling. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- For requirements 1 and 3, exercise all eleven native file forms and `file ls` in `src/file-commands/in-tab.test.ts`. Check one match in each table and agreement with the gate grammar.
- For requirement 2, verify the tab glob receives the original line and the prompt signal in `src/acp/run-prompt.test.ts`. Keep `src/commands/file.test.ts`, `src/acp/workspace-runner.test.ts` and `src/acp/tool-table.test.ts` green for aliases, fallback, cancellation and refusals.

## Out of scope

New commands, parser changes, grants and changes to web or speech dispatch.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Inspect the results of the typed and directory tests for `file ls` and bare `file head`. A listing and the head usage line are expected. A read usage line indicates a missing route.
