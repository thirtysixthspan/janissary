# Serialize far-side delegated writes with human input through the write boundary
**Complexity: 4/10** — ~32 added production lines across 3 existing files plus a new writes module, 7 requirements, 6 pinned scenarios (p=5.13)

## Goal

A delegated run's prompt is written into a harness as a paste burst followed by a separately delayed Enter. On the far side of a remote session, `remotePty` currently returns a `HarnessPty` with only `input`, so `typeIntoHarness` has no boundary to acquire: a person typing in the same far-side terminal can have keystrokes spliced into the paste or land in their composer mid-submit. The local `PseudoterminalManager` already solves this with `WriteBoundary`. This change gives `RemoteProcesses` the same boundary, routes external input through its hold, exposes it from `remotePty`, and invalidates it when a process is killed or finishes, so far-side writes serialize with human input exactly as local ones do.

## Requirements

1. `remotePty` exposes a `boundary`, so `typeIntoHarness` acquires a lease around the far-side paste and its delayed Enter instead of writing them unbounded.
2. Client keystrokes that arrive for a process while an automated write holds its lease are held and replayed in arrival order immediately after the submit, never spliced into the paste.
3. Client keystrokes that arrive when no automated write holds the lease are written straight through to the process.
4. A process that finishes before the held input replays discards that input and receives no delayed Enter.
5. A process that is killed before the held input replays discards that input and receives no delayed Enter.
6. Only one automated write reaches a far-side process at a time; a second waits until the first releases.
7. The automated writer's own paste, Enter, and replay writes, and harness detection keystrokes, bypass the hold.

## Design decisions

- Reuse `WriteBoundary` unchanged (`src/harness/write-boundary.ts:31`). It already keys state by PTY id and generation, holds human input only while a lease is held, replays on release, and drops held input on invalidation, so the far side needs wiring rather than a new mechanism.
- Keep `RemoteProcesses.input` as the raw write path and add `humanInput` as the held path, mirroring `PseudoterminalManager.input` and `humanInput` (`src/pseudoterminal-manager.ts:130`, `:138`). The automated writer reaches `input` through `remotePty`; external input frames reach `humanInput`.
- Route the external input frame in `src/remote/serve.ts:127` to `humanInput`, keeping the peer replay call unchanged.
- Own the boundary on `RemoteProcesses`, because it owns process ids and their lifecycle, and invalidate it in `kill` and `finish` exactly where the local manager invalidates in `kill` and `handleExit` (`src/pseudoterminal-manager.ts:153`, `:233`).
- Return `boundary` beside `input` from `remotePty` (`src/remote/serve-delegation-terminal.ts:25`), which is the only far-side `HarnessPty` factory used by the caller's event delivery and the child's prompt delivery.
- `src/remote/serve-processes.ts` is already at 199 countable lines against the 200-line limit (`eslint.config.mjs:62`), so move the table's client write routing (`input`, `resize`) into a focused `src/remote/serve-processes-writes.ts` module that owns the boundary. This follows the existing extraction pattern in `src/remote/serve-processes-reads.ts:8`, and the table delegates to it.

## Preserved behavior

1. Client input with no automated write in flight still reaches the owning process writer immediately. Representative test: `routes input and resize through the owning entry and still emits the resize event` (`src/remote/serve-processes.test.ts:263`). The regression to prevent is a hold that swallows or delays ordinary keystrokes.
2. Input arriving while a harness spawn is pending is still buffered by `PendingSpawns` and replayed in order once the process starts. Representative test: `applies input in order and the latest resize once the harness starts` (`src/remote/serve-mcp.test.ts:961`). The regression to prevent is the boundary holding pending-spawn replay.
3. Resize frames still reach the owning resizer and emit the resize bus event. Representative test: the same `routes input and resize through the owning entry and still emits the resize event`.
4. Local boundary behavior is unchanged: held typing replays on release and is dropped when the PTY closes or is replaced. Representative test: `humanInput holds typing while a lease is held and replays it on release` (`src/pseudoterminal-manager.test.ts:377`). The regression to prevent is a shared-code change that alters local hold semantics.

## Assumptions

1. `src/remote/serve.ts:127` is the sole far-side entry point for external input frames: `case 'input': { this.peer?.input(frame); this.provisioned?.processes.input(frame.id, frame.data); return; }`.
2. `typeIntoHarness` already treats the boundary as optional: `src/harness/input.ts:36` `const boundary = pty.boundary;` and `:43` `boundary.acquire(ptyId, (lease) => {`.
3. `WriteBoundary` is the settled contract: `src/harness/write-boundary.ts:57` `hold(ptyId: string, data: string): boolean` and `:73` `invalidate(ptyId: string): void`.
4. The local manager keeps raw and held input apart: `src/pseudoterminal-manager.ts:130` `input(id: string, data: string): void` and `:138` `humanInput(id: string, data: string): void`.
5. The file-size limit is enforced at 200 countable lines: `eslint.config.mjs:62` `'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }]`.

## Existing functionality

1. `WriteBoundary` already implements per-PTY serialization, hold/replay, and generation-keyed invalidation (`src/harness/write-boundary.ts:31`), so it is reused as-is.
2. `PseudoterminalManager` is the working precedent for the wiring: the boundary field (`src/pseudoterminal-manager.ts:24`), the held-input method (`:138`), and invalidation in `kill` (`:153`) and `handleExit` (`:233`).
3. The extraction pattern beside the process table already exists: `src/remote/serve-processes-reads.ts:8` notes it is `Kept beside the table rather than inside it so serve-processes.ts stays under the file-size limit.`

## Implementation steps

1. Add `src/remote/serve-processes-writes.ts` with a `ProcessWrites` class constructed from the process `entries` map and `PendingSpawns`. It owns a `WriteBoundary` whose writer is its own raw `write`; `write` routes through the pending table first and then the owning entry's writer; `input` holds through the boundary and falls back to `write`; `resize` keeps today's routing and bus event; `invalidate` forwards to the boundary. Build with `$janissary/scripts/run.mjs check-diff`.
2. In `src/remote/serve-processes.ts`, add the `writes` field and expose `boundary` from it, replace the `input` and `resize` bodies with one-line delegations, add `humanInput` delegating to the writes' held path, and call `this.writes.invalidate(id)` in `kill` and `finish`. Build with `$janissary/scripts/run.mjs check-diff`.
3. In `src/remote/serve.ts`, dispatch the external input frame to `humanInput` instead of `input`. Build with `$janissary/scripts/run.mjs check-diff`.
4. In `src/remote/serve-delegation-terminal.ts`, return `boundary: processes.boundary` beside the existing `input` from `remotePty`. Build with `$janissary/scripts/run.mjs check-diff`.
5. Extend `### Serialized prompt writes` in `product/specs/harness.md:855` with one sentence stating that the same hold-and-replay covers a harness running on another host, whose terminal receives the automated write over the remote session.

## Tests

In `src/remote/serve-processes.test.ts`, under a new `RemoteProcesses serialized writes` describe with fake timers:

1. `holds typing during a delegated write and replays it after the submit` covers Requirements 1, 2, and 6: spawn a plain PTY whose `write` is a spy, call `typeIntoHarness(remotePty(processes), 'r1', 'claude', 'prompt')`, then call `processes.humanInput('r1', 'typed')`. Before the timer advances, only `prompt` is written. After `ENTER_DELAY_MS`, the calls are `prompt`, `\r`, `typed`, in that order.
2. `drops held typing when the process finishes before the submit` covers Requirements 4: start the same write, type during it, fire the spawn's `onExit`, then advance the timer. The Enter and the typed text are never written.

No other test file changes: `src/harness/write-boundary.test.ts` and `src/pseudoterminal-manager.test.ts` already pin the boundary and the local wiring, and the preserved tests named above keep covering the rest.

## Out of scope

- Invalidation on `killAll` (server shutdown), where the whole process table and its timers go away with the server.
- Changes to harness detection keystroke writes, which stay raw like the local auto-approve path.
- User and developer documentation under `documentation/`, owned by `update-documentation.md` rather than a feature PR.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the serve-processes, serve-mcp, pseudoterminal-manager, and write-boundary suites pass. Then run `npx vitest run src/remote/serve-processes.test.ts -t 'serialized writes'` and confirm both new cases pass; without the boundary wiring the first case would show the typed text written before the Enter instead of after it, and the second would show the Enter delivered to a finished process.
