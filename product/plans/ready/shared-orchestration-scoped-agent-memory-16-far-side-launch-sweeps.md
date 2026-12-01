# Run every age sweep, memory included, when a remote host settles its project root

**Complexity: 4/10** — ~22 added production lines, 2 edited files, 7 behavioral requirements, 8 test scenarios (p=5.02)

## Goal

This is subplan 16 of 21 for the shared orchestration-scoped agent memory feature in `./product/plans/complete/shared-orchestration-scoped-agent-memory.md`. The local app already sweeps old captures, recordings, transcripts, activity logs, and server logs at launch, and it will now sweep old memory stores too. A remote host runs `janus remote-serve` and runs no sweeps today, so its artifacts pile up. This subplan makes `remote-serve` run the same sweeps against its own project root, with that host's `logRetentionInDays`, the moment the root settles. It also gives the memory directory the same setup the other swept directories get.

## Requirements

1. The memory reaper is one of the launch sweeps. `reapMemoryStores` becomes a row of the sweep list in `src/launch-sweeps.ts`, so the local launch and the remote host both sweep memory stores at launch (source requirement 39, "The launch sweep deletes store files ... as it does transcripts").
2. `initSweptDirectories` initializes exactly the seven registry entries whose directories a sweep reaps, named `harnessCapture`, `harnessRecording`, `harnessTranscript`, `shellTranscript`, `serverLog`, `activityLog`, and `memory`. It initializes no other entry (source requirement 63, which names captures, recordings, harness and shell transcripts, activity logs, server logs, and memory stores).
3. `initSweptDirectories` never calls an entry's `clear`, because those directories are kept for the `logRetentionInDays` window (the registry comment at `src/state/dirs.ts:28`, "No `clear`, deliberately: captures are kept for the `logRetentionInDays` window").
4. `settleRoot` calls `initSweptDirectories` for the root after `initWorkspaceDir(root)` and before it returns the manager (source requirement 63, "Sweep every age-swept artifact in remote-serve").
5. `settleRoot` no longer calls `initMemoryDirectory(root)`. That call was added by subplan 15 (`shared-orchestration-scoped-agent-memory-15-far-side-memory-store.md`) as an interim, and `initSweptDirectories` covers memory now.
6. `settleRoot` starts the launch sweeps once, after `initSweptDirectories`, with the `logRetentionInDays` of the config it loaded for that root, so a remote host sweeps with its own setting and not the local app's (source requirement 63).
7. `settleRoot` never calls `clearStateDirectories`, because per-run directories may belong to a live session on that host.
8. `product/specs/state-directory.md` states that the launch sweeps also run on a remote host's `remote-serve` when its root settles.
9. `product/specs/state-directory.md` lists `.janissary/memory/` among the age-swept directories.
10. `product/specs/remote-server.md` states in one sentence that `remote-serve` runs the launch sweeps once its root settles.
11. `product/specs/agent-memory.md` gets a "Retention" section stating that the sweep deletes `.sqlite`, `-wal`, and `-shm` files older than `logRetentionInDays`.
12. The same "Retention" section states that a `logRetentionInDays` of `0` deletes every store last modified before launch, as it does transcripts.

Requirements 1 to 7 are the behavioral ones. Requirements 8 to 12 are documentation, reviewed by reading under Verification.

## Design decisions

- The sweep list becomes rows, each pairing one reaper with the registry key of the directory it reaps. The rows and `initSweptDirectories` live together in `src/launch-sweeps.ts`, beside the reapers. `initSweptDirectories` selects the registry entries whose names appear in the rows, so a sweep cannot exist without its key, and the test in `src/launch-sweeps.test.ts` pins the seven names (Assumption 5). This is a small change to the sweep list's shape. `startLaunchSweeps` still starts each reaper once, with the same arguments and the same swallowed rejection.
- The source plan writes the call as `initSweptDirectories(root)`. This subplan's function takes the `StateDirectoryOptions` object that `initStateDirectories` takes (`src/state/dirs.ts:140`), so the call in `settleRoot` passes `projectDir: root` and `packageRoot: janissaryRoot()`. The source's call and this one do the same thing. Passing a plain string would force a placeholder package root into the registry's `init` signature, which this plan avoids.
- The far side holds no package root today (Assumption 4). `janissaryRoot()` from `src/janissary-root.ts:11` supplies it. That is the same install root `src/main.ts:75` builds inline for the local app. `settleRoot` imports the helper rather than repeating the expression, because `src/janissary-root.ts` is a top-level module whose `import.meta.dirname` resolves correctly from any caller (Existing functionality 6). The swept entries never read the package root. The profile entry does, but it is not swept (`src/state/dirs.ts:82`).
- The initializers run before the sweeps start, following the local boot order (Assumption 2). A reaper with an unset directory returns without touching the disk (Assumption 8), so the order decides whether a sweep reaps anything at all.
- `remote-serve` runs the sweeps once per settled root (Assumption 7), which matches how the local app runs them once per launch. It does not run them on each session.
- The `activityLog` entry constructs an `ActivityLogger`, which sets the activity directory and subscribes to the message bus (Assumption 9). A settled far side therefore starts recording activity logs when logging is on. Requirement 2 requires that entry, and the activity sweep reaps nothing without it. This is accepted and listed under Open.
- Dependencies: this subplan needs subplan 1 (`shared-orchestration-scoped-agent-memory-1-memory-directory-and-state-registry.md`) for `reapMemoryStores` and the `memory` registry entry, subplan 3 (`shared-orchestration-scoped-agent-memory-3-store-open-and-schema.md`) for the `product/specs/agent-memory.md` file the Retention section goes into, and subplan 15 for the interim call that requirement 5 removes. Nothing here depends on a later subplan. Subplan 1 lands first, then subplan 3 and subplan 15, and this subplan after all three.

## Preserved behavior

1. The local launch starts every sweep once, with the launch time and the retention days. Negative assertion: adding the memory sweep must not start any sweep twice or skip one. Pinned by `src/launch-sweeps.test.ts` "starts every sweep once with the launch time and retention days".
2. A rejecting sweep does not stop the others or reject the launch. Negative assertion: a sweep that rejects must not make `startLaunchSweeps` throw, and must not stop a later sweep from starting. Pinned by `src/launch-sweeps.test.ts` "swallows a sweep that rejects without stopping the others".
3. Settling a remote root still runs the startup setup against the root and hands back a manager bound to it. Negative assertion: settling must not skip the config file write or hand back a manager whose origin differs from the root's. Pinned by `src/remote/serve-root-settle.test.ts` "runs the startup setup against the root and hands back a manager bound to it".

## Assumptions

1. The sweep list is one array of reapers, and `startLaunchSweeps` starts them in list order: `src/launch-sweeps.ts:8` `const SWEEPS = [reapHarnessCaptures, reapHarnessRecordings, reapHarnessTranscripts, reapShellTranscripts, reapActivityLogs, reapServerLogs];`, and `src/launch-sweeps.ts:11` `for (const sweep of SWEEPS) void sweep(launchedAt, days).catch(() => {});`.
2. The local boot initializes state directories before it starts the sweeps with its own retention: `src/main.ts:75` `initStateDirectories({ projectDir: cwd, packageRoot: path.join(import.meta.dirname, '..') });` comes before `src/main.ts:82` `startLaunchSweeps(Date.now(), config.logRetentionInDays);`.
3. The local boot is the only caller of `startLaunchSweeps`, at `src/main.ts:82` `startLaunchSweeps(Date.now(), config.logRetentionInDays);`. The new call in `settleRoot` will be the second.
4. The far side initializes no swept directory and starts no sweep today: `src/remote/serve-root-settle.ts:76` `export function settleRoot(root: string): WorkspaceManager {` has `src/remote/serve-root-settle.ts:77` `loadConfig(root);` (result discarded) and `src/remote/serve-root-settle.ts:80` `initWorkspaceDir(root);`, and nothing else for a swept directory.
5. The registry's six retained entries have an init and no clear, from `src/state/dirs.ts:31` `name: 'harnessCapture',` to `src/state/dirs.ts:112` `name: 'activityLog',`, inside `src/state/dirs.ts:26` `export const STATE_DIRECTORY_ENTRIES = [`. Subplan 1 adds the seventh, `memory`, with no clear.
6. `initStateDirectories` calls each entry's init in registry order: `src/state/dirs.ts:140` `export function initStateDirectories(options: StateDirectoryOptions): void {` with `src/state/dirs.ts:143` `entry.init(options.projectDir, options.packageRoot);`. `clearStateDirectories` calls every entry's clear: `src/state/dirs.ts:148` `export function clearStateDirectories(): void {`, with `src/state/dirs.ts:151` `entry.clear?.();`.
7. `settleRoot` runs once per process, so the sweeps start once per settled root: `src/remote/serve.ts:179` `if (!this.workspaces) {` guards `src/remote/serve.ts:207` `this.workspaces = (this.options.settle ?? settleRoot)(root);`.
8. A reaper whose directory is unset returns without touching the disk: `src/state/retention.ts:6` `if (!directory) return;`, `src/activity-log/logger.ts:55` `if (!logDir) return;`, and `src/server-log/directory.ts:17` `if (!serverLogDirectory) return;`.
9. Constructing an `ActivityLogger` sets the activity directory and subscribes to the message bus: `src/activity-log/logger.ts:35` `constructor(projectDir?: string) {` sets `src/activity-log/logger.ts:38` `logDir = path.join(projectDir, '.janissary', 'logs', 'activity');` and then `src/activity-log/logger.ts:40` `this.sub = messageBus.on('transcript', 'entry:appended', (event) => {`.
10. `loadConfig(root)` returns the config read from that root, and its `logRetentionInDays` defaults to 7: `src/config.ts:114` `export function loadConfig(projectDirectory: string): Config {`, `src/config.ts:85` `export const DEFAULT_LOG_RETENTION_IN_DAYS = 7;`. The root's own config file is `.janissary/config.json` (`src/remote/serve-root-settle.test.ts:85` `const configPath = path.join(root, '.janissary', 'config.json');`).
11. The age sweep removes a file only when its mtime is strictly before the cutoff: `src/state/reaper.ts:20` `if (info.mtimeMs < cutoffMs) await unlink(filePath);`. This is what makes a retention of `0` mean "last modified before launch".
12. `janissaryRoot()` returns the install root from a top-level module: `src/janissary-root.ts:11` `export function janissaryRoot(): string {`, which returns `src/janissary-root.ts:12` `return path.join(import.meta.dirname, '..');`.
13. The existing sweep test mocks five reapers and leaves `reapActivityLogs` real: `src/launch-sweeps.test.ts:4` `const sweeps = vi.hoisted(() => ({`, whose `allSweeps` at line 19 is `Object.values(sweeps)`. A memory reaper is counted only if it is added to that hoisted object and mocked.
14. Existing far-side server tests inject their own settle function, so none of them settles a real root or starts real sweeps: `src/remote/serve.test.ts:153` `const server = new RemoteServer(pathArgument, (frame) => { frames.push(frame); }, exit, { settle: testSettle, home });`.
15. `remote-serve` takes no instance lock, so nothing stops a second process on the same root: `product/specs/remote-server.md` (the `janus remote-serve` section) says "It takes no instance lock".

## Existing functionality

1. The sweep list and its runner: `src/launch-sweeps.ts:8` `const SWEEPS`, and `src/launch-sweeps.ts:10` `export function startLaunchSweeps(launchedAt: number, days: number): void {`. This is the list the memory reaper joins and the runner the far side calls.
2. The six age reapers, each taking the launch time and the days: `src/harness/capture/file.ts:27` `export async function reapHarnessCaptures(`, `src/harness/recording-file.ts:31` `export async function reapHarnessRecordings(`, `src/harness/transcript-file.ts:24` `export async function reapHarnessTranscripts(`, `src/shell/transcript/transcript-file.ts:24` `export async function reapShellTranscripts(`, `src/activity-log/logger.ts:54` `export async function reapActivityLogs(`, and `src/server-log/directory.ts:16` `export async function reapServerLogs(`.
3. The memory reaper from subplan 1: `reapMemoryStores(launchedAt, days)` in `src/memory/directory.ts`. That file does not exist yet and lands with subplan 1.
4. The registry and its initializer: `src/state/dirs.ts:26` `export const STATE_DIRECTORY_ENTRIES = [`, and `src/state/dirs.ts:140` `export function initStateDirectories(options: StateDirectoryOptions): void {`. `initSweptDirectories` copies the initializer's shape and reads the same registry.
5. The age helper the reapers share: `src/state/retention.ts:5` `export async function reapFilesOlderThanDays(`.
6. The install root helper: `src/janissary-root.ts:11` `export function janissaryRoot(): string {`. It is the package root value `settleRoot` needs.
7. The initializer test fixture and its registry-order case: `src/state/dirs.test.ts:76` `const OPTIONS = { projectDir: '/project', packageRoot: '/package-root' };` and `src/state/dirs.test.ts:79` `it('inits every registered subsystem in registry order', () => {`. The new tests reuse the fixture shape and spy on each entry's `init` the same way.
8. The spec paragraph that describes the local launch sweeps: `product/specs/state-directory.md`, the paragraph beginning "On every `janus` launch the per-run directories". It is where requirements 8 and 9 land.
9. The remote-serve root settling paragraph: `product/specs/remote-server.md`, the paragraph beginning "The root is not settled at startup." It is where requirement 10 lands.

## Implementation steps

1. In `src/launch-sweeps.ts`, import `reapMemoryStores` from `./memory/directory.js`, import `STATE_DIRECTORY_ENTRIES` and the `StateDirectoryOptions` type from `./state/dirs.js`, and change the sweep list into rows. Each row pairs a registry key with its reaper: `harnessCapture` with `reapHarnessCaptures`, `harnessRecording` with `reapHarnessRecordings`, `harnessTranscript` with `reapHarnessTranscripts`, `shellTranscript` with `reapShellTranscripts`, `activityLog` with `reapActivityLogs`, `serverLog` with `reapServerLogs`, and `memory` with `reapMemoryStores`. `startLaunchSweeps` runs each row's reaper as it runs each reaper today. Add `initSweptDirectories`, which walks `STATE_DIRECTORY_ENTRIES`, and for each entry whose name is a row key calls its `init` with the options' `projectDir` and `packageRoot`. It never calls a `clear`. Build and check with `$janissary/scripts/run.mjs check-diff`.
2. In `src/remote/serve-root-settle.ts`, keep the result of `loadConfig(root)` in a variable. Remove the import and the call of `initMemoryDirectory` that subplan 15 added. After `initWorkspaceDir(root)`, call `initSweptDirectories` with `projectDir: root` and `packageRoot: janissaryRoot()` (import `janissaryRoot` from `../janissary-root.js`), then call `startLaunchSweeps(Date.now(), config.logRetentionInDays)` before `settleRoot` returns the manager. Import both from `../launch-sweeps.js`. Do not import `clearStateDirectories`. Build and check with `$janissary/scripts/run.mjs check-diff`.
3. Steps 1 and 2 land in one commit. The sweep list and the initializer arrive together, so a remote host never runs a sweep before its directories are set.
4. Update `product/specs/state-directory.md`, `product/specs/remote-server.md`, and `product/specs/agent-memory.md` as requirements 8 to 12 state. The Retention section goes at the end of `agent-memory.md`, after the `## Store` section subplan 3 creates and any `## Remote` section subplan 15 adds. Build and check with `$janissary/scripts/run.mjs check-diff`.
5. Add the test cases listed under Tests, then run `$janissary/scripts/run.mjs check-diff`.

The file list is `src/launch-sweeps.ts`, `src/remote/serve-root-settle.ts`, `src/launch-sweeps.test.ts`, `src/remote/serve-root-settle.test.ts`, and the three spec files. `src/state/dirs.ts` and `src/state/dirs.test.ts` are not edited by this subplan.

## UI design

None.

## Tests

- `src/launch-sweeps.test.ts`. Add `reapMemoryStores` to the hoisted `sweeps` object and add a `vi.mock('./memory/directory.js', ...)` beside the other reaper mocks, so `allSweeps` counts it.
  - The existing case "starts every sweep once with the launch time and retention days" then covers the memory sweep, with the launch time and days (requirement 1, preserved behavior 1). The existing case "swallows a sweep that rejects without stopping the others" stays as it is (preserved behavior 2).
  - `initSweptDirectories` initializes exactly the seven entries named in requirement 2. Spy on each entry's `init` in `STATE_DIRECTORY_ENTRIES` with a no-op implementation, call `initSweptDirectories`, and assert the entries called are exactly those seven names, each with the projectDir and packageRoot given (requirement 2). This case also pins the names against the row keys, so a row with an unregistered key fails it. Restore the spies after the case.
  - `initSweptDirectories` never calls a clear (requirement 3). Spy on each entry's `clear` that exists, with a no-op implementation, and assert none is called.
- `src/remote/serve-root-settle.test.ts`. Mock `../launch-sweeps.js` with `importOriginal`, so `initSweptDirectories` and `startLaunchSweeps` are `vi.fn` wrappers that keep the real `initSweptDirectories` and no real sweep runs.
  - After `settleRoot(root)`, `initSweptDirectories` was called once with `projectDir` equal to the root and `packageRoot` equal to `janissaryRoot()` (requirement 4).
  - `startLaunchSweeps` is called once with a number and the root's `logRetentionInDays`. Write `<root>/.janissary/config.json` with `logRetentionInDays` set to 3 before settling, so the case cannot pass on the default of 7 (requirement 6).
  - Mock `../state/dirs.js` with `importOriginal`, replacing only `clearStateDirectories` with a `vi.fn`, and assert it is never called by `settleRoot` (requirement 7).
  - Requirement 5 is pinned by the reading check under Verification, since the `initMemoryDirectory` call it removes is never reached by a test once requirement 4 holds.
  - The existing case "runs the startup setup against the root and hands back a manager bound to it" passes unchanged (preserved behavior 3).
- Requirements 8 to 12 are documentation and get no tests. They are reviewed by reading, under Verification.

## Out of scope

- The retention day counts and the default `logRetentionInDays` of 7, which stay as they are.
- A liveness check that skips a store another process still has open. The age rule stays as the source chose it, and transcripts already work this way.
- Per-run directories. `clearStateDirectories` stays the local launch's job, and `settleRoot` never calls it.
- A sweep for hosts that run no `remote-serve`, and any sweep per session rather than per settled root.
- Changes to the registry's comments or to `src/state/dirs.ts` beyond what subplan 1 adds.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes at this subplan's commit.
2. Reading check. Open `src/remote/serve-root-settle.ts` and confirm `clearStateDirectories` is neither imported nor called, `initMemoryDirectory` no longer appears, `initSweptDirectories` runs after `initWorkspaceDir(root)`, and `startLaunchSweeps` receives `config.logRetentionInDays` from the config `loadConfig(root)` returned. Open `src/launch-sweeps.ts` and confirm the rows pair the seven keys with their reapers. Open `product/specs/agent-memory.md` and confirm the Retention section says a retention of `0` deletes every store last modified before launch, which matches `src/state/reaper.ts:20`. Open `product/specs/state-directory.md` and `product/specs/remote-server.md` and confirm the sentences land in the paragraphs named under Existing functionality 8 and 9. A failure looks like a clear call in `settleRoot`, a sweep started with the local app's setting, or a retention section that describes a sweep the code does not run.
3. Concrete manual check, once subplan 1 and subplan 15 are on the branch. On a reachable remote host, make the project's memory directory with `mkdir -p <root>/.janissary/memory`, create an old store with `touch -t 202001010000 <root>/.janissary/memory/<uuid>.sqlite` using a lowercase UUID, set `logRetentionInDays` to `0` in `<root>/.janissary/config.json`, and launch a remote tab on that project from the local app with `harness claude on <host>`. That first launch settles the root. Expect the old `.sqlite` file to be gone afterward, and a store the new session creates after the start to remain. A failure looks like the old file surviving the start, which means the sweep did not run or ran before the directory was set, or a store opened after the start being deleted.
