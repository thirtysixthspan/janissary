# Initialize only the activity log directory, not the activity logger, when remote-serve settles its root

**Complexity: 3/10** — ~15 added production lines in 2 files, 4 requirements, 4 scenarios, 1 new function (p=4.40).

## Goal

`janus remote-serve` settles its root by running the swept-directory initializers so the launch reaper can find old files. For the activity log that initializer constructs an `ActivityLogger`, which also subscribes to every `entry:appended` transcript event for the life of the process. The far host is documented as writing nothing to `.janissary/logs/activity/`, and durable activity capture belongs only to the initiating project's recorder, so the host should name the directory for reaping and subscribe to nothing.

## Requirements

1. Settling a remote root points the activity log directory at the root's `.janissary/logs/activity` so the activity reaper reaps that directory.
2. Settling a remote root does not subscribe a logger to transcript events: an `entry:appended` event emitted afterwards writes no file under the root's activity directory.
3. The local app's activity logger is unchanged: constructing it sets the same directory and subscribes as before.
4. The other six swept directories are still initialized through their registry entries, and no entry `clear` runs.

## Design decisions

- Export `initActivityLogDirectory(projectDir)` from `src/activity-log/logger.ts`, which only sets the module's log directory, and have the `ActivityLogger` constructor call it, so there is one place that derives the directory.
- Give a sweep in `src/launch-sweeps.ts` an optional `init` that replaces its registry entry's init, and give the `activityLog` sweep `initActivityLogDirectory`. The override sits beside the reaper it serves, so the exception is stated once at the place the sweeps are listed.
- Leave the `activityLog` entry in `src/state/dirs.ts` constructing the logger, because the local app's `initStateDirectories` still needs the subscription.

## Preserved behavior

1. The memory sweep and the other five non-activity swept entries are initialized with the project directory and package root; the activity log registry init is not run by the sweep. Pinned by `initSweptDirectories` in `src/launch-sweeps.test.ts`.
2. `initSweptDirectories` never calls an entry `clear`. Pinned by `never calls an entry clear` in `src/launch-sweeps.test.ts`.
3. Settling a root creates the memory store under the root. Pinned by `points the memory store at the root so a memory call creates its file there` in `src/remote/serve-root-settle.test.ts`.
4. `ActivityLogger` writes entries to the configured directory and honors `logEnabled`. Pinned by `src/activity-log/logger.test.ts` and `src/activity-log/reap.test.ts`, which stay untouched.

## Assumptions

1. The reaper reads only the module-level log directory. `src/activity-log/logger.ts:56` `if (!logDir) return;`
2. Nothing but `settleRoot` calls `initSweptDirectories`. `src/remote/serve-root-settle.ts:83` `initSweptDirectories({ projectDir: root, packageRoot: janissaryRoot() })`

## Existing functionality

1. The sweep list that pairs each swept registry name with its reaper. `src/launch-sweeps.ts:12` `const SWEEPS`
2. The registry that the local app initializes in full. `src/state/dirs.ts:120` `new ActivityLogger(projectDir)`

## Implementation steps

1. In `src/activity-log/logger.ts` add `initActivityLogDirectory` and have the constructor call it. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `src/launch-sweeps.ts` add the optional `init` to the sweep type, set it on the `activityLog` sweep, and have `initSweptDirectories` use it in place of the registry init when present. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/remote-server.md` and `product/specs/state-directory.md`. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

None: no user interface surface changes.

## Tests

1. `src/launch-sweeps.test.ts`: the six non-activity swept entries are initialized with the project directory and package root (requirement 4), and the activity log is initialized only through `initActivityLogDirectory` with the project directory while its registry init is not called (requirements 1 and 2).
2. `src/remote/serve-root-settle.test.ts`: after `settleRoot` the activity log directory is the root's `.janissary/logs/activity`, and an emitted `entry:appended` event creates no file there (requirements 1 and 2).
3. Requirement 3 is covered by the existing `src/activity-log/logger.test.ts`.

## Out of scope

The local app's boot path, the reaper, the `activityLog` registry entry, and the user and developer documentation trees.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `src/launch-sweeps.ts` and confirm the `activityLog` sweep carries `init: initActivityLogDirectory` and that no other sweep does; a failure would be an `ActivityLogger` construction reachable from `initSweptDirectories`.
