# Correct the close comment's reason that the log and shared-memory files remain

**Complexity: 1/10** — ~4 added lines in 1 file, 4 requirements, no new scenarios or units (p=3.36)

## Goal

The comment above `closeMemoryStore` in the memory store says that while another connection is open the checkpoint cannot truncate the log, so the `-wal` and `-shm` files stay. That is inaccurate: a `TRUNCATE` checkpoint is blocked only by a connection that is actively reading or writing, and the files stay beside an idle connection because SQLite removes them only when the last connection to the store closes. A later reader could build a copy or backup step on the false claim, or add a workaround for a limitation that does not exist. The goal is to make the comment state the real reason without changing behavior.

## Requirements

1. The comment above `closeMemoryStore` states that the checkpoint writes the log into the main file and truncates it unless another connection is actively reading or writing.
2. The comment states that SQLite removes the `-wal` and `-shm` files only when the last connection to the store closes.
3. The comment states that the `-wal` and `-shm` files therefore remain beside the main file while any other connection is open.
4. The comment no longer says that an open connection in general prevents the checkpoint from truncating the log.

## Design decisions

- Only the comment text changes. `closeMemoryStore` keeps its checkpoint-then-close body, because the entry asks for a comment correction and the close tests already pin the behavior.
- `product/specs/agent-memory.md` is not edited. Its sentence that the files remain while another connection is open without giving a reason is already accurate and stays consistent with the corrected comment.

## Preserved behavior

1. Closing the only connection to a store leaves the store file complete with no `-wal` or `-shm` file; it must not leave either file behind. Pinned by `leaves the store file with no -wal or -shm file` in `src/memory/store.test.ts`.
2. Closing one of two open connections leaves the other connection able to read the store; it must not break or invalidate the remaining connection. Pinned by `keeps the store readable through another open connection after one closes` in `src/memory/store.test.ts`.

## Assumptions

1. The comment to correct is the three-line comment immediately above `closeMemoryStore`, at `src/memory/store.ts:83`, beginning `// Checkpoints the WAL into the main file before closing.`
2. The close behavior is a `PRAGMA wal_checkpoint(TRUNCATE)` followed by closing the connection, at `src/memory/store.ts:88`, and needs no change.
3. The spec already says the files remain while another connection is open, at `product/specs/agent-memory.md:27`, "While another connection to the same store is open, those files remain beside the main file".

## Existing functionality

1. The close tests cover the single-connection and shared-connection cases, at `src/memory/store.test.ts:259`, `describe('closeMemoryStore'`.

## Implementation steps

Replace the second and third sentences of the comment above `closeMemoryStore` in `src/memory/store.ts` so it says the checkpoint writes the log into the main file and truncates it unless another connection is actively reading or writing, and that SQLite removes the `-wal` and `-shm` files only when the last connection to the store closes, so they remain beside the main file while any other connection is open. The first sentence's claim that the last close leaves no `-wal` or `-shm` file stays. Keep the comment within the file's existing comment style and leave every code line untouched. The build command is `$janissary/scripts/run.mjs check-diff`.

## User interface

None. The change touches a source comment only and no surface the user sees or operates.

## Tests

The plan changes no application behavior and introduces no code, so no new tests are added. The existing `closeMemoryStore` tests in `src/memory/store.test.ts` must keep passing untouched, covering Preserved behavior 1 and 2.

## Out of scope

- Any change to the close behavior or the checkpoint mode.
- Any change to `product/specs/agent-memory.md`, which is already accurate.
- Any change to the documentation trees.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the comment above `closeMemoryStore` in `src/memory/store.ts` and the paragraph at `product/specs/agent-memory.md:27`, and confirm the comment attributes the checkpoint's inability to truncate only to a connection actively reading or writing, attributes the files remaining to SQLite removing them only on the last close, and agrees with the spec sentence. A failure would be a comment that still says an open connection in general blocks truncation, or any code line in the diff.
