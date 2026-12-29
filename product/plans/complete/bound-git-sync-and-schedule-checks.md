# Disable Git terminal prompts during sync and bound worktree and schedule checks
**Complexity: 5/10** — 4 production files, 7 requirements and 12 scenarios (p=5.32)

## Goal

Keep a missing credential from holding up the sync queue. Give Git checks a deadline and let the next schedule operation retry a timed-out check.

## Requirements

1. “Treat `env` as additions instead” means a Git command inherits the process environment and caller values win on overlapping keys.
2. “Set `GIT_TERMINAL_PROMPT` last” means Git cannot ask for credentials in the terminal, even when the caller enables prompts.
3. “`githubEnv` in `src/git/sync.ts` can then return only `GH_TOKEN`.” Pull and push use the project token and report authentication failures through the existing sync error path.
4. “Switch the two `execFileAsync` calls” means the worktree's starting ref lookup and sparse checkout use the runner with the 60-second sync deadline.
5. “Give them its deadline” also covers the synchronous worktree removal command. Allow 60 seconds for Git to remove the registration before local cleanup continues.
6. “Pass `GIT_READ_TIMEOUT_MS`” gives each schedule exclusion check 60 seconds.
7. “Make it treat a timeout as an error.” A timeout while finding the repository or checking an ignore rule fails exclusion setup. The next attempt checks again.

## Design decisions

- Merge the environment once in `runGit` so a token override cannot accidentally enable prompts.
- Use the shared read deadline for the worktree commands. It matches the sync deadline in assumption 1 and bounds the cleanup call in assumption 2.
- Rethrow `ETIMEDOUT` in the two catches that otherwise interpret a failed Git command as a negative answer. Other failures already propagate.

## Preserved behavior

1. The sync queue waits for recovery before the next save, as pinned by “finishes failed pull recovery before releasing the queue to a later save”.
2. The worktree starts at the remote tip and leaves the main checkout intact, as pinned by “provisions a detached product-only worktree of the project repository”.
3. Removing a worktree permits reuse of the path, as pinned by “drops the worktree registration on removal and can provision the same path again”.
4. Successful exclusion avoids repeated checks, as pinned by “does not repeat Git checks after a root is successfully excluded”.
5. Tracked storage fails and can be retried, as pinned by “retries a root after a failed exclusion check”.

## Assumptions

1. `src/git/sync-command.ts:4` sets `SYNC_COMMAND_TIMEOUT_MS = GIT_READ_TIMEOUT_MS` for the shared sync workspace.
2. `src/workspace/worktree.ts:55` invokes `worktree', 'remove'` synchronously during cleanup.
3. `src/schedule/system/local-exclude.ts:61` calls `ensuredRoots.add(root)` after an ordinary repository lookup failure.

## Existing functionality

1. `src/git/run.ts:16` uses `options.timeout` to override the command deadline.
2. `src/error-text.ts:11` provides `hasErrorCode` for Node errors.
3. `src/schedule/system/store.ts:77` calls `ensureSystemScheduleExcluded` before writing the snapshot.

## Implementation steps

1. Merge the environment in `src/git/run.ts` and pass just the project token from `githubEnv` in `src/git/sync.ts`. Update the existing environment expectations in `src/git/run.test.ts` and `src/git/sync-command.test.ts` together. Run `$janissary/scripts/run.mjs check-diff`.
2. Use `runGit` for `startRef` and sparse checkout in `src/workspace/worktree.ts`. Give `removeWorktree` the shared read timeout. Run `$janissary/scripts/run.mjs check-diff`.
3. Bound the synchronous `git` helper in `src/schedule/system/local-exclude.ts` and propagate timeouts from repository discovery and `ignored`. Run `$janissary/scripts/run.mjs check-diff`.
4. Extend the sync token test and add exclusion timeout cases. Run `$janissary/scripts/run.mjs check-diff`.
5. Update `product/specs/editor-tab.md` and `product/specs/scheduling.md` and check the corresponding help and user documentation. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- Requirements 1–2. In `src/git/run.test.ts` check inheritance, a caller override and a conflicting prompt setting. In `src/git/sync-command.test.ts` check the token and prompt setting together.
- Requirement 3. In `src/git/sync.test.ts` verify both pull and push have the project token and prompts disabled. Run the existing pull and push failure cases.
- Requirements 4–5. Run the real Git setup, cleanup and retry cases in `src/workspace/worktree.test.ts`.
- Requirements 6–7. In `src/schedule/system/local-exclude.test.ts` simulate a timeout on repository discovery and on an ignore check. Check the deadline, error, absence of writes and successful retry. Run the existing storage integration tests.

## Out of scope

The cancellable worktree add, clone handling, the diff plugin's separate Git reader and SSH passphrase prompts.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Repeat the local credential check with `node --import tsx --input-type=module` using `runGit` for `git -c credential.helper= ls-remote` against a loopback HTTP server returning 401 with a Basic challenge. Supply a test token and enable terminal prompts in the caller's environment. Expect Git to report `terminal prompts disabled` instead of the baseline's `Device not configured`. In a scratch instance, open a synced file with the same rejected credentials and check that sync reports an error and the editor stays usable.
