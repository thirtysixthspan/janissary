# Report a problem when the demo script cannot be read as a regular file

**Complexity: 3/10** — ~25 added lines in 1 file, 5 requirements, 7 scenarios (p=4.63)

## Goal

The pull-request backlog entry reads "The check command crashes or hangs instead of reporting a problem when the demo script cannot be read as a regular file." `demo-video check` should always answer with one plain problem line and a non-zero exit when `demos/<name>/script.md` is missing, is not a regular file, or cannot be read, instead of throwing a stack trace or blocking forever on a FIFO.

## Requirements

1. A missing script, including one deleted before it is opened, prints exactly `demos/<name>/script.md: no such file` to stdout, prints nothing to stderr, and exits non-zero.
2. A script that exists but is not a regular file — a directory, a FIFO, or a symbolic link to either — prints exactly `demos/<name>/script.md: not a regular file` to stdout, prints nothing to stderr, exits non-zero, and returns promptly without reading from the non-regular file.
3. A regular script that cannot be opened or read prints exactly `demos/<name>/script.md: cannot be read` to stdout, prints nothing to stderr, and exits non-zero.
4. A symbolic link to a regular file is read through the link, exactly as a plain regular script is.
5. Every other `check` outcome is unchanged: a clean script still prints exactly `<name>: ok` and exits zero, and parser, link, and executable problems keep their lines, order, and exit code.

## Design decisions

- The entry point keeps owning reading, printing, and exit codes, and the parser stays pure with no filesystem access. The script read moves into one small helper in `scripts/demo-video.mjs` that returns either the script text or one of the three problem phrases above, and `runCheck` prints `demos/<name>/script.md: <problem>` and returns 1 on a problem (Assumption 1).
- The helper opens the script once with `O_RDONLY | O_NONBLOCK`, stats the open descriptor, and refuses a non-regular file before reading any bytes. The non-blocking open is what makes a FIFO safe: opening a FIFO read-only is the blocking step, and `O_NONBLOCK` returns at once so the descriptor's type can be checked without a writer ever appearing (Assumption 2).
- An `ENOENT` from the open keeps the existing `no such file` line, so a script deleted between any earlier existence question and the open reports the same clean line as a script that was never there. Every other open or read failure is `cannot be read`, and a descriptor that is not a regular file is `not a regular file`.
- The descriptor is closed on every path, following the open-read-close shape already used for executable detection (Existing functionality 1).
- No other subcommand, parser, or file-checker behavior changes; `checkFiles` and the problem ordering are untouched.

## Preserved behavior

1. A missing script still prints the `no such file` line and creates nothing. Pinned by `reports the missing script when no demos clone exists` and `reports the missing script when the demo directory is empty` in `scripts/demo-video.test.mjs`.
2. A clean script still prints exactly `<name>: ok`, exits zero, and leaves the fixture tree unchanged. Pinned by `prints exactly the ok line for a clean script` and `creates nothing on a clean run in the fixture` in `scripts/demo-video.test.mjs`.
3. Parser, link, and executable problems still print in their pinned order with their pinned lines. Pinned by `prints parser link and executable problems in pinned order` in `scripts/demo-video.test.mjs`.

## Assumptions

1. The entry point is the only reader of the script and already owns the missing-file line: `scripts/demo-video.mjs:25` `const parsed = parseScript(readFileSync(scriptPath, 'utf8'));` with the `no such file` line at `scripts/demo-video.mjs:22`.
2. A descriptor-scoped open, stat, read, and close is an established pattern in this codebase: `scripts/demo-video/files.mjs:23` `descriptor = openSync(filePath, 'r');` inside `hasShebang`, closed in its `finally`.
3. Tests create FIFOs with the `mkfifo` utility rather than a Node API: `src/file-read/policy.test.ts:127` `execFileSync('mkfifo', [pipe]);`.

## Existing functionality

1. `hasShebang` in `scripts/demo-video/files.mjs:19` opens a file, reads a prefix, and closes the descriptor in `finally`, swallowing open failures as a plain result instead of throwing; the script reader reuses that shape and its failure-is-a-value style.
2. The missing-script line `demos/<name>/script.md: no such file` at `scripts/demo-video.mjs:22` is the form the other two problem lines follow, and the existing missing-script tests pin it.
3. The entry-point tests spawn the real runner from a fixture root through `runDemoVideo` at `scripts/demo-video.test.mjs:12`, so the new cases exercise the shipped command end to end, FIFOs included.

## Implementation steps

1. In `scripts/demo-video.mjs`, replace the `existsSync` test and the bare `readFileSync` with the helper in Design decisions: open with `O_RDONLY | O_NONBLOCK`, require a regular file from `fstatSync` on the descriptor, read the descriptor as UTF-8, close it in `finally`, and map `ENOENT` to `no such file`, a non-regular descriptor to `not a regular file`, and any other failure to `cannot be read`. `runCheck` prints the one line and returns 1 on a problem and otherwise parses and checks exactly as today. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Add the tests below to `scripts/demo-video.test.mjs`, giving the spawn helper a timeout so a blocking regression fails the case instead of hanging the suite. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Create `product/specs/demo-videos.md` recording the `check` script-read outcomes: the exact `<name>: ok` line, the `no such file`, `not a regular file`, and `cannot be read` lines, each on stdout with a non-zero exit and nothing on stderr. Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Command output only, on the failure paths: `check` prints one of `demos/<name>/script.md: no such file`, `demos/<name>/script.md: not a regular file`, or `demos/<name>/script.md: cannot be read` to stdout and exits non-zero, with nothing on stderr and no stack trace. The clean `<name>: ok` line and every other problem line are unchanged.

## Tests

In `scripts/demo-video.test.mjs`, through the runner from a fixture root:

1. Requirement 2, directory: `demos/example/script.md` is a directory; expect a non-zero exit, stdout exactly `demos/example/script.md: not a regular file`, and empty stderr. The old code fails this with an uncaught `EISDIR` stack trace on stderr.
2. Requirement 2, FIFO: `demos/example/script.md` is a FIFO created with `mkfifo`; expect the same single line, empty stderr, and a prompt return under the spawn timeout. The old code blocks opening the FIFO and is killed by that timeout.
3. Requirement 3: a regular `script.md` with no read permission (skipped on Windows and when running as root, where permission bits do not apply); expect stdout exactly `demos/example/script.md: cannot be read`, empty stderr, and a non-zero exit.
4. Requirement 4: `demos/example/script.md` is a symbolic link to a clean regular script in the demo directory; expect exactly `example: ok` and exit 0, pinning that links to regular files are still followed.

## Out of scope

- The other entries in `product/backlog/pull-request.md`, including empty scripts, link destinations with parentheses, and fence or byte-order-mark parsing.
- Reading the script with any other subcommand, because `check` is the only subcommand today.
- Naming the operating-system error behind an unreadable script; the one problem line is the whole report, as with the existing missing-file line.
- Any change under `documentation/` or `help/`; neither describes this script command.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes.
2. Manual: in a scratch root, make `demos/example/script.md` a directory and run the local runner's `demo-video check example`; expect exactly `demos/example/script.md: not a regular file` on stdout, nothing on stderr, and a non-zero exit with no hang. Repeat with the script replaced by a FIFO (`mkfifo`), then with a regular clean script, which prints `example: ok`. A stack trace, any stderr output, or a run that has to be killed is the failure.
