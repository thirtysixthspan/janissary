<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Preserve a clean nonzero exit when the quiet lint wrapper cannot start ESLint.

Existing Issue: In quiet mode a failed spawn sets `process.exitCode` to 1 from the child's `error` event, but the later `close` event overwrites it with Node's negative spawn-failure code, so the wrapper exits 254 instead of 1. Severity: 3/10

Existing Risk: 3/10 - A project ESLint shim that exists but cannot execute passes the `existsSync` guard, then reaches the quiet runner as an unexplained `exit 254` with an empty captured log, so an agent investigates the wrong failure.

Proposal Risk: 1/10 - The wrapper will report a conventional startup failure code, though the underlying start error still reaches the caller only through the runner's status line and log.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2301 "preserve a clean nonzero exit when the quiet lint wrapper cannot start ESLint". In scripts/lint-files.mjs, remember whether the spawned child emitted `error`, and in its `close` handler adopt the child's numeric code only when no start error occurred and the code is a non-negative exit status, otherwise keep `process.exitCode` at 1, mirroring the detailed branch's non-numeric-status fallback. Keep forwarding stdout and stderr exactly as today. Add a colocated test in scripts/lint-files.test.mjs that plants an ESLint shim with the execute bit removed and asserts a quiet run exits 1, since the current tests cover successful, failing, and no-lintable runs but not a start failure. Do not change the `execFileSync` detailed path or the `--quiet`/`--eslint-quiet` flag translation; the existing forwarding and alias tests cover those and must keep passing.
