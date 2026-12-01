# Add the memory store directory module and register it as a state directory

**Complexity: 6/10** — ~70 added lines, 1 edited file, 15 requirements, 15 scenarios (p=5.82)

## Goal

This is subplan 1 of 21 for the shared orchestration-scoped agent memory feature in `./product/plans/complete/shared-orchestration-scoped-agent-memory.md`. It creates the directory module every later memory module imports: the store id check, the `.janissary/memory/` path, the file path of a store, the listing `memory list` reads, and the age reaper. It also registers the memory directory in the state-directory registry, so boot sets it up like the transcript directories and no launch ever clears it.

Nothing here is reachable from a user yet. The store, the tool, and the command arrive in later subplans. The point of this subplan is that the naming and retention rules exist in one place before anything writes a store file.

## Requirements

1. `isMemoryStoreId(value)` returns true for a 36-character string of lowercase hex digits in 8-4-4-4-12 groups, the shape `randomUUID()` from `node:crypto` produces (user answer: "A random UUID"). It does not check the version or variant nibble, so any string of that shape passes.
2. `isMemoryStoreId` returns false for uppercase hex, for a string shorter or longer than 36 characters, and for any non-hex character. Source requirement 27 ("A call naming a store id that is not a lowercase UUID returns ... and creates nothing") depends on this check, applied through subplan 5.
3. `initMemoryDirectory(projectDir)` sets the module-level memory directory to `<projectDir>/.janissary/memory`.
4. `initMemoryDirectory` creates nothing on disk, not even `.janissary/`. The store creates the directory when it first opens a store (subplan 3).
5. `memoryStorePath(id)` returns the absolute path `<memory directory>/<id>.sqlite` for a well-formed id.
6. `memoryStorePath(id)` throws for a malformed id, so no caller can build a path from unchecked input.
7. `memoryStorePath(id)` throws when no memory directory has been set, so no path is ever built relative to an empty directory.
8. `listMemoryStoreFiles()` returns the absolute paths of the regular files named `<well-formed uuid>.sqlite` in the memory directory. It ignores `-wal`, `-shm`, subdirectories, and every other name. Subplan 19 reads this list for `memory list`.
9. `listMemoryStoreFiles()` returns an empty array when the memory directory does not exist on disk or has not been set.
10. `reapMemoryStores(launchedAt, days)` deletes the `.sqlite-wal`, `.sqlite-shm`, and `.sqlite` files in the memory directory whose last modification is strictly before `launchedAt` minus `days` days. It calls `reapFilesOlderThanDays` from `src/state/retention.ts` once per extension, in that order. This is the reaper half of source requirement 39 ("The launch sweep deletes store files ... as it does transcripts"); the launch wiring is subplan 16.
11. `reapMemoryStores` leaves newer files in place.
12. `reapMemoryStores` does nothing when no memory directory has been set.
13. The `memory` entry in `STATE_DIRECTORY_ENTRIES` has an init that calls `initMemoryDirectory` with the project directory.
14. The `memory` entry has no `clear`, so no launch clears a store (source requirement 36, "A store stays on disk after its harness tab closes"). Its comment says store files are kept for the `logRetentionInDays` window and that no launch clears them. It does not yet say the age reaper removes them, because nothing calls the reaper until subplan 16.
15. The `memory` key appears in `KNOWN_STATE_DIRECTORY_KEYS`, so the registry's completeness check passes.
16. `./product/specs/state-directory.md` lists `.janissary/memory/` among the directories kept for the retention window, with no clear on launch. It does not say the launch sweep covers it, because subplan 16 adds that sentence when the sweep is wired. This is documentation and is not counted as a behavioral requirement.

## Design decisions

- The module is `src/memory/directory.ts`, one file with one responsibility: the names and paths of store files. Store opening, schema, and actions live in later modules. It follows the `.janissary/` directory pattern of `src/harness/transcript-file.ts` (Assumption 7): one module-level path, empty until set, written once at boot through `STATE_DIRECTORY_ENTRIES` (Assumption 1).
- A store id is checked by one regular expression that matches 8-4-4-4-12 lowercase hex groups and nothing else. It checks no version or variant nibble, because the store needs only the shape. The expression uses no nested quantifiers, so it passes `security/detect-unsafe-regex`. Callers never re-check the shape themselves. The ids come from `randomUUID()` (Assumption 9).
- The id parameter is typed as a string. The MCP tool's schema refuses a non-string `memory` argument before any caller reaches this check, and that schema arrives in a later subplan.
- Directory creation is lazy and belongs to the store (subplan 3). `initMemoryDirectory` only records the path, so a harness that never calls memory leaves neither a directory nor a file behind.
- The memory entry has no `clear`, the same as the transcript entries (Assumptions 2 and 8). `clearStateDirectories` calls each entry's `clear` on every launch, so the missing `clear` is what keeps stores across launches.
- The reaper judges each file by its own modification time, as `reapFilesOlderThan` does (Assumption 5). It deletes the WAL and shared-memory files before the main file, so a crash partway through never leaves a WAL with no database under it. A store that was written recently has a fresh main file, because the close after a write checkpoints the WAL into it. The only exposure is a read that is in flight at the instant a sweep runs against a store that has been idle for the whole retention window, and this plan accepts that.
- The reaper is written here and wired into the sweep list in subplan 16, so this subplan changes no launch behavior.
- This subplan depends on nothing earlier, because it is the first. The later subplans that depend on it are `shared-orchestration-scoped-agent-memory-3-store-open-and-schema.md`, which creates the directory and opens `memoryStorePath(id)`; `shared-orchestration-scoped-agent-memory-5-memory-request-validation.md`, which applies `isMemoryStoreId`; `shared-orchestration-scoped-agent-memory-16-far-side-launch-sweeps.md`, which adds `reapMemoryStores` to the sweep list; and `shared-orchestration-scoped-agent-memory-19-memory-list-and-open.md`, which calls `listMemoryStoreFiles`. Any other subplan that needs a store path calls `memoryStorePath` and does not rebuild the path.

## Preserved behavior

1. Every existing registry entry's `clear` still runs once per launch, and the memory entry adds no clear call. The negative assertion is that no existing clear is skipped, and that `clearStateDirectories` never clears `.janissary/memory/`. Pinned by `src/state/dirs.test.ts` "clears every entry with a clear on every launch".
2. Every existing registry entry's init still receives the project directory during `initStateDirectories`. The negative assertion is that the new init does not drop or replace any existing init call. Pinned by `src/state/dirs.test.ts` "inits every registered subsystem in registry order".

## Assumptions

1. Boot runs each registry entry's init once, in registry order: `src/state/dirs.ts:140` `export function initStateDirectories(options: StateDirectoryOptions): void {`, whose loop calls `entry.init(options.projectDir, options.packageRoot);` at `src/state/dirs.ts:143`. Boot calls it with the project directory at `src/main.ts:75` `initStateDirectories({ projectDir: cwd, packageRoot: ... })`.
2. Every launch runs each entry's `clear` and nothing else, so an entry without `clear` is never cleared: `src/state/dirs.ts:151` `entry.clear?.();` inside `clearStateDirectories` at `src/state/dirs.ts:148`, called at boot from `src/main.ts:80` `clearStateDirectories();`.
3. Registry completeness is a compile-time check, not a runtime one: `src/state/dirs.ts:120` `export const KNOWN_STATE_DIRECTORY_KEYS = [`, compared against the entries by the type-level `src/state/dirs.ts:129` `export const STATE_DIRECTORY_ORDER_IS_COMPLETE`.
4. The registry length is pinned by a test: `src/state/dirs.test.ts:106` `expect(STATE_DIRECTORY_ENTRIES).toHaveLength(15);`.
5. The reaper's candidates are regular files only, with a case-sensitive name suffix and a modification time strictly before the cutoff, and it never rejects: `src/state/reaper.ts:16` `if (!entry.isFile() || !entry.name.endsWith(extension)) continue;`, with the header comment at `src/state/reaper.ts:6` saying "the promise never rejects".
6. `reapFilesOlderThanDays` computes the cutoff from the launch time and returns without reading when the directory string is empty: `src/state/retention.ts:6` `if (!directory) return;`, and `src/state/retention.ts:7` `await reapFilesOlderThan(directory, extension, launchedAt - days * DAY_MS);`.
7. The transcript directory is the precedent for a module-level path set at init: `src/harness/transcript-file.ts:9` `let transcriptDirectory = '';`, assigned at `src/harness/transcript-file.ts:12` `transcriptDirectory = path.join(projectDirectory, '.janissary', 'transcripts', 'harness');`.
8. The transcript registry entry is the precedent for a kept, unswept entry: the comment at `src/state/dirs.ts:42` "No `clear`, deliberately: transcripts are kept for the `logRetentionInDays` window" sits above `src/state/dirs.ts:45` `name: 'harnessTranscript',`.
9. The repo mints ids with `randomUUID()` from `node:crypto`: `src/monitor/ask.ts:24` `managers.tab.startRunning(owner, command, { background: randomUUID() });`, with the import on `src/monitor/ask.ts:1`.
10. The state-directory spec says transcripts are kept across launches and swept by age at launch: `./product/specs/state-directory.md:5` "harness and shell transcripts under `.janissary/transcripts/harness/` and `.janissary/transcripts/shell/` are kept across launches and swept by age at launch instead".

## Existing functionality

1. The state-directory registry and its order: `src/state/dirs.ts:26` `export const STATE_DIRECTORY_ENTRIES = [`.
2. The per-extension age reaper: `src/state/retention.ts:5` `export async function reapFilesOlderThanDays(directory: string, extension: string, launchedAt: number, days: number)`.
3. The regular-file, suffix, and mtime filter that the age reaper delegates to: `src/state/reaper.ts:7` `export async function reapFilesOlderThan(directory: string, extension: string, cutoffMs: number): Promise<void> {`.
4. The transcript directory module as the model for a path setter and a reaper: `src/harness/transcript-file.ts:24` `export async function reapHarnessTranscripts(launchedAt: number, days: number): Promise<void> {`.
5. The registry test that pins the keys and the length: `src/state/dirs.test.ts:104` `it('covers exactly the keys the registry is pinned against', () => {`.
6. The temp-directory test convention: `src/state/reaper.test.ts:22` `root = mkdtempSync(path.join(tmpdir(), 'janus-reaper-'));`, removed by `rmSync` in an `afterEach` at `src/state/reaper.test.ts:25`.
7. The state-directory spec: `./product/specs/state-directory.md:5`, the paragraph listing the kept and swept directories.

## Implementation steps

Every step's build command is `$janissary/scripts/run.mjs check-diff`, and each step leaves the tree green on its own.

1. Add `src/memory/directory.ts` with `isMemoryStoreId`, `initMemoryDirectory(projectDir)`, `memoryStorePath(id)`, `listMemoryStoreFiles()`, and `reapMemoryStores(launchedAt, days)`. The module keeps one module-level memory directory, empty until set, the way `transcriptDirectory` does. `reapMemoryStores` calls `reapFilesOlderThanDays` from `../state/retention.js` once for each of the three suffixes, in the order the Requirements give. The three suffixes are written as named values in one place, not repeated as literals. Imports are direct and use `.js` extensions. Add `src/memory/directory.test.ts` as described under Tests. Nothing else in the tree changes in this step, and the module is not yet imported.
2. In `src/state/dirs.ts`, import `initMemoryDirectory` from `../memory/directory.js` beside the other `.js` imports. Add a `memory` entry directly after the `shellTranscript` entry (`src/state/dirs.ts:48` to `:54`). Its init is `(projectDir: string): void => { initMemoryDirectory(projectDir); }`, with no `clear`. Its comment follows the transcript entries' pattern for the retention window, and it states only the no-clear part (Requirement 14). Subplan 16 adds the reaper sentence. Add `'memory'` to `KNOWN_STATE_DIRECTORY_KEYS` (`src/state/dirs.ts:120` to `:124`). Both changes belong in one commit, because the compile-time completeness check fails if only one of them lands.
3. In `src/state/dirs.test.ts`, change the length assertion at `:106` from 15 to 16, which is the change the pinned-key test needs in the same commit as step 2. Add two cases after the activity-log case at `:154` to `:158`: one that the memory entry has no `clear`, and one that calling the memory entry's init with `/project` makes `memoryStorePath` return a path under `/project/.janissary/memory/`. The module is not mocked in this file, and `initMemoryDirectory` touches no disk, so no mock is needed.
4. Update `./product/specs/state-directory.md` at line 5 to list `.janissary/memory/` beside the transcript directories as kept across launches with no clear on launch. Do not say the launch sweep covers it yet.
5. Run `$janissary/scripts/run.mjs check-diff` and keep the tree green. This subplan changes no call site outside `src/state/dirs.ts`, so the rest of the server is untouched.

The file list is `src/memory/directory.ts`, `src/memory/directory.test.ts`, `src/state/dirs.ts`, `src/state/dirs.test.ts`, and `./product/specs/state-directory.md`. The touched existing files stay well under the 200-line limit. `src/state/dirs.ts` is 153 raw lines, and the new module is planned at about 60 to 70 lines with comments.

## UI design

None. This subplan adds no user-visible surface.

## Tests

- `src/memory/directory.test.ts` (new, colocated): each test makes a temporary directory with `mkdtempSync` under `tmpdir()` and removes it in `afterEach`, as `src/state/reaper.test.ts:22` to `:27` does. The directory is module state, so the cases that need an unset directory load a fresh instance with `vi.resetModules()` and a dynamic import. The cases are: a valid id passes (Requirement 1); uppercase, 35-character, 37-character, and non-hex ids fail (Requirement 2); `initMemoryDirectory` followed by `memoryStorePath` puts the path under `.janissary/memory/` (Requirement 3); `initMemoryDirectory` creates no `.janissary` directory on disk (Requirement 4); `memoryStorePath` returns the absolute store path (Requirement 5); a malformed id makes `memoryStorePath` throw (Requirement 6); an unset directory makes `memoryStorePath` throw in a fresh instance (Requirement 7); `listMemoryStoreFiles` returns only regular `<uuid>.sqlite` files and skips `-wal`, `-shm`, a directory named `<uuid>.sqlite`, and a non-uuid name (Requirement 8); it returns `[]` for a missing directory and for an unset one (Requirement 9); `reapMemoryStores` deletes `.sqlite`, `-wal`, and `-shm` files whose mtime, set with `utimesSync`, is ten days old (Requirement 10); a newer `.sqlite` survives the same call (Requirement 11); and the call in a fresh instance with no directory set does nothing and does not throw (Requirement 12).
- `src/state/dirs.test.ts`: the length assertion changes to 16 and the registry-key case in Implementation step 3 covers Requirement 15. The new "never clears the memory directory" case, beside the "never clears the ..." cases at `src/state/dirs.test.ts:124` to `:158`, covers Requirement 14. The entry-init case covers Requirement 13.
- Requirement 16 is documentation and gets no test. It is checked by reading under Verification.

## Out of scope

- Creating the directory or any store file (subplan 3).
- Adding `reapMemoryStores` to the launch sweep list or the far-side sweep, and the sweep sentence in the spec and in the memory registry comment (subplan 16).
- Any memory action, schema, MCP surface, or `JANISSARY_MEMORY` variable (subplans 2 onward).
- Changing `initStateDirectories`, `clearStateDirectories`, or the sweep list in `src/launch-sweeps.ts`.
- Any user or developer documentation page. Those belong to `update-documentation.md`.

## Verification

This subplan changes no application behavior, because nothing calls the new module yet. Its manual check is therefore a reading check plus the named test run, not an end-to-end run.

1. `$janissary/scripts/run.mjs check-diff` passes.
2. Reading check: open `src/state/dirs.ts` and confirm the `memory` entry sits directly after the `shellTranscript` entry, its object has no `clear` property, its comment says store files are kept for the `logRetentionInDays` window and that no launch clears them, and it does not say the age reaper removes them. Confirm `'memory'` is in `KNOWN_STATE_DIRECTORY_KEYS`. Open `./product/specs/state-directory.md` at line 5 and confirm `.janissary/memory/` is listed as kept with no clear on launch, with no sweep claim. A failure looks like a `clear` on the memory entry, a comment or spec line that promises a sweep this subplan does not wire, or a missing key.
3. Run `npx vitest run src/memory/directory.test.ts src/state/dirs.test.ts` and confirm the named cases pass. The "creates no .janissary directory" case is the executable form of "init creates nothing on disk." A failure looks like init creating a directory, or the length assertion still reading 15.
