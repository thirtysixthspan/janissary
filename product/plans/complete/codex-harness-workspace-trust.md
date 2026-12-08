# Trust a Codex harness's managed workspace for its session

**Complexity: 2/10** — About 15 added lines, one existing production file, and five test scenarios (p=4.30).

## Goal

Let Codex harnesses open Janissary-managed clones with their project settings enabled, without a person answering the directory trust question. The PR backlog asks to assure “workspace directories are configured as trusted for codex harness launches”.

## Requirements

1. Trust the exact Janissary-managed clone for each workspaced Codex harness launch, including an MCP delegation. The backlog specifies “workspace directories”.
2. Apply the same session trust for remote launches using the actual workspace path on the execution host. The backlog refers to “codex harness launches”, which the PR supports on either host.
3. Keep the trust setting scoped to the launch and the clone. Launches in an existing checkout, other harnesses, and ordinary shell commands retain their existing behavior.
4. Support workspace paths containing spaces, punctuation, or symlinks so a generated workspace name can always be matched by Codex.

## Design decisions

- Add a session override at the PTY spawn boundary shared by local and remote harnesses. Use the workspace supplied to the spawning host and apply the setting before Codex starts.
- Encode the canonical workspace as a TOML key inside the `projects` override. Pass the complete override as one shell argument. The installed Codex accepts an inline table and applies it during project discovery.
- Limit the override to the managed clone. Existing sandbox and approval settings still govern the process. Codex can load the clone's project configuration, including hooks and rules, for the session.

## Preserved behavior

1. An explicit PTY launch can supply its own argv. `lets an explicit launch replace the default shell and argv` guards against rebuilding commands for that path.
2. The local unworkspaced Codex harness still gets its scoped MCP environment. `passes the Codex tab label to the PTY with MCP enabled=%s` guards against losing the launch label or bearer.
3. A nested delegation starts on the remote host in its own clone. `lets a delegated child launch its own child through the same service` guards against replacing the delegated clone with its caller's workspace.

## Assumptions

1. `src/harness/tab-spawn.ts:160` passes the local `workspaceDir` and harness launch marker to the PTY manager. An unworkspaced tab has no workspace directory.
2. `src/remote/serve-processes.ts:170` resolves `options.workspaceDir ?? this.workspaceDir` on the far host. A delegated child therefore has the run clone's path before spawning.
3. The Codex loader merges session flags during project trust discovery. The isolated Codex 0.172.0 probe loaded a project-only model marker with a `projects` inline-table override and left the user configuration file absent. [Codex configuration loader](https://github.com/openai/codex/blob/main/codex-rs/config/src/loader/README.md)

## Existing functionality

1. `src/pty.ts:63` calls `shellCommandArgs` to turn the harness command into argv and then passes it to `sandboxSpawn`.
2. `src/shell/quote.ts:3` defines `shellQuote`, which keeps the trust override intact across the shell boundary.

## Implementation steps

1. Add `withCodexWorkspaceTrust` in `src/harness/codex-workspace-trust.ts` to resolve the exact clone path and append one shell-quoted Codex configuration argument. Call it from `spawnPty` in `src/pty.ts` when the ordinary harness command runs Codex in a managed workspace. A Codex child started in a clone under a dotted directory receives the same project configuration a manually trusted clone would. Run `$janissary/scripts/run.mjs check-diff`.
2. Add spawn regression tests and update `product/specs/harness.md`, `product/specs/workspaced-agent.md`, and `help/harness.md` for the existing workspace launch. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. A workspaced Codex tab reaches ordinary Codex startup without the directory trust selection. Existing provisioning, authentication, approval, and terminal interactions still apply.

## Tests

- In `src/pty.test.ts`, assert that the shell passes the exact canonical clone path as one Codex argument for a symlink path with spaces, dots, and quotes. Assert that a workspaced non-Codex harness, an unworkspaced Codex harness, and a non-harness PTY are unaffected.
- In `src/harness/tab-spawn.test.ts`, exercise the real far-host spawn pipeline over a fake native PTY and assert that the delegated child's trust points to its own clone instead of the remote caller's workspace.

## Out of scope

Codex authentication, upgrade notices, non-harness Codex sessions, and changes to sandbox, approval, or host policy.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch Janissary project, delegate a workspaced Codex harness through MCP and inspect the trust decision reported by the installed Codex for the arguments Janissary passed. The clone's configuration should load without writing a user trust entry. Check that the far-host spawn test asserts the child's separate workspace path.
