# Pin session trust for a far-side delegated Codex child

**Complexity: 1/10** — test-only change: 0 production lines or files, 2 requirements, 1 scenario (p=2.61)

## Goal

The issue reports that a Codex child, delegated by an OpenCode caller on a remote host, stopped at Codex's “Trust this folder?” screen for its run clone `.janissary/workspace/5662a5cb-…`. The UUID-named directory is a far-side run clone, which `RemoteRunLaunch` leases for a delegated child. Master already appends a per-launch `projects={"<clone>"={trust_level="trusted"}}` override in `spawnPty` for that path (added in #2438, merged shortly before the issue was filed). Reproduction against master shows the override works. The installed Codex 0.172.0 shows the same “Folder access” screen without the override, and none with it. That holds for a bare launch, for the exact delegated command built by `buildHarnessCommand('codex', …, { mcp: true, delegated: true })` run through the interactive shell, and for a clone under a dotted `.janissary/workspace/<uuid>` path. The reported prompt most likely came from a far host running a build that predates the override. The real gap is coverage. The existing far-side test feeds `RemoteProcesses.spawn` a hand-written `codex --model gpt-5` frame. Nothing drives the actual delegated launch, `RemoteRunLaunch.spawnChild`, so a change to that frame (a `launch` field, a different `program`, a dropped `workspaceDir`) could silently turn the override off. This plan adds that regression test so the remote delegated path cannot lose trust unnoticed.

## Requirements

1. A Codex child delegated on the far host reaches `spawnPty` with every input the trust override requires: program `codex`, the sandbox `workspaceDir` set to the run's own clone, a harness launch marker, and no explicit `launch.args`. Issue: “launching the codex harness on a remote machine … gave the following prompt, signalling the codex permissions were not configured property”.
2. The child's command is the real delegated Codex command, and the child runs in its run clone, not the caller's workspace. Issue path: `.janissary/workspace/5662a5cb-…`, a run clone.

## Design decisions

- Make no production change. Probes against master show the override reaches Codex and suppresses the screen on the far-side path (see Goal). Changing working code without a failing case would be speculative.
- Drive the real far-side delegation (`RemoteDelegation` → `RemoteRunLaunch.spawnChild` → `RemoteProcesses.spawn`) and assert on the `spawnPty` call it produces. The override is applied inside `spawnPty` and is already pinned there by `src/pty.test.ts`. Asserting the inputs at the `spawnPty` boundary closes the chain without duplicating that test.
- Place the test in the existing `RemoteProcesses run-host leases` suite in `src/remote/serve-processes.test.ts`, which already builds a far-side delegation over a stub workspace and a mocked `spawnPty`.

## Preserved behavior

1. `spawnPty` appends the trust override for a workspaced Codex harness launch with the canonical clone path as one argument. `passes the canonical workspace path to Codex as one scoped trust argument` in `src/pty.test.ts` guards against losing the override or splitting the path.
2. Non-Codex, unworkspaced, and non-harness launches keep their unmodified command. `keeps the original command for $program with workspace $workspaceDir and harness $harness` in `src/pty.test.ts` guards against widening the override.
3. A delegated child's lease is released exactly once after it stops. `releases a ready lease exactly once after its child stops` guards against the new test's fixture changing lease handling.

## Assumptions

1. `src/pty.ts:64` applies the override only when `launch?.args === undefined && launch?.harness === true && program === 'codex' && workspaceDir`.
2. `src/remote/serve-delegation-launch.ts:117` builds the child frame with `program: HARNESS_COMMANDS[launch.harness]` and `command: buildHarnessCommand(launch.harness, launch.model, launch.effort, { mcp: true, delegated: true })`, and `:131` spawns it with `workspaceDir: directory`.
3. `src/remote/serve-processes.ts:170` resolves `options.workspaceDir ?? this.workspaceDir`, passes `{ workspaceDir, … }` as the sandbox at `:222`, and passes `{ ...launch, harness: true }` at `:224`.

## Existing functionality

1. `src/remote/serve-processes.test.ts:850` `RemoteProcesses run-host leases` provides `fixture()`, `spawnCaller()`, and a stub `WorkspaceManager` whose run clone lives at `workspacePath('run-1')`.
2. `src/pty.test.ts:103` pins the override itself for a symlinked path with spaces and quotes.

## Implementation steps

1. In `src/remote/serve-processes.test.ts`, add a case to `RemoteProcesses run-host leases` that launches a `codex` child through the far-side delegation, settles the clone, and asserts the child's `spawnPty` call. Program is `codex`, the command equals `buildHarnessCommand('codex', undefined, undefined, { mcp: true, delegated: true })`, cwd and sandbox `workspaceDir` are `workspacePath('run-1')`, and the launch is `{ harness: true }` with no `args`. Run `$janissary/scripts/run.mjs check-diff`.
2. Remove the issue from `product/backlog/issues.md`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/remote/serve-processes.test.ts`: “gives a delegated Codex child every input its session trust needs” covers requirements 1 and 2.

## Out of scope

- Production changes to the override or the remote spawn path.
- Version checks between the near and far installations.
- Codex trust for `--no-workspace` launches, which follow Codex's ordinary rules.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Confirm the new test fails if `spawnChild` stops passing `workspaceDir` (the sandbox would fall back to `/remote/workspace`). For the manual check, on an up-to-date far host, delegate a Codex child from an OpenCode caller on a remote tab. The child should reach Codex's prompt with no “Folder access / Trust this folder?” screen.
