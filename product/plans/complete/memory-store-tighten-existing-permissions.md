# Tighten an existing memory directory and store file to owner-only on open

**Complexity: 3/10** — ~25 added lines, 1 file, 6 requirements, 7 scenarios (p=4.75)

## Goal

The agent memory spec says the memory directory and the store files are readable by their owner only, but the opener sets those modes only when it creates them. A directory or store file that already exists at a looser mode, whether made before the owner-only change or by another tool, stays readable by other local users on a shared machine. This change makes the opener tighten an existing directory and store file to owner-only, and makes the spec say so.

## Requirements

1. An existing memory directory that is a real directory owned by the current user with group or other permission bits is changed to mode `0o700` on open.
2. An existing store file that is a regular file owned by the current user with group or other permission bits is changed to mode `0o600` on open.
3. A store path that is a symlink is not followed: the mode of its target is unchanged.
4. A failed mode change does not fail the open.
5. A directory or file that already has no group or other permission bits is left as it is.
6. The Store section of the spec says an existing directory or store file is tightened on open.

## Design decisions

- The tightening runs in `openMemoryStore` after the directory creation and the owner-only file creation and before SQLite opens the file, so the `-wal` and `-shm` files that SQLite creates take the tightened mode of the main file.
- Each entry is inspected with `lstat`, so a symlink reports as a symlink and is skipped. Only a real directory or a regular file whose owner is the current user (`process.getuid`) and that has bits in `0o077` is changed. A platform with no `process.getuid` is skipped, since there is no owner to compare.
- A `chmod` failure is swallowed, because an entry the user cannot change must not block opening the store.
- The existing directory mode constant in the store module and `OWNER_ONLY_FILE_MODE` are reused; no new mode value is introduced.
- The helper lives in `src/memory/store.ts`, which has room under the 200-line limit.
- A `-wal` or `-shm` file left over from before keeps its old mode until the store's last connection closes and removes them. This is stated in the plan and not tested, as the proposal directs.

## Preserved behavior

1. A first open creates the directory at `0o700` and the file at `0o600`. It must not create either at a looser mode. Pinned by `creates the store file readable by its owner only` in `src/memory/store.test.ts`.
2. The `-wal` and `-shm` files of an open connection carry the main file's owner-only mode. They must not be looser than the main file. Pinned by `gives the -wal and -shm files of an open connection the same owner-only mode` in `src/memory/store.test.ts`.
3. A malformed id throws before any directory exists. It must not create `.janissary`. Pinned by `throws for a malformed id before creating any directory` in `src/memory/store.test.ts`.
4. A file that is not a database fails the open and closes its connection. It must not return a handle. Pinned by `closes the connection and rethrows when the file is not a database` in `src/memory/store.test.ts`.

## Assumptions

1. The test process owns the directories and files it creates under a temporary directory, so the ownership check passes in tests. Anchored at `src/memory/store.test.ts:57` `mkdtempSync(path.join(tmpdir(), 'janus-memory-store-'))`.
2. The memory directory is created only by `openMemoryStore`. Anchored at `src/memory/directory.ts:8` "Nothing here creates the directory: the store creates it when it first opens a store."

## Existing functionality

1. `OWNER_ONLY_FILE_MODE` (`0o600`) at `src/atomic-write.ts:4` `export const OWNER_ONLY_FILE_MODE = 0o600`.
2. The directory mode constant at `src/memory/store.ts:9` `const OWNER_ONLY_DIRECTORY_MODE = 0o700`.
3. The opener to extend at `src/memory/store.ts:56` `openMemoryStore`.
4. The file creation helper that leaves an existing file alone at `src/memory/store.ts:41` `createOwnerOnlyFile`.

## Implementation steps

In `src/memory/store.ts`, add a helper that takes a path, the owner-only mode to apply and whether the entry must be a directory, reads it with `lstat`, and applies `chmodSync` only when the entry is the expected kind, is owned by `process.getuid()`, and has bits in `0o077`; it catches and ignores any error. Call it for the directory with the directory mode and for the store file with `OWNER_ONLY_FILE_MODE` in `openMemoryStore`, after `createOwnerOnlyFile` and before the `DatabaseSync` is constructed. Update the comment above `createOwnerOnlyFile` so it no longer says an existing file is left as it is. Build command for the step: `$janissary/scripts/run.mjs check-diff`.

In `src/memory/store.test.ts`, replace the test that pins the opposite behavior and add the cases below. In the Store section of `product/specs/agent-memory.md`, change the owner-only sentence to say an existing directory or store file is tightened on open.

## User interface

None. The change has no user-visible surface.

## Tests

In `src/memory/store.test.ts`, mirroring its helpers:

1. Requirements 1 and 2: a pre-created directory at `0o755` and a pre-created store file at `0o644` end at `0o700` and `0o600` after an open, replacing `opens a pre-created owner-only file and keeps its mode and the looser mode of an existing directory`; the store is usable and its `-wal` file is `0o600`.
2. Requirement 3: a store path that is a symlink to a file at `0o644` leaves the target's mode `0o644` after an open.
3. Requirement 4: with `chmodSync` forced to throw through a mock, a looser pre-created file still opens and is usable.
4. Requirement 5 needs no new test: the creation-mode tests show an entry already at `0o700` or `0o600` is untouched by the open.
5. Requirement 6 is a spec change and has no test.

## Out of scope

Tightening a leftover `-wal` or `-shm` file, directories or files owned by another user, changing the modes of any other persistence code, and Windows permission semantics.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then, in a scratch project directory, create `.janissary/memory/` at mode 755 and an empty `<uuid>.sqlite` at mode 644, open that store through the memory command, and run `ls -ld .janissary/memory` and `ls -l .janissary/memory` to confirm `drwx------` and `-rw-------`. A failure looks like `drwxr-xr-x` or `-rw-r--r--`.
