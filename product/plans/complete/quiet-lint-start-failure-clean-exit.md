# Preserve a clean exit code when the quiet lint wrapper cannot start ESLint

**Complexity: 3/10** — 1 production file, 9 requirements, 6 test scenarios (p=4.57)

## Goal

The quiet lint wrapper reports a failed spawn as exit 254 with an empty captured log: the child's `error` event sets `process.exitCode` to 1, but the later `close` event overwrites it with Node's negative spawn-failure code. An agent sees an unexplained status instead of a conventional startup failure. The fix makes a wrapper that cannot start ESLint exit 1 while forwarding stdout and stderr exactly as today, and covers that path with a test so the behavior stays pinned.

## Requirements

1. "In scripts/lint-files.mjs, remember whether the spawned child emitted `error`." The quiet branch records a start failure when that event fires.
2. "in its `close` handler adopt the child's numeric code only when no start error occurred". A child that emitted `error` never contributes its close code to the wrapper's status.
3. "and the code is a non-negative exit status". A negative close code is never adopted as the wrapper's status.
4. "otherwise keep `process.exitCode` at 1". A start failure or a negative/non-numeric close code leaves the wrapper's status at 1.
5. "mirroring the detailed branch's non-numeric-status fallback". The quiet branch's failed-start status agrees with the detailed branch's fallback for a child without a numeric status.
6. "Keep forwarding stdout and stderr exactly as today." The captured streams still contain only what ESLint writes.
7. "plants an ESLint shim with the execute bit removed and asserts a quiet run exits 1". A colocated test in `scripts/lint-files.test.mjs` covers a shim that passes the existence guard but cannot start.
8. "Do not change the `execFileSync` detailed path or the `--quiet`/`--eslint-quiet` flag translation". Argument parsing, the existence guard, and the detailed runner stay as they are.
9. "the existing forwarding and alias tests cover those and must keep passing". The successful, failing, no-lintable, forwarding, alias, and flag-translation behaviors are unchanged.

## Design decisions

- One boolean in the quiet branch remembers the `error` event; the existing `close` listener reads it. No other branch or function needs to know about it. (Assumption 1)
- A failed spawn reports `-2` (or another negative code) through `close`, which satisfies `typeof code === 'number'` today. Adopting a code therefore requires both no start error and a non-negative value, matching the detailed branch's `typeof error.status === 'number' ? error.status : 1` fallback. (Assumption 2)
- Only the status assignment in the `close` listener changes. The `stdout` and `stderr` forwarding listeners and the `spawn` arguments stay byte-for-byte unchanged, so captured output is unaffected.
- The regression test follows `plantEslint` at `scripts/lint-files.test.mjs:17`, planting a shim and then removing its execute bit with `chmodSync`, and drives it through `run` at `scripts/lint-files.test.mjs:13`.

## Preserved behavior

1. "ESLint's stdout and stderr reach the caller unchanged" in a quiet run: both captured streams equal what ESLint wrote. Negative assertion: the wrapper adds no `lint-files:` line, status line, or log path to either stream. Pinning test: `scripts/lint-files.test.mjs`'s "forwards ESLint stdout and stderr unchanged with no wrapper output in quiet mode".
2. "Lint errors still exit nonzero" with the child's own code: a shim that exits 3 keeps status 3. Negative assertion: a real lint failure is not flattened to 1. Pinning test: `scripts/lint-files.test.mjs`'s "exits nonzero and forwards failure output unchanged in quiet mode".
3. "A bare `--quiet` belongs to the wrapper and never reaches ESLint" while `--eslint-quiet` reaches ESLint as `--quiet`. Negative assertion: neither spelling leaks into the other's output. Pinning test: `scripts/lint-files.test.mjs`'s "translates --eslint-quiet to ESLint --quiet while keeping captured output".
4. "the wrapper allocates no log" and does not start ESLint when a quiet run has no lintable files. Negative assertion: no shim marker is written and no captured output appears. Pinning test: `scripts/lint-files.test.mjs`'s "exits successfully without spawning ESLint when a quiet run has no lintable files".
5. "reports the retained log through the lint:quiet alias when ESLint fails": the alias keeps the child's exit status and a status line pointing at the log. Negative assertion: the alias's stderr stays empty and its single line keeps the `log: <path>` form. Pinning test: `scripts/lint-files.test.mjs`'s "reports the retained log through the lint:quiet alias when ESLint fails".

## Assumptions

1. A shim present at `node_modules/.bin/eslint` but without the execute bit clears the existence guard. See `scripts/lint-files.mjs:64` (`if (!existsSync(eslintBin))`) and `scripts/lint-files.test.mjs:17` (`plantEslint`).
2. A failed spawn passes a negative numeric code to `close`, so `typeof code === 'number'` alone is not enough to trust it. See `scripts/lint-files.mjs:74` (`child.on('close', (code) => { process.exitCode = typeof code === 'number' ? code : 1; })`) and the detailed fallback at `scripts/lint-files.mjs:79` (`typeof error.status === 'number' ? error.status : 1`).

## Existing functionality

1. The quiet branch's `error` listener at `scripts/lint-files.mjs:73` (`child.on('error', () => { process.exitCode = 1; })`) already detects a start failure.
2. The quiet branch's `close` listener at `scripts/lint-files.mjs:74` (`child.on('close', ...)`) owns the wrapper's final status.
3. The detailed branch's fallback at `scripts/lint-files.mjs:79` (`typeof error.status === 'number' ? error.status : 1`) is the status convention to mirror.
4. The scratch-project ESLint shim helper at `scripts/lint-files.test.mjs:17` (`plantEslint`) and runner at `scripts/lint-files.test.mjs:13` (`function run(cwd, args = ['a.ts'])`) provide the test fixture and invocation.

## Implementation steps

In `scripts/lint-files.mjs`, inside the `if (quiet)` branch, introduce a boolean that starts false, set it from the existing `child.on('error', ...)` listener, and change only the `child.on('close', ...)` assignment so a numeric code is adopted solely when no start error was seen and the code is non-negative; otherwise leave `process.exitCode` at 1. Keep the `spawn` call and both stream-forwarding listeners unchanged. Verify with `$janissary/scripts/run.mjs check-diff`.

Update `product/specs/testing.md`'s "Quiet lint wrapper" section with the user-visible outcome: a shim that exists but cannot start makes the wrapper exit 1 with no wrapper-added output, while ordinary lint failures still keep the child's status. Verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. A quiet run whose ESLint shim exists but cannot execute exits 1; the captured stdout and stderr hold only ESLint's output, and the wrapper adds no `lint-files:` line, status line, or log path to either stream.
2. A quiet run with a normal ESLint failure keeps the child's non-negative exit status, and a clean run exits 0.
3. Detailed runs, runs with no lintable files, and alias runs show exactly the output and status they show today.

## Tests

1. In `scripts/lint-files.test.mjs`, plant the shim with `plantEslint`, remove its execute bit with `chmodSync`, run `--quiet a.ts`, and assert status 1 plus no wrapper text in either captured stream. Ties to requirements 1–4, 6, and 7; confirms the observable outcome in UI design item 1.
2. Keep "forwards ESLint stdout and stderr unchanged with no wrapper output in quiet mode", "exits nonzero and forwards failure output unchanged in quiet mode", "translates --eslint-quiet to ESLint --quiet while keeping captured output", "exits successfully without spawning ESLint when a quiet run has no lintable files", and "reports the retained log through the lint:quiet alias when ESLint fails" passing unchanged. Ties to requirements 5, 8, and 9 and to preserved behavior 1–5.

## Out of scope

- No change to the `execFileSync` detailed path, the `existsSync` guard, `--base` handling, argument parsing, or the `--quiet`/`--eslint-quiet` flag translation.
- No change to the npm aliases, the retained-log runner, the check-diff runner, or any other script.
- No edits to `documentation/user-documentation/`, `documentation/developer-documentation/`, `help/`, or the pull request description.

## Verification

`$janissary/scripts/run.mjs check-diff`

In a disposable project with a `node_modules/.bin/eslint` shim holding `#!/bin/sh\necho "eslint stdout"\n` but with mode `0644`, run `node <checkout>/scripts/lint-files.mjs --quiet a.ts` from that project. Expect exit 1, with `eslint stdout` in stdout and no `lint-files:` text, status line, or log path in either stream. Then `chmod 755` the shim with a body ending in `exit 3` and run again: expect exit 3 and the same forwarding. An exit 254, a flattened exit 1 for the real lint failure, or wrapper text in the streams fails the check.
