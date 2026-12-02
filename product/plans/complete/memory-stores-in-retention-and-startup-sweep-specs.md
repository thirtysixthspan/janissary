# Name memory stores in the retention-setting and startup-sweep specs
**Complexity: 1/10** — no production code, 4 requirements, two sentences across two specs (p=2.71)

## Goal

The `logRetentionInDays` row of `product/specs/application-config.md` and step 5 of the startup sequence in `product/specs/cli.md` list the artifacts the launch sweep deletes and leave out memory stores. A user who sets a short window or `0` to trim logs is never told by the pages about that setting that it also deletes whole memory stores. Both specs now name memory stores and the unit rule they follow.

## Requirements

1. The `logRetentionInDays` row names memory stores under `.janissary/memory/` among what the launch sweep keeps for the window.
2. The row says a store is kept or removed as one unit, decided by the newest of its `.sqlite`, `-wal`, and `-shm` files, rather than by the single file suffix it gives for the other directories.
3. The row says that `0` removes every store last modified before launch.
4. Step 5 of the startup sequence in the CLI spec includes memory stores in what the background sweep deletes.

## Design decisions

- The removal order is not restated; both specs link `[[state-directory]]` and `[[agent-memory]]`, which carry it (Assumption 3).
- The unit rule and the `0` behavior are stated as the code does them (Assumptions 1 and 2).
- `product/specs/state-directory.md` and `product/specs/agent-memory.md` already carry the rule and are left as they are.

## Preserved behavior

1. The sweep keeps a store whose newest file is recent while an older file of it remains old; the spec edit must not describe a per-file removal. Pinned by `keeps all three files of a store whose database is older than the window while its WAL is recent` in `src/memory/directory.test.ts`.

## Assumptions

1. A store is removed only when the newest of its files is older than the cutoff: `src/memory/directory.ts:90`, "`if ((await newestModifiedMs(files)) >= cutoffMs) return;`".
2. With `0` days the cutoff is the launch time, so every store last modified before launch is removed: `src/memory/directory.ts:102`, "`const cutoffMs = launchedAt - days * DAY_MS;`".
3. The memory sweep is one of the launch sweeps and the removal order is stated in the state-directory and agent-memory specs: `src/launch-sweeps.ts:21`, "`{ name: 'memory', reap: reapMemoryStores }`"; `product/specs/state-directory.md:5`, "A memory store is judged as one unit"; `product/specs/agent-memory.md:120`, "## Retention".

## Existing functionality

1. The row to extend: `product/specs/application-config.md:16`, "`logRetentionInDays`".
2. The step to extend: `product/specs/cli.md:60`, "start the background sweep".

## Implementation steps

Edit the `logRetentionInDays` row of `product/specs/application-config.md` to name memory stores under `.janissary/memory/` with links to `[[agent-memory]]` and `[[state-directory]]`, to state the unit rule, and to state that `0` removes every store last modified before launch. Edit step 5 of the startup sequence in `product/specs/cli.md` to include memory stores in what the sweep deletes, with a link to `[[agent-memory]]`. Make no other change. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

None. The change is prose in two specs.

## Tests

The plan changes no application behavior and introduces no code, so no tests are added. The existing sweep tests in `src/memory/directory.test.ts` keep passing untouched (Preserved behavior 1).

## Out of scope

Any change to `src/`, to `product/specs/state-directory.md`, to `product/specs/agent-memory.md`, or to user and developer documentation.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Reading check: read the `logRetentionInDays` row of `product/specs/application-config.md`, step 5 of `product/specs/cli.md`, `product/specs/state-directory.md`, and `product/specs/agent-memory.md` § Retention side by side and confirm all four say a store is judged as one unit by its newest file and that `0` removes every store last modified before launch. Open `src/memory/directory.ts` and confirm `reapStore` compares the newest file's modification time to the cutoff and the cutoff is `launchedAt - days * DAY_MS`. A failure looks like a spec that describes removal by a single file suffix or omits memory stores.
