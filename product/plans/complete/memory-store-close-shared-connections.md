# Qualify the claim that a closed memory store is one complete file

**Complexity: 2/10** — ~3 added production lines (a comment), 1 file edited, 4 requirements (p=3.57)

## Goal

The Store section of the agent memory spec says closing writes the log into the main file so a closed store is one complete file with no `-wal` or `-shm` file beside it. A store is shared by several agents, so while another connection to the same store is open the checkpoint cannot truncate the log and those files stay until the last connection closes. A reader, or a later backup or copy feature, that trusts the sentence would copy only the main file while another agent's connection is open and silently lose records still in the log. This change corrects the sentence in the spec and the matching comment above the close function, and pins the shared-connection case with a test. The close behavior does not change.

## Requirements

1. The spec says closing writes the log into the main file and removes the log and shared-memory files when it is the last open connection to the store.
2. The spec says that while another connection is open those files remain and belong to the store.
3. The comment above the close function carries the same qualification instead of the unconditional guarantee.
4. A test opens two handles on one store, closes one, and asserts the store still opens and reads correctly through the other.

## Design decisions

- Wording only: `closeMemoryStore` is not changed, because the checkpoint-then-close sequence is already correct for both the single-connection and shared cases.
- The new test asserts observable state only: the surviving handle reads its record, and a fresh open of the store still sees the data. It does not assert that the `-wal` and `-shm` files exist, because whether they survive is SQLite's choice and the spec's claim is about what a reader may rely on.

## Preserved behavior

1. Closing the only open connection leaves the store as one file. It must not leave a `-wal` or `-shm` file. Pinned by `leaves the store file with no -wal or -shm file` in `src/memory/store.test.ts`.

## Assumptions

1. The reaping description already treats the log and shared-memory files as part of a store, so the two specs agree after the change. Anchored at `product/specs/state-directory.md:5` "its database file and its write-ahead and shared-memory files are removed one at a time".
2. Every action opens and closes its own connection, so two connections to one store overlap when two agents act at once. Anchored at `product/specs/agent-memory.md:27` "Every action opens its own connection".

## Existing functionality

1. The close function whose comment is corrected, at `src/memory/store.ts:69` `export function closeMemoryStore`.
2. The test helpers `open`, `rows`, and `insertRecord` at `src/memory/store.test.ts:30` `function open(id = ID)`.
3. The existing single-connection close test at `src/memory/store.test.ts:197` `leaves the store file with no -wal or -shm file`.

## Implementation steps

In `product/specs/agent-memory.md`, reword the sentence in the Store section about closing. In `src/memory/store.ts`, reword the comment above `closeMemoryStore` to the same qualified statement. In `src/memory/store.test.ts`, add the two-handle test to the `closeMemoryStore` describe block. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

None. The change has no user-visible surface.

## Tests

In `src/memory/store.test.ts`, tied to requirement 4: open two handles on one store, insert a record through the first, close the second, and assert the first still reads the record; then close the first and assert a fresh open of the store reads the record. The existing single-connection close test stays untouched.

## Out of scope

The close behavior, the reaping description in `product/specs/state-directory.md`, and the documentation trees stay unchanged.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Manual check: read the closing sentence in the Store section of `product/specs/agent-memory.md` and the comment above `closeMemoryStore` in `src/memory/store.ts`, and confirm both say the log and shared-memory files are removed only when the closing connection is the last open one and remain, as part of the store, while another connection is open. A sentence that still promises a single complete file unconditionally shows the change was not made correctly.
