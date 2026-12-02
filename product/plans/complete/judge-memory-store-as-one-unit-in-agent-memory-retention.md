# Describe a memory store as one unit judged by its newest file in the agent-memory Retention section
**Complexity: 1/10** — no production code, 7 requirements, one paragraph in one spec (p=3.04)

## Goal

`product/specs/agent-memory.md` § Retention describes the launch sweep file by file, while the sweep removes a store only when its newest file is older than the window. The spec that owns the feature reads as the opposite of the behavior, and someone following it could implement a per-file sweep that deletes a database whose write-ahead file is recent. The `logRetentionInDays` row of `product/specs/application-config.md`, step 5 of `product/specs/cli.md`, and `product/specs/state-directory.md` already say a store is one unit. Retention says it too, in the wording of `state-directory.md`.

## Requirements

1. Retention says the launch sweep judges a memory store as one unit rather than file by file.
2. Retention says a store is removed only when the most recently modified of its `.sqlite`, `-wal`, and `-shm` files was last modified more than `logRetentionInDays` days before launch.
3. Retention says a store with a file modified within the window is kept whole.
4. Retention says the files are removed one at a time, the `-wal` file first, then the `-shm` file, then the `.sqlite` file.
5. Retention says a failed removal ends that store's sweep and a later launch retries what remains.
6. Retention says that a `logRetentionInDays` of `0` removes every store last modified before launch.
7. Retention keeps its sentence on when the sweep runs, including the remote host's own setting, and its link to `[[state-directory]]`.

## Design decisions

- The unit rule, the removal order, and the failed-removal behavior are stated as the code does them (Assumptions 1 to 3).
- The wording follows `product/specs/state-directory.md` so a side-by-side read shows the same rule (Assumption 4).
- No other spec changes; the other three places already say a store is one unit.

## Preserved behavior

1. The sweep keeps a store whose newest file is recent while an older file of it remains old; the spec edit must not describe a per-file removal. Pinned by `keeps all three files of a store whose database is older than the window while its WAL is recent` in `src/memory/directory.test.ts`.

## Assumptions

1. A store is removed only when the newest of its files is older than the cutoff: `src/memory/directory.ts:90`, "`if ((await newestModifiedMs(files)) >= cutoffMs) return;`".
2. The files are removed in the order `-wal`, `-shm`, `.sqlite`, and a failed removal ends that store's sweep: `src/memory/directory.ts:15`, "`const STORE_FILE_EXTENSIONS = [`${STORE_EXTENSION}-wal`, `${STORE_EXTENSION}-shm`, STORE_EXTENSION] as const;`"; `src/memory/directory.ts:91`, "`for (const extension of STORE_FILE_EXTENSIONS)`".
3. With `0` days the cutoff is the launch time: `src/memory/directory.ts:102`, "`const cutoffMs = launchedAt - days * DAY_MS;`".
4. The wording to match: `product/specs/state-directory.md:5`, "A memory store is judged as one unit".

## Existing functionality

1. The section to reword: `product/specs/agent-memory.md:118`, "## Retention".
2. The wording to match: `product/specs/state-directory.md:5`, "A memory store is judged as one unit".

## Implementation steps

Rewrite the first two sentences of § Retention in `product/specs/agent-memory.md` to state the unit rule, the newest-file test, the removal order, the failed-removal behavior, and the `0` case, keeping the sentence on when the sweep runs and the `[[state-directory]]` pointer. Make no other change. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

None. The change is prose in one spec.

## Tests

The plan changes no application behavior and introduces no code, so no tests are added. The existing sweep tests in `src/memory/directory.test.ts` keep passing untouched (Preserved behavior 1).

## Out of scope

Any change to `src/`, to the other three specs that already state the rule, or to user and developer documentation.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Reading check: read the `logRetentionInDays` row of `product/specs/application-config.md`, step 5 of `product/specs/cli.md`, `product/specs/state-directory.md`, and `product/specs/agent-memory.md` § Retention side by side and confirm all four say a store is judged as one unit by its newest file and that `0` removes every store last modified before launch. Open `src/memory/directory.ts` and confirm `reapStore` compares the newest file's modification time to the cutoff and removes the `-wal`, then the `-shm`, then the `.sqlite` file. A failure looks like a Retention section that still describes removal file by file.
