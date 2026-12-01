# Create the memory directory and store files owner-only

**Complexity: 3/10** — ~14 added lines, 1 file, 5 requirements, 5 scenarios (p=4.41)

## Goal

The memory store opener creates `.janissary/memory/` and each store's SQLite file with the default modes, so records an agent saved (tokens, paths, other working notes) are readable by other local users. Every other place that persists agent data in this repository restricts it to its owner. This change makes the memory directory and store files owner-only too.

## Requirements

1. A memory directory the first open creates has mode `0o700`.
2. A store file the first open creates has mode `0o600`.
3. The `-wal` and `-shm` files created while a connection is open carry mode `0o600`.
4. A store file that already exists is opened normally and keeps its mode, and an existing directory keeps its mode.
5. A malformed id still fails in `memoryStorePath` before any directory or file is created.

## Design decisions

- The directory is created by the existing recursive `mkdirSync` with an explicit `0o700` mode, as `src/acp/credentials.ts` and `src/remote/serve-root-lock.ts` do. An existing directory is not tightened, because the proposal limits the change to creation.
- The store file is created before the connection with an exclusive-create open (`wx`) at `OWNER_ONLY_FILE_MODE` and the descriptor is closed straight away, the pattern in `src/atomic-write.ts`. An `EEXIST` from that open means the file is already there and is ignored; any other error propagates. SQLite then opens the existing empty file, which it treats as a new database.
- SQLite gives the `-wal` and `-shm` files the main file's mode, so they need no step of their own.
- The existing `OWNER_ONLY_FILE_MODE` constant is reused; the directory mode is one named constant in the store module, matching the `0o700` literal the other persistence code uses.

## Preserved behavior

1. A first open creates the file with its schema and one meta row. It must not leave the file without a schema. Pinned by `creates the store file for a new well-formed id` in `src/memory/store.test.ts`.
2. A malformed id throws before any directory exists. It must not create `.janissary`. Pinned by `throws for a malformed id before creating any directory` in `src/memory/store.test.ts`.
3. A file that is not a database fails the open. It must not return a handle. Pinned by `closes the connection and rethrows when the file is not a database` in `src/memory/store.test.ts`.
4. A closed store leaves no `-wal` or `-shm` file. Pinned by `leaves the store file with no -wal or -shm file` in `src/memory/store.test.ts`.

## Assumptions

1. SQLite creates `-wal` and `-shm` files with the main database file's permissions. Anchored at `src/memory/store.ts:48` `PRAGMA journal_mode=WAL`; the new test pins it.
2. The memory directory is created only by `openMemoryStore`. Anchored at `src/memory/directory.ts:8` "Nothing here creates the directory: the store creates it when it first opens a store."

## Existing functionality

1. `OWNER_ONLY_FILE_MODE` (`0o600`) at `src/atomic-write.ts:4` `export const OWNER_ONLY_FILE_MODE = 0o600`.
2. Recursive owner-only directory creation at `src/acp/credentials.ts:9` `mkdirSync(dir, { recursive: true, mode: 0o700 })`.
3. Exclusive-create open at the owner-only mode at `src/atomic-write.ts:31` `openSync(temporary, 'wx', OWNER_ONLY_FILE_MODE)`.
4. The opener to extend at `src/memory/store.ts:42` `openMemoryStore`.

## Implementation steps

In `src/memory/store.ts`, add a module constant for the directory mode and a small helper that creates the store file when it is missing: exclusive-create open at `OWNER_ONLY_FILE_MODE`, close the descriptor, ignore `EEXIST`. In `openMemoryStore`, pass the directory mode to the existing `mkdirSync` call and call the helper after it and before the `DatabaseSync` is constructed. `memoryStorePath` still runs first, so a malformed id fails before anything is created. Build command for the step: `$janissary/scripts/run.mjs check-diff`.

Add the tests listed below to `src/memory/store.test.ts`, then add one sentence to the Store section of `product/specs/agent-memory.md` stating the directory and store files are readable by their owner only.

## User interface

None. The change has no user-visible surface.

## Tests

In `src/memory/store.test.ts`, mirroring its existing helpers:

1. Requirement 1: after the first open the memory directory's mode is `0o700`.
2. Requirement 2: after the first open the store file's mode is `0o600`.
3. Requirement 3: while a connection holds a write, the `-wal` and `-shm` files exist and have mode `0o600`.
4. Requirement 4: a store file pre-created with mode `0o600` and a pre-created directory with a looser mode are opened normally, the file keeps `0o600`, and the directory keeps its mode.
5. Requirement 5: the existing malformed-id test continues to assert nothing was created.

## Out of scope

Tightening a directory or store file that already exists with a looser mode, changing the modes of the credentials, peer-record, workspace-state, or serve-lock code, and Windows permission semantics.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then, from a scratch project directory, open a store through a short script or the memory command, and run `ls -ld .janissary/memory` and `ls -l .janissary/memory` to confirm `drwx------` on the directory and `-rw-------` on the store file. A failure looks like `drwxr-xr-x` or `-rw-r--r--`.
