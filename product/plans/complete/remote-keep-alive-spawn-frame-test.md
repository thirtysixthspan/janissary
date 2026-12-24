# Drive a remote launch's keep-alive setting through tab-spawn onto the spawn frame

**Complexity: 1/10** — 0 production lines added, 0 production files edited, 3 requirements, 3 scenarios (p=3.07)

## Goal

Close the test gap named in the first pull-request backlog entry on PR #2725: no case drives a remote launch's keep-alive setting through `HarnessTabSpawn.finishSpawn` onto the `registerRemotePty` options that become the spawn frame, so deleting the conditional keep-alive spread there would lose the setting on every remote spawn while every case today still passes. This is a test-only repair; no production behavior changes.

## Requirements

1. A remote launch given `--keep-alive 5 --keep-alive-limit 20`, driven through the remote-ready callback into `finishSpawn`, calls `registerRemotePty` with a `keepAlive` option equal to `{ minutes: 5, limitMinutes: 20 }`. Deleting or altering the keep-alive spread into the `registerRemotePty` options in `src/harness/tab-spawn.ts` fails this case.
2. A remote launch given only `--keep-alive 5` calls `registerRemotePty` with a `keepAlive` option equal to `{ minutes: 5 }` and no `limitMinutes` property. A spread conditioned on a limit being present, or one that fabricates a limit, fails this case.
3. A remote launch given neither flag calls `registerRemotePty` with options carrying no own `keepAlive` property. An unconditional spread of an undefined or empty setting fails this case.

## Design decisions

- Extend the existing remote waiting case in `src/harness/tab-spawn.test.ts`, "carries the setting at waiting for a remote launch through the same open", to capture the `remoteManagers` result, fire `ready('/srv/ws')`, flush timers, and assert the `registerRemotePty` options field by field, exactly as the neighboring remote model/effort and MCP remote cases in the same file do. Its waiting-view assertion stays, so the case now pins both ends of the same open.
- Add the bare-setting and no-setting remote cases beside it in the same file, using the same `remoteManagers` harness and `Object.hasOwn` absence checks the neighboring remote model/effort absence case uses. Each case starts from the parsed command line (`harness claude on devbox ...`), not from options passed straight into a downstream function, which is the link the backlog entry names.
- Assert the exact option value with equality (and own-property absence where the setting is absent), not a loose matcher: the requirement names the interval, the limit, and the absence, so each matcher is as tight as that requirement.
- Change no production code, spec, or help page: `product/specs/remote-server.md` already states that protocol version 57 carries a harness's keep-alive setting on the spawn frame, and no command, flag, or key binding changes.

## Preserved behavior

1. A remote launch's tab shows its keep-alive setting at `waiting` from the same open that spawns the PTY. Pinned by `src/harness/tab-spawn.test.ts` "carries the setting at waiting for a remote launch through the same open", which must keep passing and is extended here, not replaced.
2. `createRemotePtySession` puts a given keep-alive setting on the spawn frame it sends and sends no `keepAlive` field when none is given. Pinned by `src/remote/pty-session.test.ts` "sends the keep-alive setting on the spawn frame when given" and "sends no keepAlive field on the spawn frame when no setting is given", which must keep passing unchanged; those cases pin only the downstream hop, so this plan adds the missing tab-spawn hop rather than duplicating them.

## Assumptions

1. `finishSpawn` spreads the setting into the remote registration options only when one is present: `src/harness/tab-spawn.ts:189` `...(keepAlive !== undefined && { keepAlive }),` inside the `registerRemotePty` call, distinct from the second spread into `harnessRuntime` at line 200.
2. The remote-ready callback is what reaches `finishSpawn` for a remote launch: `src/harness/tab-spawn.ts:133` `startRemoteTab(this.managers, options, remote, (remoteCwd, notice) => this.finishSpawn({ ...options, cwd: remoteCwd }, mcp, notice));`, and the test harness exposes it as `ready` from `remoteManagers` in `src/harness/tab-spawn.test.ts:160`.
3. Neighboring remote cases in the same file drive `ready('/srv/ws')`, await `vi.advanceTimersByTimeAsync(0)`, then assert `(registerRemotePty mock).calls[0][2]` field by field; for example "passes a remote launch's model and effort to the remote PTY" in `src/harness/tab-spawn.test.ts`.
4. The setting with no limit is a distinct shape the spawn-frame decoders already accept: `product/specs/remote-server.md` states a present limit must be at least the interval, with the limit itself optional.

## Existing functionality

1. `remoteManagers` in `src/harness/tab-spawn.test.ts:147` already wires a fake remote channel, captures the ready handlers, and records every `registerRemotePty` call; the new assertions reuse it unchanged.
2. `HarnessTabSpawn.finishSpawn` in `src/harness/tab-spawn.ts:160` is the one link between a launch's parsed setting and the registration options; the cases pin it through the public `HarnessManager.run` command path, as the neighboring remote cases do.
3. Feature-map evidence for this link was verified in git at its evidence commit `2ef90a56a612988955d86cff592a188c231a68d1` (`git --literal-pathspecs grep -F` finds `finishSpawn` in `src/harness/tab-spawn.ts` and `createRemotePtySession` in `src/remote/pty-session.ts` there), and the same spread is present at the PR head; a feature-map note describing `finishSpawn` before the remote transport existed was skipped as superseded.

## Implementation steps

1. In `src/harness/tab-spawn.test.ts`, extend the remote waiting case to drive `ready` and assert the registration options for the with-limit setting, then add the bare-setting and no-setting remote spawn-frame cases beside it. Run `$janissary/scripts/run.mjs check-diff` (via `npm --silent run check:diff -- --quiet`).
2. Confirm no production file, spec, or help page changes: the spec already states the spawn-frame behavior and this repair changes no behavior those pages describe. Run `$janissary/scripts/run.mjs check-diff` (via `npm --silent run check:diff -- --quiet`).

## Tests

- `src/harness/tab-spawn.test.ts` (requirement 1): "carries the setting at waiting for a remote launch through the same open" additionally drives `ready('/srv/ws')` and asserts the registration options carry `keepAlive: { minutes: 5, limitMinutes: 20 }`. Deleting the spread at `src/harness/tab-spawn.ts:189` fails only this hop while the waiting-view assertion still passes.
- `src/harness/tab-spawn.test.ts` (requirement 2): a remote `--keep-alive 5` launch asserts `keepAlive` equals `{ minutes: 5 }` with no `limitMinutes` property.
- `src/harness/tab-spawn.test.ts` (requirement 3): a remote launch with neither flag asserts the registration options have no own `keepAlive` property.
- Existing suites that pin the preserved behaviors above keep passing unchanged: `src/harness/tab-spawn.test.ts` (waiting-view, local, role, and attach cases) and `src/remote/pty-session.test.ts` (spawn-frame cases).

## Out of scope

- Any production change to `src/harness/tab-spawn.ts` or `src/remote/pty-session.ts`; the current implementation already spreads the setting.
- Spec or help text changes; no command, flag, binding, or user-visible behavior changes.
- Backlog entries other than the resolved remote keep-alive spawn-frame entry, which is removed when this plan completes; the session-state decoder entry below it stays byte-for-byte.

## Verification

1. Run `npm --silent run check:diff -- --quiet` after each implementation step. It must pass.
2. Fault-detection check: temporarily delete the keep-alive spread into the `registerRemotePty` options in `src/harness/tab-spawn.ts`, rerun the tab-spawn tests through the diff check, and confirm the with-limit and bare cases fail while the waiting-view assertion and the no-setting case still pass; restore the line and rerun to green. The production file must be byte-identical to its starting state after this check.
3. Reading check: confirm the final diff touches only `src/harness/tab-spawn.test.ts`, this plan's move to `complete/`, and the removal of the resolved backlog entry. Any other file is a failure.
